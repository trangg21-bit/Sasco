import { BadRequestException, Body, Controller, Post } from "@nestjs/common";
import { EpayGateway } from "./epay.gateway";
import { PosService } from "./pos.service";

@Controller("pos/epay")
export class EpayIpnController {
  constructor(private readonly epay: EpayGateway, private readonly pos: PosService) {}

  @Post("ipn")
  async receive(@Body() body: unknown) {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequestException("Thông báo thanh toán không hợp lệ.");
    const payload = await this.epay.decodeIpn(body as any);
    await this.pos.receiveEpayIpn(payload);
    return { accepted: true };
  }
}
