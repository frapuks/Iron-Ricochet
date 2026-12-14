/**
 * How a holder's name is shown. `null` is an anonymous holder (deleted account),
 * `{ masked: true }` a pseudonym hidden by moderation (the original never leaves the server).
 */
export type DisplayName = string | null | { masked: true };

/** Masked wins over null. */
export function displayNameOf(h: { pseudonym: string | null; pseudonymMasked: boolean }): DisplayName {
  if (h.pseudonymMasked) return { masked: true };
  return h.pseudonym;
}

export function nameKind(n: DisplayName): "named" | "anonymous" | "masked" {
  if (n === null) return "anonymous";
  if (typeof n === "object") return "masked";
  return "named";
}
