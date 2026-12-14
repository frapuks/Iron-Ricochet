import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { ScheduledJob } from "./jobs";

/**
 * Runs a job for one slot, at most once across restarts and instances: the unique (job, runKey) row
 * is the lock. A failed job releases its slot so the next start retries it.
 */
export async function runJobOnce(job: ScheduledJob, runKey: string, now: Date): Promise<"ran" | "skipped" | "failed"> {
  let id: string;
  try {
    ({ id } = await db.jobRun.create({ data: { job: job.name, runKey, startedAt: now } }));
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return "skipped";
    throw e;
  }
  try {
    await job.run(now);
    await db.jobRun.update({ where: { id }, data: { finishedAt: new Date() } });
    return "ran";
  } catch (e) {
    console.error(`[scheduler] ${job.name} failed`, e instanceof Error ? e.message : "unknown error");
    await db.jobRun.delete({ where: { id } }).catch(() => {});
    return "failed";
  }
}
