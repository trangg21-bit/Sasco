import { Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Permission, PosRoute } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { createOrderSchema, posOrderListQuery, posPaymentListQuery, scanEpcsSchema, simulatePaymentSchema, startPaymentSchema } from "./dto/pos.dto";
import { PosService } from "./pos.service";

@Controller("pos")
@UseGuards(OriginGuard, SessionGuard)
export class PosController {
  constructor(private readonly service: PosService) {}

  @Get("orders") @RequirePermission(Permission.PosSell)
  listOrders(@Req() req: AuthRequest, @Query() query: unknown) {
    return this.service.listOrders(req.user, posOrderListQuery.parse(query));
  }

  @Get("payments") @RequirePermission(Permission.PosSell)
  listPayments(@Req() req: AuthRequest, @Query() query: unknown) {
    return this.service.listPayments(req.user, posPaymentListQuery.parse(query));
  }

  @Post("orders") @RequirePermission(Permission.PosSell)
  createOrder(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.service.createOrder(req.user, createOrderSchema.parse(body));
  }

  @Get("orders/:id") @RequirePermission(Permission.PosSell)
  getOrder(@Req() req: AuthRequest, @Param("id") id: string) {
    return this.service.getOrder(req.user, id);
  }

  @Post("orders/:id/scan-epcs") @RequirePermission(Permission.PosSell)
  scanEpcs(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.scanEpcs(req.user, id, scanEpcsSchema.parse(body));
  }

  @Delete(PosRoute.RemoveItem) @RequirePermission(Permission.PosSell)
  removeItem(@Req() req: AuthRequest, @Param("id") id: string, @Param("tagId") tagId: string) {
    return this.service.removeItem(req.user, id, tagId);
  }

  @Post("orders/:id/payments") @RequirePermission(Permission.PosSell)
  startPayment(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.startPayment(req.user, id, startPaymentSchema.parse(body));
  }

  @Post("orders/:id/payments/:attemptId/simulate") @RequirePermission(Permission.PosSell)
  simulatePayment(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Param("attemptId") attemptId: string,
    @Body() body: unknown,
  ) {
    return this.service.simulatePayment(req.user, id, attemptId, simulatePaymentSchema.parse(body));
  }

  @Get("orders/:id/payments/:attemptId/status") @RequirePermission(Permission.PosSell)
  checkEpayPayment(@Req() req: AuthRequest, @Param("id") id: string, @Param("attemptId") attemptId: string) {
    return this.service.checkEpayPayment(req.user, id, attemptId);
  }

  @Post("orders/:id/cancel") @RequirePermission(Permission.PosSell)
  cancelOrder(@Req() req: AuthRequest, @Param("id") id: string) {
    return this.service.cancelOrder(req.user, id);
  }

  @Post("orders/:id/hold") @RequirePermission(Permission.PosSell)
  holdOrder(@Req() req: AuthRequest, @Param("id") id: string) {
    return this.service.holdOrder(req.user, id);
  }

  @Get("orders/:id/receipt") @RequirePermission(Permission.PosSell)
  getReceipt(@Req() req: AuthRequest, @Param("id") id: string) {
    return this.service.getReceipt(req.user, id);
  }
}

