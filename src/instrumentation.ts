export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.SCHEDULER_DISABLED === "1") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const g = globalThis as { __ricochetScheduler?: boolean };
  if (g.__ricochetScheduler) return;
  g.__ricochetScheduler = true;
  const { startScheduler } = await import("./server/scheduler/start");
  startScheduler();
}
