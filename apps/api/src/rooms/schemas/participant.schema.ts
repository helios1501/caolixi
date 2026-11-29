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
