import { describe, expect, it } from "vitest";
import { claimMissingHint } from "./claim-hint";

describe("claimMissingHint", () => {
  const cases: [boolean, boolean, boolean, string[]][] = [
    [true, true, true, []],
    [false, true, true, ["text"]],
    [true, false, true, ["place"]],
    [true, true, false, ["age"]],
    [false, false, true, ["text", "place"]],
    [false, true, false, ["text", "age"]],
    [true, false, false, ["place", "age"]],
    [false, false, false, ["text", "place", "age"]],
  ];
  it.each(cases)("textOk=%s placeOk=%s ageOk=%s", (textOk, placeOk, ageOk, expected) => {
    expect(claimMissingHint({ textOk, placeOk, ageOk })).toEqual(expected);
  });
});
