import { sendAdminRecap } from "../admin-recap";
import type { Slot } from "./time";

export type ScheduledJob = { name: string; slot: Slot; run(now: Date): Promise<void> };

export const JOBS: ScheduledJob[] = [{ name: "admin-recap", slot: { hour: 8, minute: 0 }, run: sendAdminRecap }];
