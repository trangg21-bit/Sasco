import { AuditTab } from "@/constants/inventory-audit.constants";
import { AuditScreenLayout } from "../shared/AuditScreenLayout";
import { AuditDifferencesPanel } from "./components/AuditDifferencesPanel";
import { DifferencesEmptyState } from "./components/DifferencesEmptyState";

export function DifferencesPage() {
  return (
    <AuditScreenLayout
      screen={AuditTab.Differences}
      description="Kiểm tra EPC thiếu/thừa, ghi nguyên nhân, chứng cứ và xử lý điều chỉnh."
    >
      {(detail) => (detail ? <AuditDifferencesPanel detail={detail} /> : <DifferencesEmptyState />)}
    </AuditScreenLayout>
  );
}
