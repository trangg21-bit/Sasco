import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { OriginGuard, SessionGuard } from "../../admin/security";
import { DevicesService } from "./devices.service";
import {
  createDeviceSchema,
  deviceListQuerySchema,
  updateDeviceSchema,
} from "./dto/device.dto";

@Controller("devices")
@UseGuards(OriginGuard, SessionGuard)
export class DevicesController {
  constructor(private readonly service: DevicesService) {}

  @Get()
  listDevices(@Query() query: unknown) {
    return this.service.listDevices(deviceListQuerySchema.parse(query));
  }

  @Get(":id")
  getDevice(@Param("id") id: string) {
    return this.service.getDevice(id);
  }

  @Post()
  createDevice(@Body() body: unknown) {
    return this.service.createDevice(createDeviceSchema.parse(body));
  }

  @Put(":id")
  updateDevice(@Param("id") id: string, @Body() body: unknown) {
    return this.service.updateDevice(id, updateDeviceSchema.parse(body));
  }

  @Delete(":id")
  deleteDevice(@Param("id") id: string) {
    return this.service.deleteDevice(id);
  }
}
