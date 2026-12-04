import { PosCardMetadataKey } from "../../admin/keys";
import { posCardReadSchema, type PosCardRead } from "./dto/pos.dto";

/** Expose only validated, masked reader fields from persisted provider metadata. */
export function readCardMetadata(providerMeta: unknown): PosCardRead | null {
  if (!providerMeta || typeof providerMeta !== "object" || Array.isArray(providerMeta)) return null;
  const parsed = posCardReadSchema.safeParse(
    (providerMeta as Record<string, unknown>)[PosCardMetadataKey.CardRead],
  );
  return parsed.success ? parsed.data : null;
}
