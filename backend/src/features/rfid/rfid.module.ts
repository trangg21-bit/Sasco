import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { LabelTemplatesModule } from "../label-templates/label-templates.module";
import { SkusModule } from "../skus/skus.module";
import { RfidController } from "./rfid.controller";
import { RfidService } from "./rfid.service";
import { LabelPrintController } from "./label-print.controller";
import { LabelPrintService } from "./label-print.service";

@Module({
  imports: [AdminModule, LabelTemplatesModule, SkusModule],
  controllers: [LabelPrintController, RfidController],
  providers: [RfidService, LabelPrintService],
  exports: [RfidService],
})
export class RfidModule {}
