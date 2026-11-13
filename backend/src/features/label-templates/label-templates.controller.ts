import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { labelTemplateActiveSchema, labelTemplateListQuery, labelTemplateSchema } from "./dto/label-template.dto";
import { LabelTemplatesService } from "./label-templates.service";

const idSchema = z.string().uuid("Mã định danh không hợp lệ");

@Controller("label-templates")
@UseGuards(OriginGuard, SessionGuard)
export class LabelTemplatesController {
  constructor(private readonly service: LabelTemplatesService) {}

  @Get() @RequirePermission(Permission.LabelsRead)
  list(@Query() query: unknown) { return this.service.list(labelTemplateListQuery.parse(query)); }

  @Get(":id") @RequirePermission(Permission.LabelsRead)
  get(@Param("id") id: string) { return this.service.get(idSchema.parse(id)); }

  @Post() @RequirePermission(Permission.LabelsWrite)
  create(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.create(req.user, labelTemplateSchema.parse(body)); }

  @Put(":id") @RequirePermission(Permission.LabelsWrite)
  update(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.update(req.user, idSchema.parse(id), labelTemplateSchema.parse(body));
  }

  @Patch(":id/active") @RequirePermission(Permission.LabelsWrite)
  setActive(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) {
    return this.service.setActive(req.user, idSchema.parse(id), labelTemplateActiveSchema.parse(body).active);
  }

  @Put(":id/default") @RequirePermission(Permission.LabelsWrite)
  setDefault(@Req() req: AuthRequest, @Param("id") id: string) { return this.service.setDefault(req.user, idSchema.parse(id)); }

  @Delete(":id") @RequirePermission(Permission.LabelsWrite)
  async remove(@Req() req: AuthRequest, @Param("id") id: string) {
    await this.service.remove(req.user, idSchema.parse(id));
    return { deleted: true };
  }
}
