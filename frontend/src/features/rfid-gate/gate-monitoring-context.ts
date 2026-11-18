import { createContext, useContext } from "react";
import type { GateMonitoringValue } from "./GateMonitoringProvider";

// Keep context identity independent of the provider component's Fast Refresh boundary.
export const GateMonitoringContext = createContext<GateMonitoringValue | null>(null);

export function useGateMonitoring() {
  const value = useContext(GateMonitoringContext);
  if (!value) throw new Error("GateMonitoringProvider is required");
  return value;
}
