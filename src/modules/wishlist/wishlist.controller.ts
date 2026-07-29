import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { WishlistService } from './wishlist.service';
import { AddToWishlistDto } from './dto/add-to-wishlist.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Wishlist')
@ApiBearerAuth()
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  getWishlist(@CurrentUser('userId') userId: string) {
    return this.wishlistService.getWishlist(userId);
  }

  @Post()
  addProduct(@CurrentUser('userId') userId: string, @Body() dto: AddToWishlistDto) {
    return this.wishlistService.addProduct(userId, dto.productId);
  }

  @Delete(':productId')
  removeProduct(@CurrentUser('userId') userId: string, @Param('productId') productId: string) {
    return this.wishlistService.removeProduct(userId, productId);
  }

  @Delete()
  clear(@CurrentUser('userId') userId: string) {
    return this.wishlistService.clear(userId);
  }
}
