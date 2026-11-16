import { BadRequestException, ConflictException, HttpException, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database.service";
import { permissionKeys, SessionUser, UserProfile } from "./contracts";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt);
  return `${salt}:${key.toString("hex")}`;
}
function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, 64, (error, key) => error ? reject(error) : resolve(key)));
}

/** So khớp mật khẩu với chuỗi `salt:hash` đã lưu, theo thời gian không đổi. */
async function matchesPassword(stored: string, password: string) {
  const [salt = "", hash = ""] = stored.split(":");
  return timingSafeEqual(await derive(password, salt), Buffer.from(hash, "hex"));
}

const PASSWORD_ATTEMPTS = { Limit: 5, Window: "15 minutes" } as const;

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

  /** Thông tin cá nhân của người dùng: ca làm việc, nhóm và kho / cửa hàng được gán. */
  async profile(userId: string): Promise<UserProfile> {
    const [user, groups, warehouses] = await Promise.all([
      this.db.pool.query(`SELECT u.name, u.email, u.active, u.last_login AS "lastLogin", u.created_at AS "createdAt", u.avatar,
          s.code AS "shiftCode", s.name AS "shiftName", s.start_time AS "startTime", s.end_time AS "endTime"
        FROM sasco.users u LEFT JOIN sasco.shifts s ON s.id = u.shift_id WHERE u.id = $1`, [userId]),
      this.db.pool.query(`SELECT g.name, g.description FROM sasco.user_groups ug JOIN sasco.groups g ON g.id = ug.group_id
        WHERE ug.user_id = $1 ORDER BY g.name`, [userId]),
      this.db.pool.query(`SELECT w.code, w.name, w.type FROM sasco.user_warehouses uw JOIN sasco.warehouses w ON w.id = uw.warehouse_id
        WHERE uw.user_id = $1 ORDER BY w.type, w.name`, [userId]),
    ]);
    const u = user.rows[0];
    return {
      name: u.name, email: u.email, active: u.active, lastLogin: u.lastLogin, createdAt: u.createdAt, avatar: u.avatar,
      shift: u.shiftCode ? { code: u.shiftCode, name: u.shiftName, startTime: u.startTime, endTime: u.endTime } : null,
      groups: groups.rows, warehouses: warehouses.rows,
    };
  }

  /** Đặt hoặc xóa (null) ảnh đại diện của chính người dùng. */
  async setAvatar(userId: string, avatar: string | null) {
    await this.db.pool.query("UPDATE sasco.users SET avatar=$2 WHERE id=$1", [userId, avatar]);
    return { avatar };
  }

  /**
   * Người dùng tự đổi mật khẩu: kiểm tra mật khẩu hiện tại (giới hạn số lần thử), đặt mật khẩu mới
   * và đăng xuất mọi phiên khác, chỉ giữ phiên đang dùng.
   */
  async changePassword(userId: string, currentToken: string, currentPassword: string, newPassword: string) {
    const key = `password:${userId}`;
    const attempts = await this.db.pool.query(`INSERT INTO sasco.login_attempts(email,attempts,window_start)
      VALUES ($1,1,now()) ON CONFLICT(email) DO UPDATE SET
      attempts = CASE WHEN sasco.login_attempts.window_start < now() - interval '${PASSWORD_ATTEMPTS.Window}' THEN 1 ELSE sasco.login_attempts.attempts + 1 END,
      window_start = CASE WHEN sasco.login_attempts.window_start < now() - interval '${PASSWORD_ATTEMPTS.Window}' THEN now() ELSE sasco.login_attempts.window_start END
      RETURNING attempts`, [key]);
    if (attempts.rows[0].attempts > PASSWORD_ATTEMPTS.Limit) throw new HttpException("Nhập sai mật khẩu quá nhiều lần. Vui lòng chờ 15 phút.", 429);
    const stored = (await this.db.pool.query("SELECT password_hash FROM sasco.users WHERE id=$1", [userId])).rows[0]?.password_hash as string | undefined;
    // Trả 400 (không phải 401) để giao diện không hiểu nhầm là hết phiên đăng nhập.
    if (!stored || !(await matchesPassword(stored, currentPassword))) throw new BadRequestException("Mật khẩu hiện tại không đúng.");
    if (await matchesPassword(stored, newPassword)) throw new BadRequestException("Mật khẩu mới phải khác mật khẩu hiện tại.");
    const hash = await hashPassword(newPassword);
    await this.db.transaction(async client => {
      await client.query("UPDATE sasco.users SET password_hash=$2 WHERE id=$1", [userId, hash]);
      await client.query("DELETE FROM sasco.sessions WHERE user_id=$1 AND token_hash<>$2", [userId, hashToken(currentToken)]);
      await client.query("DELETE FROM sasco.login_attempts WHERE email=$1", [key]);
    });
    return { success: true };
  }

  async logout(token: string) { await this.db.pool.query("DELETE FROM sasco.sessions WHERE token_hash=$1", [hashToken(token)]); }
}
