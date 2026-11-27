import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FilterBar, type FilterField } from "@/components/common";

const fields: FilterField[] = [
  { key: "q", label: "Tìm kiếm", type: "text", placeholder: "Mã hoặc tên" },
  { key: "done", label: "Hoàn tất", type: "checkbox" },
];

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("FilterBar tự lọc", () => {
  it("ô chữ tự lọc sau khi ngừng gõ, không cần bấm Tìm kiếm", () => {
    const onSearch = vi.fn();
    render(<FilterBar filters={fields} onSearch={onSearch} />);

    fireEvent.change(screen.getByPlaceholderText("Mã hoặc tên"), { target: { value: "ao" } });
    fireEvent.change(screen.getByPlaceholderText("Mã hoặc tên"), { target: { value: "aoo" } });
    expect(onSearch).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(500); });
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith({ q: "aoo" });
  });

  it("Enter lọc ngay và hủy lần lọc chờ", () => {
    const onSearch = vi.fn();
    render(<FilterBar filters={fields} onSearch={onSearch} />);
    const input = screen.getByPlaceholderText("Mã hoặc tên");

    fireEvent.change(input, { target: { value: "ao" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSearch).toHaveBeenCalledTimes(1);

    act(() => { vi.advanceTimersByTime(500); });
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it("autoSearch=false chỉ lọc khi bấm Tìm kiếm", () => {
    const onSearch = vi.fn();
    render(<FilterBar filters={fields} onSearch={onSearch} autoSearch={false} />);

    fireEvent.change(screen.getByPlaceholderText("Mã hoặc tên"), { target: { value: "ao" } });
    act(() => { vi.advanceTimersByTime(500); });
    expect(onSearch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Tìm kiếm/ }));
    expect(onSearch).toHaveBeenCalledWith({ q: "ao" });
  });

  it("nút Tìm kiếm không còn chấm báo thay đổi chưa áp dụng", () => {
    render(<FilterBar filters={fields} onSearch={vi.fn()} autoSearch={false} />);
    fireEvent.change(screen.getByPlaceholderText("Mã hoặc tên"), { target: { value: "ao" } });
    expect(screen.getByRole("button", { name: /Tìm kiếm/ }).querySelector("span[aria-hidden]")).toBeNull();
  });
});
