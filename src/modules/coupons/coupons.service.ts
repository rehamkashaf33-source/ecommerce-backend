import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Coupon, CouponDocument } from './schemas/coupon.schema';
import { CouponUsage, CouponUsageDocument } from './schemas/coupon-usage.schema';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { CouponType } from '../../common/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { paginate } from '../../common/utils/paginate';

@Injectable()
export class CouponsService {
  constructor(
    @InjectModel(Coupon.name) private couponModel: Model<CouponDocument>,
    @InjectModel(CouponUsage.name) private couponUsageModel: Model<CouponUsageDocument>,
  ) {}

  async create(dto: CreateCouponDto): Promise<CouponDocument> {
    const code = dto.code.toUpperCase().trim();
    const existing = await this.couponModel.findOne({ code });
    if (existing) throw new BadRequestException('A coupon with the same code already exists');

    if (dto.type === CouponType.PERCENTAGE && dto.value > 100) {
      throw new BadRequestException('Percentage discount value cannot exceed 100');
    }

    const coupon = new this.couponModel({ ...dto, code });
    return coupon.save();
  }

  async findAll(pagination: PaginationDto) {
    return paginate(this.couponModel, {}, pagination);
  }

  async findById(id: string): Promise<CouponDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Coupon not found');
    const coupon = await this.couponModel.findById(id).exec();
    if (!coupon) throw new NotFoundException('Coupon not found');
    return coupon;
  }

  async findByCode(code: string): Promise<CouponDocument> {
    const coupon = await this.couponModel.findOne({ code: code.toUpperCase().trim() }).exec();
    if (!coupon) throw new NotFoundException('Invalid coupon code');
    return coupon;
  }

  async update(id: string, dto: UpdateCouponDto): Promise<CouponDocument> {
    const coupon = await this.findById(id);
    if (dto.code) dto.code = dto.code.toUpperCase().trim();
    Object.assign(coupon, dto);
    return coupon.save();
  }

  async remove(id: string): Promise<void> {
    await this.findById(id);
    await this.couponModel.findByIdAndDelete(id).exec();
  }

  async validateAndCalculateDiscount(
    code: string,
    userId: string,
    orderAmount: number,
  ): Promise<{ coupon: CouponDocument; discountAmount: number }> {
    const coupon = await this.findByCode(code);

    if (!coupon.isActive) throw new BadRequestException('This coupon is not active');
    if (coupon.expiresAt < new Date()) throw new BadRequestException('This coupon has expired');
    if (coupon.usageLimit !== null && coupon.usageLimit !== undefined && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit has been reached');
    }
    if (orderAmount < coupon.minOrderAmount) {
      throw new BadRequestException(
        `Minimum order amount to use this coupon is ${coupon.minOrderAmount}`,
      );
    }

    const userUsageCount = await this.couponUsageModel.countDocuments({
      coupon: coupon._id,
      user: new Types.ObjectId(userId),
    });
    if (userUsageCount >= coupon.perUserLimit) {
      throw new BadRequestException('You have already used this coupon');
    }

    let discountAmount = 0;
    if (coupon.type === CouponType.PERCENTAGE) {
      discountAmount = (orderAmount * coupon.value) / 100;
      if (coupon.maxDiscountAmount) {
        discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
      }
    } else {
      discountAmount = coupon.value;
    }
    discountAmount = Math.min(discountAmount, orderAmount);

    return { coupon, discountAmount };
  }

  async recordUsage(couponId: string, userId: string, orderId: string): Promise<void> {
    await this.couponUsageModel.create({
      coupon: new Types.ObjectId(couponId),
      user: new Types.ObjectId(userId),
      order: new Types.ObjectId(orderId),
    });
    await this.couponModel.findByIdAndUpdate(couponId, { $inc: { usedCount: 1 } }).exec();
  }
}