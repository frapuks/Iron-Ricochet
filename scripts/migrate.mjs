// Applies the pending Prisma migrations with `pg` alone. The Docker image runs this at startup instead
// of `prisma migrate deploy`: Prisma publishes no schema engine for 32-bit ARM (linux/arm/v7).
// It writes the same `_prisma_migrations` rows, takes the same advisory lock and computes the same
// checksums as Prisma, so `prisma migrate` keeps working on the database, before or after.
// Each migration runs in a transaction: statements that forbid one (CREATE INDEX CONCURRENTLY) are not supported.
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const PRISMA_LOCK_ID = 72707369;
const LOCK_TIMEOUT = "60s";

const CREATE_TABLE = `
CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id" VARCHAR(36) PRIMARY KEY NOT NULL,
  "checksum" VARCHAR(64) NOT NULL,
  "finished_at" TIMESTAMPTZ,
  "migration_name" VARCHAR(255) NOT NULL,
  "logs" TEXT,
  "rolled_back_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
)`;

/** @param {string} dir */
function readMigrations(dir) {
  const migrations = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => {
      const sql = readFileSync(join(dir, name, "migration.sql"));
      return { name, sql: sql.toString("utf8"), checksum: createHash("sha256").update(sql).digest("hex") };
    });
  // An empty directory means a broken image: do not start the app on an empty database.
  if (migrations.length === 0) throw new Error(`no migration found in ${dir}`);
  return migrations;
}

/**
 * Applies the pending migrations and returns their names.
 * @param {{ connectionString: string | undefined, dir: string, log?: (line: string) => void }} options
 * @returns {Promise<string[]>}
 */
export async function migrate({ connectionString, dir, log = console.log }) {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const migrations = readMigrations(dir);
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10_000 });
  // Without a listener, a connection lost between two queries would be an uncaught exception.
  client.on("error", () => {});
  await client.connect();
  try {
    // The session lock is released when the connection closes.
    await client.query(`SET lock_timeout = '${LOCK_TIMEOUT}'`);
    await client.query("SELECT pg_advisory_lock($1)", [PRISMA_LOCK_ID]);
    await client.query("RESET lock_timeout");

    await client.query("SET client_min_messages = warning");
    await client.query(CREATE_TABLE);
    await client.query("RESET client_min_messages");
    const { rows } = await client.query(
      `SELECT migration_name, checksum, finished_at FROM "_prisma_migrations" WHERE rolled_back_at IS NULL`,
    );
    const failed = rows.find((row) => row.finished_at === null);
    if (failed) {
      throw new Error(`migration ${failed.migration_name} failed earlier: fix it with \`prisma migrate resolve\``);
    }
    const applied = new Map(rows.map((row) => [row.migration_name, row.checksum]));

    const done = [];
    for (const { name, sql, checksum } of migrations) {
      if (applied.has(name)) {
        if (applied.get(name) !== checksum) log(`migrate: WARNING ${name} was modified after it was applied`);
        continue;
      }
      const startedAt = new Date();
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          `INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at, finished_at, applied_steps_count)
           VALUES ($1, $2, $3, $4, clock_timestamp(), 1)`,
          [randomUUID(), checksum, name, startedAt],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw new Error(`migration ${name} failed and was rolled back: ${error instanceof Error ? error.message : error}`, {
          cause: error,
        });
      }
      log(`migrate: applied ${name}`);
      done.push(name);
    }
    log(done.length === 0 ? "migrate: database is up to date" : `migrate: ${done.length} migration(s) applied`);
    return done;
  } finally {
    await client.end().catch(() => {});
  }
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === self) {
  try {
    await migrate({
      connectionString: process.env.DATABASE_URL,
      dir: join(dirname(self), "..", "prisma", "migrations"),
    });
  } catch (error) {
    console.error(`migrate: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}
