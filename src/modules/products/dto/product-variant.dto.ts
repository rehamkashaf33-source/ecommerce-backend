import { IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';

export class ProductVariantDto {
  @IsNotEmpty({ message: 'Variant name is required' })
  @IsString({ message: 'Variant name must be a string' })
  name!: string;

  @IsNotEmpty({ message: 'Variant value is required' })
  @IsString({ message: 'Variant value must be a string' })
  value!: string;

  @IsNumber({}, { message: 'Extra price must be a number' })
  @Min(0, { message: 'Extra price must be greater than or equal to 0' })
  extraPrice!: number;

  @IsNumber({}, { message: 'Stock must be a number' })
  @Min(0, { message: 'Stock must be greater than or equal to 0' })
  stock!: number;

  @IsNotEmpty({ message: 'Variant SKU is required' })
  @IsString({ message: 'Variant SKU must be a string' })
  sku!: string;
}