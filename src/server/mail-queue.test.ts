import { beforeEach, describe, expect, it, vi } from "vitest";

const after = vi.hoisted(() => vi.fn((cb: () => Promise<void>) => void cb()));
vi.mock("next/server", () => ({ after }));
const sendMail = vi.hoisted(() => vi.fn());
vi.mock("./mailer", () => ({ sendMail, describeMailError: () => "boom" }));

import { sendInBackground } from "./mail-queue";

const mail = (to: string) => ({ to, subject: "s", text: "t", html: "h" });

describe("sendInBackground", () => {
  beforeEach(() => {
    after.mockClear();
    sendMail.mockReset();
  });

  it("does nothing for an empty list", () => {
    sendInBackground([]);
    expect(after).not.toHaveBeenCalled();
  });

  it("keeps sending after a failure and logs it once", async () => {
    sendMail.mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    sendInBackground([mail("a@x.fr"), mail("b@x.fr")]);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(2));
    expect(err).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });
});
