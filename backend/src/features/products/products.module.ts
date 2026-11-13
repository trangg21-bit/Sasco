import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { CategoriesModule } from "../categories/categories.module";
import { SkusModule } from "../skus/skus.module";
import { ProductsController } from "./products.controller";
import { ProductsService } from "./products.service";

@Module({
  imports: [AdminModule, CategoriesModule, SkusModule],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
