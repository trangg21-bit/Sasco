import {
  test,
  expect,
  Screen,
  Ui,
  openScreen,
  openCreate,
  apiUrl,
  loginThroughUi,
} from "../support/fixtures";
import { AdminResource, ApiRoute } from "../../frontend/src/lib/admin-api";

for (const resource of Object.values(AdminResource)) {
  test(`menu ${Screen[resource].title}: đúng URL, tiêu đề và mở được form`, async ({
    adminPage: page,
  }) => {
    await openScreen(page, AdminResource.Users);
    await page
      .getByRole("navigation", { name: "Điều hướng chính" })
      .getByRole("link", { name: Screen[resource].title, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(Screen[resource].path + "$"));
    await expect(
      page.getByRole("heading", { name: Screen[resource].title, exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText(
      Screen[resource].title,
    );
    const dialog = await openCreate(page, resource);
    await dialog.getByRole("button", { name: Ui.Save, exact: true }).click();
    const name = dialog.getByLabel("Tên *", { exact: true });
    expect(await name.evaluate((input) => (input as HTMLInputElement).validity.valueMissing)).toBe(
      true,
    );
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: Ui.Cancel, exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });
}

test("quyền chỉ xem: ẩn thao tác ghi và API từ chối thao tác vượt quyền", async ({
  page,
  harness,
}) => {
  await page.goto(Screen[AdminResource.Users].path);
  await loginThroughUi(page, harness.staff.email, harness.password);
  await expect(page.getByRole("heading", { name: "Người dùng", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Thêm người dùng", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Sửa / })).toHaveCount(0);
  await expect(page.getByRole("switch")).toHaveCount(0);
  const response = await page.request.post(apiUrl(`${ApiRoute.Admin}/${AdminResource.Shifts}`), {
    data: {
      code: `${harness.prefix}_DENY`,
      name: `${harness.prefix} Không được tạo`,
      startTime: "08:00",
      endTime: "16:00",
      description: "",
    },
  });
  expect(response.status()).toBe(403);
  await page.goto(Screen[AdminResource.Groups].path);
  await expect(
    page.getByText("Bạn chưa được cấp quyền xem mục này.", { exact: true }),
  ).toBeVisible();
});
