import "dotenv/config";
import { execFile } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import pg from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrate } from "../scripts/migrate.mjs";

const url = process.env.DATABASE_URL;
const root = join(import.meta.dirname, "..");
const realDir = join(root, "prisma", "migrations");

/** Each test gets its own empty database: the runner is about whole databases, not rows. */
describe.skipIf(!url)("startup migrations", { timeout: 60_000 }, () => {
  const created: string[] = [];
  const tmp = mkdtempSync(join(tmpdir(), "ricochet-migrate-"));
  let target: string;
  let dir: string;

  async function query(connectionString: string, sql: string) {
    const client = new pg.Client({ connectionString });
    await client.connect();
    try {
      return (await client.query(sql)).rows;
    } finally {
      await client.end();
    }
  }

  const run = (from = dir) => migrate({ connectionString: target, dir: from, log: () => {} });

  function addMigration(name: string, sql: string) {
    mkdirSync(join(dir, name), { recursive: true });
    writeFileSync(join(dir, name, "migration.sql"), sql);
  }

  function prisma(...args: string[]) {
    return promisify(execFile)(process.execPath, [join(root, "node_modules/prisma/build/index.js"), ...args], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: target },
    });
  }

  beforeEach(async () => {
    const name = `ricochet_migrate_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await query(url!, `CREATE DATABASE ${name}`);
    created.push(name);
    const parsed = new URL(url!);
    parsed.pathname = `/${name}`;
    target = parsed.toString();
    dir = mkdtempSync(join(tmp, "migrations-"));
  });

  afterEach(async () => {
    for (const name of created.splice(0)) await query(url!, `DROP DATABASE ${name} WITH (FORCE)`);
  });

  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it("leaves a database that Prisma sees as up to date", async () => {
    expect((await run(realDir)).length).toBeGreaterThan(0);
    // Both commands exit with an error when something is pending or different.
    expect((await prisma("migrate", "status")).stdout).toContain("up to date");
    await prisma("migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--exit-code");
    expect((await prisma("migrate", "deploy")).stdout).toContain("No pending migrations");
  });

  it("has nothing to do after Prisma, with the same checksums", async () => {
    await prisma("migrate", "deploy");
    const lines: string[] = [];
    const done = await migrate({ connectionString: target, dir: realDir, log: (line) => lines.push(line) });
    expect(done).toEqual([]);
    expect(lines).toEqual(["migrate: database is up to date"]);
  });

  it("applies only the new migrations, in order", async () => {
    addMigration("2_second", "ALTER TABLE a ADD COLUMN y INT;");
    addMigration("1_first", "CREATE TABLE a (x INT);");
    expect(await run()).toEqual(["1_first", "2_second"]);
    addMigration("3_third", "ALTER TABLE a ADD COLUMN z INT;");
    expect(await run()).toEqual(["3_third"]);
    expect(await run()).toEqual([]);
  });

  it("rolls a failed migration back entirely, then retries it once fixed", async () => {
    addMigration("1_first", "CREATE TABLE a (x INT);");
    addMigration("2_broken", "CREATE TABLE b (x INT); ALTER TABLE missing ADD COLUMN y INT;");
    await expect(run()).rejects.toThrow(/2_broken failed and was rolled back/);
    expect(await query(target, "SELECT to_regclass('a') IS NOT NULL AS a, to_regclass('b') IS NOT NULL AS b")).toEqual([
      { a: true, b: false },
    ]);
    addMigration("2_broken", "CREATE TABLE b (x INT);");
    expect(await run()).toEqual(["2_broken"]);
  });

  it("stops on a migration that Prisma left unfinished", async () => {
    addMigration("1_first", "CREATE TABLE a (x INT);");
    await run();
    await query(target, `UPDATE "_prisma_migrations" SET finished_at = NULL`);
    await expect(run()).rejects.toThrow(/1_first failed earlier/);
  });

  it("applies each migration once when two containers start together", async () => {
    cpSync(realDir, dir, { recursive: true });
    const [a, b] = await Promise.all([run(), run()]);
    expect([a.length, b.length].sort((x, y) => x - y)[0]).toBe(0);
    expect(a.length + b.length).toBeGreaterThan(0);
  });

  it("refuses an empty migrations directory", async () => {
    await expect(run()).rejects.toThrow(/no migration found/);
  });
});
