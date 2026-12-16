import { describe, expect, it } from "vitest";
import { loginMissing, signupMissing } from "./auth-hint";

describe("loginMissing", () => {
  const keys = ["email", "password"] as const;
  for (let mask = 0; mask < 4; mask++) {
    const ok = keys.map((_, i) => Boolean(mask & (1 << i)));
    it(`emailOk=${ok[0]} passwordOk=${ok[1]}`, () => {
      expect(loginMissing({ emailOk: ok[0], passwordOk: ok[1] })).toEqual(keys.filter((_, i) => !ok[i]));
    });
  }
});

describe("signupMissing", () => {
  const keys = ["email", "password", "age", "terms"] as const;
  for (let mask = 0; mask < 16; mask++) {
    const ok = keys.map((_, i) => Boolean(mask & (1 << i)));
    it(`mask ${mask}`, () => {
      expect(signupMissing({ emailOk: ok[0], passwordOk: ok[1], ageOk: ok[2], termsOk: ok[3] })).toEqual(
        keys.filter((_, i) => !ok[i]),
      );
    });
  }
});
