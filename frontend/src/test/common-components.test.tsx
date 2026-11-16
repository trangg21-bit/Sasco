import { createRef } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CommonTable, type CommonTableHandle, type TableColumn } from "@/components/common/CommonTable";
import { FilterBar, type FilterBarHandle } from "@/components/common/FilterBar";
import { FormSidebar, flattenFields, validateForm, type FormConfig } from "@/components/common/FormSidebar";
import { ViewDialog } from "@/components/common/ViewDialog";

type Row = { id: string; code: string; qty: number; status: string; date: string };
const rows: Row[] = [
  { id: "1", code: "PN-003", qty: 30, status: "Hoàn tất", date: "2026-11-03" },
  { id: "2", code: "PN-001", qty: 10, status: "Chờ duyệt", date: "2026-11-01" },
  { id: "3", code: "PN-002", qty: 20, status: "Nháp", date: "2026-11-02" },
];
const columns: TableColumn<Row>[] = [
  { key: "code", title: "Số phiếu" },
  { key: "qty", title: "Số lượng", type: "number" },
  { key: "date", title: "Ngày", type: "date" },
  { key: "status", title: "Trạng thái", type: "status" },
];
const bodyCodes = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[1]?.textContent);

describe("CommonTable (client)", () => {
  it("hiển thị dữ liệu, định dạng ngày và trạng thái", () => {
    render(<CommonTable columns={columns} data={rows} />);
    expect(screen.getByText("PN-003")).toBeInTheDocument();
    expect(screen.getByText("03/11/2026")).toBeInTheDocument();
    expect(screen.getByText("Chờ duyệt")).toBeInTheDocument();
  });

  it("bấm tiêu đề cột sắp xếp tăng → giảm → bỏ sắp xếp", () => {
    render(<CommonTable columns={columns} data={rows} />);
    const head = screen.getByRole("button", { name: /Số phiếu/ });
    fireEvent.click(head);
    expect(bodyCodes()).toEqual(["PN-001", "PN-002", "PN-003"]);
    fireEvent.click(head);
    expect(bodyCodes()).toEqual(["PN-003", "PN-002", "PN-001"]);
    fireEvent.click(head);
    expect(bodyCodes()).toEqual(["PN-003", "PN-001", "PN-002"]);
  });

  it("tiêu đề cột luôn có text trước icon sort và có cấu trúc căn chỉnh thẳng hàng", () => {
    const { container } = render(<CommonTable columns={columns} data={rows} />);
    // Cột căn trái "Số phiếu"
    const leftBtn = screen.getByRole("button", { name: /Số phiếu/ });
    expect(leftBtn.firstElementChild?.tagName.toLowerCase()).toBe("span");
    expect(leftBtn.firstElementChild?.textContent).toBe("Số phiếu");
    expect(leftBtn.lastElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(leftBtn.className).not.toContain("flex-row-reverse");

    // Cột căn phải "Số lượng" (type: number)
    const rightBtn = screen.getByRole("button", { name: /Số lượng/ });
    expect(rightBtn.firstElementChild?.tagName.toLowerCase()).toBe("span");
    expect(rightBtn.firstElementChild?.textContent).toBe("Số lượng");
    expect(rightBtn.lastElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(rightBtn.className).not.toContain("flex-row-reverse");

    // Tất cả th trong thead đều có class align-middle
    const ths = container.querySelectorAll("thead th");
    ths.forEach((th) => {
      expect(th.className).toContain("align-middle");
    });
  });

  it("phân trang phía client", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ id: String(i), code: `C${i}`, qty: i, status: "Nháp", date: "2026-11-01" }));
    render(<CommonTable columns={columns} data={many} pageSize={10} />);
    expect(screen.getAllByRole("row")).toHaveLength(11);
    fireEvent.click(screen.getByRole("button", { name: "3" }));
    expect(screen.getAllByRole("row")).toHaveLength(6);
  });

  it("chọn dòng gọi onSelectionChange và getSelection", () => {
    const onSel = vi.fn();
    const ref = createRef<CommonTableHandle<Row>>();
    render(<CommonTable ref={ref} columns={columns} data={rows} selection="multiple" onSelectionChange={onSel} />);
    fireEvent.click(screen.getAllByRole("checkbox", { name: "Chọn dòng" })[0]!);
    expect(onSel).toHaveBeenLastCalledWith([rows[0]]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Chọn tất cả" }));
    expect(ref.current?.getSelection()).toHaveLength(3);
    act(() => ref.current?.clearSelection());
    expect(ref.current?.getSelection()).toHaveLength(0);
  });

  it("một hành động hiện thành nút trực tiếp và nhận đúng dòng", () => {
    const onClick = vi.fn();
    render(<CommonTable columns={columns} data={rows} actions={[{ label: "Sửa", onClick }]} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Sửa" })[1]!);
    expect(onClick).toHaveBeenCalledWith(rows[1]);
  });
});

describe("CommonTable (server)", () => {
  it("gọi fetcher với trang/sắp xếp và tải lại khi params đổi", async () => {
    const fetcher = vi.fn(async () => ({ totalCount: 3, items: rows }));
    const { rerender } = render(<CommonTable columns={columns} fetcher={fetcher} params={{ q: "a" }} defaultSort={{ field: "code", order: -1 }} />);
    await waitFor(() => expect(screen.getByText("PN-003")).toBeInTheDocument());
    expect(fetcher).toHaveBeenLastCalledWith({ maxResultCount: 10, skipCount: 0, sorting: "code desc" });

    rerender(<CommonTable columns={columns} fetcher={fetcher} params={{ q: "b" }} defaultSort={{ field: "code", order: -1 }} />);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  });

  it("báo lỗi và cho thử lại khi fetcher thất bại", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue({ totalCount: 3, items: rows });
    render(<CommonTable columns={columns} fetcher={fetcher} />);
    fireEvent.click(await screen.findByRole("button", { name: /Thử lại/ }));
    expect(await screen.findByText("PN-003")).toBeInTheDocument();
  });
});

describe("FilterBar", () => {
  it("Enter trong ô văn bản tìm kiếm với giá trị đã cắt khoảng trắng", () => {
    const onSearch = vi.fn();
    render(<FilterBar filters={[{ key: "q", label: "Tìm kiếm", type: "text" }]} onSearch={onSearch} />);
    const input = screen.getByLabelText("Tìm kiếm");
    fireEvent.change(input, { target: { value: "  trà  " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSearch).toHaveBeenCalledWith({ q: "trà" });
  });

  it("chặn tìm kiếm khi thiếu trường bắt buộc", () => {
    const onSearch = vi.fn();
    render(<FilterBar filters={[{ key: "q", label: "Từ khóa", type: "text", required: true }]} onSearch={onSearch} />);
    fireEvent.click(screen.getByRole("button", { name: /Tìm kiếm/ }));
    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Vui lòng nhập từ khóa");
  });

  it("numberRange lưu ở min<Key> / max<Key>; reset về giá trị mặc định", () => {
    const onSearch = vi.fn();
    const ref = createRef<FilterBarHandle>();
    render(<FilterBar ref={ref} filters={[{ key: "qty", label: "Số lượng", type: "numberRange" }, { key: "q", type: "text", defaultValue: "abc" }]} onSearch={onSearch} />);
    fireEvent.change(screen.getByLabelText("Số lượng từ"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Số lượng đến"), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: /Tìm kiếm/ }));
    expect(onSearch).toHaveBeenLastCalledWith({ q: "abc", minQty: 5, maxQty: 9 });

    fireEvent.click(screen.getByRole("button", { name: "Xóa lọc" }));
    expect(onSearch).toHaveBeenLastCalledWith({ q: "abc" });
    expect(ref.current?.getValues()).toEqual({ q: "abc" });
  });

  it("bộ lọc nâng cao chỉ hiện khi bật công tắc", () => {
    render(<FilterBar filters={[{ key: "a", label: "Cơ bản", type: "text" }, { key: "b", label: "Nâng cao", type: "text", isAdvanced: true }]} onSearch={() => {}} />);
    expect(screen.queryByLabelText("Nâng cao")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Bộ lọc nâng cao" }));
    expect(screen.getByLabelText("Nâng cao")).toBeInTheDocument();
  });
});

describe("FormSidebar", () => {
  const config: FormConfig = {
    title: "Tạo nhà cung cấp",
    editTitle: "Sửa nhà cung cấp",
    fields: [
      { key: "name", label: "Tên", type: "text", required: true, validation: { minLength: 2 } },
      { key: "email", label: "Email", type: "email" },
      { key: "vat", label: "Mã số thuế", type: "text", hidden: (v) => v["foreign"] === true },
      { key: "foreign", label: "Nước ngoài", type: "checkbox" },
    ],
  };

  it("báo lỗi, không gọi onSave khi dữ liệu không hợp lệ", () => {
    const onSave = vi.fn();
    render(<FormSidebar open onOpenChange={() => {}} config={config} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Vui lòng nhập tên");
  });

  it("gọi onSave với giá trị đã cắt khoảng trắng và bỏ field ẩn", () => {
    const onSave = vi.fn();
    render(<FormSidebar open onOpenChange={() => {}} config={config} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/Tên/), { target: { value: "  SASCO  " } });
    fireEvent.click(screen.getByLabelText("Nước ngoài"));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(onSave).toHaveBeenCalledWith({ name: "SASCO", email: "", foreign: true });
  });

  it("chế độ chỉnh sửa nạp dữ liệu, dùng editTitle và nút Cập nhật", () => {
    render(<FormSidebar open onOpenChange={() => {}} onSave={() => {}} config={{ ...config, isEdit: true, data: { name: "ABC", email: "a@b.vn" } }} />);
    expect(screen.getByText("Sửa nhà cung cấp")).toBeInTheDocument();
    expect(screen.getByLabelText(/Tên/)).toHaveValue("ABC");
    expect(screen.getByRole("button", { name: "Cập nhật" })).toBeInTheDocument();
  });

  it("validateForm: email, array và tabs", () => {
    const fields: FormConfig["fields"] = [
      { key: "email", type: "email", label: "Email" },
      { key: "lines", type: "array", label: "Dòng", arrayConfig: { minItems: 1, fields: [{ key: "qty", type: "number", required: true, label: "SL" }] } },
      { key: "t", type: "tabs", tabs: [{ key: "x", label: "X", fields: [{ key: "note", type: "text", required: true, label: "Ghi chú" }] }] },
    ];
    expect(flattenFields(fields).map((f) => f.key)).toEqual(["email", "lines", "note"]);
    const errs = validateForm(fields, { email: "sai", lines: [{ qty: null }], note: "" });
    expect(Object.keys(errs).sort()).toEqual(["email", "lines.0.qty", "note"]);
  });
});

describe("ViewDialog", () => {
  it("hiển thị field theo kiểu", () => {
    render(
      <ViewDialog open onOpenChange={() => {}}
        config={{
          title: "PN-001", data: { qty: 1200, amount: 2500000, date: "2026-11-01", empty: "", active: true },
          fields: [
            { key: "qty", label: "Số lượng", type: "number" },
            { key: "amount", label: "Thành tiền", type: "money" },
            { key: "date", label: "Ngày", type: "date" },
            { key: "empty", label: "Ghi chú" },
            { key: "active", label: "Trạng thái", type: "toggle" },
          ],
        }} />,
    );
    expect(screen.getByText("1.200")).toBeInTheDocument();
    expect(screen.getByText("01/11/2026")).toBeInTheDocument();
    expect(screen.getByText("Hoạt động")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bản ghi sau" })).not.toBeInTheDocument();
  });
});
