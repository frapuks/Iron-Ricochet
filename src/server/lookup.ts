import { normalizeTokenCode } from "@/lib/token-code";
import { getLookupBlock, recordLookupFailure } from "./lookup-limit";
import { tokenExists } from "./token-view";

export type LookupResult =
  | { ok: true; code: string }
  | { ok: false; reason: "malformed" }
  | { ok: false; reason: "notFound" }
  | { ok: false; reason: "blocked"; until: Date };

/** Order matters: malformed (no DB, not counted) -> blocked -> exists -> record the failure. */
export async function lookupTokenCode(input: string, deviceId: string): Promise<LookupResult> {
  const code = normalizeTokenCode(input);
  if (!code) return { ok: false, reason: "malformed" };

  const block = await getLookupBlock(deviceId);
  if (block.blocked) return { ok: false, reason: "blocked", until: block.until };

  if (await tokenExists(code)) return { ok: true, code };

  await recordLookupFailure(deviceId);
  const after = await getLookupBlock(deviceId);
  if (after.blocked) return { ok: false, reason: "blocked", until: after.until };
  return { ok: false, reason: "notFound" };
}
