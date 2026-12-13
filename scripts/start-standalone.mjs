// Starts the production standalone server (output: "standalone") the way the Docker image does.
// Used by the e2e tests: always binds to 127.0.0.1:3000, whatever PORT/HOSTNAME the environment has.
import { cpSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const standalone = join(root, ".next", "standalone");
if (!existsSync(join(standalone, "server.js"))) {
  console.error("Missing .next/standalone/server.js: run `npm run build` first.");
  process.exit(1);
}
cpSync(join(root, ".next", "static"), join(standalone, ".next", "static"), { recursive: true });
if (existsSync(join(root, "public"))) {
  cpSync(join(root, "public"), join(standalone, "public"), { recursive: true });
}

const child = spawn(process.execPath, [join(standalone, "server.js")], {
  stdio: "inherit",
  cwd: standalone,
  env: { ...process.env, PORT: "3000", HOSTNAME: "127.0.0.1" },
});
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
