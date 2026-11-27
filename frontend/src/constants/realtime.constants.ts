export const RealtimePath = "/api/realtime";
export const RealtimeMessageType = { Changed: "changed" } as const;
export const RealtimeTopic = {
  Audit: "audit",
  Receipt: "receipt",
  Inventory: "inventory",
  Pos: "pos",
  Gate: "gate",
  Labels: "labels",
} as const;
export type RealtimeTopic = (typeof RealtimeTopic)[keyof typeof RealtimeTopic];

export interface RealtimeEvent {
  type: typeof RealtimeMessageType.Changed;
  topic: RealtimeTopic;
  warehouseId: string;
  resourceId: string;
}
