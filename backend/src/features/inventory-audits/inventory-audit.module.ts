import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { InventoryModule } from "../inventory/inventory.module";
import { InventoryAuditController } from "./inventory-audit.controller";
import { InventoryAuditService } from "./inventory-audit.service";
import { InventoryAuditRealtimeService } from "./inventory-audit-realtime";
import { InventorySourceService } from "./inventory-source.service";

@Module({ imports: [AdminModule, InventoryModule], controllers: [InventoryAuditController], providers: [InventoryAuditService, InventorySourceService, InventoryAuditRealtimeService] })
export class InventoryAuditModule {}
