import { MongoMemoryServer } from 'mongodb-memory-server';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Envelope, EnvelopeSchema } from '../src/rooms/schemas/envelope.schema';
import { Participant, ParticipantSchema } from '../src/rooms/schemas/participant.schema';
import { Prize, PrizeSchema } from '../src/rooms/schemas/prize.schema';
import { Room, RoomSchema } from '../src/rooms/schemas/room.schema';

describe('Rooms API (e2e)', () => {
  let app: INestApplication;
  let mongo: MongoMemoryServer;

  const baseRoom = {
    name: 'Lì xì Tết',
    description: 'Phòng test',
    totalEnvelopes: 10,
    prizes: [
      { name: '500k', type: 'CASH', value: 500000, quantity: 2 },
      { name: 'Một lời chúc', type: 'MESSAGE', value: 0, quantity: 8 },
    ],
  };

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('tet_test');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    // Ensure unique indexes exist (autoIndex is on by default in dev).
    const connection = app.get(getConnectionToken());
    await connection.db
      .collection('envelopes')
      .createIndex({ roomId: 1, envelopeNumber: 1 }, { unique: true });
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  const createRoom = async (overrides: Record<string, unknown> = {}) => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/rooms')
      .send({ ...baseRoom, ...overrides })
      .expect(201);
    return res.body.data as { roomCode: string; hostToken: string; shareUrl: string };
  };

  describe('POST /rooms', () => {
    it('creates a room and returns the host token once', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/rooms')
        .send(baseRoom)
        .expect(201);

      const data = res.body.data;
      expect(data.roomCode).toHaveLength(8);
      expect(data.hostToken).toEqual(expect.any(String));
      expect(data.shareUrl).toBe(`/r/${data.roomCode}`);
      // The plain token must never be echoed back by other endpoints.
      expect(data.room.hostTokenHash).toBeUndefined();
    });

    it('rejects mismatched prize totals', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/rooms')
        .send({ ...baseRoom, totalEnvelopes: 9 })
        .expect(400);
    });

    it('rejects a room without prizes', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/rooms')
        .send({ ...baseRoom, prizes: [] })
        .expect(400);
    });

    it('rejects invalid nickname-free payloads with unknown fields', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/rooms')
        .send({ ...baseRoom, unexpectedField: true })
        .expect(400);
    });

    it('rejects a negative cash value', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/rooms')
        .send({
          ...baseRoom,
          prizes: [{ name: 'x', type: 'CASH', value: -1, quantity: 10 }],
        })
        .expect(400);
    });
  });

  describe('allocation', () => {
    it('assigns exactly one prize per envelope, respecting quantities', async () => {
      const { roomCode } = await createRoom();
      const connection = app.get(getConnectionToken());
      const room = await connection.db.collection('rooms').findOne({ roomCode });
      const envelopes = await connection.db
        .collection('envelopes')
        .find({ roomId: room!._id })
        .toArray();
      const prizes = await connection.db
        .collection('prizes')
        .find({ roomId: room!._id })
        .toArray();

      expect(envelopes).toHaveLength(10);
      expect(new Set(envelopes.map((e: { envelopeNumber: number }) => e.envelopeNumber)).size).toBe(10);

      const counts = new Map<string, number>();
      for (const envelope of envelopes) {
        const key = String(envelope.prizeId);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      expect(counts.size).toBe(2);
      for (const prize of prizes) {
        expect(counts.get(String(prize._id))).toBe(prize.quantity);
      }
    });

    it('does not leak prize assignment through the public endpoint', async () => {
      const { roomCode } = await createRoom();
      const res = await request(app.getHttpServer())
        .get(`/api/v1/rooms/${roomCode}`)
        .expect(200);

      const serialized = JSON.stringify(res.body);
      expect(serialized).not.toMatch(/prizeId/i);
      expect(res.body.data.prizes).toHaveLength(2);
      // Catalogue entries only: no envelope numbers.
      expect(res.body.data.prizes[0].envelopeNumber).toBeUndefined();
    });
  });

  describe('join / reveal', () => {
    it('claims an envelope and never returns the prize', async () => {
      const { roomCode } = await createRoom();
      const res = await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Bé Mập' })
        .expect(201);

      expect(res.body.data.envelopeNumber).toBeGreaterThanOrEqual(1);
      expect(res.body.data.participantToken).toEqual(expect.any(String));
      expect(JSON.stringify(res.body)).not.toMatch(/prize/i);
    });

    it('returns the caller own prize on /me so it can be rendered under the foil', async () => {
      const { roomCode } = await createRoom();
      const join = await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Xem trước' })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/rooms/${roomCode}/me`)
        .set('x-participant-token', join.body.data.participantToken)
        .expect(200);

      expect(res.body.data.prize).not.toBeNull();
      expect(res.body.data.prize.name).toEqual(expect.any(String));
      expect(res.body.data.prize.type).toEqual(expect.any(String));
    });

    it('rejects a second claim from the same device', async () => {
      const { roomCode } = await createRoom();
      const deviceId = 'dev-test-abcdef123456';

      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Người Một', deviceId, deviceLabel: 'Windows · Chrome' })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Người Hai', deviceId, deviceLabel: 'Windows · Chrome' })
        .expect(409);
    });

    it('rejects a second claim with the same nickname', async () => {
      const { roomCode } = await createRoom();

      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Trùng Tên' })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'trùng tên' })
        .expect(409);
    });

    it('allows a different device to join with a different nickname', async () => {
      const { roomCode } = await createRoom();

      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'A', deviceId: 'dev-aaaa-111111' })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'B', deviceId: 'dev-bbbb-222222' })
        .expect(201);
    });

    it('exposes the device label on the host dashboard', async () => {
      const { roomCode, hostToken } = await createRoom();
      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Có Thiết Bị', deviceId: 'dev-cccc-333333', deviceLabel: 'iOS · Safari' })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/rooms/${roomCode}/dashboard`)
        .set('x-host-token', hostToken)
        .expect(200);

      expect(res.body.data.participants).toHaveLength(1);
      expect(res.body.data.participants[0].deviceLabel).toBe('iOS · Safari');
      expect(res.body.data.participants[0].joinedAt).toEqual(expect.any(String));
    });

    it('reveals the assigned prize and is idempotent', async () => {
      const { roomCode } = await createRoom();
      const join = await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Mập' })
        .expect(201);

      const token = join.body.data.participantToken;
      const headers = { 'x-participant-token': token };

      const first = await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/reveal`)
        .set(headers)
        .expect(201);
      const second = await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/reveal`)
        .set(headers)
        .expect(201);

      expect(first.body.data.prize).toEqual(second.body.data.prize);
      expect(first.body.data.envelopeNumber).toBe(second.body.data.envelopeNumber);
      expect(first.body.data.prize.name).toEqual(expect.any(String));
    });

    it('rejects reveal without a valid participant token', async () => {
      const { roomCode } = await createRoom();
      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/reveal`)
        .expect(401);
      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/reveal`)
        .set('x-participant-token', 'not-a-real-token')
        .expect(401);
    });

    it('returns the participant own claim via /me', async () => {
      const { roomCode } = await createRoom();
      const join = await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Cu Tí' })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/rooms/${roomCode}/me`)
        .set('x-participant-token', join.body.data.participantToken)
        .expect(200);

      expect(res.body.data.nickname).toBe('Cu Tí');
      expect(res.body.data.envelopeNumber).toBe(join.body.data.envelopeNumber);
      // The only prize exposed here is the caller's own envelope prize.
      expect(res.body.data.prize).not.toBeNull();
      expect(res.body.data.prize.name).toEqual(expect.any(String));
      expect(res.body.data.prizes).toBeUndefined();
      expect(res.body.data.envelopes).toBeUndefined();
    });
  });

  describe('concurrency', () => {
    it('allows exactly 10 of 20 concurrent claims to succeed', async () => {
      const { roomCode } = await createRoom();

      const attempts = Array.from({ length: 20 }, (_, i) =>
        request(app.getHttpServer())
          .post(`/api/v1/rooms/${roomCode}/join`)
          .send({ nickname: `Player ${i}` }),
      );

      const results = await Promise.all(attempts);
      const succeeded = results.filter((r) => r.status === 201);
      const failed = results.filter((r) => r.status === 409);
      expect(succeeded).toHaveLength(10);
      expect(failed).toHaveLength(10);

      const numbers = succeeded.map((r) => r.body.data.envelopeNumber);
      expect(new Set(numbers).size).toBe(10);

      const connection = app.get(getConnectionToken());
      const room = await connection.db.collection('rooms').findOne({ roomCode });
      const claimed = await connection.db
        .collection('envelopes')
        .countDocuments({ roomId: room!._id, status: 'CLAIMED' });
      expect(claimed).toBe(10);

      const participants = await connection.db
        .collection('participants')
        .countDocuments({ roomId: room!._id });
      expect(participants).toBe(10);
    });
  });

  describe('host authorization', () => {
    it('requires the host token for the dashboard', async () => {
      const { roomCode, hostToken } = await createRoom();
      await request(app.getHttpServer()).get(`/api/v1/rooms/${roomCode}/dashboard`).expect(401);
      await request(app.getHttpServer())
        .get(`/api/v1/rooms/${roomCode}/dashboard`)
        .set('x-host-token', 'wrong')
        .expect(403);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/rooms/${roomCode}/dashboard`)
        .set('x-host-token', hostToken)
        .expect(200);
      expect(res.body.data.room.totalEnvelopes).toBe(10);
    });

    it('closes the room so no new claims are accepted', async () => {
      const { roomCode, hostToken } = await createRoom();
      await request(app.getHttpServer())
        .patch(`/api/v1/rooms/${roomCode}/status`)
        .set('x-host-token', hostToken)
        .send({ status: 'CLOSED' })
        .expect(200);

      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Late' })
        .expect(409);
    });

    it('deletes the room and all related data', async () => {
      const { roomCode, hostToken } = await createRoom();
      await request(app.getHttpServer())
        .post(`/api/v1/rooms/${roomCode}/join`)
        .send({ nickname: 'Xoá' })
        .expect(201);

      const connection = app.get(getConnectionToken());
      const room = await connection.db.collection('rooms').findOne({ roomCode });
      const roomId = room!._id;

      await request(app.getHttpServer())
        .delete(`/api/v1/rooms/${roomCode}`)
        .set('x-host-token', hostToken)
        .expect(200);

      await request(app.getHttpServer()).get(`/api/v1/rooms/${roomCode}`).expect(404);

      expect(await connection.db.collection('rooms').countDocuments({ _id: roomId })).toBe(0);
      expect(await connection.db.collection('envelopes').countDocuments({ roomId })).toBe(0);
      expect(await connection.db.collection('participants').countDocuments({ roomId })).toBe(0);
      expect(await connection.db.collection('prizes').countDocuments({ roomId })).toBe(0);
    });
  });
});
