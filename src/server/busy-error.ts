import { Prisma } from "@/generated/prisma/client";

const PG_LOCK_NOT_AVAILABLE = "55P03";
const PRISMA_BUSY_CODES = new Set(["P2028", "P2034"]); // transaction timeout / write conflict

function hasPgLockCode(e: unknown, depth = 0): boolean {
  if (!e || typeof e !== "object" || depth > 4) return false;
  const o = e as Record<string, unknown>;
  const meta = o.meta as Record<string, unknown> | undefined;
  if ([o.code, o.originalCode, meta?.code, meta?.originalCode].includes(PG_LOCK_NOT_AVAILABLE)) return true;
  return hasPgLockCode(o.cause, depth + 1) || hasPgLockCode(meta?.driverAdapterError, depth + 1);
}

/** Lock wait (lock_timeout) or transaction timeout while the token row is contended. */
export function isBusyError(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError && PRISMA_BUSY_CODES.has(e.code)) return true;
  return hasPgLockCode(e);
}
