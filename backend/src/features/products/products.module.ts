import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { StorageService } from "../../common/storage.service";
import { CategoriesModule } from "../categories/categories.module";
import { SkusModule } from "../skus/skus.module";
import { ProductsController } from "./products.controller";
import { ProductsService } from "./products.service";

@Module({
  imports: [AdminModule, CategoriesModule, SkusModule],
  controllers: [ProductsController],
  providers: [ProductsService, StorageService],
  exports: [ProductsService, StorageService],
})
export class ProductsModule {}
