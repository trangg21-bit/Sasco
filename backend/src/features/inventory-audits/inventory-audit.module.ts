import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { InventoryAuditController } from "./inventory-audit.controller";
import { InventoryAuditService } from "./inventory-audit.service";
import { InventorySourceService } from "./inventory-source.service";

@Module({ imports: [AdminModule], controllers: [InventoryAuditController], providers: [InventoryAuditService, InventorySourceService] })
export class InventoryAuditModule {}
