export const PosStorageKey = {
  RfidDevice: "sasco.pos.rfid_device",
} as const;

export function posPreferenceKey(base: string, userId: string | undefined) {
  return userId ? `${base}.${userId}` : base;
}

export function readPosPreference(key: string): unknown {
  if (!key || typeof window === "undefined") return null;
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function savePosPreference(key: string, value: unknown) {
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Remembering is optional; live connection still works. */
  }
}

export function forgetPosPreference(key: string) {
  if (!key) return;
  try {
    localStorage.removeItem(key);
  } catch {
    /* Storage may be disabled. */
  }
}
