import { createFileRoute } from "@tanstack/react-router";
import { CamerasPage } from "@/features/cameras/CamerasPage";

export const Route = createFileRoute("/cameras")({
  head: () => ({ meta: [{ title: "Giám sát camera an ninh · SASCO Quản lý kho" }] }),
  component: CamerasPage,
});
