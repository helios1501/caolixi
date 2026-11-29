import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  generateRoomCode,
  generateToken,
  hashToken,
  secureShuffle,
} from '../common/utils/crypto';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../common/errors/app-error';
import { CreateRoomDto, CreatePrizeDto, JoinRoomDto, UpdateRoomDto, UpdateRoomStatusDto } from './dto/room.dto';
import { Envelope, EnvelopeStatus } from './schemas/envelope.schema';
import { Participant, ParticipantStatus } from './schemas/participant.schema';
import { Prize, PrizeType } from './schemas/prize.schema';
import { Room, RoomStatus } from './schemas/room.schema';

@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    @InjectModel(Room.name) private readonly roomModel: Model<Room>,
    @InjectModel(Prize.name) private readonly prizeModel: Model<Prize>,
    @InjectModel(Envelope.name) private readonly envelopeModel: Model<Envelope>,
    @InjectModel(Participant.name)
    private readonly participantModel: Model<Participant>,
  ) {}

  // ---------------------------------------------------------------- helpers

  private normalizeRoomCode(code: string): string {
    return (code ?? '').trim().toUpperCase();
  }

  async findRoom(code: string): Promise<Room> {
    const roomCode = this.normalizeRoomCode(code);
    const room = await this.roomModel.findOne({ roomCode }).lean().exec();
    if (!room) {
      throw notFound('Không tìm thấy phòng', 'ROOM_NOT_FOUND');
    }
    return room;
  }

  private assertHost(room: Room, hostToken: string | undefined): void {
    if (!hostToken) {
      throw unauthorized('Thiếu token chủ phòng', 'HOST_TOKEN_REQUIRED');
    }
    if (hashToken(hostToken) !== room.hostTokenHash) {
      throw forbidden('Token chủ phòng không hợp lệ', 'HOST_TOKEN_INVALID');
    }
  }

  private isExpired(room: Room): boolean {
    return !!room.expiresAt && room.expiresAt.getTime() <= Date.now();
  }

  private async findParticipantByToken(
    roomId: Types.ObjectId,
    token: string,
  ): Promise<Participant> {
    if (!token) {
      throw unauthorized('Thiếu token người chơi', 'PARTICIPANT_TOKEN_REQUIRED');
    }
    const participant = await this.participantModel
      .findOne({ roomId, participantTokenHash: hashToken(token) })
      .lean()
      .exec();
    if (!participant) {
      throw unauthorized('Token người chơi không hợp lệ', 'PARTICIPANT_TOKEN_INVALID');
    }
    return participant;
  }

  // -------------------------------------------------------- create room

  async createRoom(dto: CreateRoomDto) {
    this.validatePrizeConfiguration(dto);

    const hostToken = generateToken();
    const roomCode = await this.generateUniqueRoomCode();

    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now())) {
      throw badRequest('Thời hạn phòng phải nằm trong tương lai', 'INVALID_EXPIRY');
    }

    const room = await this.roomModel.create({
      roomCode,
      name: dto.name.trim(),
      description: (dto.description ?? '').trim(),
      hostTokenHash: hashToken(hostToken),
      status: RoomStatus.ACTIVE,
      totalEnvelopes: dto.totalEnvelopes,
      claimedEnvelopes: 0,
      settings: {
        allowPublicResults: dto.allowPublicResults ?? true,
        allowParticipantList: dto.allowParticipantList ?? true,
        maxParticipants: dto.maxParticipants ?? 0,
      },
      startsAt: new Date(),
      expiresAt,
    });

    const prizes = await this.persistPrizes(room._id, dto.prizes);
    await this.generateEnvelopes(room._id, prizes, dto.totalEnvelopes);

    return {
      roomCode: room.roomCode,
      shareUrl: `/r/${room.roomCode}`,
      hostToken,
      room: this.toPublicRoom(room),
    };
  }

  private validatePrizeConfiguration(dto: CreateRoomDto): void {
    if (!dto.prizes || dto.prizes.length === 0) {
      throw badRequest('Cần ít nhất một giải thưởng', 'PRIZES_REQUIRED');
    }

    let total = 0;
    for (const prize of dto.prizes) {
      if (!Number.isInteger(prize.quantity) || prize.quantity <= 0) {
        throw badRequest('Số lượng giải phải là số nguyên dương', 'INVALID_PRIZE_QUANTITY');
      }
      if (prize.type === PrizeType.CASH) {
        if (!Number.isInteger(prize.value) || prize.value < 0) {
          throw badRequest(
            `Giá trị giải tiền mặt không hợp lệ: ${prize.name}`,
            'INVALID_PRIZE_VALUE',
          );
        }
      }
      total += prize.quantity;
    }

    if (total !== dto.totalEnvelopes) {
      throw badRequest(
        `Tổng số lượng giải (${total}) không khớp số bao lì xì (${dto.totalEnvelopes})`,
        'PRIZE_TOTAL_MISMATCH',
      );
    }
  }

  private async generateUniqueRoomCode(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const code = generateRoomCode();
      const exists = await this.roomModel.exists({ roomCode: code });
      if (!exists) {
        return code;
      }
    }
    throw new Error('Không thể tạo mã phòng duy nhất');
  }

  private async persistPrizes(
    roomId: Types.ObjectId,
    prizeDtos: CreatePrizeDto[],
  ): Promise<Prize[]> {
    const docs = prizeDtos.map((prize) => ({
      roomId,
      name: prize.name.trim(),
      description: (prize.description ?? '').trim(),
      type: prize.type as PrizeType,
      value: prize.type === PrizeType.CASH ? prize.value : 0,
      quantity: prize.quantity,
    }));
    return this.prizeModel.insertMany(docs);
  }

  /**
   * Expand prize quantities into an assignment list, shuffle it with a secure
   * Fisher-Yates shuffle, then persist one envelope per assignment.
   */
  private async generateEnvelopes(
    roomId: Types.ObjectId,
    prizes: Prize[],
    totalEnvelopes: number,
  ): Promise<void> {
    const assignment: Types.ObjectId[] = [];
    for (const prize of prizes) {
      for (let i = 0; i < prize.quantity; i += 1) {
        assignment.push(prize._id);
      }
    }
    if (assignment.length !== totalEnvelopes) {
      throw badRequest('Không thể phân bổ giải cho toàn bộ bao lì xì', 'ALLOCATION_FAILED');
    }

    secureShuffle(assignment);

    const envelopes = assignment.map((prizeId, index) => ({
      roomId,
      envelopeNumber: index + 1,
      prizeId,
      status: EnvelopeStatus.AVAILABLE,
      participantId: null,
      claimedAt: null,
    }));

    await this.envelopeModel.insertMany(envelopes);
  }

  // --------------------------------------------------------- read/update

  async getPublicRoom(code: string) {
    const room = await this.findRoom(code);
    const claimed = await this.participantModel.countDocuments({ roomId: room._id }).exec();
    const prizes = await this.prizeModel
      .find({ roomId: room._id })
      .select('name description type quantity value')
      .sort({ _id: 1 })
      .lean()
      .exec();

    return {
      roomCode: room.roomCode,
      name: room.name,
      description: room.description,
      status: this.effectiveStatus(room),
      totalEnvelopes: room.totalEnvelopes,
      claimedEnvelopes: claimed,
      availableEnvelopes: Math.max(room.totalEnvelopes - claimed, 0),
      settings: {
        allowPublicResults: room.settings?.allowPublicResults ?? true,
        allowParticipantList: room.settings?.allowParticipantList ?? true,
      },
      expiresAt: room.expiresAt,
      // Prize catalogue only — never the assignment to a specific envelope.
      prizes,
    };
  }

  async updateRoom(code: string, dto: UpdateRoomDto, hostToken?: string) {
    const room = await this.findRoom(code);
    this.assertHost(room, hostToken);

    const claimed = await this.participantModel.countDocuments({ roomId: room._id }).exec();
    if (claimed > 0 && (dto.name !== undefined || dto.description !== undefined)) {
      throw conflict('Không thể sửa tên/mô tả phòng sau khi đã có người chơi', 'ROOM_LOCKED');
    }

    const patch: Record<string, unknown> = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.description !== undefined) patch.description = dto.description.trim();
    if (dto.allowPublicResults !== undefined) {
      patch['settings.allowPublicResults'] = dto.allowPublicResults;
    }
    if (dto.allowParticipantList !== undefined) {
      patch['settings.allowParticipantList'] = dto.allowParticipantList;
    }
    if (dto.maxParticipants !== undefined) patch['settings.maxParticipants'] = dto.maxParticipants;
    if (dto.expiresAt !== undefined) {
      const expiresAt = new Date(dto.expiresAt);
      if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
        throw badRequest('Thời hạn phòng phải nằm trong tương lai', 'INVALID_EXPIRY');
      }
      patch.expiresAt = expiresAt;
    }

    const updated = await this.roomModel
      .findByIdAndUpdate(room._id, { $set: patch }, { new: true })
      .exec();
    if (!updated) {
      throw notFound('Không tìm thấy phòng', 'ROOM_NOT_FOUND');
    }
    return this.toPublicRoom(updated);
  }

  async updateStatus(code: string, dto: UpdateRoomStatusDto, hostToken?: string) {
    const room = await this.findRoom(code);
    this.assertHost(room, hostToken);

    const target = dto.status as RoomStatus;
    if (target === RoomStatus.DRAFT) {
      const claimed = await this.participantModel.countDocuments({ roomId: room._id }).exec();
      if (claimed > 0) {
        throw conflict('Không thể đưa phòng về DRAFT sau khi đã có người chơi', 'ROOM_LOCKED');
      }
    }
    if (target === RoomStatus.ACTIVE && this.isExpired(room)) {
      throw badRequest('Phòng đã hết hạn, không thể kích hoạt', 'ROOM_EXPIRED');
    }

    const updated = await this.roomModel
      .findByIdAndUpdate(room._id, { $set: { status: target } }, { new: true })
      .exec();
    if (!updated) {
      throw notFound('Không tìm thấy phòng', 'ROOM_NOT_FOUND');
    }
    return this.toPublicRoom(updated);
  }

  // -------------------------------------------------------------- claim

  async joinRoom(code: string, dto: JoinRoomDto) {
    const room = await this.findRoom(code);
    const status = this.effectiveStatus(room);

    if (status !== RoomStatus.ACTIVE) {
      throw conflict('Phòng không nhận người chơi lúc này', 'ROOM_NOT_ACTIVE');
    }
    if (room.settings?.maxParticipants) {
      const claimed = await this.participantModel.countDocuments({ roomId: room._id }).exec();
      if (claimed >= room.settings.maxParticipants) {
        throw conflict('Phòng đã đủ người tham gia', 'ROOM_FULL');
      }
    }

    const nickname = this.sanitizeNickname(dto.nickname);
    const nicknameKey = this.normalizeNicknameKey(nickname);
    const deviceHash = this.hashDeviceId(dto.deviceId);
    const deviceLabel = this.sanitizeDeviceLabel(dto.deviceLabel);

    // One envelope per nickname per room.
    const sameNickname = await this.participantModel
      .findOne({ roomId: room._id, nicknameKey })
      .lean()
      .exec();
    if (sameNickname) {
      throw conflict(
        'Biệt danh này đã nhận bao lì xì trong phòng rồi',
        'NICKNAME_ALREADY_JOINED',
      );
    }

    // One envelope per device per room.
    if (deviceHash) {
      const sameDevice = await this.participantModel
        .findOne({ roomId: room._id, deviceHash })
        .lean()
        .exec();
      if (sameDevice) {
        throw conflict(
          'Thiết bị này đã nhận bao lì xì trong phòng rồi',
          'DEVICE_ALREADY_JOINED',
        );
      }
    }

    const claimed = await this.claimOneEnvelope(room, nickname);

    const participantToken = generateToken();
    let participant;
    try {
      participant = await this.participantModel.create({
        roomId: room._id,
        nickname,
        nicknameKey,
        deviceHash,
        deviceLabel,
        participantTokenHash: hashToken(participantToken),
        envelopeId: claimed.envelopeId,
        status: ParticipantStatus.CLAIMED,
        revealedAt: null,
      });
    } catch (err) {
      // Lost the race on the unique index: same nickname or same device.
      await this.releaseEnvelope(room._id, claimed.envelopeId);
      const message =
        (err as { code?: number }).code === 11000
          ? 'Thiết bị hoặc biệt danh này đã nhận bao lì xì trong phòng rồi'
          : 'Không tạo được lượt chơi';
      throw conflict(message, 'ALREADY_JOINED');
    }

    await this.envelopeModel
      .updateOne({ _id: claimed.envelopeId }, { $set: { participantId: participant._id } })
      .exec();

    await this.roomModel
      .updateOne({ _id: room._id }, { $inc: { claimedEnvelopes: 1 } })
      .exec();

    return {
      participantToken,
      envelopeNumber: claimed.envelopeNumber,
      nickname,
      roomCode: room.roomCode,
    };
  }

  /** Give a claimed envelope back to the pool (used when participant creation fails). */
  private async releaseEnvelope(
    roomId: Types.ObjectId,
    envelopeId: Types.ObjectId,
  ): Promise<void> {
    await this.envelopeModel
      .updateOne(
        { _id: envelopeId, status: EnvelopeStatus.CLAIMED, participantId: null },
        { $set: { status: EnvelopeStatus.AVAILABLE, claimedAt: null } },
      )
      .exec();
    await this.roomModel
      .updateOne({ _id: roomId, claimedEnvelopes: { $gt: 0 } }, { $inc: { claimedEnvelopes: -1 } })
      .exec();
  }

  /**
   * Atomically take one AVAILABLE envelope. Uses findOneAndUpdate so two
   * concurrent requests can never take the same envelope.
   */
  private async claimOneEnvelope(
    room: Room,
    _nickname: string,
  ): Promise<{ envelopeId: Types.ObjectId; envelopeNumber: number }> {
    const envelope = await this.envelopeModel
      .findOneAndUpdate(
        { roomId: room._id, status: EnvelopeStatus.AVAILABLE },
        { $set: { status: EnvelopeStatus.CLAIMED, claimedAt: new Date() } },
        { new: true, sort: { envelopeNumber: 1 } },
      )
      .exec();

    if (!envelope) {
      throw conflict('Đã hết bao lì xì trong phòng này', 'NO_ENVELOPES_LEFT');
    }

    return { envelopeId: envelope._id, envelopeNumber: envelope.envelopeNumber };
  }

  private sanitizeNickname(nickname: string): string {
    const cleaned = nickname.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!cleaned) {
      throw badRequest('Biệt danh không hợp lệ', 'INVALID_NICKNAME');
    }
    return cleaned.slice(0, 40);
  }

  /** Case/space-insensitive key used to detect the same person by nickname. */
  private normalizeNicknameKey(nickname: string): string {
    return nickname.toLowerCase().replace(/\s+/g, ' ');
  }

  /** Hash of the client device fingerprint. Never stored in plaintext. */
  private hashDeviceId(deviceId?: string): string | null {
    if (!deviceId) return null;
    const trimmed = deviceId.trim();
    if (trimmed.length < 8) return null;
    return hashToken(`device:${trimmed}`);
  }

  private sanitizeDeviceLabel(label?: string): string | null {
    if (!label) return null;
    const cleaned = label.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!cleaned) return null;
    return cleaned.slice(0, 80);
  }

  // ---------------------------------------------------- participant /me

  async getMyClaim(code: string, participantToken?: string) {
    const room = await this.findRoom(code);
    const participant = await this.findParticipantByToken(room._id, participantToken ?? '');
    const envelope = await this.envelopeModel
      .findById(participant.envelopeId)
      .lean()
      .exec();
    if (!envelope) {
      throw notFound('Không tìm thấy bao lì xì', 'ENVELOPE_NOT_FOUND');
    }

    const prize = await this.prizeModel.findById(envelope.prizeId).lean().exec();

    return {
      roomCode: room.roomCode,
      roomName: room.name,
      nickname: participant.nickname,
      envelopeNumber: envelope.envelopeNumber,
      status: participant.status,
      revealedAt: participant.revealedAt,
      /**
       * The prize assigned to THIS participant's own envelope. Safe to expose:
       * it belongs to the caller and reveals nothing about unclaimed envelopes.
       * Used to render the reward underneath the scratch layer.
       */
      prize: prize
        ? {
            name: prize.name,
            description: prize.description,
            type: prize.type,
            value: prize.type === PrizeType.CASH ? prize.value : 0,
          }
        : null,
    };
  }

  // ----------------------------------------------------------- reveal

  async reveal(code: string, participantToken?: string) {
    const room = await this.findRoom(code);
    const participant = await this.findParticipantByToken(room._id, participantToken ?? '');

    const envelope = await this.envelopeModel.findById(participant.envelopeId).exec();
    if (!envelope) {
      throw notFound('Không tìm thấy bao lì xì', 'ENVELOPE_NOT_FOUND');
    }

    const prize = await this.prizeModel.findById(envelope.prizeId).lean().exec();
    if (!prize) {
      throw notFound('Không tìm thấy giải thưởng', 'PRIZE_NOT_FOUND');
    }

    if (participant.status !== ParticipantStatus.REVEALED) {
      await this.participantModel
        .updateOne(
          { _id: participant._id, status: ParticipantStatus.CLAIMED },
          { $set: { status: ParticipantStatus.REVEALED, revealedAt: new Date() } },
        )
        .exec();
    }

    return {
      roomCode: room.roomCode,
      roomName: room.name,
      envelopeNumber: envelope.envelopeNumber,
      prize: {
        name: prize.name,
        description: prize.description,
        type: prize.type,
        value: prize.type === PrizeType.CASH ? prize.value : 0,
      },
      revealedAt: participant.revealedAt ?? new Date(),
    };
  }

  // --------------------------------------------------------- dashboard

  async getDashboard(code: string, hostToken?: string) {
    const room = await this.findRoom(code);
    this.assertHost(room, hostToken);

    const participants = await this.participantModel
      .find({ roomId: room._id })
      .sort({ createdAt: 1 })
      .lean()
      .exec();

    const envelopes = await this.envelopeModel
      .find({ roomId: room._id, status: EnvelopeStatus.CLAIMED })
      .select('envelopeNumber participantId')
      .lean()
      .exec();

    const envelopeById = new Map(envelopes.map((e) => [String(e._id), e.envelopeNumber]));
    const prizeByEnvelope = await this.prizesForEnvelopes(
      envelopes.map((e) => e._id),
    );

    let totalCashValue = 0;
    const rows = participants.map((p) => {
      const envelopeId = String(p.envelopeId);
      const prize = prizeByEnvelope.get(envelopeId) ?? null;
      if (prize?.type === PrizeType.CASH) {
        totalCashValue += prize.value;
      }
      return {
        nickname: p.nickname,
        deviceLabel: p.deviceLabel ?? null,
        envelopeNumber: envelopeById.get(envelopeId) ?? null,
        status: p.status,
        revealedAt: p.revealedAt,
        joinedAt: p.createdAt,
        prize: prize
          ? { name: prize.name, type: prize.type, value: prize.value }
          : null,
      };
    });

    const claimedCount = participants.length;

    return {
      room: {
        roomCode: room.roomCode,
        name: room.name,
        description: room.description,
        status: this.effectiveStatus(room),
        totalEnvelopes: room.totalEnvelopes,
        claimedEnvelopes: claimedCount,
        availableEnvelopes: Math.max(room.totalEnvelopes - claimedCount, 0),
        settings: room.settings,
        expiresAt: room.expiresAt,
        createdAt: room.createdAt,
      },
      participants: rows,
      totals: {
        claimed: claimedCount,
        revealed: participants.filter((p) => p.status === ParticipantStatus.REVEALED).length,
        cashValue: totalCashValue,
      },
    };
  }

  private async prizesForEnvelopes(
    envelopeIds: Types.ObjectId[],
  ): Promise<Map<string, { name: string; type: PrizeType; value: number }>> {
    if (envelopeIds.length === 0) {
      return new Map();
    }
    const envelopes = await this.envelopeModel
      .find({ _id: { $in: envelopeIds } })
      .select('_id prizeId')
      .lean()
      .exec();
    const prizeIds = envelopes.map((e) => e.prizeId);
    const prizes = await this.prizeModel
      .find({ _id: { $in: prizeIds } })
      .select('name type value')
      .lean()
      .exec();
    const prizeMap = new Map(prizes.map((p) => [String(p._id), p]));

    const result = new Map<string, { name: string; type: PrizeType; value: number }>();
    for (const envelope of envelopes) {
      const prize = prizeMap.get(String(envelope.prizeId));
      if (prize) {
        result.set(String(envelope._id), {
          name: prize.name,
          type: prize.type,
          value: prize.value,
        });
      }
    }
    return result;
  }

  // ------------------------------------------------------------ delete

  async deleteRoom(code: string, hostToken?: string) {
    const room = await this.findRoom(code);
    this.assertHost(room, hostToken);

    await Promise.all([
      this.prizeModel.deleteMany({ roomId: room._id }).exec(),
      this.envelopeModel.deleteMany({ roomId: room._id }).exec(),
      this.participantModel.deleteMany({ roomId: room._id }).exec(),
      this.roomModel.deleteOne({ _id: room._id }).exec(),
    ]);

    return { deleted: true, roomCode: room.roomCode };
  }

  // ----------------------------------------------------------- mapping

  private effectiveStatus(room: Room): RoomStatus {
    if (room.status === RoomStatus.ACTIVE && this.isExpired(room)) {
      return RoomStatus.EXPIRED;
    }
    return room.status;
  }

  private toPublicRoom(room: Room) {
    return {
      roomCode: room.roomCode,
      name: room.name,
      description: room.description,
      status: this.effectiveStatus(room),
      totalEnvelopes: room.totalEnvelopes,
      settings: room.settings,
      expiresAt: room.expiresAt,
    };
  }
}
