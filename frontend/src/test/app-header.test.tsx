import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppHeader } from "@/components/app/AppHeader";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { children?: ReactNode; to?: string }) => (
    <a href={to ?? "#"} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => string }) =>
    select({ location: { pathname: "/" } }),
}));

vi.mock("@/components/app/AuthProvider", () => ({
  useAuth: () => ({
    user: { id: "u1", name: "admin", email: "admin@gmail.com" },
    can: () => false,
    logout: vi.fn(),
  }),
}));

vi.mock("@/components/app/workspace", () => ({
  useWorkspace: () => ({
    warehouse: "wh-1",
    currentWarehouse: { id: "wh-1", name: "Cửa hàng Miễn thuế T2" },
  }),
}));

vi.mock("@/components/app/WorkspaceSelector", () => ({
  WorkspaceSelector: () => <div data-testid="workspace-selector" />,
}));

vi.mock("@/components/app/UserAvatar", () => ({
  UserAvatar: ({ className }: { className?: string }) => (
    <div className={className} data-testid="user-avatar" />
  ),
}));

vi.mock("@/components/common", () => ({
  ConfirmDialog: () => null,
}));

vi.mock("@/hooks/dashboard.hooks", () => ({
  useDashboardNotifications: () => ({ data: [] }),
}));

vi.mock("@/features/onboarding/OnboardingProvider", () => ({
  useOnboarding: () => ({ start: vi.fn() }),
}));

vi.mock("@/features/profile/ProfileDialog", () => ({
  ProfileDialog: () => null,
}));

vi.mock("@/features/profile/ChangePasswordDialog", () => ({
  ChangePasswordDialog: () => null,
}));

vi.mock("@/features/devices", () => ({
  useDeviceManager: () => ({
    openDeviceManager: vi.fn(),
    connectedCount: 0,
    totalDevices: 2,
  }),
}));

describe("AppHeader fullscreen toggle", () => {
  const originalRequestFullscreen = document.documentElement.requestFullscreen;
  const originalExitFullscreen = document.exitFullscreen;
  const originalFullscreenDescriptor = Object.getOwnPropertyDescriptor(
    Document.prototype,
    "fullscreenElement",
  );

  afterEach(() => {
    document.documentElement.requestFullscreen = originalRequestFullscreen;
    document.exitFullscreen = originalExitFullscreen;
    if (originalFullscreenDescriptor) {
      Object.defineProperty(document, "fullscreenElement", originalFullscreenDescriptor);
    } else {
      Reflect.deleteProperty(document, "fullscreenElement");
    }
  });

  it("toggles document fullscreen mode from the header button", async () => {
    let activeFullscreenElement: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => activeFullscreenElement,
    });

    const requestFullscreenMock = vi.fn(async () => {
      activeFullscreenElement = document.documentElement;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    const exitFullscreenMock = vi.fn(async () => {
      activeFullscreenElement = null;
      document.dispatchEvent(new Event("fullscreenchange"));
    });

    document.documentElement.requestFullscreen = requestFullscreenMock;
    document.exitFullscreen = exitFullscreenMock;

    render(
      <TooltipProvider>
        <AppHeader />
      </TooltipProvider>,
    );

    const enterButton = screen.getByRole("button", { name: "Toàn màn hình" });
    await act(async () => {
      fireEvent.click(enterButton);
    });

    expect(requestFullscreenMock).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Thoát toàn màn hình" })).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Thoát toàn màn hình" }));
    });

    expect(exitFullscreenMock).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Toàn màn hình" })).toBeInTheDocument();
    });
  });
});
