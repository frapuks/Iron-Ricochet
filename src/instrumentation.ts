export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { checkStartupConfig } = await import("./server/startup-config");
  const { errors, warnings } = checkStartupConfig(process.env);
  for (const warning of warnings) console.warn(`[config] ${warning}`);
  if (errors.length > 0) {
    for (const error of errors) console.error(`[config] ${error}`);
    // Next.js only logs an error thrown here and keeps serving, so a production server must exit itself.
    if (process.env.NODE_ENV === "production") globalThis.process.exit(1);
    throw new Error("Invalid configuration");
  }
  if (process.env.SCHEDULER_DISABLED === "1") return;
  const g = globalThis as { __ricochetScheduler?: boolean };
  if (g.__ricochetScheduler) return;
  g.__ricochetScheduler = true;
  const { startScheduler } = await import("./server/scheduler/start");
  startScheduler();
}
