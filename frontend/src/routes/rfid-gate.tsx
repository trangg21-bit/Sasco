import { createFileRoute } from "@tanstack/react-router";
import { RfidGatePage } from "@/features/rfid-gate";

export const Route = createFileRoute("/rfid-gate")({
  head: () => ({ meta: [{ title: "Giám sát cổng ra RFID · SASCO Quản lý kho" }] }),
  component: RfidGatePage,
});
