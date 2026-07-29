import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { OrderStatus } from '../../../common/enums';

export class UpdateOrderStatusDto {
  @IsNotEmpty({ message: 'Order status is required' })
  @IsEnum(OrderStatus, { message: 'Invalid order status' })
  status!: OrderStatus;

  @IsOptional()
  @IsString({ message: 'Note must be a string' })
  note?: string;
}