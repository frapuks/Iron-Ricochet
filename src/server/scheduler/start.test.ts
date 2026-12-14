import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./run", () => ({ runJobOnce: vi.fn(async () => "ran") }));

import { runJobOnce } from "./run";
import { MAX_TIMER_MS, startScheduler } from "./start";
import type { ScheduledJob } from "./jobs";

const job: ScheduledJob = { name: "j", slot: { hour: 8, minute: 0 }, run: async () => {} };

function clockAt(iso: string) {
  const timer = { unref: vi.fn() };
  const setTimeoutSpy = vi.fn(() => timer) as unknown as ReturnType<typeof vi.fn<(fn: () => void, ms: number) => typeof timer>>;
  const clearSpy = vi.spyOn(globalThis, "clearTimeout").mockImplementation(() => {});
  return {
    timer,
    setTimeoutSpy,
    clearSpy,
    clock: { now: () => new Date(iso), setTimeout: setTimeoutSpy as unknown as typeof setTimeout },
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
});
