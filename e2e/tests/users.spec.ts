import {
  test,
  expect,
  openScreen,
  openCreate,
  search,
  save,
  entityRow,
  Ui,
  FieldId,
} from "../support/fixtures";
import { AdminResource, ApiRoute, HttpMethod } from "../../frontend/src/lib/admin-api";

const Resource = AdminResource.Users;

test("thêm người dùng, phân nhóm/ca/kho, xem chi tiết và sửa sau reload", async ({
  adminPage: page,
  harness,
}) => {
  const shift = await harness.createShift();
  const warehouse = await harness.createWarehouse();
  const name = `${harness.prefix} Nhân sự mới`;
  const email = `${harness.prefix.toLowerCase()}_new@test.invalid`;
  await openScreen(page, Resource);
  const dialog = await openCreate(page, Resource);
  await dialog.getByLabel("Tên *", { exact: true }).fill(name);
  await dialog.getByLabel("Email *", { exact: true }).fill(email);
  await dialog.locator(`#${FieldId.Password}`).fill(harness.password);
  await dialog.locator(`#${FieldId.ConfirmPassword}`).fill(harness.password);
  await dialog.getByLabel("Ca làm việc", { exact: true }).click();
  await page
    .getByRole("option", {
      name: `${shift.name} · ${shift.startTime} – ${shift.endTime}`,
      exact: true,
    })
    .click();
  await dialog.getByRole("checkbox", { name: harness.readerGroup.name, exact: true }).check();
  await dialog
    .getByRole("checkbox", { name: `${warehouse.code} · ${warehouse.name}`, exact: true })
    .check();
  const id = await save(page, harness, Resource);
  await search(page, Resource, email);
  await expect(entityRow(page, name)).toContainText(shift.name);
  await expect(entityRow(page, name)).toContainText(warehouse.name);
  await expect(entityRow(page, name)).toContainText(harness.readerGroup.name);
  await entityRow(page, name)
    .getByRole("button", { name: `Xem ${name}`, exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name, exact: true }).getByLabel("Email *", { exact: true }),
  ).toHaveValue(email);
  await page.getByRole("dialog").getByRole("button", { name: Ui.Close, exact: true }).click();
  await entityRow(page, name)
    .getByRole("button", { name: `Sửa ${name}`, exact: true })
    .click();
  const editedName = `${harness.prefix} Nhân sự đã sửa`;
  await page.getByRole("dialog").getByLabel("Tên *", { exact: true }).fill(editedName);
  await save(page, harness, Resource, HttpMethod.Put);
  await page.reload();
  await search(page, Resource, email);
  await expect(entityRow(page, editedName)).toBeVisible();
  const user = (await harness.data()).users.find((user) => user.id === id)!;
  expect(user.groupIds).toEqual([harness.readerGroup.id]);
  expect(user.shiftId).toBe(shift.id);
  expect(user.warehouseIds).toEqual([warehouse.id]);
});

test("khóa/mở tài khoản từ danh sách và lọc theo nhóm, ca, trạng thái", async ({
  adminPage: page,
  harness,
}) => {
  const shift = await harness.createShift();
  await harness.updateStaff({ shiftId: shift.id });
  await openScreen(page, Resource);
  await search(page, Resource, harness.staff.email);
  const row = entityRow(page, harness.staff.name);
  const active = row.getByRole("switch", { name: `Kích hoạt ${harness.staff.name}`, exact: true });
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith(`${harness.staff.id}/${ApiRoute.Active}`) &&
      r.request().method() === HttpMethod.Patch,
  );
  await expect(active).toBeChecked();
  await active.click();
  expect((await response).status()).toBe(200);
  await expect(active).not.toBeChecked();
  await expect(row).toContainText("Đã khóa");
  await page.getByRole("combobox").filter({ hasText: "Tất cả nhóm" }).click();
  await page.getByRole("option", { name: harness.readerGroup.name, exact: true }).click();
  await page.getByRole("combobox").filter({ hasText: "Tất cả ca" }).click();
  await page.getByRole("option", { name: shift.name, exact: true }).click();
  await page.getByRole("combobox").filter({ hasText: "Tất cả trạng thái" }).click();
  await page.getByRole("option", { name: "Đã khóa", exact: true }).click();
  await page.getByRole("button", { name: Ui.Search, exact: true }).click();
  await expect(row).toBeVisible();
  const restored = page.waitForResponse(
    (r) =>
      r.url().endsWith(`${harness.staff.id}/${ApiRoute.Active}`) &&
      r.request().method() === HttpMethod.Patch,
  );
  await expect(active).not.toBeChecked();
  await active.click();
  expect((await restored).status()).toBe(200);
  await expect(row).toHaveCount(0);
  expect((await harness.data()).users.find((user) => user.id === harness.staff.id)!.active).toBe(
    true,
  );
});

test("không cho tự khóa tài khoản đang đăng nhập", async ({ adminPage: page, harness }) => {
  await openScreen(page, Resource);
  await search(page, Resource, harness.admin.email);
  await expect(entityRow(page, harness.admin.name).getByRole("switch")).toBeDisabled();
});

test("email trùng: API trả 409, form báo lỗi và giữ dữ liệu đã nhập", async ({
  adminPage: page,
  harness,
}) => {
  await openScreen(page, Resource);
  const dialog = await openCreate(page, Resource);
  const name = `${harness.prefix} Email trùng`;
  await dialog.getByLabel("Tên *", { exact: true }).fill(name);
  await dialog.getByLabel("Email *", { exact: true }).fill(harness.staff.email);
  await dialog.locator(`#${FieldId.Password}`).fill(harness.password);
  await dialog.locator(`#${FieldId.ConfirmPassword}`).fill(harness.password);
  const response = page.waitForResponse(
    (r) => r.url().endsWith(`/admin/${Resource}`) && r.request().method() === HttpMethod.Post,
  );
  await dialog.getByRole("button", { name: Ui.Save, exact: true }).click();
  expect((await response).status()).toBe(409);
  await expect(dialog.getByRole("alert")).toContainText("đã tồn tại");
  await expect(dialog.getByLabel("Tên *", { exact: true })).toHaveValue(name);
});

test("mật khẩu xác nhận không khớp: không lưu người dùng", async ({ adminPage: page, harness }) => {
  await openScreen(page, Resource);
  const dialog = await openCreate(page, Resource);
  await dialog.getByLabel("Tên *", { exact: true }).fill(`${harness.prefix} Sai xác nhận`);
  await dialog
    .getByLabel("Email *", { exact: true })
    .fill(`${harness.prefix.toLowerCase()}_mismatch@test.invalid`);
  await dialog.locator(`#${FieldId.Password}`).fill(harness.password);
  await dialog.locator(`#${FieldId.ConfirmPassword}`).fill(harness.password + "different");
  await dialog.getByRole("button", { name: Ui.Save, exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Mật khẩu nhập lại không khớp");
  expect(
    (await harness.data()).users.filter((user) => user.email.endsWith("_mismatch@test.invalid")),
  ).toHaveLength(0);
});
