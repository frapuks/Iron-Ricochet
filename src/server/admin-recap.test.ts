import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/app-url", () => ({ getAppUrl: () => "https://ricochet.test" }));

import { buildAdminRecap } from "./admin-recap";

const fr = { email: "a@x.test", locale: "fr" as const, pseudonym: "Ada" };
const en = { email: "b@x.test", locale: "en" as const, pseudonym: null };

describe("buildAdminRecap", () => {
  it("sends nothing when the queue is empty", async () => {
    expect(await buildAdminRecap({ count: 0, oldest: null }, [fr])).toEqual([]);
  });

  it("builds one mail per admin in their language", async () => {
    const mails = await buildAdminRecap({ count: 2, oldest: new Date("2026-12-12T10:00:00Z") }, [fr, en]);
    expect(mails).toHaveLength(2);
    expect(mails[0].to).toBe("a@x.test");
    expect(mails[0].subject).toBe("Ricochet : 2 signalements en attente");
    expect(mails[0].text).toContain("12 décembre");
    expect(mails[0].text).toContain("https://ricochet.test/admin/reports");
    expect(mails[1].subject).toBe("Ricochet: 2 reports pending");
  });
});
