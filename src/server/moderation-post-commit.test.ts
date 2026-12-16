import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// No database: the transaction is replaced by its committed outcome, so only the work done after
// the commit (reporter lookup, mail building) runs for real.
const h = vi.hoisted(() => ({ transaction: vi.fn(), findMany: vi.fn(), moderationMail: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { $transaction: h.transaction, user: { findMany: h.findMany } } }));
vi.mock("@/lib/app-url", () => ({ getAppUrl: () => "https://ricochet.test" }));
vi.mock("./moderation-mail", async (importOriginal) => {
  const real = await importOriginal<typeof import("./moderation-mail")>();
  h.moderationMail.mockImplementation(real.moderationMail);
  return { moderationMail: h.moderationMail };
});

import { decideReport } from "./moderation";

const committed = {
  ok: true,
  tokenCode: "4F7K2QXMH8TB",
  pending: [{ kind: "storyHidden", to: { email: "author@x.fr", locale: "fr", pseudonym: null }, linkPath: "/j/ABCD-EFGH-JKLM" }],
  reporters: [
    { email: "stored@x.fr", locale: "en", reporterUserId: "u1" },
    { email: "anon@x.fr", locale: "fr", reporterUserId: null },
  ],
};

describe("decideReport after the commit", () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    h.transaction.mockResolvedValue(committed);
    h.findMany.mockResolvedValue([]);
    log = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    log.mockRestore();
    vi.clearAllMocks();
  });

  it("still returns ok, with the stored reporter addresses, when the account lookup fails", async () => {
    h.findMany.mockRejectedValue(new Error("connection lost"));
    const res = await decideReport("STORY.s1", "HIDE", "admin");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.mails.map((m) => m.to).sort()).toEqual(["anon@x.fr", "author@x.fr", "stored@x.fr"]);
    expect(log).toHaveBeenCalled();
  });

  it("returns the mails that could be built when one fails", async () => {
    h.moderationMail.mockRejectedValueOnce(new Error("template"));
    const res = await decideReport("STORY.s1", "HIDE", "admin");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.mails).toHaveLength(2);
    expect(log).toHaveBeenCalled();
  });
});
