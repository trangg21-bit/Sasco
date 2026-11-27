import { Body, Controller, Get, Post, Put, Req, Res, UnauthorizedException, UseGuards } from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";
import { AuthService } from "./auth.service";
import { avatarSchema, changePasswordSchema, identitySchema, loginSchema, preferredWarehouseSchema, updateProfileSchema } from "./contracts";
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

  @Get(AuthRoute.Profile)
  async profile(@Req() req: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    response.setHeader("Cache-Control", "no-store");
    const user = await this.auth.session(sessionToken(req));
    if (!user) throw new UnauthorizedException("Phiên đăng nhập đã hết hạn.");
    return this.auth.profile(user.id);
  }

  @Get(AuthRoute.ProfileWarehouses)
  async profileWarehouses(@Req() req: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    response.setHeader("Cache-Control", "no-store");
    const user = await this.auth.session(sessionToken(req));
    if (!user) throw new UnauthorizedException("Phiên đăng nhập đã hết hạn.");
    return this.auth.profileWarehouses(user);
  }

  @Put(AuthRoute.Profile)
  async updateProfile(@Req() req: IncomingMessage, @Body() body: unknown) {
    const user = await this.auth.session(sessionToken(req));
    if (!user) throw new UnauthorizedException("Phiên đăng nhập đã hết hạn.");
    return this.auth.updateProfile(user.id, updateProfileSchema.parse(body).name);
  }

  @Put(AuthRoute.PreferredWarehouse)
  async preferredWarehouse(@Req() req: IncomingMessage, @Body() body: unknown) {
    const user = await this.auth.session(sessionToken(req));
    if (!user) throw new UnauthorizedException("Phiên đăng nhập đã hết hạn.");
    return this.auth.setPreferredWarehouse(user.id, preferredWarehouseSchema.parse(body).warehouseId);
  }

  @Put(AuthRoute.Avatar)
  async avatar(@Req() req: IncomingMessage, @Body() body: unknown) {
    const user = await this.auth.session(sessionToken(req));
    if (!user) throw new UnauthorizedException("Phiên đăng nhập đã hết hạn.");
    return this.auth.setAvatar(user.id, avatarSchema.parse(body).avatar);
  }

  @Put(AuthRoute.Password)
  async password(@Req() req: IncomingMessage, @Body() body: unknown) {
    const token = sessionToken(req);
    const user = await this.auth.session(token);
    if (!user) throw new UnauthorizedException("Phiên đăng nhập đã hết hạn.");
    const input = changePasswordSchema.parse(body);
    return this.auth.changePassword(user.id, token, input.currentPassword, input.newPassword);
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
  // Logout uses the same session for browser cookies and mobile Bearer tokens.
  async logout(@Req() req: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    await this.auth.logout(sessionToken(req));
    setSessionCookie(response, "", 0);
    return { success: true };
  }

  @Post(AuthRoute.MobileLogin)
  async mobileLogin(@Body() body: unknown, @Res({ passthrough: true }) response: ServerResponse) {
    const input = loginSchema.parse(body);
    const session = await this.auth.login(input.email, input.password);
    response.setHeader("Cache-Control", "no-store");
    return { user: session.user, token: session.token };
  }
}
