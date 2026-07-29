import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Order, OrderDocument } from './schemas/order.schema';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { QueryOrderDto } from './dto/query-order.dto';
import { CartService } from '../cart/cart.service';
import { ProductsService } from '../products/products.service';
import { CouponsService } from '../coupons/coupons.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrderStatus, PaymentStatus, NotificationType } from '../../common/enums';
import { paginate } from '../../common/utils/paginate';

const SHIPPING_FEE = 50;

const CANCELLABLE_STATUSES = [OrderStatus.PENDING, OrderStatus.CONFIRMED];

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
  [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [OrderStatus.REFUNDED],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.REFUNDED]: [],
};

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
    private cartService: CartService,
    private productsService: ProductsService,
    private couponsService: CouponsService,
    private notificationsService: NotificationsService,
  ) {}

  private async generateOrderNumber(): Promise<string> {
    const date = new Date();
    const prefix = `ORD-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
    const count = await this.orderModel.countDocuments({
      orderNumber: { $regex: `^${prefix}` },
    });
    return `${prefix}-${String(count + 1).padStart(4, '0')}`;
  }

  async createFromCart(userId: string, dto: CreateOrderDto): Promise<OrderDocument> {
    const cart = await this.cartService.getRawCart(userId);
    if (!cart.items.length) throw new BadRequestException('Cart is empty, cannot create an order');

    const orderItems: any[] = [];
    let subtotal = 0;

    for (const item of cart.items) {
      const product = await this.productsService.findById(item.product.toString());
      if (!product.isActive) {
        throw new BadRequestException(`Product ${product.name} is no longer available`);
      }

      const variant = item.variantId
        ? product.variants.find((v: any) => v._id.toString() === item.variantId)
        : null;

      if (item.variantId && !variant) {
        throw new BadRequestException(`A variant of product ${product.name} is no longer available`);
      }

      const availableStock = variant ? variant.stock : product.stock;
      if (availableStock < item.quantity) {
        throw new BadRequestException(`Insufficient stock available for ${product.name}`);
      }

      const unitPrice = product.price + (variant ? variant.extraPrice : 0);
      const lineTotal = unitPrice * item.quantity;
      subtotal += lineTotal;

      orderItems.push({
        product: product._id,
        productName: product.name,
        productImage: product.images?.[0]?.url,
        variantId: item.variantId,
        variantLabel: variant ? `${variant.name}: ${variant.value}` : undefined,
        quantity: item.quantity,
        unitPrice,
        lineTotal,
      });
    }

    let discountAmount = 0;
    let couponDoc: any = null;
    if (cart.appliedCoupon) {
      const result = await this.couponsService.validateAndCalculateDiscount(
        cart.appliedCoupon,
        userId,
        subtotal,
      );
      discountAmount = result.discountAmount;
      couponDoc = result.coupon;
    }

    const total = Math.max(0, subtotal - discountAmount) + SHIPPING_FEE;

    for (const item of cart.items) {
      await this.productsService.decreaseStock(
        item.product.toString(),
        item.quantity,
        item.variantId,
      );
    }

    const orderNumber = await this.generateOrderNumber();

    const order = new this.orderModel({
      orderNumber,
      user: new Types.ObjectId(userId),
      items: orderItems,
      shippingAddress: dto.shippingAddress,
      subtotal,
      discountAmount,
      shippingFee: SHIPPING_FEE,
      total,
      couponCode: cart.appliedCoupon || undefined,
      notes: dto.notes,
      statusHistory: [{ status: OrderStatus.PENDING, note: 'Order created', at: new Date() }],
    });

    await order.save();

    if (couponDoc) {
      await this.couponsService.recordUsage(couponDoc._id.toString(), userId, order._id.toString());
    }

    await this.cartService.clearCart(userId);

    await this.notificationsService.create(
      userId,
      NotificationType.ORDER_PLACED,
      'Order Received',
      `Your order #${orderNumber} has been created successfully and will be processed soon. Cash on delivery.`,
      { orderId: order._id.toString(), orderNumber },
    );

    return order;
  }

  async findForUser(userId: string, query: QueryOrderDto) {
    const filter: any = { user: new Types.ObjectId(userId) };
    if (query.status) filter.status = query.status;
    return paginate(this.orderModel, filter, query);
  }

  async findAllForAdmin(query: QueryOrderDto) {
    const filter: any = {};
    if (query.status) filter.status = query.status;
    return paginate(this.orderModel, filter, query, { path: 'user', select: 'firstName lastName email phone' });
  }

  async findById(id: string): Promise<OrderDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Order not found');
    const order = await this.orderModel.findById(id).populate('user', 'firstName lastName email phone').exec();
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async findForUserById(userId: string, id: string): Promise<OrderDocument> {
    const order = await this.findById(id);
    if (order.user._id.toString() !== userId) {
      throw new ForbiddenException('You do not have permission to access this order');
    }
    return order;
  }

  async findByOrderNumber(orderNumber: string): Promise<OrderDocument> {
    const order = await this.orderModel.findOne({ orderNumber }).exec();
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  private async restoreStockForOrder(order: OrderDocument): Promise<void> {
    for (const item of order.items) {
      await this.productsService.restoreStock(item.product.toString(), item.quantity, item.variantId);
    }
  }

  async updateStatus(id: string, dto: UpdateOrderStatusDto): Promise<OrderDocument> {
    const order = await this.findById(id);

    const allowedNext = VALID_TRANSITIONS[order.status];
    if (!allowedNext.includes(dto.status)) {
      throw new BadRequestException(
        `Cannot change order status from ${order.status} to ${dto.status}`,
      );
    }

    if (dto.status === OrderStatus.CANCELLED) {
      await this.restoreStockForOrder(order);
    }

    if (dto.status === OrderStatus.DELIVERED) {
      order.paymentStatus = PaymentStatus.PAID;
      order.deliveredAt = new Date();
    }

    if (dto.status === OrderStatus.REFUNDED) {
      order.paymentStatus = PaymentStatus.REFUNDED;
      await this.restoreStockForOrder(order);
    }

    order.status = dto.status;
    order.statusHistory.push({ status: dto.status, note: dto.note, at: new Date() });
    await order.save();

    await this.notificationsService.create(
      order.user._id.toString(),
      NotificationType.ORDER_STATUS_CHANGED,
      'Order Status Updated',
      `Your order #${order.orderNumber} status has been updated to: ${this.getStatusLabel(dto.status)}`,
      { orderId: order._id.toString(), status: dto.status },
    );

    return order;
  }

  private getStatusLabel(status: OrderStatus): string {
    const labels: Record<OrderStatus, string> = {
      [OrderStatus.PENDING]: 'Pending',
      [OrderStatus.CONFIRMED]: 'Confirmed',
      [OrderStatus.PROCESSING]: 'Processing',
      [OrderStatus.SHIPPED]: 'Shipped',
      [OrderStatus.DELIVERED]: 'Delivered',
      [OrderStatus.CANCELLED]: 'Cancelled',
      [OrderStatus.REFUNDED]: 'Refunded',
    };
    return labels[status];
  }

  async cancelOrder(userId: string, id: string, reason: string): Promise<OrderDocument> {
    const order = await this.findForUserById(userId, id);

    if (!CANCELLABLE_STATUSES.includes(order.status)) {
      throw new BadRequestException('Cannot cancel the order at this stage. Please contact customer support.');
    }

    await this.restoreStockForOrder(order);

    order.status = OrderStatus.CANCELLED;
    order.cancelReason = reason;
    order.statusHistory.push({ status: OrderStatus.CANCELLED, note: reason, at: new Date() });
    await order.save();

    return order;
  }

  async getStats() {
    const [totalOrders, pendingOrders, deliveredOrders, cancelledOrders, revenueAgg] = await Promise.all([
      this.orderModel.countDocuments(),
      this.orderModel.countDocuments({ status: OrderStatus.PENDING }),
      this.orderModel.countDocuments({ status: OrderStatus.DELIVERED }),
      this.orderModel.countDocuments({ status: OrderStatus.CANCELLED }),
      this.orderModel.aggregate([
        { $match: { paymentStatus: PaymentStatus.PAID } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
    ]);

    return {
      totalOrders,
      pendingOrders,
      deliveredOrders,
      cancelledOrders,
      totalRevenue: revenueAgg[0]?.total || 0,
    };
  }
}