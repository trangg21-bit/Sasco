import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppRoute } from "@/lib/admin-api";
import { PosPaymentsPage } from "@/features/pos";

export const Route = createFileRoute("/pos-payments")({
  beforeLoad: () => {
    throw redirect({
      to: AppRoute.PosOrders,
      replace: true,
    });
  },
  head: () => ({ meta: [{ title: "Lịch sử đơn hàng · SASCO" }] }),
  component: PosPaymentsPage,
});

