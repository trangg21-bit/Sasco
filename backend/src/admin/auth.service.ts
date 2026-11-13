import { ConflictException, HttpException, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database.service";
import { permissionKeys, SessionUser } from "./contracts";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt);
  return `${salt}:${key.toString("hex")}`;
}
function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, 64, (error, key) => error ? reject(error) : resolve(key)));
}

@Injectable()
export class AuthService {
  constructor(private readonly db: DatabaseService) {}

  async needsSetup() {
    const result = await this.db.pool.query("SELECT EXISTS(SELECT 1 FROM sasco.users) AS exists");
    return !result.rows[0].exists;
  }

  async setup(input: { name: string; email: string; password: string }) {
    const passwordHash = await hashPassword(input.password);
    const userId = randomUUID();
    await this.db.transaction(async client => {
      const existing = await client.query("SELECT id FROM sasco.users LIMIT 1");
      if (existing.rowCount) throw new ConflictException("Hệ thống đã được khởi tạo. Vui lòng đăng nhập.");
      const groupId = randomUUID();
      await client.query("INSERT INTO sasco.groups(id,name,description,permissions,system) VALUES ($1,$2,$3,$4,true)",
        [groupId, "Quản trị hệ thống", "Nhóm quản trị hệ thống, luôn giữ ít nhất một tài khoản hoạt động.", permissionKeys]);
      await client.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,$2,$3,$4)", [userId, input.name, input.email, passwordHash]);
      await client.query("INSERT INTO sasco.user_groups(user_id,group_id) VALUES ($1,$2)", [userId, groupId]);
    });
    return this.newSession(userId);
  }

  async login(email: string, password: string) {
    const attempts = await this.db.pool.query(`INSERT INTO sasco.login_attempts(email,attempts,window_start)
      VALUES ($1,1,now()) ON CONFLICT(email) DO UPDATE SET
      attempts = CASE WHEN sasco.login_attempts.window_start < now() - interval '15 minutes' THEN 1 ELSE sasco.login_attempts.attempts + 1 END,
      window_start = CASE WHEN sasco.login_attempts.window_start < now() - interval '15 minutes' THEN now() ELSE sasco.login_attempts.window_start END
      RETURNING attempts`, [email]);
    if (attempts.rows[0].attempts > 10) throw new HttpException("Thử đăng nhập quá nhiều lần. Vui lòng chờ 15 phút.", 429);
    const result = await this.db.pool.query("SELECT id,password_hash,active FROM sasco.users WHERE lower(email)=$1", [email]);
    const user = result.rows[0];
    // Equal password work for unknown accounts; never store plaintext passwords.
    const salt = user ? user.password_hash.split(":")[0] : "00000000000000000000000000000000";
    const actual = await derive(password, salt);
    const expected = user ? Buffer.from(user.password_hash.split(":")[1], "hex") : Buffer.alloc(64);
    if (!timingSafeEqual(actual, expected) || !user || !user.active) throw new UnauthorizedException("Email hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa.");
    await this.db.pool.query("DELETE FROM sasco.login_attempts WHERE email=$1", [email]);
    return this.newSession(user.id);
  }

  private async newSession(userId: string) {
    const token = randomBytes(32).toString("hex");
    await this.db.pool.query("DELETE FROM sasco.sessions WHERE expires_at < now()");
    await this.db.pool.query("INSERT INTO sasco.sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '8 hours')", [hashToken(token), userId]);
    await this.db.pool.query("UPDATE sasco.users SET last_login=now() WHERE id=$1", [userId]);
    return { token, user: await this.session(token) };
  }

  async session(token: string): Promise<SessionUser | null> {
    if (!/^[a-f0-9]{64}$/.test(token)) return null;
    const result = await this.db.pool.query(`SELECT u.id,u.name,u.email,u.active,u.shift_id AS "shiftId",u.last_login AS "lastLogin",
      ARRAY(SELECT group_id FROM sasco.user_groups WHERE user_id=u.id) AS "groupIds",
      ARRAY(SELECT warehouse_id FROM sasco.user_warehouses WHERE user_id=u.id) AS "warehouseIds",
      ARRAY(SELECT DISTINCT unnest(g.permissions) FROM sasco.groups g JOIN sasco.user_groups ug ON ug.group_id=g.id WHERE ug.user_id=u.id) AS permissions
      FROM sasco.sessions s JOIN sasco.users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active`, [hashToken(token)]);
    return result.rows[0] ?? null;
  }

  async logout(token: string) { await this.db.pool.query("DELETE FROM sasco.sessions WHERE token_hash=$1", [hashToken(token)]); }
}
