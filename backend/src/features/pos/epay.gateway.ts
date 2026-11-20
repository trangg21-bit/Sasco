import { BadGatewayException, Injectable } from "@nestjs/common";
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes, sign, verify } from "node:crypto";

const EpayApi = {
  Token: "/gw/api/paymentgateway/merchant/token",
  CreateOrder: "/gw/api/paymentgateway/merchant/create_order",
  CheckStatus: "/gw/api/paymentgateway/merchant/check_status",
} as const;
// SASCOPOC UAT values from the merchant onboarding file.
const EpayGatewayConfig = {
  BaseUrl: "https://payment-gw-core-uat.epayservices.com.vn",
  MerchantCode: "SASCOPOC",
  Username: "SASCOPOC",
  Password: "123456",
  Secret: "0123456789ABCDEF76543210",
  MerchantPrivateKey: "MIIEvwIBADANBgkqhkiG9w0BAQEFAASCBKkwggSlAgEAAoIBAQCjGavjBbJ5qP8xQTkmkUevtuqC3UbTP9RA5VeTzMAierpycHDzaWT7Yq0ekRamb7XTeAgX8Pfcn1Z/CGacAll6u0ToG1vvkEv5RYq/Enqa6/beaB2+WtrEQAqTQD2vouXAy4XybK12rsxiHVgpIf2NpV5I/4HF7/hAeFCReukVOH3MXimWFPtXVIoK0QuG7VJzR1xV/J1KxGfv2e1a//3HVhAvtesUGDZxb8ogxHgFHg46MXhgE3xdiNXJtj0OjkCGdy2f32QLc6lHzaPEPV5wlz9ep96ABW/zZt9WRhet8vR/KjSlNpZQQ2mleW4Qz6xFP9cnucZxVPGmFUzQWb0/AgMBAAECggEANtkQM6Ub0svhHZg4dt7OQ6n4jQ+KnMnPQA+f9uUZC79H6eokIccknWEepLPX8RqKA9ZOqnZvc/LlbIzPrNEhdCN71a41qYdV9TrMoNq+/lAx0bMjpXr6LJr4s3IcDG90YfRPVCn1336C3s/NcO+sS7D71wKNipnbWxraxUGXFnpBo5suaIjYe85YieWoFPP6zKFURO5oPQgneg2NqgsK7is6pvRI5q7MRPLn2wVF5bSzCOiSz+r78kQspvALKGSdLyap0qZ6MG3I8pkJHzu5i/kZoTMnwLrQ1yjgpWa3h5h1347Zp4Bi0ml8EbXGgfGjo3hgJAAOYRxzJWOOA9JboQKBgQDjZrloPf4DpTx/OXVYOKF6H2dCYb2BCOwZKeBVTgi5LqjGN1dPuMsvvT9+bGmu8+lUGPCDb1JJUDZ/7FQ2k7UIynMmeN24JtaMW761lljV1WZQyumqnklH1xHlrNfx7EhG7bklIZ5zn4JaOlIrKLuhsGvW02u0gCfUL9lgmi5MDwKBgQC3nMA59DbgOWh0SUP7M0ztnL1ZIRZQVlSjFAVgKQV5byAc6RV8vONzdCMjJ5rV8whqeTaBf0hWwYn226rU9O7T9SrHSQOXBUQV1/mPhOt7ftpOXnDRpgX34dyFnfYWcXuvz0yA2FSzwx14P6dzUwjcNb3C+G78Gj1uqHDf0ycL0QKBgQDLy84yHAzAW5/CLU57CBW/itFR7qKVN9fQHXWNPegXfjeHnSVEr0p5uFNlC+gTAUmFMuyp/mRyi86sCrLWTr4Z6MYWHpAmb7gsBjT+LIXk7eFKWu/bFwx5s8e4XJUTnTyRRI9/NYf5+2QpVMc7IsA1ghTDbKrEE26efVuFdeg0BQKBgQCdMsHMnE5DKENKk9N1BJXPNQtTfKVrAI6T1DdJ/bTnI4Hd3px74Afnt73Bgk3o8Jr69W357qxTQn3I8IbQriavJ06JsfQ13tdM0EykWEt3vsJOqEJ062xermurpfKjgmM/wP4hrZTPFrRrWCwX6zZBum0NuL7kbd68l8+TgWcDkQKBgQCqrJcVxVLK+IFRxmW8UNKosa4QtsA3RipftxfIdfR8do/5shUcoPTmN+jQsyg/TKFKXYN/N/lAt0LPvo0qhyWVEmRr7KpN+9VQiWTLxz/qyPCvvQGQs5srnhMr6o+gM9F6KTG+0EdgGThP90R5M72/6zELK+aveHLs5cwGyVD4qQ==",
  EpayPublicKey: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAoxmr4wWyeaj/MUE5JpFHr7bqgt1G0z/UQOVXk8zAInq6cnBw82lk+2KtHpEWpm+103gIF/D33J9WfwhmnAJZertE6Btb75BL+UWKvxJ6muv23mgdvlraxEAKk0A9r6LlwMuF8mytdq7MYh1YKSH9jaVeSP+Bxe/4QHhQkXrpFTh9zF4plhT7V1SKCtELhu1Sc0dcVfydSsRn79ntWv/9x1YQL7XrFBg2cW/KIMR4BR4OOjF4YBN8XYjVybY9Do5Ahnctn99kC3OpR82jxD1ecJc/XqfegAVv82bfVkYXrfL0fyo0pTaWUENppXluEM+sRT/XJ7nGcVTxphVM0Fm9PwIDAQAB",
} as const;
const EpaySignatureAlgorithm = { Sha1WithRsa: "RSA-SHA1", Sha256WithRsa: "RSA-SHA256" } as const;
const EpaySignatureAlgorithmByApi = {
  [EpayApi.Token]: EpaySignatureAlgorithm.Sha256WithRsa,
  [EpayApi.CreateOrder]: EpaySignatureAlgorithm.Sha256WithRsa,
  [EpayApi.CheckStatus]: EpaySignatureAlgorithm.Sha1WithRsa,
} as const;
export const EpayProvider = { Name: "epay" } as const;
const EpayMessage = { Token: "token", CreateOrder: "create_order", CheckStatus: "check_status" } as const;
export const EpayEnvironment = { Uat: "uat", Production: "production" } as const;
export const EpayLoopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const EpayPaymentStatus = { Unpaid: 0, Paid: 1, Failed: 2, Processing: 3, Cancelled: 4, PartnerProcessing: 5 } as const;
const AES_SALT_BYTES = 32;
const AES_IV_BYTES = 12;
const AES_ITERATIONS = 65_536;
const AES_TAG_BYTES = 16;

type EpayEnvelope = { merchantCode: string; data: string; signature: string };
type EpayResponse = Record<string, any>;

function keyBytes(value: string): Buffer {
  const trimmed = value.trim();
  if (trimmed.includes("BEGIN ")) return Buffer.from(trimmed.replace(/-----[^-]+-----/g, "").replace(/\s/g, ""), "base64");
  return Buffer.from(trimmed.replace(/\s/g, ""), "base64");
}

@Injectable()
export class EpayGateway {

  private settings() {
    return {
      baseUrl: EpayGatewayConfig.BaseUrl,
      merchantCode: EpayGatewayConfig.MerchantCode,
      username: EpayGatewayConfig.Username,
      password: EpayGatewayConfig.Password,
      secret: EpayGatewayConfig.Secret,
      merchantPrivateKey: EpayGatewayConfig.MerchantPrivateKey,
      epayPublicKey: EpayGatewayConfig.EpayPublicKey,
    };
  }

  private encrypt(plain: string, secret: string): string {
    const salt = randomBytes(AES_SALT_BYTES);
    const iv = randomBytes(AES_IV_BYTES);
    const key = pbkdf2Sync(secret, salt, AES_ITERATIONS, 32, "sha256");
    const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: AES_TAG_BYTES });
    const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final(), cipher.getAuthTag()]);
    return Buffer.concat([salt, iv, encrypted]).toString("base64");
  }

  private decrypt(data: string, secret: string): string {
    const packed = Buffer.from(data, "base64");
    if (packed.length <= AES_SALT_BYTES + AES_IV_BYTES + AES_TAG_BYTES) throw new BadGatewayException("Phản hồi EPAY không hợp lệ.");
    const salt = packed.subarray(0, AES_SALT_BYTES);
    const iv = packed.subarray(AES_SALT_BYTES, AES_SALT_BYTES + AES_IV_BYTES);
    const body = packed.subarray(AES_SALT_BYTES + AES_IV_BYTES, packed.length - AES_TAG_BYTES);
    const tag = packed.subarray(packed.length - AES_TAG_BYTES);
    const key = pbkdf2Sync(secret, salt, AES_ITERATIONS, 32, "sha256");
    const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: AES_TAG_BYTES });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  }

  private async post(path: string, messageType: string, fields: Record<string, unknown>, token?: string): Promise<EpayResponse> {
    const cfg = this.settings();
    const data = JSON.stringify({
      merchantCode: cfg.merchantCode,
      transId: `SASCO_${Date.now()}_${randomBytes(5).toString("hex")}`,
      timeRequest: Date.now(),
      messageType,
      ...fields,
    });
    const encryptedData = this.encrypt(data, cfg.secret);
    const signatureAlgorithm = EpaySignatureAlgorithmByApi[path as keyof typeof EpaySignatureAlgorithmByApi] ?? EpaySignatureAlgorithm.Sha256WithRsa;
    const envelope: EpayEnvelope = {
      merchantCode: cfg.merchantCode,
      data: encryptedData,
      signature: sign(signatureAlgorithm, Buffer.from(encryptedData + cfg.secret), { key: keyBytes(cfg.merchantPrivateKey), format: "der", type: "pkcs8" }).toString("base64"),
    };
    let response: Response;
    try {
      response = await fetch(`${cfg.baseUrl}${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          merchantCode: cfg.merchantCode,
          lang: "vi",
          version: "1.0.0",
          clientIp: process.env.EPAY_CLIENT_IP?.trim() || "127.0.0.1",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(envelope),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new BadGatewayException("Không kết nối được cổng thanh toán EPAY.");
    }
    const raw = await response.json().catch(() => null) as EpayEnvelope | null;
    if (!response.ok || !raw) throw new BadGatewayException(`EPAY trả về lỗi kết nối (${response.status}).`);
    if (typeof raw.data !== "string" || typeof raw.signature !== "string") {
      // Token API environments sometimes return an unwrapped JSON payload.
      if (path === EpayApi.Token && raw && typeof raw === "object" && "token" in raw) return raw;
      throw new BadGatewayException("Phản hồi EPAY thiếu dữ liệu xác thực.");
    }
    const valid = verify(signatureAlgorithm, Buffer.from(raw.data + cfg.secret), { key: keyBytes(cfg.epayPublicKey), format: "der", type: "spki" }, Buffer.from(raw.signature, "base64"));
    if (!valid) throw new BadGatewayException("Chữ ký phản hồi EPAY không hợp lệ.");
    try { return JSON.parse(this.decrypt(raw.data, cfg.secret)) as EpayResponse; }
    catch { throw new BadGatewayException("Không đọc được dữ liệu phản hồi EPAY."); }
  }

  async createQrOrder(order: any, lines: any[], callbackUrls: { returnUrl: string; cancelUrl: string; againUrl: string }) {
    const cfg = this.settings();
    const tokenResponse = await this.post(EpayApi.Token, EpayMessage.Token, {
      userName: cfg.username,
      password: cfg.password,
    });
    if (!tokenResponse.token) throw new BadGatewayException(tokenResponse.errorDesc ?? "EPAY không cấp token.");
    const response = await this.post(EpayApi.CreateOrder, EpayMessage.CreateOrder, {
      merchantPassword: cfg.password,
      orderCode: order.code,
      paymentType: 1,
      businessType: "0000",
      totalAmount: Number(order.total_amount),
      orderAmount: Number(order.total_amount),
      feeAmount: 0,
      orderDescription: `Thanh toan don hang ${order.code}`,
      currency: "VND",
      ...callbackUrls,
      timeLimit: Number(process.env.EPAY_TIME_LIMIT_MINUTES ?? 15),
      customerFullName: order.passenger_name ?? "",
      totalGoods: lines.reduce((sum, line) => sum + Number(line.quantity), 0),
      detailGoods: lines.map(line => ({
        goodsCode: line.sku_code,
        goodsName: line.sku_name,
        goodsQuantity: Number(line.quantity),
        goodsPrice: Number(line.unit_price),
      })),
      channelCode: "03",
      paymentMethod: "04",
    }, tokenResponse.token);
    if (Number(response.errorCode) !== 0) throw new BadGatewayException(response.errorDesc ?? "EPAY không tạo được đơn thanh toán.");
    return response;
  }

  async checkOrder(orderCode: string) {
    const cfg = this.settings();
    const tokenResponse = await this.post(EpayApi.Token, EpayMessage.Token, { userName: cfg.username, password: cfg.password });
    if (!tokenResponse.token) throw new BadGatewayException(tokenResponse.errorDesc ?? "EPAY không cấp token.");
    const response = await this.post(EpayApi.CheckStatus, EpayMessage.CheckStatus, { orderCode }, tokenResponse.token);
    if (Number(response.errorCode) !== 0) throw new BadGatewayException(response.errorDesc ?? "Không tra cứu được trạng thái thanh toán EPAY.");
    return (response.transactionInfos ?? []) as Array<{ orderCode: string; transCode: string; transStatus: number; totalAmount: number }>;
  }

  async decodeIpn(envelope: EpayEnvelope): Promise<EpayResponse> {
    const cfg = this.settings();
    if (!envelope || envelope.merchantCode !== cfg.merchantCode || typeof envelope.data !== "string" || typeof envelope.signature !== "string")
      throw new BadGatewayException("Thông báo thanh toán EPAY không hợp lệ.");
    const valid = verify(EpaySignatureAlgorithm.Sha256WithRsa, Buffer.from(envelope.data + cfg.secret), { key: keyBytes(cfg.epayPublicKey), format: "der", type: "spki" }, Buffer.from(envelope.signature, "base64"));
    if (!valid) throw new BadGatewayException("Chữ ký IPN EPAY không hợp lệ.");
    try { return JSON.parse(this.decrypt(envelope.data, cfg.secret)) as EpayResponse; }
    catch { throw new BadGatewayException("Không giải mã được thông báo EPAY."); }
  }
}

export { EpayPaymentStatus };
