import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { UsersService } from '../users/users.service';
import { ProductsService } from '../products/products.service';
import { OrdersService } from '../orders/orders.service';
import { OrderStatus, PaymentStatus } from '../../common/enums';

@Injectable()
export class AdminDashboardService {
  constructor(
    @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
    private usersService: UsersService,
    private productsService: ProductsService,
    private ordersService: OrdersService,
  ) {}

  async getOverview() {
    const [usersCount, productsCount, lowStockCount, orderStats] = await Promise.all([
      this.usersService.countAll(),
      this.productsService.countAll(),
      this.productsService.countLowStock(5),
      this.ordersService.getStats(),
    ]);

    return {
      usersCount,
      productsCount,
      lowStockProductsCount: lowStockCount,
      ...orderStats,
    };
  }

  async getRevenueByPeriod(days = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const result = await this.orderModel.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
          paymentStatus: PaymentStatus.PAID,
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenue: { $sum: '$total' },
          ordersCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return result.map((r) => ({ date: r._id, revenue: r.revenue, ordersCount: r.ordersCount }));
  }

  async getTopSellingProducts(limit = 10) {
    const result = await this.orderModel.aggregate([
      { $match: { status: { $ne: OrderStatus.CANCELLED } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          productName: { $first: '$items.productName' },
          totalSold: { $sum: '$items.quantity' },
          totalRevenue: { $sum: '$items.lineTotal' },
        },
      },
      { $sort: { totalSold: -1 } },
      { $limit: limit },
    ]);

    return result;
  }

  async getOrdersByStatus() {
    const result = await this.orderModel.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    return result.map((r) => ({ status: r._id, count: r.count }));
  }
}
