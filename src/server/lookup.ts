import { normalizeTokenCode } from "@/lib/token-code";
import { getLookupBlock, recordLookupFailure } from "./lookup-limit";
import { tokenExists } from "./token-view";

export type LookupResult =
  | { ok: true; code: string }
  | { ok: false; reason: "malformed" }
  | { ok: false; reason: "notFound" }
  | { ok: false; reason: "blocked"; until: Date };

/**
 * Order matters: blocked -> malformed (not counted: no code can match it) -> exists -> record the
 * failure. A blocked device is told so whatever it types.
 */
export async function lookupTokenCode(input: string, deviceId: string): Promise<LookupResult> {
  const block = await getLookupBlock(deviceId);
  if (block.blocked) return { ok: false, reason: "blocked", until: block.until };

  const code = normalizeTokenCode(input);
  if (!code) return { ok: false, reason: "malformed" };

  if (await tokenExists(code)) return { ok: true, code };

  await recordLookupFailure(deviceId);
  const after = await getLookupBlock(deviceId);
  if (after.blocked) return { ok: false, reason: "blocked", until: after.until };
  return { ok: false, reason: "notFound" };
}
