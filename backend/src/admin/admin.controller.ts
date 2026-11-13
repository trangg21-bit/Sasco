import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { AdminService } from "./admin.service";
import { groupSchema, shiftSchema, userSchema, warehouseSchema } from "./contracts";
import { AdminResource, AdminRoute, Permission, UserAction } from "./keys";
import { AuthRequest, OriginGuard, RequirePermission, SessionGuard } from "./security";

const idSchema = z.string().uuid();
const activeSchema = z.object({ active: z.boolean() }).strict();
const ActiveRoute = `${AdminResource.Users}/${AdminRoute.Id}/${UserAction.Active}`;

@Controller(AdminRoute.Root)
@UseGuards(OriginGuard, SessionGuard)
export class AdminController {
  constructor(private readonly service: AdminService) {}

  @Get(AdminRoute.Data)
  data(@Req() req: AuthRequest) { return this.service.data(req.user); }

  @Post(AdminResource.Users) @RequirePermission(Permission.UsersWrite)
  createUser(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.saveUser(req.user, userSchema.parse(body)); }
  @Put(`${AdminResource.Users}/${AdminRoute.Id}`) @RequirePermission(Permission.UsersWrite)
  updateUser(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) { return this.service.saveUser(req.user, userSchema.parse(body), idSchema.parse(id)); }
  @Patch(ActiveRoute) @RequirePermission(Permission.UsersWrite)
  active(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) { return this.service.setActive(req.user, idSchema.parse(id), activeSchema.parse(body).active); }

  @Post(AdminResource.Groups) @RequirePermission(Permission.GroupsWrite)
  createGroup(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.saveGroup(req.user, groupSchema.parse(body)); }
  @Put(`${AdminResource.Groups}/${AdminRoute.Id}`) @RequirePermission(Permission.GroupsWrite)
  updateGroup(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) { return this.service.saveGroup(req.user, groupSchema.parse(body), idSchema.parse(id)); }

  @Post(AdminResource.Shifts) @RequirePermission(Permission.ShiftsWrite)
  createShift(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.saveShift(req.user, shiftSchema.parse(body)); }
  @Put(`${AdminResource.Shifts}/${AdminRoute.Id}`) @RequirePermission(Permission.ShiftsWrite)
  updateShift(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) { return this.service.saveShift(req.user, shiftSchema.parse(body), idSchema.parse(id)); }
  @Delete(`${AdminResource.Shifts}/${AdminRoute.Id}`) @RequirePermission(Permission.ShiftsWrite)
  deleteShift(@Req() req: AuthRequest, @Param("id") id: string) { return this.service.deleteShift(req.user, idSchema.parse(id)); }

  @Post(AdminResource.Warehouses) @RequirePermission(Permission.WarehousesWrite)
  createWarehouse(@Req() req: AuthRequest, @Body() body: unknown) { return this.service.saveWarehouse(req.user, warehouseSchema.parse(body)); }
  @Put(`${AdminResource.Warehouses}/${AdminRoute.Id}`) @RequirePermission(Permission.WarehousesWrite)
  updateWarehouse(@Req() req: AuthRequest, @Param("id") id: string, @Body() body: unknown) { return this.service.saveWarehouse(req.user, warehouseSchema.parse(body), idSchema.parse(id)); }
}
