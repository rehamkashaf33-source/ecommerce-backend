import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Notification, NotificationDocument } from './schemas/notification.schema';
import { NotificationType } from '../../common/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { paginate } from '../../common/utils/paginate';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name) private notificationModel: Model<NotificationDocument>,
  ) {}

  async create(
    userId: string,
    type: NotificationType,
    title: string,
    message: string,
    metadata: Record<string, any> = {},
  ): Promise<NotificationDocument> {
    return this.notificationModel.create({ user: userId, type, title, message, metadata });
  }

  async createForManyUsers(
    userIds: string[],
    type: NotificationType,
    title: string,
    message: string,
    metadata: Record<string, any> = {},
  ): Promise<void> {
    await this.notificationModel.insertMany(
      userIds.map((user) => ({ user, type, title, message, metadata })),
    );
  }

  async findForUser(userId: string, pagination: PaginationDto) {
    return paginate(this.notificationModel, { user: new Types.ObjectId(userId) }, pagination);
  }

  async countUnread(userId: string): Promise<number> {
    return this.notificationModel.countDocuments({ user: userId, isRead: false }).exec();
  }

  async markAsRead(userId: string, id: string): Promise<NotificationDocument> {
    const notification = await this.notificationModel.findOneAndUpdate(
      { _id: id, user: userId },
      { isRead: true },
      { new: true },
    );
    if (!notification) throw new NotFoundException('Notification not found');
    return notification;
  }

  async markAllAsRead(userId: string): Promise<void> {
    await this.notificationModel.updateMany({ user: userId, isRead: false }, { isRead: true });
  }

  async remove(userId: string, id: string): Promise<void> {
    const notification = await this.notificationModel.findOneAndDelete({ _id: id, user: userId });
    if (!notification) throw new NotFoundException('Notification not found');
  }
}