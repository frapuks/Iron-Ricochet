export const TOKEN_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

// Largest multiple of the alphabet size that fits in a byte (31 * 8 = 248).
// Bytes at or above it are rejected so every character is equally likely.
const MAX_UNBIASED_BYTE = 248;
const CODE_LENGTH = 12;

function defaultRandom(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

export function generateTokenCode(
  random: (n: number) => Uint8Array = defaultRandom,
): string {
  let chars = "";
  while (chars.length < CODE_LENGTH) {
    for (const byte of random(CODE_LENGTH - chars.length)) {
      if (byte >= MAX_UNBIASED_BYTE) continue;
      chars += TOKEN_ALPHABET[byte % TOKEN_ALPHABET.length];
      if (chars.length === CODE_LENGTH) break;
    }
  }
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export function normalizeTokenCode(input: string): string | null {
  // Typographic dashes are treated like "-"; non-ASCII is rejected before
  // uppercasing (so "ß" or "ſ" can never fold into a valid letter).
  const stripped = input.replace(/[\s\-\u2010-\u2015\u2212]/g, "");
  if (!/^[A-Za-z0-9]{12}$/.test(stripped)) return null;
  const compact = stripped.toUpperCase();
  for (const c of compact) {
    if (!TOKEN_ALPHABET.includes(c)) return null;
  }
  return `${compact.slice(0, 4)}-${compact.slice(4, 8)}-${compact.slice(8, 12)}`;
}

export function parseScannedText(text: string): string | null {
  const trimmed = text.trim();
  const direct = normalizeTokenCode(trimmed);
  if (direct) return direct;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const match = /^\/j\/([^/]+)\/?$/.exec(url.pathname);
  if (!match) return null;
  try {
    return normalizeTokenCode(decodeURIComponent(match[1]));
  } catch {
    return null;
  }
}

/**
 * What the code boxes keep of a typed or pasted value: up to 12 letters and digits, without
 * dashes or spaces. The case is kept as typed: rewriting it under some phone keyboards (while they
 * compose a word) duplicates characters; the boxes show capitals and the server ignores the case.
 * A pasted token link gives its code.
 */
export function codeBoxesValue(input: string): string {
  const scanned = parseScannedText(input);
  if (scanned) return scanned.replaceAll("-", "");
  return input.replace(/[^A-Za-z0-9]/g, "").slice(0, CODE_LENGTH);
}
