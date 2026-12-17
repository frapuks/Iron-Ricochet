import { db } from "@/lib/db";
import { todayInParis } from "@/lib/paris-date";

export type MyTokenCard = {
  code: string;
  points: { lat: number; lng: number }[];
  passages: number;
  cities: number;
  currentCity: string;
  heldSinceDays: number;
  newPassages: number;
};

const DAY_MS = 86_400_000;

function wholeDaysBetween(from: string, to: string): number {
  return Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS));
}

/** Tokens that passed through one of the user's holders, split into held now and passed on. */
export async function listMyTokens(
  userId: string,
  now: Date = new Date(),
): Promise<{ current: MyTokenCard[]; past: MyTokenCard[] }> {
  const [tokens, seen] = await Promise.all([
    db.token.findMany({
      // Disputed passages are not part of the chain: neither listed nor counted.
      where: { passages: { some: { receiver: { userId }, disputed: false } } },
      select: {
        code: true,
        id: true,
        passages: {
          where: { disputed: false },
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
          select: {
            date: true,
            createdAt: true,
            lat: true,
            lng: true,
            locationLabel: true,
            receiver: { select: { userId: true } },
          },
        },
      },
    }),
    db.tokenLastSeen.findMany({ where: { userId }, select: { tokenId: true, seenAt: true } }),
  ]);
  const seenAt = new Map(seen.map((s) => [s.tokenId, s.seenAt.getTime()]));
  const today = todayInParis(now);

  const current: { card: MyTokenCard; sortKey: [number, number] }[] = [];
  const past: { card: MyTokenCard; sortKey: [number, number] }[] = [];

  for (const token of tokens) {
    const list = token.passages;
    const latest = list[list.length - 1];
    const isCurrent = latest.receiver.userId === userId;
    const base = {
      code: token.code,
      points: list.map((p) => ({ lat: p.lat, lng: p.lng })),
      passages: list.length,
      cities: new Set(list.map((p) => p.locationLabel)).size,
      currentCity: latest.locationLabel,
    };
    if (isCurrent) {
      current.push({
        card: {
          ...base,
          heldSinceDays: wholeDaysBetween(latest.date.toISOString().slice(0, 10), today),
          newPassages: 0,
        },
        sortKey: [latest.date.getTime(), latest.createdAt.getTime()],
      });
    } else {
      const lastReceived = Math.max(
        ...list.filter((p) => p.receiver.userId === userId).map((p) => p.createdAt.getTime()),
      );
      const since = Math.max(seenAt.get(token.id) ?? 0, lastReceived);
      past.push({
        card: {
          ...base,
          heldSinceDays: 0,
          newPassages: list.filter((p) => p.createdAt.getTime() > since).length,
        },
        sortKey: [latest.createdAt.getTime(), 0],
      });
    }
  }
  const byKeyDesc = (a: { sortKey: [number, number] }, b: { sortKey: [number, number] }) =>
    b.sortKey[0] - a.sortKey[0] || b.sortKey[1] - a.sortKey[1];
  return {
    current: current.sort(byKeyDesc).map((x) => x.card),
    past: past.sort(byKeyDesc).map((x) => x.card),
  };
}

export async function markTokenSeen(userId: string, tokenId: string, now: Date = new Date()): Promise<void> {
  await db.tokenLastSeen.upsert({
    where: { userId_tokenId: { userId, tokenId } },
    create: { userId, tokenId, seenAt: now },
    update: { seenAt: now },
  });
}
