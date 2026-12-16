import "dotenv/config";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { FEEDBACK_GLOBAL_LIMIT, feedbackMail, FEEDBACK_PER_USER_LIMIT, sendFeedback } from "./feedback";
import { MailSendError, sendMail } from "./mailer";

vi.mock("./mailer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./mailer")>()),
  sendMail: vi.fn(async () => {}),
}));

const run = Boolean(process.env.DATABASE_URL);
const sendMailMock = vi.mocked(sendMail);
const sender = (id: string) => ({ id, email: "camille@test.local", emailVerified: true, pseudonym: "Camille" });

describe("feedbackMail", () => {
  it("goes to the contact address, with replies to the sender", () => {
    const m = feedbackMail("contact@test.local", sender("u1"), "bug", "Le bouton ne marche pas");
    expect(m).toMatchObject({ to: "contact@test.local", replyTo: "camille@test.local", subject: "[Ricochet] Bug · Camille" });
    expect(m.text).toContain("Le bouton ne marche pas");
    expect(m.text).toContain("Camille <camille@test.local>");
  });

  it("escapes the message in the html and keeps line breaks out of the subject", () => {
    const m = feedbackMail("contact@test.local", { ...sender("u1"), pseudonym: "A\r\nBcc: x@y" }, "idea", "<script>x</script>");
    expect(m.subject).toBe("[Ricochet] Idée · A Bcc: x@y");
    expect(m.html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(m.html).not.toContain("<script>");
  });

});

describe.skipIf(!run)("sendFeedback", () => {
  const id = `feedback-test-${Math.random().toString(36).slice(2, 10)}`;
  const key = `feedback:${id}`;

  beforeEach(() => {
    vi.stubEnv("CONTACT_EMAIL", "contact@test.local");
    sendMailMock.mockClear();
    sendMailMock.mockImplementation(async () => {});
  });
  // The global counter is shared: tests clear it so they do not depend on each other.
  const keys = [key, "feedback:all"];
  afterEach(async () => {
    vi.unstubAllEnvs();
    await db.authEvent.deleteMany({ where: { key: { in: keys } } });
  });
  afterAll(async () => {
    await db.authEvent.deleteMany({ where: { key: { in: keys } } });
  });

  it("sends the message to the contact address", async () => {
    expect(await sendFeedback(sender(id), "bug", "Oups")).toEqual({ ok: true });
    expect(sendMailMock).toHaveBeenCalledWith(expect.objectContaining({ to: "contact@test.local", replyTo: "camille@test.local" }));
  });

  it("refuses when no contact address is set", async () => {
    vi.stubEnv("CONTACT_EMAIL", "");
    expect(await sendFeedback(sender(id), "bug", "Oups")).toEqual({ ok: false, reason: "unavailable" });
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it("refuses an address that is not confirmed, since replies go there", async () => {
    expect(await sendFeedback({ ...sender(id), emailVerified: false }, "bug", "Oups")).toEqual({ ok: false, reason: "unverified" });
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it(`stops every account after ${FEEDBACK_GLOBAL_LIMIT} messages in an hour`, async () => {
    const now = new Date();
    await db.authEvent.createMany({ data: Array.from({ length: FEEDBACK_GLOBAL_LIMIT }, () => ({ key: "feedback:all", createdAt: now })) });
    expect(await sendFeedback(sender(id), "bug", "Oups")).toEqual({ ok: false, reason: "throttled" });
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it(`stops after ${FEEDBACK_PER_USER_LIMIT} messages in an hour`, async () => {
    for (let i = 0; i < FEEDBACK_PER_USER_LIMIT; i++) {
      expect(await sendFeedback(sender(id), "idea", `Idée ${i}`)).toEqual({ ok: true });
    }
    expect(await sendFeedback(sender(id), "idea", "Une de trop")).toEqual({ ok: false, reason: "throttled" });
    expect(sendMailMock).toHaveBeenCalledTimes(FEEDBACK_PER_USER_LIMIT);
  });

  it("says when the mail could not leave, and still counts the attempt", async () => {
    sendMailMock.mockRejectedValueOnce(new MailSendError("down"));
    expect(await sendFeedback(sender(id), "other", "Bonjour")).toEqual({ ok: false, reason: "failed" });
    expect(await db.authEvent.count({ where: { key } })).toBe(1);
  });
});
