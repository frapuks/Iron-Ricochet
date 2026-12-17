import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { todayInParis } from "@/lib/paris-date";
import { claimInputSchema, storyTextSchema, type ClaimInput } from "@/lib/story-input";
import { normalizeTokenCode } from "@/lib/token-code";
import { isHolderOf } from "./holder-match";
import type { ViewerIdentity } from "./viewer-identity";

type Locale = "fr" | "en";

export type ClaimResult =
  | { ok: true; code: string; passageNumber: number; passageId: string }
  | { ok: false; reason: "notFound" | "currentHolder" | "dateInFuture" | "dateBeforePrevious" | "tooMany" | "ageRequired" };

export const CLAIM_TOKEN_HOUR_LIMIT = 10;
export const CLAIM_TOKEN_DAY_LIMIT = 30;
export const CLAIM_IDENTITY_DAY_LIMIT = 5;

const KEY_HASH = /^[0-9a-f]{64}$/;
function assertKeyHash(h: string) {
  if (!KEY_HASH.test(h)) throw new Error("Invalid browser key hash");
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Claims a token: creates the holder, the passage and the story in one transaction.
 * The token row is locked so concurrent claims are serialized and each one reads
 * the previous receiver after the other has committed.
 */
export async function claimToken(
  code: string,
  input: ClaimInput,
  identity: { keyHash: string; userId: string | null },
  locale: Locale,
  now: Date = new Date(),
): Promise<ClaimResult> {
  const { keyHash, userId } = identity;
  const canonical = normalizeTokenCode(code);
  if (!canonical) return { ok: false, reason: "notFound" };
  assertKeyHash(keyHash);
  const data = claimInputSchema.parse(input);
  // An account confirmed its age at signup; without one, the box must be ticked.
  if (!userId && !data.ageConfirmed) return { ok: false, reason: "ageRequired" };

  return db.$transaction(
    async (tx): Promise<ClaimResult> => {
      // Fail fast on lock waits instead of consuming the whole transaction timeout.
      await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'");
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM tokens WHERE code = ${canonical} FOR UPDATE`;
      const tokenId = locked[0]?.id;
      if (!tokenId) return { ok: false, reason: "notFound" };

      // A disputed passage is not part of the chain: the token goes on from the holder before it.
      const last = await tx.passage.findFirst({
        where: { tokenId, disputed: false },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: { date: true, createdAt: true, receiverId: true, receiver: { select: { browserToken: true, userId: true } } },
      });

      if (last && isHolderOf(last.receiver, { keyHash, user: userId == null ? null : { id: userId } })) {
        return { ok: false, reason: "currentHolder" };
      }
      // Volume limits, read under the token lock and before any write.
      const nowMs = Date.now();
      const hourAgo = new Date(nowMs - 3_600_000);
      const dayAgo = new Date(nowMs - 86_400_000);
      // Sequential: a transaction holds one connection, which runs one query at a time.
      const tokenHour = await tx.passage.count({ where: { tokenId, createdAt: { gt: hourAgo } } });
      const tokenDay = await tx.passage.count({ where: { tokenId, createdAt: { gt: dayAgo } } });
      const identityDay = await tx.passage.count({
        where: {
          createdAt: { gt: dayAgo },
          receiver: { OR: [{ browserToken: keyHash }, ...(userId ? [{ userId }] : [])] },
        },
      });
      if (
        tokenHour >= CLAIM_TOKEN_HOUR_LIMIT ||
        tokenDay >= CLAIM_TOKEN_DAY_LIMIT ||
        identityDay >= CLAIM_IDENTITY_DAY_LIMIT
      ) {
        return { ok: false, reason: "tooMany" };
      }
      if (data.date > todayInParis(now)) return { ok: false, reason: "dateInFuture" };
      if (last && data.date < isoDay(last.date)) {
        return { ok: false, reason: "dateBeforePrevious" };
      }

      // createdAt stays strictly increasing over every passage, disputed ones included.
      const newest = await tx.passage.findFirst({
        where: { tokenId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      let holderData: { pseudonym: string; browserToken: string; userId?: string; pseudonymMasked?: boolean } = {
        pseudonym: data.pseudonym,
        browserToken: keyHash,
      };
      if (userId) {
        // A logged-in claim always publishes under the account's pseudonym.
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { pseudonym: true, pseudonymMasked: true } });
        holderData = { pseudonym: user.pseudonym, userId, browserToken: keyHash, pseudonymMasked: user.pseudonymMasked };
      }
      const holder = await tx.holder.create({ data: holderData });
      const passage = await tx.passage.create({
        data: {
          tokenId,
          giverId: last ? last.receiverId : null,
          receiverId: holder.id,
          type: last ? "GOOD_DEED" : "ORIGIN",
          date: new Date(`${data.date}T00:00:00.000Z`),
          lat: data.lat,
          lng: data.lng,
          locationPrecision: data.precision,
          locationLabel: data.locationLabel,
          tokenOfTheMonthConsent: data.consent,
          // Strictly increasing under the lock, whatever the wall clock does.
          createdAt: new Date(Math.max(Date.now(), newest ? newest.createdAt.getTime() + 1 : 0)),
        },
      });
      await tx.story.create({
        data: {
          passageId: passage.id,
          authorId: holder.id,
          authorRole: last ? "RECEIVER" : "ORIGIN",
          text: data.text,
          language: locale,
        },
      });
      const passageNumber = await tx.passage.count({ where: { tokenId, disputed: false } });
      return { ok: true, code: canonical, passageNumber, passageId: passage.id };
    },
    { timeout: 10_000 },
  );
}

export type GiverStoryResult =
  | { ok: true; code: string }
  | { ok: false; reason: "notFound" | "notGiver" | "alreadyExists" | "disputed" | "closed" };

/** Adds the giver's own version of a passage. Only the passage's giver may. */
export async function addGiverStory(
  passageId: string,
  text: string,
  identity: ViewerIdentity,
  locale: Locale,
): Promise<GiverStoryResult> {
  const { keyHash } = identity;
  if (keyHash) assertKeyHash(keyHash);
  const clean = storyTextSchema.parse(text);
  const passage = await db.passage.findUnique({
    where: { id: passageId },
    select: {
      disputed: true,
      giverVersionClosed: true,
      token: { select: { code: true } },
      giver: { select: { id: true, browserToken: true, userId: true } },
    },
  });
  if (!passage) return { ok: false, reason: "notFound" };
  if (passage.disputed) return { ok: false, reason: "disputed" };
  if (passage.giverVersionClosed) return { ok: false, reason: "closed" };
  const giver = passage.giver;
  if (!giver || !isHolderOf(giver, identity)) {
    return { ok: false, reason: "notGiver" };
  }
  try {
    await db.story.create({
      data: {
        passageId,
        authorId: giver.id,
        authorRole: "GIVER",
        text: clean,
        language: locale,
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, reason: "alreadyExists" };
    }
    throw e;
  }
  return { ok: true, code: passage.token.code };
}
