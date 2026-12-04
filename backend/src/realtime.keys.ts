export const Realtime = {
  Path: "/api/realtime",
  Channel: "sasco_realtime",
  Changed: "changed",
} as const;

export const RealtimeTopic = {
  Audit: "audit",
  Receipt: "receipt",
  Inventory: "inventory",
  Pos: "pos",
  Gate: "gate",
  Labels: "labels",
} as const;

export type RealtimeTopic = (typeof RealtimeTopic)[keyof typeof RealtimeTopic];
