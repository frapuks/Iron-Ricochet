import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL: "http://localhost:3000",
    viewport: { width: 390, height: 844 },
    locale: "fr-FR",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: "npm run build && npm run start:standalone",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
  },
});
