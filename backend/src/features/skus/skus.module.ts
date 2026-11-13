import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { CategoriesModule } from "../categories/categories.module";
import { SkusController } from "./skus.controller";
import { SkusService } from "./skus.service";

@Module({
  imports: [AdminModule, CategoriesModule],
  controllers: [SkusController],
  providers: [SkusService],
  exports: [SkusService],
})
export class SkusModule {}
