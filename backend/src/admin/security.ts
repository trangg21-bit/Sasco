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
  const fromCookie = req.headers.cookie?.split(";").map(v => v.trim()).find(v => v.startsWith(prefix))?.slice(prefix.length);
  if (fromCookie) return fromCookie;
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) return auth.slice(7).trim();
  return "";
}
export const RequirePermission = (...permissions: string[]) => SetMetadata(SecurityKey.Permission, permissions);
const ProxyHeader = { Protocol: "x-forwarded-proto" } as const;
const Protocol = { Http: "http", Https: "https" } as const;
const LoopbackAddresses = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

@Injectable()
export class OriginGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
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
