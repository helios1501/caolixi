import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export enum ParticipantStatus {
  CLAIMED = 'CLAIMED',
  REVEALED = 'REVEALED',
}

@Schema({ timestamps: true, collection: 'participants' })
export class Participant {
  @Prop({ required: true, index: true, type: SchemaTypes.ObjectId })
  roomId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 40 })
  nickname!: string;

  /**
   * Normalized (lowercased, trimmed) nickname. Unique per room so the same
   * person cannot join twice under a different casing.
   */
  @Prop({ required: true, index: true })
  nicknameKey!: string;

  /**
   * Hash of the client device fingerprint. Unique per room so one device
   * cannot claim a second envelope in the same room.
   * Null when the client did not provide a fingerprint.
   */
  @Prop({ default: null, type: String, index: true })
  deviceHash!: string | null;

  /** Short, non-reversible label of the device, for the host dashboard. */
  @Prop({ default: null, type: String })
  deviceLabel!: string | null;

  @Prop({ required: true, index: true })
  participantTokenHash!: string;

  @Prop({ required: true, unique: true, index: true, type: SchemaTypes.ObjectId })
  envelopeId!: Types.ObjectId;

  @Prop({ required: true, enum: ParticipantStatus, default: ParticipantStatus.CLAIMED })
  status!: ParticipantStatus;

  @Prop({ default: null, type: Date })
  revealedAt!: Date | null;

  _id!: Types.ObjectId;
  createdAt!: Date;
  updatedAt!: Date;
}

export type ParticipantDocument = HydratedDocument<Participant>;
export const ParticipantSchema = SchemaFactory.createForClass(Participant);

ParticipantSchema.index({ roomId: 1, participantTokenHash: 1 }, { unique: true });
ParticipantSchema.index({ roomId: 1, createdAt: 1 });
// One envelope per nickname per room.
ParticipantSchema.index({ roomId: 1, nicknameKey: 1 }, { unique: true });
// One envelope per device per room. Partial so many null values are allowed.
ParticipantSchema.index(
  { roomId: 1, deviceHash: 1 },
  {
    unique: true,
    partialFilterExpression: { deviceHash: { $type: 'string' } },
  },
);
