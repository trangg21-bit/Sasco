import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { assignmentCatalogQuery, assignLabelSchema, changeStatusSchema, deleteBatchRfidSchema, generateRfidSchema, lookupQuery, rfidIdSchema, rfidListQuery, RfidImportRoute, rfidImportCommitSchema, scanTagSchema, scanTagsSchema, updateRfidSchema } from "./dto/rfid.dto";
import { productIdSchema } from "../products/dto/product.dto";
import { skuOptionsQuery } from "../skus/dto/sku.dto";
import { RfidService } from "./rfid.service";
import { XLSX_CONTENT_TYPE } from "../../common/excel";
import { buildRfidImportTemplate } from "./rfid.excel";

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

@Controller("rfid")
@UseGuards(OriginGuard, SessionGuard)
export class RfidController {
  constructor(private readonly service: RfidService) {}

  @Get() @RequirePermission(Permission.RfidRead)
  list(@Req() req: AuthRequest, @Query() query: unknown) { return this.service.list(req.user, rfidListQuery.parse(query)); }

  /** Kho đang hoạt động mà người dùng được gán: dùng cho ô chọn kho khi lọc / đổi trạng thái. */
  @Get("warehouses") @RequirePermission(Permission.RfidRead)
  warehouses(@Req() req: AuthRequest) { return this.service.myWarehouses(req.user); }

  /** Khu vực thuộc kho mà người dùng được gán: dùng cho phân khu RFID. */
  @Get("areas") @RequirePermission(Permission.RfidRead)
  areas(@Req() req: AuthRequest) { return this.service.myAreas(req.user); }

  /** SKU đang hoạt động theo từ khóa (mã / tên), cho ô chọn SKU. */
  @Get("skus") @RequirePermission(Permission.RfidRead)
  skus(@Query() query: unknown) {
    const parsed = skuOptionsQuery.parse(query);
    return this.service.skuOptions(parsed.q, parsed.unassigned);
  }

  @Get("products") @RequirePermission(Permission.RfidRead)
  assignmentProducts(@Query() query: unknown) {
    return this.service.assignmentCatalog(assignmentCatalogQuery.parse(query));
  }

  @Get("products/:productId/skus") @RequirePermission(Permission.RfidRead)
  assignmentSkus(@Param("productId") productId: string, @Query() query: unknown) {
    return this.service.assignmentCatalog(assignmentCatalogQuery.parse(query), productIdSchema.parse(productId));
  }

  /** Phải khai báo trước `:id` để "lookup" không bị hiểu là id. */
  @Get("lookup") @RequirePermission(Permission.RfidRead)
  lookup(@Req() req: AuthRequest, @Query() query: unknown) { return this.service.lookup(req.user, lookupQuery.parse(query).epc); }

  /**
   * Quét kiểm tra hàng và trạng thái thẻ RFID:
   * GET /api/rfid/scan?epc=...
   */
  @Get("scan") @RequirePermission(Permission.RfidRead)
  scanGet(@Req() req: AuthRequest, @Query() query: unknown) {
    return this.service.scan(req.user, scanTagSchema.parse(query));
  }

  /**
   * Quét kiểm tra hàng và trạng thái thẻ RFID:
   * POST /api/rfid/scan với body { epc: "..." }
   */
  @Post("scan") @RequirePermission(Permission.RfidRead)
  scanPost(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.service.scan(req.user, scanTagSchema.parse(body));
  }

  /** Tra cứu nhiều EPC trong một request: một truy vấn thẻ và một truy vấn tồn kho cho cả lô. */
  @Post("scan/batch") @RequirePermission(Permission.RfidRead)
  scanBatch(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.service.scanBatch(req.user, scanTagsSchema.parse(body));
  }

  @Post("batch-delete") @RequirePermission(Permission.RfidWrite)
  deleteBatch(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.service.deleteBatch(req.user, deleteBatchRfidSchema.parse(body).ids);
  }

  @Get(RfidImportRoute.Template) @RequirePermission(Permission.RfidWrite)
  async importTemplate() {
    return new StreamableFile(await buildRfidImportTemplate(), {
      type: XLSX_CONTENT_TYPE, disposition: 'attachment; filename="mau-import-rfid.xlsx"',
    });
  }

  @Post(RfidImportRoute.Check) @RequirePermission(Permission.RfidWrite)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  importCheck(@Req() req: AuthRequest, @UploadedFile() file?: { buffer: Buffer; originalname: string }) {
    if (!file || !/\.xlsx$/i.test(file.originalname))
      throw new BadRequestException("Vui lòng chọn file Excel .xlsx.");
    return this.service.importCheck(req.user, file.buffer);
  }

  @Post(RfidImportRoute.Commit) @RequirePermission(Permission.RfidWrite)
  importCommit(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.service.importCommit(req.user, rfidImportCommitSchema.parse(body).rows);
  }

  @Get(":id") @RequirePermission(Permission.RfidRead)
  get(@Req() req: AuthRequest, @Param("id") id: string) { return this.service.get(req.user, rfidIdSchema.parse(id)); }

  @Put(":id") @RequirePermission(Permission.RfidWrite)
  update(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.update(req.user, rfidIdSchema.parse(id), updateRfidSchema.parse(body));
  }

  @Delete(":id") @RequirePermission(Permission.RfidWrite)
  delete(@Req() req: AuthRequest, @Param("id") id: string) {
    return this.service.delete(req.user, rfidIdSchema.parse(id));
  }

  @Post("generate") @RequirePermission(Permission.RfidWrite)
  generate(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.generate(req.user, generateRfidSchema.parse(body)); }

  @Put("label-template") @RequirePermission(Permission.RfidWrite)
  assignLabel(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.assignLabelTemplate(req.user, assignLabelSchema.parse(body)); }

  @Patch(":id/status") @RequirePermission(Permission.RfidWrite)
  changeStatus(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.changeStatus(req.user, rfidIdSchema.parse(id), changeStatusSchema.parse(body));
  }
}
