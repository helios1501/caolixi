import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export enum EnvelopeStatus {
  AVAILABLE = 'AVAILABLE',
  CLAIMED = 'CLAIMED',
}

@Schema({ timestamps: true, collection: 'envelopes' })
export class Envelope {
  @Prop({ required: true, index: true, type: SchemaTypes.ObjectId })
  roomId!: Types.ObjectId;

  @Prop({ required: true, min: 1 })
  envelopeNumber!: number;

  /** Private prize assignment. Never exposed publicly before reveal. */
  @Prop({ required: true, index: true, type: SchemaTypes.ObjectId })
  prizeId!: Types.ObjectId;

  @Prop({ required: true, enum: EnvelopeStatus, default: EnvelopeStatus.AVAILABLE })
  status!: EnvelopeStatus;

  @Prop({ default: null, type: SchemaTypes.ObjectId })
  participantId!: Types.ObjectId | null;

  @Prop({ default: null, type: Date })
  claimedAt!: Date | null;

  _id!: Types.ObjectId;
  createdAt!: Date;
  updatedAt!: Date;
}

export type EnvelopeDocument = HydratedDocument<Envelope>;
export const EnvelopeSchema = SchemaFactory.createForClass(Envelope);

EnvelopeSchema.index({ roomId: 1, envelopeNumber: 1 }, { unique: true });
EnvelopeSchema.index({ roomId: 1, status: 1 });
