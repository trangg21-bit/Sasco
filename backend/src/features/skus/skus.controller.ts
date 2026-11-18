import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, UseGuards } from "@nestjs/common";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { kindSchema } from "../categories/dto/category.dto";
import { generateSkuSchema, skuCategoryOptionsQuery, skuIdSchema, skuListQuery, skuOptionsQuery, updateSkuSchema } from "./dto/sku.dto";
import { z } from "zod";
import { SkusService } from "./skus.service";

@Controller("skus")
@UseGuards(OriginGuard, SessionGuard)
export class SkusController {
  constructor(private readonly service: SkusService) {}

  @Get() @RequirePermission(Permission.SkusRead)
  list(@Query() query: unknown) { return this.service.list(skuListQuery.parse(query)); }

  /** Các route cố định (products, options) phải khai báo trước `:id`. */
  @Get("products") @RequirePermission(Permission.SkusRead)
  products() { return this.service.products(); }

  /** Danh mục (product-types | product-groups | units) cho form tạo SKU. */
  @Get("categories/:kind") @RequirePermission(Permission.SkusRead)
  categoryOptions(@Param("kind") kind: string, @Query() query: unknown) { return this.service.categoryOptions(kindSchema.parse(kind), skuCategoryOptionsQuery.parse(query)); }

  @Get("options") @RequirePermission(Permission.SkusRead)
  options(@Query() query: unknown) { return this.service.options(skuOptionsQuery.parse(query).q); }

  @Get(":id") @RequirePermission(Permission.SkusRead)
  get(@Param("id") id: string) { return this.service.get(skuIdSchema.parse(id)); }

  /** Tạo sản phẩm (hoặc cập nhật theo mã) và tự động sinh SKU từ đặc tính. */
  @Post("generate") @RequirePermission(Permission.SkusWrite)
  generate(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.generate(req.user, generateSkuSchema.parse(body)); }

  @Put(":id") @RequirePermission(Permission.SkusWrite)
  update(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.update(req.user, skuIdSchema.parse(id), updateSkuSchema.parse(body));
  }

  @Put(":id/price") @RequirePermission(Permission.SkusWrite)
  updatePrice(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    const schema = z.object({
      price: z.number().int().positive("Giá bán phải là số nguyên dương").nullable().optional(),
      costPrice: z.number().int().nonnegative("Giá nhập phải là số nguyên không âm").nullable().optional(),
    });
    return this.service.updatePrice(req.user, skuIdSchema.parse(id), schema.parse(body));
  }

  @Delete(":id") @RequirePermission(Permission.SkusWrite)
  async remove(@Req() req: AuthRequest, @Param("id") id: string) {
    await this.service.remove(req.user, skuIdSchema.parse(id));
    return { deleted: true };
  }
}
