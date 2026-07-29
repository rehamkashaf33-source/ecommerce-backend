import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Wishlist, WishlistDocument } from './schemas/wishlist.schema';

@Injectable()
export class WishlistService {
  constructor(@InjectModel(Wishlist.name) private wishlistModel: Model<WishlistDocument>) {}

  private async getOrCreate(userId: string): Promise<WishlistDocument> {
    let wishlist = await this.wishlistModel.findOne({ user: userId });
    if (!wishlist) {
      wishlist = new this.wishlistModel({ user: userId, products: [] });
      await wishlist.save();
    }
    return wishlist;
  }

  async getWishlist(userId: string): Promise<WishlistDocument> {
    const wishlist = await this.getOrCreate(userId);
    await wishlist.populate('products', 'name slug price images averageRating stock isActive');
    return wishlist;
  }

  async addProduct(userId: string, productId: string): Promise<WishlistDocument> {
    const wishlist = await this.getOrCreate(userId);
    const exists = wishlist.products.some((p) => p.toString() === productId);
    if (!exists) {
      wishlist.products.push(new Types.ObjectId(productId));
      await wishlist.save();
    }
    return this.getWishlist(userId);
  }

  async removeProduct(userId: string, productId: string): Promise<WishlistDocument> {
    const wishlist = await this.getOrCreate(userId);
    wishlist.products = wishlist.products.filter((p) => p.toString() !== productId);
    await wishlist.save();
    return this.getWishlist(userId);
  }

  async clear(userId: string): Promise<WishlistDocument> {
    const wishlist = await this.getOrCreate(userId);
    wishlist.products = [];
    await wishlist.save();
    return wishlist;
  }
}
