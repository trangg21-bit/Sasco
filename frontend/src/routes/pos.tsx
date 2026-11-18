import { createFileRoute } from "@tanstack/react-router";
import { PosPage } from "@/features/pos";

export const Route = createFileRoute("/pos")({
  head: () => ({ meta: [{ title: "Bán hàng miễn thuế · SASCO" }] }),
  component: PosPage,
});

