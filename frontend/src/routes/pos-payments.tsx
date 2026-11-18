import { createFileRoute } from "@tanstack/react-router";
import { PosPaymentsPage } from "@/features/pos";

export const Route = createFileRoute("/pos-payments")({
  head: () => ({ meta: [{ title: "Nhật ký thanh toán · SASCO" }] }),
  component: PosPaymentsPage,
});

