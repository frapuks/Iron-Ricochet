import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForDb = globalThis as unknown as { db?: PrismaClient };

function createClient(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
      // Fail fast so /api/health answers 503 instead of hanging when the database is down.
      connectionTimeoutMillis: 5000,
    }),
  });
}

function getClient(): PrismaClient {
  // Reused across hot reloads in development. Created on first use, never at
  // import time, so building without a database works.
  globalForDb.db ??= createClient();
  return globalForDb.db;
}

export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
