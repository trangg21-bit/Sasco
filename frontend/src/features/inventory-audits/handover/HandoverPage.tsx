import { AuditTab } from "@/constants/inventory-audit.constants";
import { AuditScreenLayout } from "../shared/AuditScreenLayout";
import { AuditHandoverPanel } from "./components/AuditHandoverPanel";
import { HandoverEmptyState } from "./components/HandoverEmptyState";

export function HandoverPage() {
  return (
    <AuditScreenLayout
      screen={AuditTab.Handover}
      description="Xác nhận kết quả kiểm đếm, tồn bàn giao và xác nhận của người giao/nhận."
    >
      {(detail) => (detail ? <AuditHandoverPanel detail={detail} /> : <HandoverEmptyState />)}
    </AuditScreenLayout>
  );
}
