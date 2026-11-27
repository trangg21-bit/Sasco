import { createFileRoute } from "@tanstack/react-router";
import { RfidPage } from "@/features/rfid";

export const Route = createFileRoute("/rfid")({
  head: () => ({ meta: [{ title: "Quản lý RFID · SASCO Quản lý kho" }] }),
  component: RfidPage,
});
