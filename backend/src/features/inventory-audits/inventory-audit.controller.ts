import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Permission } from "../../admin/keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "../../admin/security";
import * as dto from "./dto/inventory-audit.dto";
import { InventoryAuditRoute as Route } from "./inventory-audit.keys";
import { InventoryAuditService } from "./inventory-audit.service";
import { InventorySourceService } from "./inventory-source.service";

@Controller(Route.Root)
@UseGuards(OriginGuard, SessionGuard)
export class InventoryAuditController {
  constructor(private readonly service: InventoryAuditService, private readonly sources: InventorySourceService) {}
  @Get() @RequirePermission(Permission.AuditsRead)
  list(@Req() r: AuthRequest, @Query() q: unknown) { return this.service.list(r.user, dto.auditListQuery.parse(q)); }
  @Get(Route.Options) @RequirePermission(Permission.AuditsRead)
  options(@Req() r: AuthRequest) { return this.service.options(r.user); }
  @Post() @RequirePermission(Permission.AuditsWrite)
  create(@Req() r: AuthRequest, @Body() b: unknown) { return this.service.create(r.user, dto.createAudit.parse(b)); }
  @Post(Route.StartShift) @RequirePermission(Permission.AuditsWrite)
  startShift(@Req() r: AuthRequest, @Param("id") id: string) { return this.service.startShift(r.user, dto.auditId.parse(id)); }
  @Post(Route.Snapshot) @RequirePermission(Permission.AuditsWrite)
  snapshot(@Req() r: AuthRequest, @Param("id") id: string) { return this.service.snapshot(r.user, dto.auditId.parse(id)); }
  @Post(Route.Areas) @RequirePermission(Permission.AuditsWrite)
  area(@Req() r: AuthRequest, @Body() b: unknown) { return this.service.createArea(r.user, dto.createArea.parse(b)); }
  @Post(Route.Locations) @RequirePermission(Permission.AuditsWrite, Permission.RfidWrite)
  locations(@Req() r: AuthRequest, @Body() b: unknown) { return this.service.assignLocations(r.user, dto.assignLocations.parse(b)); }
  @Post(Route.SourceEvents) @RequirePermission(Permission.AuditsIntegrate)
  source(@Req() r: AuthRequest, @Body() b: unknown) { return this.sources.record(r.user, dto.sourceEvent.parse(b)); }
  @Get(Route.Id) @RequirePermission(Permission.AuditsRead)
  get(@Req() r: AuthRequest, @Param("id") id: string) { return this.service.detail(r.user, dto.auditId.parse(id)); }
  @Post(Route.StartScan) @RequirePermission(Permission.AuditsWrite)
  scan(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) { const input = dto.startScan.parse(b); return this.service.startScan(r.user, dto.auditId.parse(id), input.deviceCode, input.restart); }
  @Post(Route.Reads) @RequirePermission(Permission.AuditsWrite)
  reads(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) { const v = dto.scanReads.parse(b); return this.service.read(r.user, dto.auditId.parse(id), v.runId, v.epcs); }
  @Post(Route.Complete) @RequirePermission(Permission.AuditsWrite)
  complete(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) { const v = dto.completeScan.parse(b); return this.service.complete(r.user, dto.auditId.parse(id), v.runId, v.manualCount); }
  @Post(Route.Resolve) @RequirePermission(Permission.AuditsWrite)
  resolve(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) { return this.service.resolve(r.user, dto.auditId.parse(id), dto.resolveDifference.parse(b)); }
  @Post(Route.Evidence) @RequirePermission(Permission.AuditsWrite)
  evidence(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) { return this.service.evidence(r.user, dto.auditId.parse(id), dto.addEvidence.parse(b)); }
  @Post(Route.Adjust) @RequirePermission(Permission.AuditsWrite)
  adjust(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) { return this.service.requestAdjustment(r.user, dto.auditId.parse(id), dto.requestAdjustment.parse(b)); }
  @Post(Route.Review) @RequirePermission(Permission.AuditsApprove)
  review(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) { const v = dto.reviewAdjustment.parse(b); return this.service.reviewAdjustment(r.user, dto.auditId.parse(id), v.adjustmentId, v.decision); }
  @Post(Route.Count) @RequirePermission(Permission.AuditsWrite)
  count(@Req() r: AuthRequest, @Param("id") id: string) { return this.service.count(r.user, dto.auditId.parse(id)); }
  @Post(Route.Confirm) @RequirePermission(Permission.AuditsClose)
  confirm(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) {
    const { role, signature } = dto.confirmAudit.parse(b);
    return this.service.confirm(r.user, dto.auditId.parse(id), role, signature);
  }
  @Post(Route.Close) @RequirePermission(Permission.AuditsClose)
  close(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) { return this.service.close(r.user, dto.auditId.parse(id), dto.closeAudit.parse(b).basis); }
  @Post(Route.Cancel) @RequirePermission(Permission.AuditsWrite)
  cancel(@Req() r: AuthRequest, @Param("id") id: string, @Body() b: unknown) { return this.service.cancel(r.user, dto.auditId.parse(id), dto.cancelAudit.parse(b).reason); }
}
