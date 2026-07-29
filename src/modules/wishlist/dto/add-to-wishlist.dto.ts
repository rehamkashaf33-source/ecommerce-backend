import { IsMongoId, IsNotEmpty } from 'class-validator';

export class AddToWishlistDto {
  @IsNotEmpty({ message: 'Product ID is required' })
  @IsMongoId({ message: 'Invalid product ID' })
  productId!: string;
}