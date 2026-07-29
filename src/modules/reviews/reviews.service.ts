import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Review, ReviewDocument } from './schemas/review.schema';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ProductsService } from '../products/products.service';
import { OrderStatus } from '../../common/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { paginate } from '../../common/utils/paginate';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name) private reviewModel: Model<ReviewDocument>,
    @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
    private productsService: ProductsService,
  ) {}

  private async recalculateProductRating(productId: string): Promise<void> {
    const agg = await this.reviewModel.aggregate([
      { $match: { product: new Types.ObjectId(productId) } },
      { $group: { _id: '$product', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);

    const avgRating = agg[0]?.avgRating || 0;
    const count = agg[0]?.count || 0;
    await this.productsService.updateRating(productId, Math.round(avgRating * 10) / 10, count);
  }

  async create(userId: string, dto: CreateReviewDto): Promise<ReviewDocument> {
    await this.productsService.findById(dto.productId);

    const existing = await this.reviewModel.findOne({ product: dto.productId, user: userId });
    if (existing) throw new BadRequestException('You have already reviewed this product');

    const deliveredOrder = await this.orderModel.findOne({
      user: userId,
      status: OrderStatus.DELIVERED,
      'items.product': new Types.ObjectId(dto.productId),
    });

    const review = new this.reviewModel({
      product: dto.productId,
      user: userId,
      rating: dto.rating,
      comment: dto.comment,
      order: deliveredOrder?._id,
      isVerifiedPurchase: !!deliveredOrder,
    });

    await review.save();
    await this.recalculateProductRating(dto.productId);
    return review;
  }

  async findByProduct(productId: string, pagination: PaginationDto) {
    return paginate(
      this.reviewModel,
      { product: new Types.ObjectId(productId) },
      pagination,
      { path: 'user', select: 'firstName lastName avatarUrl' },
    );
  }

  async findByUser(userId: string, pagination: PaginationDto) {
    return paginate(
      this.reviewModel,
      { user: new Types.ObjectId(userId) },
      pagination,
      { path: 'product', select: 'name slug images' },
    );
  }

  async update(userId: string, id: string, dto: UpdateReviewDto): Promise<ReviewDocument> {
    const review = await this.reviewModel.findById(id);
    if (!review) throw new NotFoundException('Review not found');
    if (review.user.toString() !== userId) {
      throw new ForbiddenException('You cannot modify another user review');
    }

    Object.assign(review, dto);
    await review.save();
    await this.recalculateProductRating(review.product.toString());
    return review;
  }

  async remove(userId: string, id: string, isAdmin = false): Promise<void> {
    const review = await this.reviewModel.findById(id);
    if (!review) throw new NotFoundException('Review not found');
    if (!isAdmin && review.user.toString() !== userId) {
      throw new ForbiddenException('You cannot delete another user review');
    }

    const productId = review.product.toString();
    await this.reviewModel.findByIdAndDelete(id);
    await this.recalculateProductRating(productId);
  }
}