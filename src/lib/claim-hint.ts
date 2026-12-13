export type ClaimHintState = { textOk: boolean; placeOk: boolean; ageOk: boolean };
export type ClaimMissing = "text" | "place" | "age";

/** What is still missing before the story form can be submitted, in display order. */
export function claimMissingHint(state: ClaimHintState): ClaimMissing[] {
  const missing: ClaimMissing[] = [];
  if (!state.textOk) missing.push("text");
  if (!state.placeOk) missing.push("place");
  if (!state.ageOk) missing.push("age");
  return missing;
}
