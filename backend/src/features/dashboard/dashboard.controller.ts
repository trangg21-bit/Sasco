import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { DashboardService } from "./dashboard.service";
import { overviewQuery } from "./dto/dashboard.dto";

@Controller("dashboard")
@UseGuards(OriginGuard, SessionGuard)
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get("overview") @RequirePermission(Permission.InventoryRead)
  overview(@Req() req: AuthRequest, @Query() query: unknown) { return this.service.overview(req.user, overviewQuery.parse(query)); }

  @Get("notifications") @RequirePermission(Permission.InventoryRead)
  notifications(@Req() req: AuthRequest) { return this.service.notifications(req.user); }
}
