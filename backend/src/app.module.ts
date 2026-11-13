import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AdminModule } from "./admin/admin.module";
import { LabelTemplatesModule } from "./features/label-templates/label-templates.module";
import { RfidModule } from "./features/rfid/rfid.module";

@Module({
  imports: [AdminModule, LabelTemplatesModule, RfidModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
