import { Body, Controller, Get, Param, Post, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import { LabelPrintRoute, printJobSchema, replaceLabelSchema, verifyLabelSchema } from "./label-print.dto";
import { LabelPrintService } from "./label-print.service";

@Controller(LabelPrintRoute.Base)
@UseGuards(OriginGuard, SessionGuard)
export class LabelPrintController {
  constructor(private readonly service: LabelPrintService) {}
  @Get() @RequirePermission(Permission.RfidWrite)
  list(@Req() r: AuthRequest) { return this.service.list(r.user); }
  @Post() @RequirePermission(Permission.RfidWrite)
  create(@Req() r: AuthRequest, @Body() body: unknown) { return this.service.create(r.user,printJobSchema.parse(body)); }
  @Get(":id") @RequirePermission(Permission.RfidWrite)
  get(@Req() r: AuthRequest, @Param("id") id: string) { return this.service.get(r.user,z.string().uuid().parse(id)); }
  @Post(LabelPrintRoute.Verify) @RequirePermission(Permission.RfidWrite)
  verify(@Req() r: AuthRequest, @Param("id") id: string, @Body() body: unknown) { return this.service.verify(r.user,z.string().uuid().parse(id),verifyLabelSchema.parse(body).epc); }
  @Post(LabelPrintRoute.Print) @RequirePermission(Permission.RfidWrite)
  print(@Req() r: AuthRequest, @Param("id") id: string) { return this.service.requestPrint(r.user,z.string().uuid().parse(id)); }
  @Post(LabelPrintRoute.Replace) @RequirePermission(Permission.RfidWrite)
  replace(@Req() r: AuthRequest, @Param("id") id: string, @Body() body: unknown) { return this.service.replace(r.user,z.string().uuid().parse(id),replaceLabelSchema.parse(body)); }
}
