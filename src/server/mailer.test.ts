import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const { createTransport } = vi.hoisted(() => ({ createTransport: vi.fn(() => ({ sendMail: vi.fn() })) }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));

import { createMailTransport } from "./mailer";

const msg = { to: "a@b.test", subject: "Hello", text: "Open https://x.test/?token=SECRET", html: "<p>x</p>" };

describe("mailer", () => {
  let tmp: string | undefined;
  afterEach(async () => {
    vi.restoreAllMocks();
    createTransport.mockClear();
    if (tmp) await rm(tmp, { recursive: true, force: true });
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
});
