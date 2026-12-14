import "dotenv/config";
import { randomBytes } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { runJobOnce } from "./run";
import type { ScheduledJob } from "./jobs";

describe.skipIf(!process.env.DATABASE_URL)("runJobOnce", () => {
  const name = `test-${randomBytes(4).toString("hex")}`;
  const now = new Date("2026-12-14T07:00:00Z");
  const make = (run: () => Promise<void>): ScheduledJob => ({ name, slot: { hour: 8, minute: 0 }, run });

  afterAll(async () => {
    await db.jobRun.deleteMany({ where: { job: name } });
  });

  it("runs once per key", async () => {
    const run = vi.fn(async () => {});
    expect(await runJobOnce(make(run), "k1", now)).toBe("ran");
    expect(await runJobOnce(make(run), "k1", now)).toBe("skipped");
    expect(run).toHaveBeenCalledTimes(1);
    const row = await db.jobRun.findFirst({ where: { job: name, runKey: "k1" } });
    expect(row?.finishedAt).not.toBeNull();
  });

  it("runs once when two calls race", async () => {
    const run = vi.fn(async () => {});
    const results = await Promise.all([runJobOnce(make(run), "k2", now), runJobOnce(make(run), "k2", now)]);
    expect(results.sort()).toEqual(["ran", "skipped"]);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("releases the slot when the job throws", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn(async () => {
      throw new Error("boom");
    });
    expect(await runJobOnce(make(failing), "k3", now)).toBe("failed");
    expect(await db.jobRun.count({ where: { job: name, runKey: "k3" } })).toBe(0);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    expect(await runJobOnce(make(async () => {}), "k3", now)).toBe("ran");
  });

  it("reclaims a stale unfinished run", async () => {
    await db.jobRun.create({ data: { job: name, runKey: "k4", startedAt: new Date(now.getTime() - 31 * 60_000) } });
    const run = vi.fn(async () => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      expect(await runJobOnce(make(run), "k4", now)).toBe("ran");
    } finally {
      log.mockRestore();
    }
    expect(run).toHaveBeenCalledTimes(1);
    const row = await db.jobRun.findFirst({ where: { job: name, runKey: "k4" } });
    expect(row?.finishedAt).not.toBeNull();
  });

  it("skips a recent unfinished run", async () => {
    await db.jobRun.create({ data: { job: name, runKey: "k5", startedAt: new Date(now.getTime() - 5 * 60_000) } });
    const run = vi.fn(async () => {});
    expect(await runJobOnce(make(run), "k5", now)).toBe("skipped");
    expect(run).not.toHaveBeenCalled();
  });

  it("keeps the run when it cannot be marked finished", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const update = vi.spyOn(db.jobRun, "update").mockRejectedValueOnce(new Error("db down"));
    try {
      expect(await runJobOnce(make(async () => {}), "k6", now)).toBe("ran");
      expect(errors.mock.calls.some((c) => String(c[0]).includes("could not mark the run finished"))).toBe(true);
    } finally {
      update.mockRestore();
      errors.mockRestore();
    }
    expect(await db.jobRun.count({ where: { job: name, runKey: "k6" } })).toBe(1);
    expect(await runJobOnce(make(async () => {}), "k6", now)).toBe("skipped");
  });
});
