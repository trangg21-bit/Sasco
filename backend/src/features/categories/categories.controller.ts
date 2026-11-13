import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from "@nestjs/common";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { CategoriesService } from "./categories.service";
import { categoryActiveSchema, categoryIdSchema, categoryListQuery, categoryOptionsQuery, createSchemas, kindSchema, updateSchemas } from "./dto/category.dto";

/** `GET /api/categories/<kind>` với `<kind>` = product-types | product-groups | units: cùng một bộ route cho cả ba danh mục. */
@Controller("categories/:kind")
@UseGuards(OriginGuard, SessionGuard)
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  @Get() @RequirePermission(Permission.CategoriesRead)
  list(@Param("kind") kind: string, @Query() query: unknown) { return this.service.list(kindSchema.parse(kind), categoryListQuery.parse(query)); }

  /** Phải khai báo trước `:id`. */
  @Get("options") @RequirePermission(Permission.CategoriesRead)
  options(@Param("kind") kind: string, @Query() query: unknown) { return this.service.options(kindSchema.parse(kind), categoryOptionsQuery.parse(query)); }

  @Get(":id") @RequirePermission(Permission.CategoriesRead)
  get(@Param("kind") kind: string, @Param("id") id: string) { return this.service.get(kindSchema.parse(kind), categoryIdSchema.parse(id)); }

  @Post() @RequirePermission(Permission.CategoriesWrite)
  create(@Req() req: AuthRequest, @Param("kind") kind: string, @Body() body: unknown) {
    const k = kindSchema.parse(kind);
    return this.service.create(req.user, k, createSchemas[k].parse(body));
  }

  @Put(":id") @RequirePermission(Permission.CategoriesWrite)
  update(@Req() req: AuthRequest, @Param("kind") kind: string, @Param("id") id: string, @Body() body: unknown) {
    const k = kindSchema.parse(kind);
    return this.service.update(req.user, k, categoryIdSchema.parse(id), updateSchemas[k].parse(body));
  }

  @Patch(":id/active") @RequirePermission(Permission.CategoriesWrite)
  setActive(@Req() req: AuthRequest, @Param("kind") kind: string, @Param("id") id: string, @Body() body: unknown) {
    return this.service.setActive(req.user, kindSchema.parse(kind), categoryIdSchema.parse(id), categoryActiveSchema.parse(body).active);
  }

  @Delete(":id") @RequirePermission(Permission.CategoriesWrite)
  async remove(@Req() req: AuthRequest, @Param("kind") kind: string, @Param("id") id: string) {
    await this.service.remove(req.user, kindSchema.parse(kind), categoryIdSchema.parse(id));
    return { deleted: true };
  }
}
