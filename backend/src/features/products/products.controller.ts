import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { XLSX_CONTENT_TYPE } from "../../common/excel";
import { kindSchema } from "../categories/dto/category.dto";
import { importCommitSchema, importQuery, productCategoryOptionsQuery, productFilterQuery, productIdSchema, productListQuery, productSchema, productStatusSchema, updateProductSchema } from "./dto/product.dto";
import { ProductsService } from "./products.service";

const MAX_UPLOAD = 2 * 1024 * 1024;
const XLSX_EXTENSION = /\.xlsx$/i;
const ProductImportRoute = { File: "import/file" } as const;
type ProductImportFile = { buffer: Buffer; originalname: string };
const importBuffer = (file: ProductImportFile | undefined) => {
  if (!file) throw new BadRequestException("Chưa chọn file Excel.");
  if (!XLSX_EXTENSION.test(file.originalname)) throw new BadRequestException("Chỉ nhận file Excel .xlsx.");
  return file.buffer;
};
const download = (buffer: Buffer, name: string) => new StreamableFile(buffer, { type: XLSX_CONTENT_TYPE, disposition: `attachment; filename="${name}"` });

@Controller("products")
@UseGuards(OriginGuard, SessionGuard)
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  @Get() @RequirePermission(Permission.ProductsRead)
  list(@Query() query: unknown) { return this.service.list(productListQuery.parse(query)); }

  /** Các route cố định (summary, export, import-template, categories, import) phải khai báo trước `:id`. */
  @Get("summary") @RequirePermission(Permission.ProductsRead)
  summary(@Query() query: unknown) { return this.service.summary(productFilterQuery.parse(query)); }

  @Get("export") @RequirePermission(Permission.ProductsRead)
  async export(@Query() query: unknown) { return download(await this.service.export(productFilterQuery.parse(query)), "danh-sach-san-pham.xlsx"); }

  @Get("import-template") @RequirePermission(Permission.ProductsWrite)
  async importTemplate() { return download(await this.service.importTemplate(), "mau-import-san-pham-hang-hoa.xlsx"); }

  /** Danh mục (product-types | product-groups | units) cho form sản phẩm. */
  @Get("categories/:kind") @RequirePermission(Permission.ProductsRead)
  categoryOptions(@Param("kind") kind: string, @Query() query: unknown) { return this.service.categoryOptions(kindSchema.parse(kind), productCategoryOptionsQuery.parse(query)); }

  /** Bước 1: kiểm tra file Excel, chưa ghi gì. */
  @Post("import") @RequirePermission(Permission.ProductsWrite)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD, files: 1 } }))
  importCheck(@UploadedFile() file: ProductImportFile | undefined, @Query() query: unknown) {
    return this.service.importCheck(importBuffer(file), importQuery.parse(query));
  }

  @Post(ProductImportRoute.File) @RequirePermission(Permission.ProductsWrite)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD, files: 1 } }))
  importFile(@Req() req: AuthRequest, @UploadedFile() file: ProductImportFile | undefined) {
    return this.service.importFile(req.user, importBuffer(file));
  }

  /** Bước 2: ghi các dòng hợp lệ trong một giao dịch. */
  @Post("import/commit") @RequirePermission(Permission.ProductsWrite)
  importCommit(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.importCommit(req.user, importCommitSchema.parse(body).rows); }

  /** Tải ảnh sản phẩm lên backend, trả về URL tĩnh. */
  @Post("upload-image") @RequirePermission(Permission.ProductsWrite)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  async uploadImage(@UploadedFile() file: { buffer: Buffer; originalname: string; mimetype: string } | undefined) {
    if (!file) throw new BadRequestException("Chưa chọn file ảnh.");
    const url = await this.service.uploadImage(file);
    return { url };
  }

  @Get(":id") @RequirePermission(Permission.ProductsRead)
  get(@Param("id") id: string) { return this.service.get(productIdSchema.parse(id)); }

  @Post() @RequirePermission(Permission.ProductsWrite)
  create(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.create(req.user, productSchema.parse(body)); }

  @Put(":id") @RequirePermission(Permission.ProductsWrite)
  update(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.update(req.user, productIdSchema.parse(id), updateProductSchema.parse(body));
  }

  /** Kích hoạt / Ngừng bán (Ngừng bán cũng ngưng dùng các SKU của sản phẩm). */
  @Patch(":id/status") @RequirePermission(Permission.ProductsWrite)
  setStatus(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.setStatus(req.user, productIdSchema.parse(id), productStatusSchema.parse(body).status);
  }

  @Delete(":id") @RequirePermission(Permission.ProductsWrite)
  async remove(@Req() req: AuthRequest, @Param("id") id: string) {
    await this.service.remove(req.user, productIdSchema.parse(id));
    return { deleted: true };
  }
}
