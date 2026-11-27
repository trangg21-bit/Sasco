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
import { AdminResource, HttpMethod, WarehouseType } from "../../frontend/src/lib/admin-api";

const Resource = AdminResource.Warehouses;

test("thêm cửa hàng, gán nhân sự, xem chi tiết, sửa và lưu trạng thái", async ({
  adminPage: page,
  harness,
}) => {
  const name = `${harness.prefix} Cửa hàng test`;
  const code = `${harness.prefix}_STORE`.toUpperCase();
  await openScreen(page, Resource);
  const dialog = await openCreate(page, Resource);
  await dialog.getByLabel("Tên *", { exact: true }).fill(name);
  await dialog.getByLabel("Mã *", { exact: true }).fill(code);
  await dialog.getByLabel("Loại *", { exact: true }).click();
  await page.getByRole("option", { name: "Cửa hàng", exact: true }).click();
  await dialog.getByLabel("Địa chỉ", { exact: true }).fill("Ga quốc tế, khu vực kiểm thử");
  await dialog
    .getByRole("checkbox", { name: `${harness.staff.name} · ${harness.staff.email}`, exact: true })
    .check();
  const id = await save(page, harness, Resource);
  await search(page, Resource, code);
  await expect(entityRow(page, name)).toContainText("Cửa hàng");
  await entityRow(page, name)
    .getByRole("button", { name: `Xem ${name}`, exact: true })
    .click();
  const detail = page.getByRole("dialog", { name, exact: true });
  await expect(detail).toContainText(harness.staff.name);
  await expect(detail.getByLabel("Địa chỉ", { exact: true })).toHaveValue(
    "Ga quốc tế, khu vực kiểm thử",
  );
  await detail.getByRole("button", { name: Ui.Close, exact: true }).click();
  await entityRow(page, name)
    .getByRole("button", { name: `Sửa ${name}`, exact: true })
    .click();
  const edit = page.getByRole("dialog");
  await edit.getByLabel("Địa chỉ", { exact: true }).fill("Địa chỉ cửa hàng đã cập nhật");
  await edit.getByRole("switch", { name: "Đang hoạt động", exact: true }).uncheck();
  await save(page, harness, Resource, HttpMethod.Put);
  await page.reload();
  await search(page, Resource, code);
  await expect(entityRow(page, name)).toContainText("Tạm ngưng");
  await expect(entityRow(page, name)).toContainText("Địa chỉ cửa hàng đã cập nhật");
  const data = await harness.data();
  const warehouse = data.warehouses.find((item) => item.id === id)!;
  expect(warehouse.type).toBe(WarehouseType.Store);
  expect(warehouse.userIds).toEqual([harness.staff.id]);
  expect(data.users.find((user) => user.id === harness.staff.id)!.warehouseIds).toContain(id);
});

test("mã kho trùng: báo lỗi và không thêm bản ghi thứ hai", async ({
  adminPage: page,
  harness,
}) => {
  const warehouse = await harness.createWarehouse();
  await openScreen(page, Resource);
  const dialog = await openCreate(page, Resource);
  await dialog.getByLabel("Tên *", { exact: true }).fill(`${harness.prefix} Kho trùng mã`);
  await dialog.getByLabel("Mã *", { exact: true }).fill(warehouse.code);
  const response = page.waitForResponse(
    (r) => r.url().endsWith(`/admin/${Resource}`) && r.request().method() === HttpMethod.Post,
  );
  await dialog.getByRole("button", { name: Ui.Save, exact: true }).click();
  expect((await response).status()).toBe(409);
  await expect(dialog.getByRole("alert")).toContainText("đã tồn tại");
  expect(
    (await harness.data()).warehouses.filter((item) => item.code === warehouse.code),
  ).toHaveLength(1);
});
