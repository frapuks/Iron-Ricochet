import { sendAdminRecap } from "../admin-recap";
import { purgeExpiredData } from "../purge";
import { drawTokenOfTheMonth } from "../token-of-the-month";
import { parisMonth } from "@/lib/paris-date";
import type { Slot } from "./time";

export type ScheduledJob = { name: string; slot: Slot; run(now: Date): Promise<void> };

export const JOBS: ScheduledJob[] = [
  { name: "admin-recap", slot: { hour: 8, minute: 0 }, run: sendAdminRecap },
  {
    name: "purge",
    slot: { hour: 4, minute: 30 },
    run: async (now) => {
      await purgeExpiredData(now);
    },
  },
  {
    // Daily and idempotent: a missed or empty day is retried until the month has a token.
    name: "token-of-the-month",
    slot: { hour: 0, minute: 5 },
    run: async (now) => {
      const result = await drawTokenOfTheMonth(now);
      const month = parisMonth(now);
      if (result.status === "drawn") console.log(`[month] drawn for ${month}`);
      else if (result.status === "none") console.log(`[month] no eligible token for ${month}`);
    },
  },
];
