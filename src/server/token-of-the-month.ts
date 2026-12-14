import { randomInt } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { monthStartDate, parisMonth, previousMonth } from "@/lib/paris-date";

/** Active tokens with a consented, undisputed passage that has a visible origin or receiver story. */
export async function findEligibleTokenIds(): Promise<string[]> {
  const tokens = await db.token.findMany({
    where: {
      status: "ACTIVE",
      passages: {
        some: {
          tokenOfTheMonthConsent: true,
          disputed: false,
          stories: { some: { hidden: false, authorRole: { in: ["ORIGIN", "RECEIVER"] } } },
        },
      },
    },
    select: { id: true },
  });
  return tokens.map((t) => t.id);
}

/** Drops the previous month's token from the pool, unless it is the only candidate. */
export function poolWithoutPrevious(ids: string[], previousId: string | null): string[] {
  const rest = ids.filter((id) => id !== previousId);
  return rest.length > 0 ? rest : ids;
}

export function randomPick(ids: string[]): string {
  return ids[randomInt(ids.length)];
}

export type DrawResult = { status: "drawn"; tokenId: string } | { status: "exists" } | { status: "none" };

export async function drawTokenOfTheMonth(
  now: Date,
  deps: { findEligible?: () => Promise<string[]>; pick?: (ids: string[]) => string } = {},
): Promise<DrawResult> {
  const month = parisMonth(now);
  const monthDate = monthStartDate(month);
  if (await db.tokenOfTheMonth.findUnique({ where: { month: monthDate } })) return { status: "exists" };

  const ids = await (deps.findEligible ?? findEligibleTokenIds)();
  if (ids.length === 0) return { status: "none" };

  const previous = await db.tokenOfTheMonth.findUnique({ where: { month: monthStartDate(previousMonth(month)) } });
  const tokenId = (deps.pick ?? randomPick)(poolWithoutPrevious(ids, previous?.tokenId ?? null));
  try {
    await db.tokenOfTheMonth.create({ data: { tokenId, month: monthDate } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { status: "exists" };
    throw error;
  }
  return { status: "drawn", tokenId };
}

/** The token drawn for the current Paris month, or null. Never an earlier month. */
export async function getTokenOfTheMonthId(now: Date): Promise<string | null> {
  const row = await db.tokenOfTheMonth.findUnique({ where: { month: monthStartDate(parisMonth(now)) } });
  return row?.tokenId ?? null;
}
