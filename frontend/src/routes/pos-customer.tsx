import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { PosCustomerDisplayPage } from "@/features/pos";

const posCustomerSearchSchema = z.object({
  orderId: z.string().optional(),
});

export const Route = createFileRoute("/pos-customer")({
  head: () => ({ meta: [{ title: "Màn hình khách hàng · SASCO" }] }),
  validateSearch: posCustomerSearchSchema,
  component: PosCustomerRouteComponent,
});

function PosCustomerRouteComponent() {
  const { orderId } = Route.useSearch();
  return <PosCustomerDisplayPage orderId={orderId} />;
}
