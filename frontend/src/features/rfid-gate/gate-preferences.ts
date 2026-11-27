export const GateStorageKey = {
  Configuration: "sasco.gate.configuration",
  Device: "sasco.gate.device",
} as const;

export function gatePreferenceKey(base: string, userId: string | undefined) {
  return userId ? `${base}.${userId}` : "";
}

export function readGatePreference(key: string): unknown {
  if (!key || typeof window === "undefined") return null;
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); }
  catch { return null; }
}

export function saveGatePreference(key: string, value: unknown) {
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* Remembering is optional; the live connection still works. */ }
}

export function forgetGatePreference(key: string) {
  if (!key) return;
  try { localStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
}
