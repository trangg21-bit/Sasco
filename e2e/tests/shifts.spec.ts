import {
  test,
  expect,
  openScreen,
  openCreate,
  search,
  save,
  entityRow,
  Ui,
} from "../support/fixtures";
import { AdminResource, HttpMethod } from "../../frontend/src/lib/admin-api";

const Resource = AdminResource.Shifts;

test("thêm ca qua đêm, tìm kiếm, chi tiết, sửa và xóa có xác nhận", async ({
  adminPage: page,
  harness,
}) => {
  const name = `${harness.prefix} Ca đêm`;
  const code = `${harness.prefix}_NIGHT`.toUpperCase();
  await openScreen(page, Resource);
  const dialog = await openCreate(page, Resource);
  await dialog.getByLabel("Tên *", { exact: true }).fill(name);
  await dialog.getByLabel("Mã *", { exact: true }).fill(code);
  await dialog.getByLabel("Giờ bắt đầu *", { exact: true }).fill("22:00");
  await dialog.getByLabel("Giờ kết thúc *", { exact: true }).fill("06:00");
  await dialog.getByLabel("Mô tả", { exact: true }).fill("Kiểm thử ca qua đêm");
  const id = await save(page, harness, Resource);
  await search(page, Resource, code);
  await expect(entityRow(page, name)).toContainText("22:00 – 06:00 (+1 ngày)");
  await entityRow(page, name)
    .getByRole("button", { name: `Xem ${name}`, exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name, exact: true }).getByLabel("Mã *", { exact: true }),
  ).toHaveValue(code);
  await page.getByRole("dialog").getByRole("button", { name: Ui.Close, exact: true }).click();
  await entityRow(page, name)
    .getByRole("button", { name: `Sửa ${name}`, exact: true })
    .click();
  await page.getByRole("dialog").getByLabel("Giờ bắt đầu *", { exact: true }).fill("21:00");
  await save(page, harness, Resource, HttpMethod.Put);
  await page.reload();
  await search(page, Resource, code);
  await expect(entityRow(page, name)).toContainText("21:00 – 06:00 (+1 ngày)");
  await entityRow(page, name)
    .getByRole("button", { name: `Xóa ${name}`, exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Xóa ca làm việc?", exact: true })
    .getByRole("button", { name: Ui.Cancel, exact: true })
    .click();
  await expect(entityRow(page, name)).toBeVisible();
  await entityRow(page, name)
    .getByRole("button", { name: `Xóa ${name}`, exact: true })
    .click();
  const response = page.waitForResponse(
    (r) => r.url().endsWith(`/${Resource}/${id}`) && r.request().method() === HttpMethod.Delete,
  );
  await page.getByRole("dialog").getByRole("button", { name: "Xóa ca", exact: true }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(entityRow(page, name)).toHaveCount(0);
  expect((await harness.data()).shifts.some((shift) => shift.id === id)).toBe(false);
});

test("giờ bắt đầu trùng giờ kết thúc: báo lỗi, không tạo ca", async ({
  adminPage: page,
  harness,
}) => {
  await openScreen(page, Resource);
  const dialog = await openCreate(page, Resource);
  await dialog.getByLabel("Tên *", { exact: true }).fill(`${harness.prefix} Ca sai`);
  await dialog.getByLabel("Mã *", { exact: true }).fill(`${harness.prefix}_INVALID`);
  await dialog.getByLabel("Giờ bắt đầu *", { exact: true }).fill("08:00");
  await dialog.getByLabel("Giờ kết thúc *", { exact: true }).fill("08:00");
  const response = page.waitForResponse(
    (r) => r.url().endsWith(`/admin/${Resource}`) && r.request().method() === HttpMethod.Post,
  );
  await dialog.getByRole("button", { name: Ui.Save, exact: true }).click();
  expect((await response).status()).toBe(400);
  await expect(dialog.getByRole("alert")).toContainText("Giờ bắt đầu và kết thúc phải khác nhau");
});

test("ca đang phân cho người dùng không được xóa", async ({ adminPage: page, harness }) => {
  const shift = await harness.createShift();
  await harness.updateStaff({ shiftId: shift.id });
  await openScreen(page, Resource);
  await search(page, Resource, shift.code);
  await entityRow(page, shift.name)
    .getByRole("button", { name: `Xóa ${shift.name}`, exact: true })
    .click();
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith(`/${Resource}/${shift.id}`) && r.request().method() === HttpMethod.Delete,
  );
  await page.getByRole("dialog").getByRole("button", { name: "Xóa ca", exact: true }).click();
  expect((await response).status()).toBe(409);
  await expect(page.getByRole("dialog", { name: "Xóa ca làm việc?", exact: true })).toBeVisible();
  expect((await harness.data()).shifts.some((item) => item.id === shift.id)).toBe(true);
});
