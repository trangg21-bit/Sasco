import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { LabelTemplatesModule } from "../label-templates/label-templates.module";
import { RfidController } from "./rfid.controller";
import { RfidService } from "./rfid.service";

@Module({
  imports: [AdminModule, LabelTemplatesModule],
  controllers: [RfidController],
  providers: [RfidService],
  exports: [RfidService],
})
export class RfidModule {}
