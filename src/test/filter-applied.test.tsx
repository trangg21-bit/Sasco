import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useAppliedFilters } from "@/components/app/table-kit";

describe("Bộ lọc chỉ áp dụng khi bấm Tìm kiếm", () => {
  it("giữ nguyên bảng cho tới khi bấm Tìm kiếm", () => {
    const { result } = renderHook(() => useAppliedFilters({ q: "", kho: "all" }));

    act(() => result.current.set("kho", "HN"));

    expect(result.current.draft.kho).toBe("HN");
    expect(result.current.applied.kho).toBe("all");
    expect(result.current.dirty).toBe(true);
    expect(result.current.hasApplied).toBe(false);

    act(() => result.current.apply());

    expect(result.current.applied.kho).toBe("HN");
    expect(result.current.dirty).toBe(false);
    expect(result.current.hasApplied).toBe(true);
  });

  it("Xóa lọc đưa toàn bộ bộ lọc về mặc định", () => {
    const { result } = renderHook(() => useAppliedFilters({ q: "", kho: "all" }));
    act(() => result.current.set("q", "trà"));
    act(() => result.current.apply());
    expect(result.current.applied.q).toBe("trà");

    act(() => result.current.reset());

    expect(result.current.applied).toEqual({ q: "", kho: "all" });
    expect(result.current.draft).toEqual({ q: "", kho: "all" });
    expect(result.current.hasApplied).toBe(false);
    expect(result.current.dirty).toBe(false);
  });

  it("tab trạng thái áp dụng ngay, không phải chờ Tìm kiếm", () => {
    const { result } = renderHook(() => useAppliedFilters({ status: "all", kho: "all" }));

    act(() => result.current.setLive("status", "Chờ duyệt"));

    expect(result.current.applied.status).toBe("Chờ duyệt");
    expect(result.current.draft.status).toBe("Chờ duyệt");
    expect(result.current.dirty).toBe(false);
  });

  it("kho đã chọn chỉ được lưu chung khi bấm Tìm kiếm", () => {
    const pushed: string[] = [];
    const { result } = renderHook(() =>
      useAppliedFilters(
        { q: "", warehouse: "all" },
        { neutral: { warehouse: "all" }, onApply: (a) => pushed.push(a.warehouse) },
      ),
    );

    act(() => result.current.set("warehouse", "SGN"));
    expect(pushed).toEqual([]);

    act(() => result.current.apply());
    expect(pushed).toEqual(["SGN"]);

    act(() => result.current.reset());
    expect(pushed).toEqual(["SGN", "all"]);
  });
});
