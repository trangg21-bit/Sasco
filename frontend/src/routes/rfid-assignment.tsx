import { createFileRoute } from "@tanstack/react-router";
import { RfidAssignmentPage } from "@/features/rfid-assignment";

export const Route = createFileRoute("/rfid-assignment")({
  head: () => ({ meta: [{ title: "Gán mã RFID · SASCO Quản lý kho" }] }),
  component: RfidAssignmentPage,
});

