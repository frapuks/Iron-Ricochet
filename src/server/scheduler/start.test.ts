import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./run", () => ({ runJobOnce: vi.fn(async () => "ran") }));

import { runJobOnce } from "./run";
import { MAX_TIMER_MS, startScheduler } from "./start";
import { JOBS, type ScheduledJob } from "./jobs";
import { assertValidSlot } from "./time";

const job: ScheduledJob = { name: "j", slot: { hour: 8, minute: 0 }, run: async () => {} };

function clockAt(iso: string) {
  let current = iso;
  const timer = { unref: vi.fn() };
  const setTimeoutSpy = vi.fn(() => timer) as unknown as ReturnType<typeof vi.fn<(fn: () => void, ms: number) => typeof timer>>;
  const clearSpy = vi.spyOn(globalThis, "clearTimeout").mockImplementation(() => {});
  return {
    timer,
    setTimeoutSpy,
    setNow: (next: string) => {
      current = next;
    },
    clearSpy,
    clock: { now: () => new Date(current), setTimeout: setTimeoutSpy as unknown as typeof setTimeout },
  };
}

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("startScheduler", () => {
  it("catches up the current slot at once and arms a capped timer", async () => {
    const c = clockAt("2026-12-14T08:00:00Z");
    startScheduler([job], c.clock);
    await vi.waitFor(() => expect(runJobOnce).toHaveBeenCalledTimes(1));
    expect(vi.mocked(runJobOnce).mock.calls[0][1]).toBe("2026-12-14");
    expect(c.setTimeoutSpy.mock.calls[0][1]).toBe(MAX_TIMER_MS);
    expect(c.timer.unref).toHaveBeenCalled();
  });

  it("arms the exact delay when the slot is near", () => {
    const c = clockAt("2026-12-14T06:59:00Z");
    startScheduler([job], c.clock);
    expect(c.setTimeoutSpy.mock.calls[0][1]).toBe(60_000);
  });

  it("clears the timers on stop", () => {
    const c = clockAt("2026-12-14T06:59:00Z");
    const stop = startScheduler([job], c.clock);
    stop();
    expect(c.clearSpy).toHaveBeenCalledWith(c.timer);
  });

  it("runs the slot when its timer fires, then arms the next one", async () => {
    const c = clockAt("2026-12-14T06:59:00Z");
    startScheduler([job], c.clock);
    expect(c.setTimeoutSpy).toHaveBeenCalledTimes(1);
    vi.mocked(runJobOnce).mockClear();
    c.setNow("2026-12-14T07:00:00Z");
    const fire = c.setTimeoutSpy.mock.calls[0][0];
    fire();
    await vi.waitFor(() => expect(c.setTimeoutSpy).toHaveBeenCalledTimes(2));
    expect(runJobOnce).toHaveBeenCalledTimes(1);
    const [, key, at] = vi.mocked(runJobOnce).mock.calls[0];
    expect(key).toBe("2026-12-14");
    expect(at.toISOString()).toBe("2026-12-14T07:00:00.000Z");
  });

  it("only re-arms when a capped timer wakes up before the slot", async () => {
    const c = clockAt("2026-12-14T08:00:00Z");
    startScheduler([job], c.clock);
    await vi.waitFor(() => expect(runJobOnce).toHaveBeenCalledTimes(1));
    c.setNow("2026-12-14T14:00:00Z");
    c.setTimeoutSpy.mock.calls[0][0]();
    await vi.waitFor(() => expect(c.setTimeoutSpy).toHaveBeenCalledTimes(2));
    expect(runJobOnce).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid slot before running or arming anything", () => {
    const c = clockAt("2026-12-14T08:00:00Z");
    expect(() => startScheduler([{ ...job, slot: { hour: 8, minute: 0, dayOfMonth: 31 } }], c.clock)).toThrow(RangeError);
    expect(runJobOnce).not.toHaveBeenCalled();
    expect(c.setTimeoutSpy).not.toHaveBeenCalled();
  });

  it("registers valid job slots, with the daily token of the month draw at 00:05", () => {
    for (const j of JOBS) expect(() => assertValidSlot(j.slot)).not.toThrow();
    const draw = JOBS.find((j) => j.name === "token-of-the-month");
    expect(draw?.slot).toEqual({ hour: 0, minute: 5 });
  });
});
