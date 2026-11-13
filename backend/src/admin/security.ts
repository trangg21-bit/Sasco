import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { IncomingMessage } from "node:http";
import { TLSSocket } from "node:tls";
import { appOrigins } from "../config";
import { AuthService } from "./auth.service";
import { SessionUser } from "./contracts";
import { SecurityKey } from "./keys";

export interface AuthRequest extends IncomingMessage { user: SessionUser }
export function sessionToken(req: IncomingMessage) {
  const prefix = `${SecurityKey.SessionCookie}=`;
  return req.headers.cookie?.split(";").map(v => v.trim()).find(v => v.startsWith(prefix))?.slice(prefix.length) ?? "";
}
export const RequirePermission = (...permissions: string[]) => SetMetadata(SecurityKey.Permission, permissions);
const ProxyHeader = { Protocol: "x-forwarded-proto" } as const;
const Protocol = { Http: "http", Https: "https" } as const;
const LoopbackAddresses = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

@Injectable()
export class OriginGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<IncomingMessage>();
    const forwardedProtocol = req.headers[ProxyHeader.Protocol];
    const trustedProxy = LoopbackAddresses.has(req.socket.remoteAddress ?? "");
    const protocol = trustedProxy && (forwardedProtocol === Protocol.Http || forwardedProtocol === Protocol.Https)
      ? forwardedProtocol : req.socket instanceof TLSSocket ? Protocol.Https : Protocol.Http;
    const sameOrigin = req.headers.origin === `${protocol}://${req.headers.host}`;
    if (req.method !== "GET" && req.headers.origin && !sameOrigin && !appOrigins.includes(req.headers.origin)) throw new ForbiddenException("Nguồn yêu cầu không hợp lệ.");
    return true;
  }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService, private readonly reflector: Reflector) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const user = await this.auth.session(sessionToken(req));
    if (!user) throw new UnauthorizedException("Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.");
    req.user = user;
    const permission = this.reflector.get<string | string[] | undefined>(SecurityKey.Permission, context.getHandler());
    if (permission) {
      const list = Array.isArray(permission) ? permission : [permission];
      if (!list.some(p => user.permissions.includes(p))) throw new ForbiddenException("Bạn không có quyền thực hiện thao tác này.");
    }
    return true;
  }
}
