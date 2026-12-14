import "dotenv/config";
import { mkdir, rm } from "node:fs/promises";
import { seedE2e } from "./fixtures/seed";

export default async function globalSetup(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required to seed the e2e data.");
  for (const outbox of [process.env.MAIL_OUTBOX_DIR, process.env.PUSH_OUTBOX_DIR]) {
    if (!outbox) continue;
    await rm(outbox, { recursive: true, force: true });
    await mkdir(outbox, { recursive: true });
  }
  await seedE2e(url);
}
