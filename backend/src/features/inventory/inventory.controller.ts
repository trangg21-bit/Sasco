import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { balanceListQuery, movementListQuery } from "./dto/inventory.dto";
import { skuOptionsQuery } from "../skus/dto/sku.dto";
import { InventoryService } from "./inventory.service";

@Controller("inventory")
@UseGuards(OriginGuard, SessionGuard)
export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  @Get("warehouses") @RequirePermission(Permission.InventoryRead)
  warehouses(@Req() req: AuthRequest) { return this.service.myWarehouses(req.user); }

  @Get("skus") @RequirePermission(Permission.InventoryRead)
  skus(@Query() query: unknown) { return this.service.skuOptions(skuOptionsQuery.parse(query).q); }

  @Get("balances") @RequirePermission(Permission.InventoryRead)
  balances(@Req() req: AuthRequest, @Query() query: unknown) { return this.service.balances(req.user, balanceListQuery.parse(query)); }

  @Get("movements") @RequirePermission(Permission.InventoryRead)
  movements(@Req() req: AuthRequest, @Query() query: unknown) { return this.service.movements(req.user, movementListQuery.parse(query)); }
}
