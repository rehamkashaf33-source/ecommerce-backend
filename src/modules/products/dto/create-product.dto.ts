import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProductVariantDto } from './product-variant.dto';

export class CreateProductDto {
  @IsNotEmpty({ message: 'Product name is required' })
  @IsString({ message: 'Product name must be a string' })
  name!: string;

  @IsNotEmpty({ message: 'Product description is required' })
  @IsString({ message: 'Product description must be a string' })
  description!: string;

  @IsOptional()
  @IsString({ message: 'Short description must be a string' })
  shortDescription?: string;

  @IsNotEmpty({ message: 'Price is required' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Price must be a number' })
  @Min(0, { message: 'Price must be greater than or equal to 0' })
  price!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Compare at price must be a number' })
  @Min(0, { message: 'Compare at price must be greater than or equal to 0' })
  compareAtPrice?: number;

  @IsNotEmpty({ message: 'SKU is required' })
  @IsString({ message: 'SKU must be a string' })
  sku!: string;

  @IsNotEmpty({ message: 'Stock is required' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Stock must be a number' })
  @Min(0, { message: 'Stock must be greater than or equal to 0' })
  stock!: number;

  @IsNotEmpty({ message: 'Category is required' })
  @IsMongoId({ message: 'Invalid category ID' })
  category!: string;

  @IsOptional()
  @IsArray({ message: 'Tags must be an array' })
  @IsString({ each: true, message: 'Each tag must be a string' })
  tags?: string[];

  @IsOptional()
  @IsBoolean({ message: 'IsFeatured must be a boolean' })
  isFeatured?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Discount percentage must be a number' })
  @Min(0, { message: 'Discount percentage must be at least 0' })
  @Max(100, { message: 'Discount percentage cannot exceed 100' })
  discountPercentage?: number;

  @IsOptional()
  @IsArray({ message: 'Variants must be an array' })
  @ValidateNested({ each: true })
  @Type(() => ProductVariantDto)
  variants?: ProductVariantDto[];
}