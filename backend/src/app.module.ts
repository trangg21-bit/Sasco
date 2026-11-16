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
import { SkusModule } from "./features/skus/skus.module";
import { InventoryAuditModule } from "./features/inventory-audits/inventory-audit.module";

@Module({
  imports: [AdminModule, LabelTemplatesModule, RfidModule, InventoryModule, ReceiptsModule, SkusModule, CategoriesModule, ProductsModule, InventoryAuditModule, DashboardModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
