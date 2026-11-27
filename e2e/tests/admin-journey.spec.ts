import {
  test,
  expect,
  Screen,
  Ui,
  FieldId,
  loginThroughUi,
  openCreate,
  search,
  save,
  entityRow,
  apiUrl,
  expectReadOnlyDetails,
} from "../support/fixtures";
import {
  DemoTiming,
  ProgressStatus,
  installProgressPopup,
  showProgress,
} from "../support/progress";
import { AdminResource, ApiRoute, HttpMethod, Permission } from "../../frontend/src/lib/admin-api";

test.use({ launchOptions: { slowMo: DemoTiming.ActionDelay } });

test("@journey Quản trị Huy — chạy liên tục trên một tab", async ({
  adminPage: page,
  harness,
}, testInfo) => {
  test.setTimeout(240_000);
  const TotalSteps = 12;
  const record = {
    shift: { id: "", name: `${harness.prefix} Ca đêm`, code: `${harness.prefix}_CA`.toUpperCase() },
    warehouse: {
      id: "",
      name: `${harness.prefix} Cửa hàng`,
      code: `${harness.prefix}_CH`.toUpperCase(),
    },
    group: { id: "", name: `${harness.prefix} Nhóm vận hành` },
    user: {
      id: "",
      name: `${harness.prefix} Nhân viên mới`,
      email: `${harness.prefix.toLowerCase()}_journey@test.invalid`,
    },
  };
  let currentStep = 0;
  let currentTitle = "Bắt đầu luồng kiểm thử";
  const step = async (title: string, run: () => Promise<void>) => {
    currentStep++;
    currentTitle = title;
    console.log(`[${currentStep}/${TotalSteps}] ${title}`);
    await showProgress(page, {
      step: currentStep,
      total: TotalSteps,
      title,
      status: ProgressStatus.Running,
    });
    // Deliberate demo pause so the viewer can read the popup; assertions still auto-wait.
    await page.waitForTimeout(DemoTiming.StepPause);
    await test.step(title, run);
  };
  const navigate = async (resource: AdminResource) => {
    await page
      .getByRole("navigation", { name: "Điều hướng chính" })
      .getByRole("link", { name: Screen[resource].title, exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: Screen[resource].title, exact: true }),
    ).toBeVisible();
    await expect(page.getByPlaceholder(`Tìm ${Screen[resource].singular}`)).toBeVisible();
  };
  const logout = async (email: string) => {
    await page.locator("header").getByRole("button").filter({ hasText: email }).click();
    await page.getByRole("menuitem", { name: Ui.Logout, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Đăng nhập hệ thống kho", exact: true }),
    ).toBeVisible();
  };
  await installProgressPopup(page);
  await page.context().clearCookies();
  await page.goto(Screen[AdminResource.Users].path);
  try {
    await step("Kiểm tra giao diện login và đăng nhập quản trị", async () => {
      await expect(
        page.getByRole("heading", { name: "Đăng nhập hệ thống kho", exact: true }),
      ).toBeVisible();
      const viewport = page.viewportSize()!;
      const captureStyle = '[aria-label="Tiến trình Playwright"] { visibility: hidden; }';
      await page.screenshot({
        path: testInfo.outputPath("login-desktop.png"),
        fullPage: true,
        style: captureStyle,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.getByLabel("Tên đăng nhập", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: Ui.Login, exact: true })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath("login-mobile.png"),
        fullPage: true,
        style: captureStyle,
      });
      await page.setViewportSize(viewport);
      const password = page.getByLabel("Mật khẩu", { exact: true });
      await password.fill(harness.password);
      await expect(password).toHaveAttribute("type", "password");
      await page.getByRole("button", { name: "Hiện mật khẩu", exact: true }).click();
      await expect(password).toHaveAttribute("type", "text");
      await expect(password).toHaveValue(harness.password);
      await page.getByRole("button", { name: "Ẩn mật khẩu", exact: true }).click();
      await expect(password).toHaveAttribute("type", "password");
      await loginThroughUi(page, harness.admin.email, harness.password);
      await expect(page.getByRole("heading", { name: "Người dùng", exact: true })).toBeVisible();
    });

    await step("Ca làm việc: tạo ca đêm 22:00–06:00", async () => {
      await navigate(AdminResource.Shifts);
      const dialog = await openCreate(page, AdminResource.Shifts);
      await dialog.getByLabel("Tên *", { exact: true }).fill(record.shift.name);
      await dialog.getByLabel("Mã *", { exact: true }).fill(record.shift.code);
      await dialog.getByLabel("Giờ bắt đầu *", { exact: true }).fill("22:00");
      await dialog.getByLabel("Giờ kết thúc *", { exact: true }).fill("06:00");
      record.shift.id = await save(page, harness, AdminResource.Shifts);
      await search(page, AdminResource.Shifts, record.shift.code);
      await expect(entityRow(page, record.shift.name)).toContainText("(+1 ngày)");
      await entityRow(page, record.shift.name)
        .getByRole("button", { name: `Xem ${record.shift.name}`, exact: true })
        .click();
      const details = await expectReadOnlyDetails(page, record.shift.name);
      await expect(details.getByLabel("Mã *", { exact: true })).toHaveValue(record.shift.code);
      await expect(details.getByLabel("Giờ bắt đầu *", { exact: true })).toHaveValue("22:00");
      await page.screenshot({ path: testInfo.outputPath("shift-details.png") });
      await details.getByRole("button", { name: Ui.Close, exact: true }).click();
    });

    await step("Kho/cửa hàng: tạo cửa hàng và gán nhân sự", async () => {
      await navigate(AdminResource.Warehouses);
      const dialog = await openCreate(page, AdminResource.Warehouses);
      await dialog.getByLabel("Tên *", { exact: true }).fill(record.warehouse.name);
      await dialog.getByLabel("Mã *", { exact: true }).fill(record.warehouse.code);
      await dialog.getByLabel("Loại *", { exact: true }).click();
      await page.getByRole("option", { name: "Cửa hàng", exact: true }).click();
      await dialog.getByLabel("Địa chỉ", { exact: true }).fill("Ga quốc tế — dữ liệu kiểm thử");
      await dialog
        .getByRole("checkbox", {
          name: `${harness.staff.name} · ${harness.staff.email}`,
          exact: true,
        })
        .check();
      record.warehouse.id = await save(page, harness, AdminResource.Warehouses);
      await search(page, AdminResource.Warehouses, record.warehouse.code);
      await expect(entityRow(page, record.warehouse.name)).toContainText("Cửa hàng");
    });

    await step("Nhóm người dùng: tạo nhóm và cấp quyền chỉ xem", async () => {
      await navigate(AdminResource.Groups);
      const dialog = await openCreate(page, AdminResource.Groups);
      await dialog.getByLabel("Tên *", { exact: true }).fill(record.group.name);
      await dialog.getByRole("checkbox", { name: "Xem người dùng", exact: true }).check();
      await dialog.getByRole("checkbox", { name: "Xem ca làm việc", exact: true }).check();
      record.group.id = await save(page, harness, AdminResource.Groups);
      await search(page, AdminResource.Groups, record.group.name);
      await expect(entityRow(page, record.group.name)).toContainText("2 quyền");
      await entityRow(page, record.group.name)
        .getByRole("button", { name: `Xem ${record.group.name}`, exact: true })
        .click();
      const details = await expectReadOnlyDetails(page, record.group.name);
      await expect(details.getByRole("checkbox")).toHaveCount(2);
      await details.getByRole("button", { name: Ui.Close, exact: true }).click();
    });

    await step("Người dùng: tạo tài khoản, gán nhóm, ca và cửa hàng", async () => {
      await navigate(AdminResource.Users);
      const dialog = await openCreate(page, AdminResource.Users);
      await dialog.getByLabel("Tên *", { exact: true }).fill(record.user.name);
      await dialog.getByLabel("Email *", { exact: true }).fill(record.user.email);
      await dialog.locator(`#${FieldId.Password}`).fill(harness.password);
      await dialog.locator(`#${FieldId.ConfirmPassword}`).fill(harness.password);
      await dialog.getByLabel("Ca làm việc", { exact: true }).click();
      await page
        .getByRole("option", { name: `${record.shift.name} · 22:00 – 06:00`, exact: true })
        .click();
      await dialog.getByRole("checkbox", { name: record.group.name, exact: true }).check();
      await dialog
        .getByRole("checkbox", {
          name: `${record.warehouse.code} · ${record.warehouse.name}`,
          exact: true,
        })
        .check();
      record.user.id = await save(page, harness, AdminResource.Users);
      await search(page, AdminResource.Users, record.user.email);
      await expect(entityRow(page, record.user.name)).toContainText(record.shift.name);
      await expect(entityRow(page, record.user.name)).toContainText(record.warehouse.name);
    });

    await step("Người dùng: xem chi tiết và chỉnh sửa họ tên", async () => {
      await entityRow(page, record.user.name)
        .getByRole("button", { name: `Xem ${record.user.name}`, exact: true })
        .click();
      const details = await expectReadOnlyDetails(page, record.user.name);
      await expect(details.getByLabel("Email *", { exact: true })).toHaveValue(record.user.email);
      await details.getByRole("button", { name: "Chỉnh sửa", exact: true }).click();
      await expect(page.getByRole("dialog").getByLabel("Tên *", { exact: true })).toBeEditable();
      record.user.name = `${harness.prefix} Nhân viên đã sửa`;
      await page.getByRole("dialog").getByLabel("Tên *", { exact: true }).fill(record.user.name);
      await save(page, harness, AdminResource.Users, HttpMethod.Put);
      await expect(entityRow(page, record.user.name)).toBeVisible();
    });

    await step("Người dùng: khóa rồi mở lại tài khoản", async () => {
      const active = entityRow(page, record.user.name).getByRole("switch", {
        name: `Kích hoạt ${record.user.name}`,
        exact: true,
      });
      await active.click();
      await expect(active).not.toBeChecked();
      await expect(entityRow(page, record.user.name)).toContainText("Đã khóa");
      await active.click();
      await expect(active).toBeChecked();
      await expect(entityRow(page, record.user.name)).toContainText("Hoạt động");
    });

    await step("Nhóm người dùng: đổi quyền và kiểm tra thành viên đã gán", async () => {
      await navigate(AdminResource.Groups);
      await search(page, AdminResource.Groups, record.group.name);
      await expect(entityRow(page, record.group.name)).toContainText("1 người dùng");
      await entityRow(page, record.group.name)
        .getByRole("button", { name: `Sửa ${record.group.name}`, exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByRole("checkbox", {
          name: `${record.user.name} · ${record.user.email}`,
          exact: true,
        }),
      ).toBeChecked();
      await dialog.getByRole("checkbox", { name: "Xem ca làm việc", exact: true }).uncheck();
      await dialog.getByRole("checkbox", { name: "Xem nhóm người dùng", exact: true }).check();
      await dialog
        .getByLabel("Mô tả", { exact: true })
        .fill("Đã cập nhật quyền trong luồng kiểm thử");
      await save(page, harness, AdminResource.Groups, HttpMethod.Put);
    });

    await step("Kho/cửa hàng: xem nhân sự và sửa địa chỉ", async () => {
      await navigate(AdminResource.Warehouses);
      await search(page, AdminResource.Warehouses, record.warehouse.code);
      await entityRow(page, record.warehouse.name)
        .getByRole("button", { name: `Xem ${record.warehouse.name}`, exact: true })
        .click();
      const details = await expectReadOnlyDetails(page, record.warehouse.name);
      await expect(details).toContainText(record.user.name);
      await page.getByRole("dialog").getByRole("button", { name: Ui.Close, exact: true }).click();
      await entityRow(page, record.warehouse.name)
        .getByRole("button", { name: `Sửa ${record.warehouse.name}`, exact: true })
        .click();
      await page
        .getByRole("dialog")
        .getByLabel("Địa chỉ", { exact: true })
        .fill("Địa chỉ đã cập nhật trong luồng kiểm thử");
      await save(page, harness, AdminResource.Warehouses, HttpMethod.Put);
      await expect(entityRow(page, record.warehouse.name)).toContainText("Địa chỉ đã cập nhật");
    });

    await step("Đăng nhập tài khoản mới: xác nhận quyền chỉ xem", async () => {
      await logout(harness.admin.email);
      await loginThroughUi(page, record.user.email, harness.password);
      await navigate(AdminResource.Users);
      await expect(page.getByRole("button", { name: "Thêm người dùng", exact: true })).toHaveCount(
        0,
      );
      await expect(
        page
          .getByRole("navigation", { name: "Điều hướng chính" })
          .getByRole("link", { name: "Ca làm việc", exact: true }),
      ).toHaveCount(0);
      await search(page, AdminResource.Users, record.user.email);
      await entityRow(page, record.user.name)
        .getByRole("button", { name: `Xem ${record.user.name}`, exact: true })
        .click();
      const details = await expectReadOnlyDetails(page, record.user.name, false);
      await details.getByRole("button", { name: Ui.Close, exact: true }).click();
      const status = await (await page.request.get(apiUrl(ApiRoute.AuthStatus))).json();
      expect(status.user.permissions).toContain(Permission.GroupsRead);
      expect(status.user.permissions).not.toContain(Permission.ShiftsRead);
      await logout(record.user.email);
      await loginThroughUi(page, harness.admin.email, harness.password);
      await expect(page.getByRole("heading", { name: "Người dùng", exact: true })).toBeVisible();
    });

    await step("Bỏ phân ca và xóa ca làm việc đã tạo", async () => {
      await search(page, AdminResource.Users, record.user.email);
      await entityRow(page, record.user.name)
        .getByRole("button", { name: `Sửa ${record.user.name}`, exact: true })
        .click();
      await page.getByRole("dialog").getByLabel("Ca làm việc", { exact: true }).click();
      await page.getByRole("option", { name: "Chưa phân ca", exact: true }).click();
      await save(page, harness, AdminResource.Users, HttpMethod.Put);
      await navigate(AdminResource.Shifts);
      await search(page, AdminResource.Shifts, record.shift.code);
      await entityRow(page, record.shift.name)
        .getByRole("button", { name: `Xóa ${record.shift.name}`, exact: true })
        .click();
      await page.getByRole("dialog").getByRole("button", { name: "Xóa ca", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(entityRow(page, record.shift.name)).toHaveCount(0);
    });

    await step("Đăng xuất và hoàn tất luồng kiểm thử", async () => {
      await logout(harness.admin.email);
      expect((await (await page.request.get(apiUrl(ApiRoute.AuthStatus))).json()).user).toBeNull();
    });
    await showProgress(page, {
      step: TotalSteps,
      total: TotalSteps,
      title: "Tất cả 12 bước đã pass. Đang dọn dữ liệu kiểm thử.",
      status: ProgressStatus.Passed,
    });
    await page.screenshot({ path: testInfo.outputPath("journey-completed.png") });
    await page.waitForTimeout(DemoTiming.CompletionPause);
  } catch (error) {
    if (!page.isClosed())
      await showProgress(page, {
        step: currentStep,
        total: TotalSteps,
        title: currentTitle,
        status: ProgressStatus.Failed,
      });
    throw error;
  }
});
