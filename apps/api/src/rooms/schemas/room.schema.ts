import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export enum RoomStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  CLOSED = 'CLOSED',
  EXPIRED = 'EXPIRED',
}

@Schema({ _id: false })
export class RoomSettings {
  @Prop({ default: true })
  allowPublicResults!: boolean;

  @Prop({ default: true })
  allowParticipantList!: boolean;

  @Prop({ default: 0 })
  maxParticipants!: number;
}

export const RoomSettingsSchema = SchemaFactory.createForClass(RoomSettings);

@Schema({ timestamps: true, collection: 'rooms' })
export class Room {
  @Prop({ required: true, unique: true, index: true, uppercase: true, trim: true })
  roomCode!: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name!: string;

  @Prop({ default: '', trim: true, maxlength: 500 })
  description!: string;

  @Prop({ required: true, index: true })
  hostTokenHash!: string;

  @Prop({ required: true, enum: RoomStatus, default: RoomStatus.DRAFT, index: true })
  status!: RoomStatus;

  @Prop({ required: true, min: 1, max: 1000 })
  totalEnvelopes!: number;

  @Prop({ default: 0, min: 0 })
  claimedEnvelopes!: number;

  @Prop({ type: RoomSettingsSchema, default: () => ({}) })
  settings!: RoomSettings;

  @Prop({ default: null, type: Date })
  startsAt!: Date | null;

  @Prop({ default: null, index: true, type: Date })
  expiresAt!: Date | null;

  _id!: Types.ObjectId;
  createdAt!: Date;
  updatedAt!: Date;
}

export type RoomDocument = HydratedDocument<Room>;
export const RoomSchema = SchemaFactory.createForClass(Room);

RoomSchema.index({ status: 1, expiresAt: 1 });
