import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { LabelTemplatesController } from "./label-templates.controller";
import { LabelTemplatesService } from "./label-templates.service";

@Module({
  imports: [AdminModule],
  controllers: [LabelTemplatesController],
  providers: [LabelTemplatesService],
  exports: [LabelTemplatesService],
})
export class LabelTemplatesModule {}
