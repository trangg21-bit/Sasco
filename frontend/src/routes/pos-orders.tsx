import { createFileRoute } from "@tanstack/react-router";
import { PosOrdersPage } from "@/features/pos";

export const Route = createFileRoute("/pos-orders")({
  head: () => ({ meta: [{ title: "Lịch sử đơn hàng · SASCO" }] }),
  component: PosOrdersPage,
});

