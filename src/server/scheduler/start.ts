import { JOBS, type ScheduledJob } from "./jobs";
import { runJobOnce } from "./run";
import { assertValidSlot, nextRunAt, previousRunAt, slotKey } from "./time";

/** setTimeout cannot hold long delays reliably: wake up at least this often and re-check. */
export const MAX_TIMER_MS = 6 * 3_600_000;

type Clock = { now(): Date; setTimeout: typeof setTimeout };

export function startScheduler(
  jobs: ScheduledJob[] = JOBS,
  clock: Clock = { now: () => new Date(), setTimeout },
): () => void {
  for (const job of jobs) assertValidSlot(job.slot);

  const timers = new Set<ReturnType<typeof setTimeout>>();
  let stopped = false;

  const run = (job: ScheduledJob, key: string, at: Date) =>
    runJobOnce(job, key, at).catch((e) => console.error(`[scheduler] ${job.name} error`, e));

  function arm(job: ScheduledJob) {
    if (stopped) return;
    const now = clock.now();
    const next = nextRunAt(now, job.slot);
    const delay = Math.min(next.getTime() - now.getTime(), MAX_TIMER_MS);
    const timer = clock.setTimeout(() => {
      timers.delete(timer);
      // A capped timer wakes up before the slot: just re-arm.
      const work = clock.now() >= next ? run(job, slotKey(next, job.slot), next) : Promise.resolve();
      void work.finally(() => arm(job));
    }, delay);
    timer.unref?.();
    timers.add(timer);
  }

  for (const job of jobs) {
    const now = clock.now();
    void run(job, slotKey(previousRunAt(now, job.slot), job.slot), now);
    arm(job);
  }

  return () => {
    stopped = true;
    for (const t of timers) clearTimeout(t);
    timers.clear();
  };
}
