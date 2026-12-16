import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ sendMail: vi.fn(), admins: [] as unknown[] }));
vi.mock("./mailer", async (orig) => ({ ...(await orig<typeof import("./mailer")>()), sendMail: mocks.sendMail }));
vi.mock("./moderation-queue", () => ({
  queueSummary: async () => ({ count: 2, oldest: new Date("2026-12-12T10:00:00Z") }),
}));
vi.mock("@/lib/db", () => ({ db: { user: { findMany: async () => mocks.admins } } }));

vi.mock("@/lib/app-url", () => ({ getAppUrl: () => "https://ricochet.test" }));

import { buildAdminRecap, sendAdminRecap } from "./admin-recap";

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
    expect(mails[0].subject).toBe("Ricochet\u00a0: 2 signalements en attente");
    expect(mails[0].text).toContain("12 décembre");
    expect(mails[0].text).toContain("https://ricochet.test/admin/reports");
    expect(mails[1].subject).toBe("Ricochet: 2 reports pending");
  });
});

describe("sendAdminRecap", () => {
  it("still sends to the others when one mail fails", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.admins = [fr, en];
    mocks.sendMail.mockReset().mockRejectedValueOnce(new Error("smtp down")).mockResolvedValueOnce(undefined);
    await expect(sendAdminRecap()).resolves.toBeUndefined();
    expect(mocks.sendMail).toHaveBeenCalledTimes(2);
    expect(mocks.sendMail.mock.calls[1][0].to).toBe("b@x.test");
    errors.mockRestore();
  });

  it("throws when every mail fails", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.admins = [fr, en];
    mocks.sendMail.mockReset().mockRejectedValue(new Error("smtp down"));
    await expect(sendAdminRecap()).rejects.toThrow("every admin recap mail failed");
    errors.mockRestore();
  });
});
