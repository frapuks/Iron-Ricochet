import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { ScheduledJob } from "./jobs";

/** An unfinished run older than this is taken for a crashed process and its slot is reclaimed. */
export const STALE_RUN_MS = 30 * 60_000;

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

const reason = (e: unknown) => (e instanceof Error ? e.message : "unknown error");

/**
 * Runs a job for one slot, at most once across restarts and instances: the unique (job, runKey) row
 * is the lock. A failed job releases its slot so the next start retries it, and a run that never
 * finished (crash) is reclaimed once it is stale.
 */
export async function runJobOnce(job: ScheduledJob, runKey: string, now: Date): Promise<"ran" | "skipped" | "failed"> {
  const claim = () => db.jobRun.create({ data: { job: job.name, runKey, startedAt: now } });
  let id: string;
  try {
    ({ id } = await claim());
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    const stale = await db.jobRun.deleteMany({
      where: { job: job.name, runKey, finishedAt: null, startedAt: { lt: new Date(now.getTime() - STALE_RUN_MS) } },
    });
    if (stale.count !== 1) return "skipped";
    console.log(`[scheduler] ${job.name} reclaimed a stale run ${runKey}`);
    try {
      ({ id } = await claim());
    } catch (e2) {
      if (isUniqueViolation(e2)) return "skipped";
      throw e2;
    }
  }
  try {
    await job.run(now);
  } catch (e) {
    console.error(`[scheduler] ${job.name} failed`, reason(e));
    try {
      await db.jobRun.delete({ where: { id } });
    } catch (e2) {
      console.error(`[scheduler] ${job.name} could not release the run`, reason(e2));
    }
    return "failed";
  }
  try {
    await db.jobRun.update({ where: { id }, data: { finishedAt: new Date() } });
  } catch (e) {
    console.error(`[scheduler] ${job.name} could not mark the run finished`, reason(e));
  }
  return "ran";
}
