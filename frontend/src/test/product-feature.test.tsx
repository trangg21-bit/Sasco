import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProductAction, ProductApi, productCategoryPath, productPath } from "@/constants/product.constants";
import { ProductPage } from "@/features/products";
import { CategoryKind } from "@/types/category.types";
import { ProductStatus } from "@/types/product.types";

vi.mock("@/components/app/AuthProvider", () => ({ useAuth: () => ({ can: () => true, user: null }) }));

const product = {
  id: "p1", code: "AO-THUN", name: "Áo thun SASCO", unitName: "Cái", unitId: "u1", productTypeId: "t1", productTypeName: "Hàng miễn thuế",
  productGroupId: "g1", productGroupName: "Rượu", description: "Áo cotton", attributes: [{ name: "Size", values: ["S", "M"], costPrice: 150000 }],
  status: ProductStatus.Active, skuCount: 2, createdAt: "2026-11-12T03:00:00.000Z", updatedAt: "2026-11-12T03:00:00.000Z",
};
const sku = (code: string, size: string, price: string) => ({ id: code, code, name: `Áo thun - ${size}`, attributes: { Size: size }, barcode: null, active: true, price });

const calls: { path: string; method: string; search: URLSearchParams; body?: unknown }[] = [];
const last = (method: string) => calls.filter((c) => c.method === method).at(-1);

beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body instanceof FormData ? init.body : init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path, method, search: u.searchParams, body });
    const json = (data: unknown) => ({ ok: true, status: 200, json: async () => data });
    if (path === ProductApi.Base && method === "GET") return json({ items: [product], total: 1, page: 1, pageSize: 10 });
    if (path === ProductApi.Summary) return json({ total: 7, active: 5, discontinued: 2, skuCount: 31 });
    if (path === ProductApi.ImportFile && method === "POST") return json({
      created: 1, skusCreated: 2, skipped: 1, totalRows: 3, errors: [{ row: 4, message: "Không tìm thấy đơn vị tính" }],
    });
    if (path === productPath("p1") && method === "GET") return json({ ...product, skus: [sku("AO-THUN-S", "S", "250000"), sku("AO-THUN-M", "M", "300000")] });
    if (path === productCategoryPath(CategoryKind.ProductTypes)) return json([{ id: "t1", code: "MIEN-THUE", name: "Hàng miễn thuế" }]);
    if (path === productCategoryPath(CategoryKind.ProductGroups)) return json([{ id: "g1", code: "RUOU", name: "Rượu", productTypeId: "t1", productTypeName: "Hàng miễn thuế" }]);
    if (path === productCategoryPath(CategoryKind.Units)) return json([{ id: "u1", code: "CAI", name: "Cái" }]);
    if (path === ProductApi.Base && method === "POST") return json({ ...product, skuCount: 2 });
    if (path === productPath("p1") && method === "PUT") return json(product);
    if (path === productPath("p1", ProductAction.Status)) return json({ ...product, status: ProductStatus.Discontinued });
    if (path === productPath("p1") && method === "DELETE") return json({ deleted: true });
    return { ok: false, status: 404, json: async () => ({ message: `unmocked ${method} ${path}` }) };
  }));
});
afterEach(() => vi.unstubAllGlobals());

const renderPage = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ProductPage /></QueryClientProvider>);

const openRowMenu = async (name: RegExp) => {
  const trigger = (await screen.findAllByRole("button", { name: "Thao tác" }))[0]!;
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name }));
};

describe("Quản lý sản phẩm", () => {
  it("import Excel bằng một yêu cầu và hiển thị lỗi theo dòng từ kết quả ghi", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog");
    const file = new File(["excel"], "san-pham.xlsx");
    const picker = dialog.querySelector<HTMLInputElement>('input[type="file"]');
    fireEvent.change(picker!, { target: { files: [file] } });
    expect(within(dialog).queryByRole("button", { name: "Kiểm tra file" })).not.toBeInTheDocument();
    expect(calls.filter(({ method }) => method === "POST")).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole("button", { name: "Import" }));
    expect(await within(dialog).findByText("Dòng 4: Không tìm thấy đơn vị tính")).toBeInTheDocument();
    const writes = calls.filter(({ method }) => method === "POST");
    expect(writes).toHaveLength(1);
    expect(writes[0]?.path).toBe(ProductApi.ImportFile);
    expect((writes[0]?.body as FormData).get("file")).toEqual(file);
  });

  it("hiện thẻ số liệu và danh sách sản phẩm kèm loại, nhóm, số SKU, trạng thái", async () => {
    renderPage();
    expect(await screen.findByText("AO-THUN")).toBeInTheDocument();
    expect(await screen.findByText("31")).toBeInTheDocument();
    expect(screen.getByText("Hàng miễn thuế", { selector: "td" })).toBeInTheDocument();
    expect(screen.getByText("Kích hoạt", { selector: "td span" })).toBeInTheDocument();
  });

  it("thẻ số liệu và xuất Excel dùng cùng bộ lọc với danh sách", async () => {
    renderPage();
    await screen.findByText("AO-THUN");
    fireEvent.change(screen.getByPlaceholderText("Mã hoặc tên sản phẩm"), { target: { value: "áo" } });
    fireEvent.click(screen.getByRole("button", { name: /Tìm kiếm/ }));
    await waitFor(() => expect(calls.some((c) => c.path === ProductApi.Summary && c.search.get("q") === "áo")).toBe(true));
    expect(calls.some((c) => c.path === ProductApi.Base && c.method === "GET" && c.search.get("q") === "áo")).toBe(true);
  });

  it("xem chi tiết: hiển thị giá SKU ở cột Giá bán của đặc tính và bảng SKU", async () => {
    renderPage();
    fireEvent.click(await screen.findByText("AO-THUN"));
    expect(await screen.findByText("250.000 ₫ – 300.000 ₫")).toBeInTheDocument();
    fireEvent.mouseDown(await screen.findByRole("tab", { name: /SKU \(2\)/ }), { button: 0 });
    const small = await screen.findByRole("row", { name: /AO-THUN-S/ });
    const medium = screen.getByRole("row", { name: /AO-THUN-M/ });
    expect(within(small).getByText("250.000 ₫")).toBeInTheDocument();
    expect(within(medium).getByText("300.000 ₫")).toBeInTheDocument();
  });

  it("thêm sản phẩm: chặn khi thiếu thông tin, rồi gửi đúng thân yêu cầu (có cờ tạo SKU)", async () => {
    renderPage();
    await screen.findByText("AO-THUN");
    fireEvent.click(screen.getByRole("button", { name: /Thêm sản phẩm/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText(/Giá nhập/)).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Giá bán/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm sản phẩm" }));
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    expect(within(dialog).getAllByRole("alert").length).toBeGreaterThan(0);

    fireEvent.change(within(dialog).getByLabelText(/Mã sản phẩm/), { target: { value: "ao-polo" } });
    fireEvent.change(within(dialog).getByLabelText(/Tên sản phẩm/), { target: { value: "Áo polo" } });
    fireEvent.click(within(dialog).getAllByRole("combobox")[0]!);
    fireEvent.click(await screen.findByText("Hàng miễn thuế › Rượu"));
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    fireEvent.click(within(dialog).getAllByRole("combobox")[1]!);
    fireEvent.click(within(await screen.findByRole("listbox")).getByText("Cái"));
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    fireEvent.change(within(dialog).getAllByPlaceholderText("Nhập đặc tính")[0]!, { target: { value: "Size" } });
    fireEvent.change(within(dialog).getAllByPlaceholderText("Nhập các giá trị")[0]!, { target: { value: "S, M" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm sản phẩm" }));

    await waitFor(() => expect(last("POST")).toBeDefined());
    expect(last("POST")?.body).toEqual({
      code: "AO-POLO", name: "Áo polo", productGroupId: "g1", unitId: "u1", description: "", image: null, attributes: [{ name: "Size", values: ["S", "M"] }], generateSkus: true,
    });
  });

  it("sửa sản phẩm: nạp sẵn dữ liệu, không gửi mã sản phẩm", async () => {
    renderPage();
    await screen.findByText("AO-THUN");
    await openRowMenu(/Chỉnh sửa/);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText(/Giá nhập/)).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Tên sản phẩm/)).toHaveValue("Áo thun SASCO");
    fireEvent.change(within(dialog).getByLabelText(/Tên sản phẩm/), { target: { value: "Áo thun mới" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() => expect(last("PUT")).toBeDefined());
    expect(last("PUT")?.body).toEqual({
      name: "Áo thun mới", productGroupId: "g1", unitId: "u1", description: "Áo cotton", image: null, attributes: [{ name: "Size", values: ["S", "M"] }],
    });
  });

  it("ngừng bán: hỏi xác nhận (cảnh báo SKU) rồi mới gọi API đổi trạng thái", async () => {
    renderPage();
    await screen.findByText("AO-THUN");
    await openRowMenu(/Ngừng bán/);
    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText(/SKU của sản phẩm cũng bị ngưng dùng/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    fireEvent.click(within(confirm).getByRole("button", { name: "Ngừng bán" }));
    await waitFor(() => expect(last("PATCH")).toBeDefined());
    expect(last("PATCH")?.path).toBe(productPath("p1", ProductAction.Status));
    expect(last("PATCH")?.body).toEqual({ status: ProductStatus.Discontinued });
  });

  it("xóa sản phẩm: hỏi xác nhận rồi gọi API xóa", async () => {
    renderPage();
    await screen.findByText("AO-THUN");
    await openRowMenu(/Xóa/);
    fireEvent.click(await within(await screen.findByRole("alertdialog")).findByRole("button", { name: "Xóa sản phẩm" }));
    await waitFor(() => expect(last("DELETE")?.path).toBe(productPath("p1")));
  });
});
