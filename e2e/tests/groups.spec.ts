import {
  test,
  expect,
  openScreen,
  openCreate,
  search,
  save,
  entityRow,
  Ui,
  apiUrl,
} from "../support/fixtures";
import { AdminResource, ApiRoute, HttpMethod, Permission } from "../../frontend/src/lib/admin-api";

const Resource = AdminResource.Groups;

test("thêm nhóm, gán thành viên, cấp quyền và thay quyền có hiệu lực với phiên đang dùng", async ({
  adminPage: page,
  harness,
  playwright,
}) => {
  const name = `${harness.prefix} Nhóm mới`;
  await openScreen(page, Resource);
  const dialog = await openCreate(page, Resource);
  await dialog.getByLabel("Tên *", { exact: true }).fill(name);
  await dialog.getByLabel("Mô tả", { exact: true }).fill("Nhóm phục vụ kiểm thử phân quyền");
  await dialog.getByRole("checkbox", { name: "Xem ca làm việc", exact: true }).check();
  await dialog
    .getByRole("checkbox", { name: `${harness.staff.name} · ${harness.staff.email}`, exact: true })
    .check();
  const id = await save(page, harness, Resource);
  await search(page, Resource, name);
  await expect(entityRow(page, name)).toContainText("1 quyền");
  await expect(entityRow(page, name)).toContainText("1 người dùng");
  await entityRow(page, name)
    .getByRole("button", { name: `Xem ${name}`, exact: true })
    .click();
  const details = page.getByRole("dialog", { name, exact: true });
  await expect(details).toContainText(harness.staff.name);
  await expect(details).toContainText("Xem ca làm việc");
  await details.getByRole("button", { name: Ui.Close, exact: true }).click();
  const staffApi = await playwright.request.newContext();
  try {
    await expect(
      await staffApi.post(apiUrl(ApiRoute.Login), {
        data: { email: harness.staff.email, password: harness.password },
      }),
    ).toBeOK();
    expect(
      (await (await staffApi.get(apiUrl(ApiRoute.AuthStatus))).json()).user.permissions,
    ).toContain(Permission.ShiftsRead);
    await entityRow(page, name)
      .getByRole("button", { name: `Sửa ${name}`, exact: true })
      .click();
    const edit = page.getByRole("dialog");
    await edit.getByLabel("Mô tả", { exact: true }).fill("Đã đổi quyền");
    await edit.getByRole("checkbox", { name: "Xem ca làm việc", exact: true }).uncheck();
    await edit.getByRole("checkbox", { name: "Xem nhóm người dùng", exact: true }).check();
    await save(page, harness, Resource, HttpMethod.Put);
    const status = await (await staffApi.get(apiUrl(ApiRoute.AuthStatus))).json();
    expect(status.user.permissions).not.toContain(Permission.ShiftsRead);
    expect(status.user.permissions).toContain(Permission.GroupsRead);
    await page.reload();
    await search(page, Resource, name);
    await expect(entityRow(page, name)).toContainText("Đã đổi quyền");
    const data = await harness.data();
    expect(data.groups.find((group) => group.id === id)!.permissions).toEqual([
      Permission.GroupsRead,
    ]);
    expect(data.users.find((user) => user.id === harness.staff.id)!.groupIds).toContain(id);
    // Removing membership from this group must preserve membership in other groups.
    await entityRow(page, name)
      .getByRole("button", { name: `Sửa ${name}`, exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("checkbox", {
        name: `${harness.staff.name} · ${harness.staff.email}`,
        exact: true,
      })
      .uncheck();
    await save(page, harness, Resource, HttpMethod.Put);
    const groups = (await harness.data()).users.find(
      (user) => user.id === harness.staff.id,
    )!.groupIds;
    expect(groups).not.toContain(id);
    expect(groups).toContain(harness.readerGroup.id);
  } finally {
    await staffApi.dispose();
  }
});

test("nhóm hệ thống: giao diện không cho sửa các quyền cố định", async ({
  adminPage: page,
  harness,
}) => {
  const system = (await harness.data()).groups.find((group) => group.system)!;
  expect(system).toBeTruthy();
  await openScreen(page, Resource);
  await search(page, Resource, system.name);
  await entityRow(page, system.name)
    .getByRole("button", { name: `Sửa ${system.name}`, exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("checkbox", { name: "Xem người dùng", exact: true }),
  ).toBeDisabled();
  await expect(dialog.getByRole("checkbox", { name: "Xem người dùng", exact: true })).toBeChecked();
  await dialog.getByRole("button", { name: Ui.Cancel, exact: true }).click();
});
