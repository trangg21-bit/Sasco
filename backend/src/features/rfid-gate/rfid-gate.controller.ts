import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { Permission } from "../../admin/keys";
import {
  AuthRequest,
  OriginGuard,
  RequirePermission,
  SessionGuard,
} from "../../admin/security";
import {
  gateAlertListQuery,
  gateSnapshotQuery,
  resolveGateAlertSchema,
  verifyGateEpcSchema,
} from "./dto/rfid-gate.dto";
import { RfidGateService } from "./rfid-gate.service";

@Controller("rfid-gate")
@UseGuards(OriginGuard, SessionGuard)
export class RfidGateController {
  constructor(private readonly service: RfidGateService) {}

  /** Ảnh chụp camera giám sát tại thời điểm quét thẻ RFID */
  @Get("snapshot")
  async getSnapshot(@Query() query: unknown, @Res() res: Response) {
    const parsed = gateSnapshotQuery.parse(query);
    const svg = await this.service.generateSnapshotSvg(parsed);
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(svg);
  }

  /** Đối chiếu EPC thời gian thực qua cổng giám sát */
  @Post("verify")
  @RequirePermission(Permission.RfidRead)
  verify(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.service.verify(req.user, verifyGateEpcSchema.parse(body));
  }

  /** Lịch sử cảnh báo cổng an ninh */
  @Get("alerts")
  @RequirePermission(Permission.RfidRead)
  listAlerts(@Req() req: AuthRequest, @Query() query: unknown) {
    return this.service.listAlerts(req.user, gateAlertListQuery.parse(query));
  }

  /** Tiếp nhận hoặc giải quyết cảnh báo cổng */
  @Patch("alerts/:id")
  @RequirePermission(Permission.RfidRead)
  resolveAlert(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.resolveAlert(
      req.user,
      id,
      resolveGateAlertSchema.parse(body),
    );
  }

  /** Tra cứu chứng cứ cảnh báo cổng theo EPC phục vụ kiểm kê ca (KB6) */
  @Get("evidence/:epc")
  @RequirePermission(Permission.RfidRead)
  getEvidence(
    @Req() req: AuthRequest,
    @Param("epc") epc: string,
    @Query("warehouseId") warehouseId?: string,
  ) {
    return this.service.getEvidenceByEpc(req.user, epc, warehouseId);
  }
}
