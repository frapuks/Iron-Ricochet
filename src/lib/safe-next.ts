/** Returns `raw` only if it is a same-origin path; otherwise the fallback. */
export function safeNext(raw: unknown, fallback = "/tokens"): string {
  if (typeof raw !== "string" || raw.length > 512) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  if (raw.includes("\\") || /[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  try {
    if (new URL(raw, "http://x").origin !== "http://x") return fallback;
  } catch {
    return fallback;
  }
  return raw;
}
