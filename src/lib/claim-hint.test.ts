import { describe, expect, it } from "vitest";
import { claimMissingHint } from "./claim-hint";

describe("claimMissingHint", () => {
  const keys = ["text", "date", "place", "age"] as const;
  // Every combination of the four conditions.
  for (let mask = 0; mask < 16; mask++) {
    const ok = keys.map((_, i) => Boolean(mask & (1 << i)));
    const expected = keys.filter((_, i) => !ok[i]);
    it(`textOk=${ok[0]} dateOk=${ok[1]} placeOk=${ok[2]} ageOk=${ok[3]}`, () => {
      expect(claimMissingHint({ textOk: ok[0], dateOk: ok[1], placeOk: ok[2], ageOk: ok[3] })).toEqual(expected);
    });
  }
});
