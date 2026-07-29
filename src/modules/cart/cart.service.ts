import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Cart, CartDocument } from './schemas/cart.schema';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { ProductsService } from '../products/products.service';
import { CouponsService } from '../coupons/coupons.service';

@Injectable()
export class CartService {
  constructor(
    @InjectModel(Cart.name) private cartModel: Model<CartDocument>,
    private productsService: ProductsService,
    private couponsService: CouponsService,
  ) {}

  private async getOrCreateCart(userId: string): Promise<CartDocument> {
    let cart = await this.cartModel.findOne({ user: userId });
    if (!cart) {
      cart = new this.cartModel({ user: userId, items: [] });
      await cart.save();
    }
    return cart;
  }

  private getVariantPrice(product: any, variantId?: string): number {
    if (!variantId) return product.price;
    const variant = product.variants.find((v: any) => v._id.toString() === variantId);
    if (!variant) throw new NotFoundException('Product variant not found');
    return product.price + variant.extraPrice;
  }

  private getAvailableStock(product: any, variantId?: string): number {
    if (!variantId) return product.stock;
    const variant = product.variants.find((v: any) => v._id.toString() === variantId);
    return variant ? variant.stock : 0;
  }

  async getCart(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    return this.buildCartResponse(cart);
  }

  private async buildCartResponse(cart: CartDocument) {
    const productIds = cart.items.map((i) => i.product.toString());
    const products = await this.productsService.findByIds(productIds);
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    let subtotal = 0;
    const items = cart.items.map((item) => {
      const product = productMap.get(item.product.toString());
      const variant = product?.variants.find((v: any) => v._id.toString() === item.variantId);
      const currentPrice = product ? this.getVariantPrice(product, item.variantId) : item.priceAtAdd;
      const lineTotal = currentPrice * item.quantity;
      subtotal += lineTotal;

      return {
        _id: item._id,
        product: product
          ? {
              _id: product._id,
              name: product.name,
              slug: product.slug,
              images: product.images,
              stock: this.getAvailableStock(product, item.variantId),
            }
          : null,
        variantId: item.variantId || null,
        variantLabel: variant ? `${variant.name}: ${variant.value}` : null,
        quantity: item.quantity,
        unitPrice: currentPrice,
        lineTotal,
      };
    });

    let discountAmount = 0;
    let couponInfo: any = null;
    if (cart.appliedCoupon) {
      try {
        const coupon = await this.couponsService.findByCode(cart.appliedCoupon);
        couponInfo = { code: coupon.code, type: coupon.type, value: coupon.value };
        const result = await this.couponsService.validateAndCalculateDiscount(
          cart.appliedCoupon,
          cart.user.toString(),
          subtotal,
        );
        discountAmount = result.discountAmount;
      } catch {
        // إذا كان الكوبون غير صالح يتم تجاهله في حساب الخصم
      }
    }

    return {
      _id: cart._id,
      items,
      subtotal,
      discountAmount,
      total: Math.max(0, subtotal - discountAmount),
      appliedCoupon: couponInfo,
    };
  }

  async addItem(userId: string, dto: AddToCartDto) {
    const product = await this.productsService.findById(dto.productId);
    if (!product.isActive) throw new BadRequestException('This product is currently unavailable');

    const availableStock = this.getAvailableStock(product, dto.variantId);
    if (availableStock < dto.quantity) {
      throw new BadRequestException('Requested quantity is not available in stock');
    }

    const cart = await this.getOrCreateCart(userId);
    const existingItem = cart.items.find(
      (i) => i.product.toString() === dto.productId && (i.variantId || null) === (dto.variantId || null),
    );

    const price = this.getVariantPrice(product, dto.variantId);

    if (existingItem) {
      const newQuantity = existingItem.quantity + dto.quantity;
      if (availableStock < newQuantity) {
        throw new BadRequestException('Requested quantity is not available in stock');
      }
      existingItem.quantity = newQuantity;
      existingItem.priceAtAdd = price;
    } else {
      cart.items.push({
        product: new Types.ObjectId(dto.productId),
        variantId: dto.variantId,
        quantity: dto.quantity,
        priceAtAdd: price,
      } as any);
    }

    await cart.save();
    return this.buildCartResponse(cart);
  }

  async updateItemQuantity(userId: string, itemId: string, quantity: number) {
    const cart = await this.getOrCreateCart(userId);
    const item = (cart.items as any).id(itemId);
    if (!item) throw new NotFoundException('Item not found in cart');

    const product = await this.productsService.findById(item.product.toString());
    const availableStock = this.getAvailableStock(product, item.variantId);
    if (availableStock < quantity) {
      throw new BadRequestException('Requested quantity is not available in stock');
    }

    item.quantity = quantity;
    await cart.save();
    return this.buildCartResponse(cart);
  }

  async removeItem(userId: string, itemId: string) {
    const cart = await this.getOrCreateCart(userId);
    (cart.items as any).id(itemId)?.deleteOne();
    await cart.save();
    return this.buildCartResponse(cart);
  }

  async clearCart(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    cart.items = [];
    cart.appliedCoupon = null;
    await cart.save();
    return this.buildCartResponse(cart);
  }

  async applyCoupon(userId: string, code: string) {
    const cart = await this.getOrCreateCart(userId);
    if (!cart.items.length) throw new BadRequestException('Cart is empty');

    const response = await this.buildCartResponse(cart);

    await this.couponsService.validateAndCalculateDiscount(code, userId, response.subtotal);

    cart.appliedCoupon = code.toUpperCase().trim();
    await cart.save();
    return this.buildCartResponse(cart);
  }

  async removeCoupon(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    cart.appliedCoupon = null;
    await cart.save();
    return this.buildCartResponse(cart);
  }

  async getRawCart(userId: string): Promise<CartDocument> {
    return this.getOrCreateCart(userId);
  }
}