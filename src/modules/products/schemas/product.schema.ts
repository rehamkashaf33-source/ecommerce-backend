import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ProductDocument = Product & Document;

@Schema({ _id: false })
export class ProductImage {
  @Prop({ required: true })
  url!: string;

  @Prop({ required: true })
  key!: string;
}
export const ProductImageSchema = SchemaFactory.createForClass(ProductImage);

@Schema({ _id: true })
export class ProductVariant {
  _id!: Types.ObjectId;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true })
  value!: string;

  @Prop({ required: true, min: 0 })
  extraPrice!: number;

  @Prop({ required: true, min: 0, default: 0 })
  stock!: number;

  @Prop({ required: true })
  sku!: string;
}
export const ProductVariantSchema = SchemaFactory.createForClass(ProductVariant);

@Schema({ timestamps: true })
export class Product {
  _id!: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  slug!: string;

  @Prop({ required: true })
  description!: string;

  @Prop()
  shortDescription?: string;

  @Prop({ required: true, min: 0 })
  price!: number;

  @Prop({ min: 0 })
  compareAtPrice?: number;

  @Prop({ required: true, unique: true, trim: true })
  sku!: string;

  @Prop({ required: true, min: 0, default: 0 })
  stock!: number;

  @Prop({ type: Types.ObjectId, ref: 'Category', required: true })
  category!: Types.ObjectId;

  @Prop({ type: [ProductImageSchema], default: [] })
  images!: ProductImage[];

  @Prop({ type: [ProductVariantSchema], default: [] })
  variants!: ProductVariant[];

  @Prop({ type: [String], default: [] })
  tags!: string[];

  @Prop({ default: 0, min: 0, max: 5 })
  averageRating!: number;

  @Prop({ default: 0, min: 0 })
  reviewsCount!: number;

  @Prop({ default: 0, min: 0 })
  soldCount!: number;

  @Prop({ default: true })
  isActive!: boolean;

  @Prop({ default: false })
  isFeatured!: boolean;

  @Prop({ min: 0, max: 100 })
  discountPercentage?: number;

  createdAt!: Date;
  updatedAt!: Date;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
ProductSchema.index({ name: 'text', description: 'text', tags: 'text' });
ProductSchema.index({ category: 1 });
ProductSchema.index({ price: 1 });