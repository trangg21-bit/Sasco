import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app/AppSidebar";
import { AppHeader } from "@/components/app/AppHeader";
import { NavigationLoading } from "@/components/app/NavigationLoading";
import { WorkspaceBoundary, WorkspaceProvider, useWorkspace } from "@/components/app/workspace";
import { WorkspaceSelectScreen } from "@/components/app/WorkspaceSelectScreen";
import { useState } from "react";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AuthProvider } from "@/components/app/AuthProvider";
import { OnboardingProvider } from "@/features/onboarding/OnboardingProvider";
import { GateMonitoringProvider } from "@/features/rfid-gate/GateMonitoringProvider";
import { DeviceManagerProvider, DeviceManagerModal } from "@/features/devices";
import { AppRoute } from "@/lib/admin-api";
// ?no-inline: giữ SVG thành tệp riêng, không để Vite nhúng thành data URI (chuỗi có dấu ngoặc kép làm hỏng url() trong CSS)
import appBg from "@/assets/app-bg.svg?no-inline";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Không tìm thấy trang</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Trang bạn tìm không tồn tại hoặc đã được chuyển.
        </p>
        <div className="mt-6">
          <Link
            to={AppRoute.Overview}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Về Tổng quan
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href={AppRoute.Overview}
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Về Tổng quan
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "SASCO · Quản lý kho" },
      { name: "description", content: "Hệ thống quản lý kho nội bộ SASCO" },
      { name: "author", content: "SASCO" },
      { property: "og:title", content: "SASCO · Quản lý kho" },
      { property: "og:description", content: "Hệ thống quản lý kho nội bộ SASCO" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const [collapsed, setCollapsed] = useState(false);
  // Màn hình dưới 1280px: tự thu gọn menu trái.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1279px)");
    const sync = () => setCollapsed(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <AuthProvider>
        <WorkspaceProvider>
          <TooltipProvider delayDuration={200}>
            <WorkspaceGate collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
            <Toaster />
          </TooltipProvider>
        </WorkspaceProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function WorkspaceGate({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { entered } = useWorkspace();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isCustomerDisplay =
    pathname === AppRoute.PosCustomer || pathname.startsWith(`${AppRoute.PosCustomer}/`);

  if (!entered) {
    return <WorkspaceSelectScreen />;
  }

  if (isCustomerDisplay) {
    return (
      <main className="min-h-screen w-full bg-background">
        <WorkspaceBoundary><Outlet /></WorkspaceBoundary>
      </main>
    );
  }

  return (
    <GateMonitoringProvider>
      <DeviceManagerProvider>
        <OnboardingProvider>
          <div className="flex min-h-screen w-full bg-background">
            <NavigationLoading />
            <AppSidebar collapsed={collapsed} onToggle={onToggle} />
            <div
              className="relative flex min-w-0 flex-1 flex-col bg-cover bg-[right_top] bg-fixed bg-no-repeat overflow-hidden"
              style={{ backgroundImage: `url("${appBg}")` }}
            >
              <AppHeader />
              <main className="relative flex-1 px-6 py-6">
                <div className="relative z-10 w-full min-w-0">
                  <WorkspaceBoundary><Outlet /></WorkspaceBoundary>
                </div>
              </main>
            </div>
          </div>
          <DeviceManagerModal />
        </OnboardingProvider>
      </DeviceManagerProvider>
    </GateMonitoringProvider>
  );
}
