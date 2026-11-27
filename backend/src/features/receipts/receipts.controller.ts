import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Put, Query, Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { cancelReceiptSchema, importQuery, receiptExportQuery, receiptIdSchema, receiptListQuery, receiptSchema } from "./dto/receipt.dto";
import { skuOptionsQuery } from "../skus/dto/sku.dto";
import { ReceiptsService } from "./receipts.service";
import { completeReceiptSchema, receiptReadSchema, ReceiptReceivingRoute } from "./dto/receipt.dto";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MAX_UPLOAD = 2 * 1024 * 1024;
const download = (buffer: Buffer, name: string) => new StreamableFile(buffer, { type: XLSX, disposition: `attachment; filename="${name}"` });

@Controller("receipts")
@UseGuards(OriginGuard, SessionGuard)
export class ReceiptsController {
  constructor(private readonly service: ReceiptsService) {}

  @Get() @RequirePermission(Permission.ReceiptsRead)
  list(@Req() req: AuthRequest, @Query() query: unknown) { return this.service.list(req.user, receiptListQuery.parse(query)); }

  /** Kho người dùng được gán, cho ô chọn kho khi tạo phiếu / lọc. */
  @Get("warehouses") @RequirePermission(Permission.ReceiptsRead)
  warehouses(@Req() req: AuthRequest) { return this.service.myWarehouses(req.user); }

  /** SKU đang hoạt động theo từ khóa (mã / tên), cho ô chọn SKU. */
  @Get("skus") @RequirePermission(Permission.ReceiptsRead)
  skus(@Query() query: unknown) { return this.service.skuOptions(skuOptionsQuery.parse(query).q); }

  /** Tra cứu SKU chính xác theo mã barcode (bảo toàn số 0 đầu, hỗ trợ máy quét). */
  @Get("barcode/:barcode") @RequirePermission(Permission.ReceiptsRead)
  skuByBarcode(@Param("barcode") barcode: string) { return this.service.skuByBarcode(barcode); }

  /** Các route cố định (export, import-template, import-lines) phải khai báo trước `:id`. */
  @Get("export") @RequirePermission(Permission.ReceiptsRead)
  async export(@Req() req: AuthRequest, @Query() query: unknown) {
    return download(await this.service.export(req.user, receiptExportQuery.parse(query)), "danh-sach-phieu-nhap.xlsx");
  }

  @Get("import-template") @RequirePermission(Permission.ReceiptsWrite)
  async importTemplate() { return download(await this.service.importTemplate(), "mau-import-san-pham.xlsx"); }

  @Post("import-lines") @RequirePermission(Permission.ReceiptsWrite)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD, files: 1 } }))
  importLines(@UploadedFile() file: { buffer: Buffer; originalname: string } | undefined, @Query() query: unknown) {
    if (!file) throw new BadRequestException("Chưa chọn file Excel.");
    if (!/\.xlsx$/i.test(file.originalname)) throw new BadRequestException("Chỉ nhận file Excel .xlsx.");
    return this.service.importLines(file.buffer, importQuery.parse(query));
  }

  @Get(":id") @RequirePermission(Permission.ReceiptsRead)
  get(@Req() req: AuthRequest, @Param("id") id: string) { return this.service.get(req.user, receiptIdSchema.parse(id)); }

  @Post() @RequirePermission(Permission.ReceiptsWrite)
  create(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.create(req.user, receiptSchema.parse(body)); }

  @Put(":id") @RequirePermission(Permission.ReceiptsWrite)
  update(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.update(req.user, receiptIdSchema.parse(id), receiptSchema.parse(body));
  }

  @Delete(":id") @RequirePermission(Permission.ReceiptsWrite)
  async remove(@Req() req: AuthRequest, @Param("id") id: string) {
    await this.service.remove(req.user, receiptIdSchema.parse(id));
    return { deleted: true };
  }

  @Get(ReceiptReceivingRoute.Reads) @RequirePermission(Permission.ReceiptsRead)
  reads(@Req() req: AuthRequest, @Param("id") id: string) { return this.service.reads(req.user,receiptIdSchema.parse(id)); }

  @Post(ReceiptReceivingRoute.Reads) @RequirePermission(Permission.ReceiptsWrite)
  read(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) { return this.service.receive(req.user,receiptIdSchema.parse(id),receiptReadSchema.parse(body).epc); }

  @Delete(ReceiptReceivingRoute.RemoveRead) @RequirePermission(Permission.ReceiptsWrite)
  removeRead(@Req() req: AuthRequest, @Param("id") id: string, @Param("tagId") tagId: string) { return this.service.removeRead(req.user,receiptIdSchema.parse(id),receiptIdSchema.parse(tagId)); }

  /** Nháp → Hoàn tất: nhập kho theo EPC đã quét, không tự sinh EPC. */
  @Post(":id/complete") @RequirePermission(Permission.ReceiptsWrite)
  complete(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) { return this.service.complete(req.user, receiptIdSchema.parse(id),completeReceiptSchema.parse(body ?? {}).discrepancyReason); }

  /** Phiếu đã Hoàn tất → Đã hủy: đảo tồn kho và vô hiệu RFID (quyền riêng, cần lý do). */
  @Post(":id/reverse") @RequirePermission(Permission.ReceiptsReverse)
  reverse(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.reverse(req.user, receiptIdSchema.parse(id), cancelReceiptSchema.parse(body).reason);
  }

  @Post(":id/cancel") @RequirePermission(Permission.ReceiptsWrite)
  cancel(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.cancel(req.user, receiptIdSchema.parse(id), cancelReceiptSchema.parse(body).reason);
  }
}
