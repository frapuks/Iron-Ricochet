import { getDeviceId } from "@/lib/device";
import { normalizeTokenCode } from "@/lib/token-code";
import { getLookupBlock, recordLookupFailure } from "./lookup-limit";
import { findTokenId } from "./token-view";

export type TokenVisit =
  | { kind: "notFound" }
  | { kind: "redirect"; to: string }
  | { kind: "blocked"; until: Date }
  | { kind: "ok"; code: string; tokenId: string };

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Checks shared by every `/j/[code]/*` page, in order: malformed code (refused without
 * counting), canonical redirect, per-device lookup block, unknown token (counted).
 * `suffix` is the rest of the current route (e.g. "/claim") so the redirect stays on it.
 */
export async function resolveTokenVisit(
  rawCode: string,
  { scanned, suffix = "" }: { scanned: boolean; suffix?: string },
): Promise<TokenVisit> {
  const code = normalizeTokenCode(safeDecode(rawCode));
  if (!code) return { kind: "notFound" };

  if (code !== rawCode) {
    return { kind: "redirect", to: `/j/${code}${suffix}${scanned ? "?scan=1" : ""}` };
  }

  // The proxy always issues a device cookie, so "anonymous" is only a defensive fallback;
  // cookie-less clients are not throttled here (enumeration stays infeasible: 31^12 codes;
  // table growth is bounded by the global purge).
  const deviceId = (await getDeviceId()) ?? "anonymous";
  const block = await getLookupBlock(deviceId);
  if (block.blocked) return { kind: "blocked", until: block.until };

  const tokenId = await findTokenId(code);
  if (!tokenId) {
    await recordLookupFailure(deviceId);
    return { kind: "notFound" };
  }
  return { kind: "ok", code, tokenId };
}
