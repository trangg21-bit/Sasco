import {
  test as base,
  expect,
  type APIRequestContext,
  type Page,
  type APIResponse,
  type Response,
} from "@playwright/test";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import {
  AdminResource,
  ApiRoute,
  AppRoute,
  HttpMethod,
  Permission,
  WarehouseType,
  type AdminData,
  type AdminUser,
} from "../../frontend/src/lib/admin-api";
import { TestOrigin } from "../playwright.config";

loadEnvFile(fileURLToPath(new URL("../../backend/.env", import.meta.url)));

export const Screen = {
  [AdminResource.Users]: { title: "Người dùng", singular: "người dùng", path: AppRoute.Users },
  [AdminResource.Groups]: {
    title: "Nhóm người dùng",
    singular: "nhóm người dùng",
    path: AppRoute.Groups,
  },
  [AdminResource.Shifts]: { title: "Ca làm việc", singular: "ca làm việc", path: AppRoute.Shifts },
  [AdminResource.Warehouses]: {
    title: "Kho/cửa hàng",
    singular: "kho/cửa hàng",
    path: AppRoute.Warehouses,
  },
} as const;
export const apiUrl = (path: string) => `${TestOrigin.Backend}${path}`;
export const Ui = {
  Save: "Lưu",
  Cancel: "Hủy",
  Search: "Tìm kiếm",
  Close: "Đóng",
  Login: "Đăng nhập",
  Logout: "Đăng xuất",
} as const;
export const FieldId = {
  Name: "entity-name",
  Email: "entity-email",
  Password: "entity-password",
  ConfirmPassword: "entity-confirm-password",
  Code: "entity-code",
  Description: "entity-description",
  Start: "entity-start",
  End: "entity-end",
  Address: "entity-address",
} as const;
const TestPrefix = "PW_";
const DatabaseTable = {
  [AdminResource.Users]: "sasco.users",
  [AdminResource.Groups]: "sasco.groups",
  [AdminResource.Shifts]: "sasco.shifts",
  [AdminResource.Warehouses]: "sasco.warehouses",
} as const;

export class Harness {
  readonly prefix = `${TestPrefix}${randomBytes(6).toString("hex")}`;
  readonly password = randomBytes(24).toString("base64url");
  readonly admin = {
    id: randomUUID(),
    name: `${this.prefix} Quản trị test`,
    email: `${this.prefix.toLowerCase()}_admin@test.invalid`,
  };
  readonly staff = {
    id: randomUUID(),
    name: `${this.prefix} Nhân viên test`,
    email: `${this.prefix.toLowerCase()}_staff@test.invalid`,
  };
  readonly adminGroup = { id: randomUUID(), name: `${this.prefix} Nhóm quản trị` };
  readonly readerGroup = { id: randomUUID(), name: `${this.prefix} Nhóm chỉ xem` };
  private readonly ids = new Map<AdminResource, Set<string>>(
    Object.values(AdminResource).map((resource) => [resource, new Set()]),
  );
  private readonly emails = new Set<string>();

  constructor(
    readonly pool: Pool,
    readonly api: APIRequestContext,
  ) {}

  async seed() {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query(
        `SELECT 1 FROM sasco.users u JOIN sasco.user_groups ug ON ug.user_id=u.id JOIN sasco.groups g ON g.id=ug.group_id WHERE u.active AND g.system LIMIT 1`,
      );
      if (!existing.rowCount)
        throw new Error("Cần có quản trị viên hệ thống thật trước khi seed E2E.");
      for (const [group, permissions] of [
        [this.adminGroup, Object.values(Permission)],
        [this.readerGroup, [Permission.UsersRead]],
      ] as const) {
        this.track(AdminResource.Groups, group.id);
        await client.query("INSERT INTO sasco.groups(id,name,permissions) VALUES ($1,$2,$3)", [
          group.id,
          group.name,
          permissions,
        ]);
      }
      const salt = randomBytes(16).toString("hex");
      const passwordHash = `${salt}:${scryptSync(this.password, salt, 64).toString("hex")}`;
      for (const [user, group] of [
        [this.admin, this.adminGroup],
        [this.staff, this.readerGroup],
      ] as const) {
        this.track(AdminResource.Users, user.id);
        this.emails.add(user.email);
        await client.query(
          "INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,$2,$3,$4)",
          [user.id, user.name, user.email, passwordHash],
        );
        await client.query("INSERT INTO sasco.user_groups(user_id,group_id) VALUES ($1,$2)", [
          user.id,
          group.id,
        ]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    const login = await this.api.post(apiUrl(ApiRoute.Login), {
      data: { email: this.admin.email, password: this.password },
    });
    await expect(login).toBeOK();
  }

  track(resource: AdminResource, id: string) {
    this.ids.get(resource)!.add(id);
  }

  async data(): Promise<AdminData> {
    const response = await this.api.get(apiUrl(ApiRoute.AdminData));
    await expect(response).toBeOK();
    return response.json();
  }

  async create(resource: AdminResource, input: object): Promise<string> {
    const response = await this.api.post(apiUrl(`${ApiRoute.Admin}/${resource}`), { data: input });
    return this.capture(resource, response);
  }

  async capture(resource: AdminResource, response: APIResponse | Response): Promise<string> {
    const body = await response.json();
    if (response.ok() && body.id) this.track(resource, body.id);
    expect(
      response.ok(),
      `API ${resource} trả ${response.status()}: ${body.message ?? ""}`,
    ).toBeTruthy();
    expect(body.id).toBeTruthy();
    return body.id;
  }

  async createShift() {
    const input = {
      code: `${this.prefix}_CA`.toUpperCase(),
      name: `${this.prefix} Ca sáng`,
      startTime: "08:00",
      endTime: "16:00",
      description: "Ca phục vụ E2E",
    };
    return { ...input, id: await this.create(AdminResource.Shifts, input) };
  }

  async createWarehouse() {
    const input = {
      code: `${this.prefix}_KHO`.toUpperCase(),
      name: `${this.prefix} Kho test`,
      type: WarehouseType.Warehouse,
      address: "Địa chỉ E2E",
      active: true,
      userIds: [],
    };
    return { ...input, id: await this.create(AdminResource.Warehouses, input) };
  }

  async updateStaff(overrides: Partial<AdminUser>) {
    const staff = (await this.data()).users.find((user) => user.id === this.staff.id)!;
    const { id, lastLogin: _lastLogin, ...body } = staff;
    const response = await this.api.put(apiUrl(`${ApiRoute.Admin}/${AdminResource.Users}/${id}`), {
      data: { ...body, ...overrides },
    });
    await expect(response).toBeOK();
  }

  async cleanup() {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const userIds = [...this.ids.get(AdminResource.Users)!];
      // Include emails of UI-created test users before removing their rows.
      const users = await client.query("SELECT email FROM sasco.users WHERE id=ANY($1::uuid[])", [
        userIds,
      ]);
      for (const user of users.rows) this.emails.add(user.email);
      await client.query("DELETE FROM sasco.login_attempts WHERE email=ANY($1::text[])", [
        [...this.emails],
      ]);
      for (const resource of [
        AdminResource.Users,
        AdminResource.Groups,
        AdminResource.Shifts,
        AdminResource.Warehouses,
      ]) {
        await client.query(`DELETE FROM ${DatabaseTable[resource]} WHERE id=ANY($1::uuid[])`, [
          [...this.ids.get(resource)!],
        ]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

export const test = base.extend<{ harness: Harness; adminPage: Page }>({
  harness: async ({ playwright }, use) => {
    const pool = new Pool({ connectionTimeoutMillis: 10_000, max: 2 });
    const api = await playwright.request.newContext({ baseURL: TestOrigin.Backend + "/" });
    const harness = new Harness(pool, api);
    try {
      await harness.seed();
      await use(harness);
    } finally {
      try {
        await harness.cleanup();
      } finally {
        await api.dispose();
        await pool.end();
      }
    }
  },
  adminPage: async ({ page, harness }, use) => {
    const pending: Promise<void>[] = [];
    const captureCreatedRecord = (response: Response) => {
      if (!response.ok() || response.request().method() !== HttpMethod.Post) return;
      const url = new URL(response.url());
      const resource = Object.values(AdminResource).find(
        (resource) => url.pathname === `/api${ApiRoute.Admin}/${resource}`,
      );
      if (!resource || url.origin !== new URL(TestOrigin.Backend).origin) return;
      pending.push(
        response.json().then((body) => {
          if (body.id) harness.track(resource, body.id);
        }),
      );
    };
    page.on("response", captureCreatedRecord);
    await page.context().addCookies((await harness.api.storageState()).cookies);
    try {
      await use(page);
    } finally {
      page.off("response", captureCreatedRecord);
      await Promise.all(pending);
    }
  },
});
export { expect };

export async function loginThroughUi(page: Page, email: string, password: string) {
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: Ui.Login, exact: true }).click();
}
export async function openScreen(page: Page, resource: AdminResource) {
  await page.goto(Screen[resource].path);
  await expect(
    page.getByRole("heading", { name: Screen[resource].title, exact: true }),
  ).toBeVisible();
  await expect(page.getByPlaceholder(`Tìm ${Screen[resource].singular}`)).toBeVisible();
}
export async function search(page: Page, resource: AdminResource, value: string) {
  await page.getByPlaceholder(`Tìm ${Screen[resource].singular}`).fill(value);
  await page.getByRole("button", { name: Ui.Search, exact: true }).click();
}
export const entityRow = (page: Page, name: string) =>
  page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
export async function expectReadOnlyDetails(page: Page, name: string, canEdit = true) {
  const dialog = page.getByRole("dialog", { name, exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: Ui.Save, exact: true })).toHaveCount(0);
  await expect(dialog.locator('input[type="password"]')).toHaveCount(0);
  const controls = dialog.locator(
    'input, textarea, button[role="combobox"], button[role="checkbox"], button[role="switch"]',
  );
  expect(await controls.count()).toBeGreaterThan(0);
  for (const control of await controls.all()) await expect(control).toBeDisabled();
  const edit = dialog.getByRole("button", { name: "Chỉnh sửa", exact: true });
  if (canEdit) await expect(edit).toBeEnabled();
  else await expect(edit).toHaveCount(0);
  return dialog;
}
export async function openCreate(page: Page, resource: AdminResource) {
  const name = `Thêm ${Screen[resource].singular}`;
  await page.getByRole("button", { name, exact: true }).click();
  const dialog = page.getByRole("dialog", { name, exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}
export async function save(
  page: Page,
  harness: Harness,
  resource: AdminResource,
  method: string = HttpMethod.Post,
) {
  const responsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname.startsWith(`/api${ApiRoute.Admin}/${resource}`) &&
      response.request().method() === method
    );
  });
  await page.getByRole("dialog").getByRole("button", { name: Ui.Save, exact: true }).click();
  const response = await responsePromise;
  const id = await harness.capture(resource, response);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return id;
}
