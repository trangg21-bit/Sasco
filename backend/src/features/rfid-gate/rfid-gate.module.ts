import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { RfidGateController } from "./rfid-gate.controller";
import { RfidGateService } from "./rfid-gate.service";

@Module({
  imports: [AdminModule],
  controllers: [RfidGateController],
  providers: [RfidGateService],
  exports: [RfidGateService],
})
export class RfidGateModule {}
