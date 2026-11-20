import { Module } from "@nestjs/common";
import { AdminModule } from "../../admin/admin.module";
import { PosController } from "./pos.controller";
import { PosService } from "./pos.service";
import { EpayGateway } from "./epay.gateway";
import { EpayIpnController } from "./epay-ipn.controller";

@Module({
  imports: [AdminModule],
  controllers: [PosController, EpayIpnController],
  providers: [PosService, EpayGateway],
})
export class PosModule {}
