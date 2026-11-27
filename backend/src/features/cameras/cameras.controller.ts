import {
  Body,
  Controller,
  Delete,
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
  cameraListQuerySchema,
  createCameraSchema,
  gateCameraQuerySchema,
  updateCameraConfigSchema,
} from "./dto/camera.dto";
import { CamerasService } from "./cameras.service";

@Controller("cameras")
@UseGuards(OriginGuard, SessionGuard)
export class CamerasController {
  constructor(private readonly service: CamerasService) {}

  /** Lấy danh sách camera giám sát theo cửa hàng/khu vực */
  @Get()
  @RequirePermission(Permission.RfidRead)
  listCameras(@Req() req: AuthRequest, @Query() query: unknown) {
    return this.service.listCameras(req.user, cameraListQuerySchema.parse(query));
  }

  /** Thêm mới một camera vào hệ thống */
  @Post()
  @RequirePermission(Permission.RfidWrite)
  createCamera(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.service.createCamera(req.user, createCameraSchema.parse(body));
  }

  /** Lấy các camera được gán cho một cổng giám sát RFID */
  @Get("by-gate")
  @RequirePermission(Permission.RfidRead)
  getCamerasForGate(@Req() req: AuthRequest, @Query() query: unknown) {
    const parsed = gateCameraQuerySchema.parse(query);
    return this.service.getCamerasForGate(req.user, parsed.warehouseId, parsed.gateName);
  }

  /** Lấy video xem lại (Playback) theo thời điểm cảnh báo cổng */
  @Get("playback/:alertId")
  @RequirePermission(Permission.RfidRead)
  getPlaybackForAlert(@Req() req: AuthRequest, @Param("alertId") alertId: string) {
    return this.service.getPlaybackForAlert(req.user, alertId);
  }

  /** Lấy thông tin luồng trực tiếp (Live Stream) an toàn của 1 camera */
  @Get(":id/live")
  @RequirePermission(Permission.RfidRead)
  getLiveStream(@Req() req: AuthRequest, @Param("id") id: string) {
    return this.service.getLiveStream(req.user, id);
  }

  /** Luồng video trực tiếp chuẩn MJPEG (Trình duyệt phát mượt mà trực tiếp) */
  @Get(":id/stream")
  pipeCameraStream(@Param("id") id: string, @Res() res: Response) {
    return this.service.pipeCameraStream(id, res);
  }

  /** Lấy chi tiết camera */
  @Get(":id")
  @RequirePermission(Permission.RfidRead)
  getCameraById(@Req() req: AuthRequest, @Param("id") id: string) {
    return this.service.getCameraById(req.user, id);
  }

  /** Cập nhật cấu hình camera và luồng stream */
  @Patch(":id")
  @RequirePermission(Permission.RfidWrite)
  updateCameraStream(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.updateCameraConfig(
      req.user,
      id,
      updateCameraConfigSchema.parse(body),
    );
  }

  /** Xóa camera khỏi hệ thống */
  @Delete(":id")
  @RequirePermission(Permission.RfidWrite)
  async deleteCamera(@Req() req: AuthRequest, @Param("id") id: string) {
    await this.service.deleteCamera(req.user, id);
    return { deleted: true };
  }
}
