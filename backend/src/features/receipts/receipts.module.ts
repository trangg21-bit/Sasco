import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { InventoryModule } from "../inventory/inventory.module";
import { RfidModule } from "../rfid/rfid.module";
import { SkusModule } from "../skus/skus.module";
import { ReceiptsController } from "./receipts.controller";
import { ReceiptsService } from "./receipts.service";

@Module({
  imports: [AdminModule, InventoryModule, RfidModule, SkusModule],
  controllers: [ReceiptsController],
  providers: [ReceiptsService],
  exports: [ReceiptsService],
})
export class ReceiptsModule {}
