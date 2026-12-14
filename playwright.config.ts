import "dotenv/config";
import path from "node:path";
import { defineConfig } from "@playwright/test";

// Absolute: the standalone server runs from .next/standalone and inherits this variable.
process.env.MAIL_OUTBOX_DIR = path.resolve(process.env.MAIL_OUTBOX_DIR ?? "e2e/.outbox");
process.env.SCHEDULER_DISABLED ??= "1";

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: "http://127.0.0.1:3000",
    viewport: { width: 390, height: 844 },
    locale: "fr-FR",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: "npm run build && npm run start:standalone",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
