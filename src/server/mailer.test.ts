import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const { createTransport } = vi.hoisted(() => ({ createTransport: vi.fn(() => ({ sendMail: vi.fn() })) }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));

import { createMailTransport, describeMailError, sendMail } from "./mailer";

const msg = { to: "a@b.test", subject: "Hello", text: "Open https://x.test/?token=SECRET", html: "<p>x</p>" };

describe("mailer", () => {
  let tmp: string | undefined;
  afterEach(async () => {
    vi.restoreAllMocks();
    createTransport.mockClear();
    if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 3 });
    tmp = undefined;
  });

  it("writes one json file to the outbox and leaves no .tmp behind", async () => {
    tmp = await mkdtemp(path.join(os.tmpdir(), "outbox-"));
    const dir = path.join(tmp, "nested");
    await createMailTransport({ MAIL_OUTBOX_DIR: dir } as unknown as NodeJS.ProcessEnv).send(msg);
    const files = await readdir(dir);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/\.json$/);
    const body = JSON.parse(await readFile(path.join(dir, files[0]), "utf8"));
    expect(body).toMatchObject({ to: msg.to, subject: msg.subject, text: msg.text });
    expect(typeof body.createdAt).toBe("string");
  });

  it("uses a secure SMTP connection on port 465 only", async () => {
    createMailTransport({ SMTP_HOST: "smtp.x", SMTP_PORT: "465" } as unknown as NodeJS.ProcessEnv);
    expect(createTransport).toHaveBeenLastCalledWith(expect.objectContaining({ host: "smtp.x", port: 465, secure: true }));
    createMailTransport({ SMTP_HOST: "smtp.x", SMTP_PORT: "587" } as unknown as NodeJS.ProcessEnv);
    expect(createTransport).toHaveBeenLastCalledWith(expect.objectContaining({ port: 587, secure: false }));
  });

  it("does not log the email body in production without SMTP", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await createMailTransport({ NODE_ENV: "production" } as unknown as NodeJS.ProcessEnv).send(msg);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("SECRET");
  });

  it("logs and throws SMTP failures without the recipients", async () => {
    vi.stubEnv("SMTP_HOST", "smtp.x");
    vi.stubEnv("MAIL_OUTBOX_DIR", "");
    const smtpError = Object.assign(new Error("Can't send mail - all recipients were rejected: 550 <victim@example.org>"), {
      code: "EENVELOPE",
      responseCode: 550,
      rejected: ["victim@example.org"],
      response: "550 5.1.1 <victim@example.org>: unknown",
    });
    createTransport.mockReturnValueOnce({ sendMail: vi.fn().mockRejectedValue(smtpError) });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const thrown = await sendMail({ ...msg, to: "victim@example.org" }).catch((e: unknown) => e);
    vi.unstubAllEnvs();
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).not.toBe(smtpError);
    expect(String((thrown as Error).message)).toContain("EENVELOPE");
    expect((thrown as Error).cause).toBeUndefined();
    expect(error).toHaveBeenCalled();
    const logged = JSON.stringify(error.mock.calls) + String(thrown) + JSON.stringify(thrown);
    expect(logged).not.toContain("victim@example.org");
  });

  it("describes any error without email addresses", () => {
    expect(describeMailError(Object.assign(new Error("Invalid login for bob@x.test"), { code: "EAUTH", responseCode: 535 }))).toBe(
      "EAUTH 535: Invalid login for [address]",
    );
    expect(describeMailError("boom")).toBe("unknown error");
  });
});
