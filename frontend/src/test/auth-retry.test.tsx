import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { AuthProvider } from "@/components/app/AuthProvider";
import * as adminApi from "@/lib/admin-api";

describe("AuthProvider Reconnection and Retry", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    vi.restoreAllMocks();
  });

  it("hiển thị giao diện mất kết nối và chỉ có duy nhất nút Thử lại", async () => {
    vi.spyOn(adminApi, "api").mockRejectedValue(new Error("Connection refused"));

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <div>App Content</div>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Không thể kết nối máy chủ backend")).toBeInTheDocument();
      expect(screen.getByText("Connection refused")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Thử lại/i })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Tải lại trang|F5/i })).not.toBeInTheDocument();
    });
  });

  it("bấm nút Thử lại tự động kết nối lại và hiển thị nội dung khi backend hồi phục", async () => {
    let shouldFail = true;
    vi.spyOn(adminApi, "api").mockImplementation(async (route) => {
      if (route === adminApi.ApiRoute.AuthStatus) {
        if (shouldFail) {
          throw new Error("502 Bad Gateway");
        }
        return {
          needsSetup: false,
          user: {
            id: "user-1",
            name: "Admin User",
            email: "admin@sasco.vn",
            active: true,
            shiftId: null,
            groupIds: [],
            warehouseIds: ["wh-1"],
            lastLogin: null,
            permissions: ["users.read"],
          },
        };
      }
      return {};
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <div>Nội dung ứng dụng SASCO</div>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Không thể kết nối máy chủ backend")).toBeInTheDocument();
    });

    // Backend hồi phục
    shouldFail = false;

    // Bấm nút Thử lại
    const retryBtn = screen.getByRole("button", { name: /Thử lại/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByText("Nội dung ứng dụng SASCO")).toBeInTheDocument();
    });
  });
});
