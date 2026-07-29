import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminDashboardService } from './admin-dashboard.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';

@ApiTags('Admin Dashboard')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private readonly dashboardService: AdminDashboardService) {}

  @Get('overview')
  getOverview() {
    return this.dashboardService.getOverview();
  }

  @Get('revenue')
  getRevenue(@Query('days') days?: string) {
    return this.dashboardService.getRevenueByPeriod(days ? parseInt(days, 10) : 30);
  }

  @Get('top-selling-products')
  getTopSellingProducts(@Query('limit') limit?: string) {
    return this.dashboardService.getTopSellingProducts(limit ? parseInt(limit, 10) : 10);
  }

  @Get('orders-by-status')
  getOrdersByStatus() {
    return this.dashboardService.getOrdersByStatus();
  }
}
