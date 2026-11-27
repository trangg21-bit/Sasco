import { createFileRoute } from "@tanstack/react-router";
import { ReceiptPage } from "@/features/receipts";

export const Route = createFileRoute("/receipts")({
  head: () => ({
    meta: [
      { title: "Nhập kho · SASCO Quản lý kho" },
      { name: "description", content: "Danh sách phiếu nhập kho từ nhà cung cấp và bếp trung tâm SASCO." },
      { property: "og:title", content: "Nhập kho · SASCO Quản lý kho" },
      { property: "og:description", content: "Danh sách phiếu nhập kho từ nhà cung cấp và bếp trung tâm SASCO." },
    ],
  }),
  component: ReceiptPage,
});
