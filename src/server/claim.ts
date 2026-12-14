import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { todayInParis } from "@/lib/paris-date";
import { claimInputSchema, storyTextSchema, type ClaimInput } from "@/lib/story-input";
import { normalizeTokenCode } from "@/lib/token-code";
import type { ViewerIdentity } from "./viewer-identity";

type Locale = "fr" | "en";

export type ClaimResult =
  | { ok: true; code: string; passageNumber: number }
  | { ok: false; reason: "notFound" | "currentHolder" | "dateInFuture" | "dateBeforePrevious" };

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

  return db.$transaction(
    async (tx): Promise<ClaimResult> => {
      // Fail fast on lock waits instead of consuming the whole transaction timeout.
      await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'");
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM tokens WHERE code = ${canonical} FOR UPDATE`;
      const tokenId = locked[0]?.id;
      if (!tokenId) return { ok: false, reason: "notFound" };

      const last = await tx.passage.findFirst({
        where: { tokenId },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: { date: true, createdAt: true, receiverId: true, receiver: { select: { browserToken: true, userId: true } } },
      });

      if (
        last &&
        (last.receiver.browserToken === keyHash || (userId != null && last.receiver.userId === userId))
      ) {
        return { ok: false, reason: "currentHolder" };
      }
      if (data.date > todayInParis(now)) return { ok: false, reason: "dateInFuture" };
      if (last && data.date < isoDay(last.date)) {
        return { ok: false, reason: "dateBeforePrevious" };
      }

      let holderData: { pseudonym: string; browserToken: string; userId?: string } = {
        pseudonym: data.pseudonym,
        browserToken: keyHash,
      };
      if (userId) {
        // A logged-in claim always publishes under the account's pseudonym.
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { pseudonym: true } });
        holderData = { pseudonym: user.pseudonym, userId, browserToken: keyHash };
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
          createdAt: new Date(Math.max(Date.now(), last ? last.createdAt.getTime() + 1 : 0)),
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
      const passageNumber = await tx.passage.count({ where: { tokenId } });
      return { ok: true, code: canonical, passageNumber };
    },
    { timeout: 10_000 },
  );
}

export type GiverStoryResult =
  | { ok: true; code: string }
  | { ok: false; reason: "notFound" | "notGiver" | "alreadyExists" | "disputed" };

/** Adds the giver's own version of a passage. Only the passage's giver may. */
export async function addGiverStory(
  passageId: string,
  text: string,
  identity: ViewerIdentity,
  locale: Locale,
): Promise<GiverStoryResult> {
  const { keyHash, user } = identity;
  if (keyHash) assertKeyHash(keyHash);
  const clean = storyTextSchema.parse(text);
  const passage = await db.passage.findUnique({
    where: { id: passageId },
    select: {
      disputed: true,
      token: { select: { code: true } },
      giver: { select: { id: true, browserToken: true, userId: true } },
    },
  });
  if (!passage) return { ok: false, reason: "notFound" };
  if (passage.disputed) return { ok: false, reason: "disputed" };
  const giver = passage.giver;
  const isGiver =
    giver != null &&
    ((keyHash != null && giver.browserToken === keyHash) || (user != null && giver.userId === user.id));
  if (!giver || !isGiver) {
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
