import { test, expect, apiUrl, loginThroughUi, Ui, Screen } from "../support/fixtures";
import { AdminResource, ApiRoute } from "../../frontend/src/lib/admin-api";

test("chưa đăng nhập: mở URL quản trị chỉ hiển thị form đăng nhập", async ({ page }) => {
  await page.goto(Screen[AdminResource.Users].path);
  await expect(page.getByRole("heading", { name: "Đăng nhập hệ thống kho" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Điều hướng chính" })).toHaveCount(0);
  const denied = await page.request.get(apiUrl(ApiRoute.AdminData));
  expect(denied.status()).toBe(401);
});

test("mật khẩu sai: báo lỗi và giữ form đăng nhập", async ({ page, harness }) => {
  await page.goto(Screen[AdminResource.Users].path);
  await loginThroughUi(page, harness.admin.email, harness.password + "wrong");
  await expect(page.getByRole("alert")).toContainText("Thông tin đăng nhập chưa chính xác");
  await expect(page.getByRole("button", { name: Ui.Login, exact: true })).toBeVisible();
});

test("đăng nhập, giữ phiên sau reload và đăng xuất thực sự", async ({ page, harness }) => {
  await page.goto(Screen[AdminResource.Users].path);
  await loginThroughUi(page, harness.admin.email, harness.password);
  await expect(
    page.getByRole("heading", { name: Screen[AdminResource.Users].title, exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: Screen[AdminResource.Users].title, exact: true }),
  ).toBeVisible();
  await page.locator("header").getByRole("button").filter({ hasText: harness.admin.email }).click();
  await page.getByRole("menuitem", { name: Ui.Logout, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập hệ thống kho" })).toBeVisible();
  expect((await (await page.request.get(apiUrl(ApiRoute.AuthStatus))).json()).user).toBeNull();
  await page.reload();
  await expect(page.getByRole("button", { name: Ui.Login, exact: true })).toBeVisible();
});

test("khóa tài khoản thu hồi phiên đang dùng và chặn đăng nhập lại", async ({ page, harness }) => {
  await page.goto(Screen[AdminResource.Users].path);
  await loginThroughUi(page, harness.staff.email, harness.password);
  await expect(
    page.getByRole("heading", { name: Screen[AdminResource.Users].title, exact: true }),
  ).toBeVisible();
  const response = await harness.api.patch(
    apiUrl(`${ApiRoute.Admin}/${AdminResource.Users}/${harness.staff.id}/${ApiRoute.Active}`),
    { data: { active: false } },
  );
  await expect(response).toBeOK();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Đăng nhập hệ thống kho" })).toBeVisible();
  await loginThroughUi(page, harness.staff.email, harness.password);
  await expect(page.getByRole("alert")).toContainText("tài khoản đã bị khóa");
});
