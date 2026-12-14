import { describe, expect, it } from "vitest";
import { checkStartupConfig } from "./startup-config";

const env = (e: Record<string, string>) => e as NodeJS.ProcessEnv;

describe("checkStartupConfig", () => {
  it("requires SMTP_FROM when SMTP_HOST is set", () => {
    const { errors } = checkStartupConfig(env({ SMTP_HOST: "smtp.x" }));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("SMTP_FROM");
    expect(checkStartupConfig(env({ SMTP_HOST: "smtp.x", SMTP_FROM: "a@b.fr" })).errors).toEqual([]);
  });

  it("rejects an invalid CONTACT_EMAIL without echoing it", () => {
    const { errors, warnings } = checkStartupConfig(env({ CONTACT_EMAIL: "nope" }));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("CONTACT_EMAIL");
    expect([...errors, ...warnings].join("\n")).not.toContain("nope");
  });

  it("accepts a valid CONTACT_EMAIL", () => {
    expect(checkStartupConfig(env({ CONTACT_EMAIL: "a@b.fr" })).errors).toEqual([]);
  });

  it("is silent on a complete production configuration", () => {
    const result = checkStartupConfig(
      env({ NODE_ENV: "production", APP_URL: "https://r.fr", SMTP_HOST: "s", SMTP_FROM: "f" }),
    );
    expect(result).toEqual({ errors: [], warnings: [] });
  });

  it("requires APP_URL in production", () => {
    const { errors } = checkStartupConfig(env({ NODE_ENV: "production", SMTP_HOST: "s", SMTP_FROM: "f" }));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("APP_URL");
  });

  it("rejects an APP_URL that is not an http(s) address, without echoing it", () => {
    for (const bad of ["ricochet.example.org", "ftp://ricochet.example.org", "javascript:alert(1)", "https://"]) {
      const { errors, warnings } = checkStartupConfig(env({ APP_URL: bad }));
      expect(errors, bad).toHaveLength(1);
      expect(errors[0]).toContain("APP_URL");
      expect([...errors, ...warnings].join("\n")).not.toContain(bad);
    }
  });

  it("accepts the APP_URL of .env.example, the e2e run and CI", () => {
    for (const ok of ["http://localhost:3000", "http://127.0.0.1:3000", " https://ricochet.example.org/ "]) {
      expect(checkStartupConfig(env({ APP_URL: ok })).errors, ok).toEqual([]);
    }
  });

  it("warns about a partial VAPID configuration", () => {
    const { errors, warnings } = checkStartupConfig(env({ VAPID_PUBLIC_KEY: "x" }));
    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("VAPID");
  });

  it("warns about production without SMTP_HOST", () => {
    const { errors, warnings } = checkStartupConfig(env({ NODE_ENV: "production", APP_URL: "https://r.fr" }));
    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("SMTP_HOST");
  });
});
