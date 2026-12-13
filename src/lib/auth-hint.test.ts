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
  const keys = ["pseudonym", "email", "password", "age", "terms"] as const;
  for (let mask = 0; mask < 32; mask++) {
    const ok = keys.map((_, i) => Boolean(mask & (1 << i)));
    it(`mask ${mask}`, () => {
      expect(
        signupMissing({ pseudonymOk: ok[0], emailOk: ok[1], passwordOk: ok[2], ageOk: ok[3], termsOk: ok[4] }),
      ).toEqual(keys.filter((_, i) => !ok[i]));
    });
  }
});
