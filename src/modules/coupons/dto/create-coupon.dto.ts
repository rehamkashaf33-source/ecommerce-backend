import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { CouponType } from '../../../common/enums';

export class CreateCouponDto {
  @IsNotEmpty({ message: 'Coupon code is required' })
  @IsString({ message: 'Coupon code must be a string' })
  code!: string;

  @IsNotEmpty({ message: 'Coupon type is required' })
  @IsEnum(CouponType, { message: 'Coupon type must be either percentage or fixed' })
  type!: CouponType;

  @IsNotEmpty({ message: 'Value is required' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Value must be a number' })
  @Min(0, { message: 'Value must be greater than or equal to 0' })
  value!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Max discount amount must be a number' })
  @Min(0, { message: 'Max discount amount must be greater than or equal to 0' })
  maxDiscountAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Min order amount must be a number' })
  @Min(0, { message: 'Min order amount must be greater than or equal to 0' })
  minOrderAmount?: number;

  @IsNotEmpty({ message: 'Expiration date is required' })
  @IsDateString({}, { message: 'Expiration date must be a valid ISO date string' })
  expiresAt!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Usage limit must be an integer' })
  @Min(1, { message: 'Usage limit must be at least 1' })
  usageLimit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Per-user limit must be an integer' })
  @Min(1, { message: 'Per-user limit must be at least 1' })
  perUserLimit?: number;
}