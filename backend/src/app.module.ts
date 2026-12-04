import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AdminModule } from "./admin/admin.module";
import { LabelTemplatesModule } from "./features/label-templates/label-templates.module";
import { CategoriesModule } from "./features/categories/categories.module";
import { DashboardModule } from "./features/dashboard/dashboard.module";
import { InventoryModule } from "./features/inventory/inventory.module";
import { ProductsModule } from "./features/products/products.module";
import { ReceiptsModule } from "./features/receipts/receipts.module";
import { RfidModule } from "./features/rfid/rfid.module";
import { RfidGateModule } from "./features/rfid-gate/rfid-gate.module";
import { CamerasModule } from "./features/cameras/cameras.module";
import { SkusModule } from "./features/skus/skus.module";
import { InventoryAuditModule } from "./features/inventory-audits/inventory-audit.module";
import { PosModule } from "./features/pos/pos.module";
import { DevicesModule } from "./features/devices/devices.module";
import { PassportReaderSupervisor } from "./features/devices/passport-reader-supervisor";
import { RealtimeService } from "./realtime.service";

@Module({
  imports: [AdminModule, LabelTemplatesModule, RfidModule, RfidGateModule, CamerasModule, InventoryModule, ReceiptsModule, SkusModule, CategoriesModule, ProductsModule, InventoryAuditModule, DashboardModule, PosModule, DevicesModule],
  controllers: [AppController],
  providers: [AppService, PassportReaderSupervisor, RealtimeService],
})
export class AppModule {}
