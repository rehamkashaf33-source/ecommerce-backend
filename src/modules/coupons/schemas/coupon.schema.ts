import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { CouponType } from '../../../common/enums';

export type CouponDocument = Coupon & Document;

@Schema({ timestamps: true })
export class Coupon {
  _id!: Types.ObjectId;

  @Prop({ required: true, unique: true, uppercase: true, trim: true })
  code!: string;

  @Prop({ type: String, enum: CouponType, required: true })
  type!: CouponType;

  @Prop({ required: true, min: 0 })
  value!: number;

  @Prop({ min: 0 })
  maxDiscountAmount?: number;

  @Prop({ min: 0, default: 0 })
  minOrderAmount!: number;

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop({ type: Number, default: null })
  usageLimit?: number | null;

  @Prop({ default: 0 })
  usedCount!: number;

  @Prop({ default: 1 })
  perUserLimit!: number;

  @Prop({ default: true })
  isActive!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}

export const CouponSchema = SchemaFactory.createForClass(Coupon);