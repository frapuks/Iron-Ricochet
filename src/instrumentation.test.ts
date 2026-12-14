import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { startScheduler } = vi.hoisted(() => ({ startScheduler: vi.fn() }));
vi.mock("./server/scheduler/start", () => ({ startScheduler }));

import { register } from "./instrumentation";

const KEYS = ["NEXT_RUNTIME", "SCHEDULER_DISABLED", "NEXT_PHASE", "SMTP_HOST", "SMTP_FROM"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  delete (globalThis as { __ricochetScheduler?: boolean }).__ricochetScheduler;
  startScheduler.mockClear();
});
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe("register", () => {
  it("does nothing when disabled", async () => {
    process.env.NEXT_RUNTIME = "nodejs";
    process.env.SCHEDULER_DISABLED = "1";
    await register();
    expect(startScheduler).not.toHaveBeenCalled();
  });
  it("does nothing on the edge runtime", async () => {
    process.env.NEXT_RUNTIME = "edge";
    await register();
    expect(startScheduler).not.toHaveBeenCalled();
  });
  it("does nothing during the production build", async () => {
    process.env.NEXT_RUNTIME = "nodejs";
    process.env.NEXT_PHASE = "phase-production-build";
    await register();
    expect(startScheduler).not.toHaveBeenCalled();
  });
  it("starts once even when registered twice", async () => {
    process.env.NEXT_RUNTIME = "nodejs";
    await register();
    await register();
    expect(startScheduler).toHaveBeenCalledTimes(1);
  });
  it("refuses an invalid configuration even when the scheduler is disabled", async () => {
    process.env.NEXT_RUNTIME = "nodejs";
    process.env.SCHEDULER_DISABLED = "1";
    process.env.SMTP_HOST = "smtp.invalid";
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(register()).rejects.toThrow("Invalid configuration");
    expect(error).toHaveBeenCalledWith(expect.stringContaining("[config] SMTP_FROM"));
    error.mockRestore();
  });
});
