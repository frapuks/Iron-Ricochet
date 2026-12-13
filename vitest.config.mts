import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vitest/config";

// Windows: when the shell's cwd has a lowercase drive letter (`d:\...`), Vitest
// forks its workers from `d:/.../vitest/dist`, while test files import `vitest`
// through Vite, which normalizes the path to `D:/...`. Node ESM caches modules by
// case-sensitive URL, so the worker and the test files get two separate runner
// instances and every file fails with "Vitest failed to find the current suite".
// Uppercasing the drive letter of the worker path makes both share one instance.
const sameDriveLetterCase: Plugin = {
  name: "ricochet:same-drive-letter-case",
  configureVitest({ vitest }) {
    (vitest as { distPath: string }).distPath = vitest.distPath.replace(
      /^[a-z](?=:)/,
      (drive) => drive.toUpperCase(),
    );
  },
};

export default defineConfig({
  plugins: [react(), sameDriveLetterCase],
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "jsdom",
          setupFiles: ["./vitest.setup.ts"],
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/server/**/*.test.ts"],
        },
      },
      {
        // Integration tests: need a real PostgreSQL (skipped without DATABASE_URL).
        extends: true,
        test: {
          name: "db",
          environment: "node",
          include: ["prisma/**/*.test.ts", "src/server/**/*.test.ts"],
        },
      },
    ],
  },
});
