export type AdminEnv = { ADMIN_USER?: string; ADMIN_PASSWORD?: string; [key: string]: string | undefined };

/** Constant-time string comparison: always walks the longer length, never returns early. */
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function decodeBase64Utf8(value: string): string | null {
  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** HTTP Basic check. Closed (always false) when ADMIN_PASSWORD is empty or missing. */
export function isAdminAuthorized(authorizationHeader: string | null, env: AdminEnv): boolean {
  const expectedUser = env.ADMIN_USER ?? "";
  const expectedPassword = env.ADMIN_PASSWORD ?? "";
  if (!expectedUser || !expectedPassword || !authorizationHeader) return false;

  const match = /^basic\s+(\S+)\s*$/i.exec(authorizationHeader);
  if (!match) return false;
  const decoded = decodeBase64Utf8(match[1]);
  if (decoded === null) return false;
  const separator = decoded.indexOf(":");
  if (separator === -1) return false;

  const userOk = safeEqual(decoded.slice(0, separator), expectedUser);
  const passwordOk = safeEqual(decoded.slice(separator + 1), expectedPassword);
  return userOk && passwordOk;
}
