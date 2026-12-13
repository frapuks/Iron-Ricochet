import "dotenv/config";
import { seedE2e } from "./fixtures/seed";

export default async function globalSetup(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required to seed the e2e data.");
  await seedE2e(url);
}
