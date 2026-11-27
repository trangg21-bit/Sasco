import { Module } from "@nestjs/common";
import { DatabaseService } from "../database.service";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { OriginGuard, SessionGuard } from "./security";

@Module({
  controllers: [AdminController, AuthController],
  providers: [DatabaseService, AuthService, AdminService, OriginGuard, SessionGuard],
  // Các module nghiệp vụ (rfid, label-templates…) import AdminModule để dùng chung kết nối DB và guard đăng nhập/phân quyền.
  exports: [DatabaseService, AuthService, OriginGuard, SessionGuard],
})
export class AdminModule {}
