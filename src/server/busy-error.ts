import { Prisma } from "@/generated/prisma/client";

/** Lock wait (lock_timeout) or transaction timeout while the token row is contended. */
export function isBusyError(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2028" || e.code === "P2034")) {
    return true;
  }
  const msg = e instanceof Error ? e.message : "";
  return /lock timeout|55P03|Transaction already closed|Unable to start a transaction/i.test(msg);
}
