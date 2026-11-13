import { Body, Controller, Get, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";
import { AuthService } from "./auth.service";
import { identitySchema, loginSchema } from "./contracts";
import { AuthRoute, SecurityKey } from "./keys";
import { OriginGuard, sessionToken } from "./security";

const SessionMaxAge = 8 * 60 * 60;
function setSessionCookie(response: ServerResponse, token: string, maxAge: number) {
  response.setHeader("Set-Cookie", `${SecurityKey.SessionCookie}=${token}; HttpOnly; Path=/api; SameSite=Lax; Max-Age=${maxAge}${process.env.COOKIE_SECURE === "true" ? "; Secure" : ""}`);
  response.setHeader("Cache-Control", "no-store");
}

@Controller(AuthRoute.Root)
@UseGuards(OriginGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get(AuthRoute.Status)
  async status(@Req() req: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    response.setHeader("Cache-Control", "no-store");
    return { needsSetup: await this.auth.needsSetup(), user: await this.auth.session(sessionToken(req)) };
  }

  @Post(AuthRoute.Setup)
  async setup(@Body() body: unknown, @Res({ passthrough: true }) response: ServerResponse) {
    const session = await this.auth.setup(identitySchema.parse(body));
    setSessionCookie(response, session.token, SessionMaxAge);
    return { user: session.user };
  }

  @Post(AuthRoute.Login)
  async login(@Body() body: unknown, @Res({ passthrough: true }) response: ServerResponse) {
    const input = loginSchema.parse(body);
    const session = await this.auth.login(input.email, input.password);
    setSessionCookie(response, session.token, SessionMaxAge);
    return { user: session.user };
  }

  @Post(AuthRoute.Logout)
  async logout(@Req() req: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    await this.auth.logout(sessionToken(req));
    setSessionCookie(response, "", 0);
    return { success: true };
  }
}
