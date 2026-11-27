import { AuditTab } from "@/constants/inventory-audit.constants";
import { AuditScreenLayout } from "../shared/AuditScreenLayout";
import { AuditHandoverPanel } from "./components/AuditHandoverPanel";
import { HandoverEmptyState } from "./components/HandoverEmptyState";

export function HandoverPage() {
  return (
    <AuditScreenLayout
      screen={AuditTab.Handover}
      hideSummary
      description="Thống kê tồn, chênh lệch theo quầy và in biên bản bàn giao ca."
    >
      {(detail) => (detail ? <AuditHandoverPanel detail={detail} /> : <HandoverEmptyState />)}
    </AuditScreenLayout>
  );
}
