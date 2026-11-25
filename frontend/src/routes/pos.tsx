import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { PosPage } from "@/features/pos";

const posSearchSchema = z.object({
  orderId: z.string().optional(),
});

export const Route = createFileRoute("/pos")({
  head: () => ({ meta: [{ title: "Bán hàng miễn thuế · SASCO" }] }),
  validateSearch: posSearchSchema,
  component: PosPage,
});

