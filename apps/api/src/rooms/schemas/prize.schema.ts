import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export enum PrizeType {
  CASH = 'CASH',
  MESSAGE = 'MESSAGE',
}

@Schema({ timestamps: true, collection: 'prizes' })
export class Prize {
  @Prop({ required: true, index: true, type: SchemaTypes.ObjectId })
  roomId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ default: '', trim: true, maxlength: 500 })
  description!: string;

  @Prop({ required: true, enum: PrizeType })
  type!: PrizeType;

  /** Integer VND. 0 for MESSAGE prizes. */
  @Prop({ required: true, min: 0, default: 0 })
  value!: number;

  @Prop({ required: true, min: 1 })
  quantity!: number;

  _id!: Types.ObjectId;
  createdAt!: Date;
  updatedAt!: Date;
}

export type PrizeDocument = HydratedDocument<Prize>;
export const PrizeSchema = SchemaFactory.createForClass(Prize);

