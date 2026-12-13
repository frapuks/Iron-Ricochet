import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { todayInParis } from "@/lib/paris-date";
import { claimInputSchema, storyTextSchema, type ClaimInput } from "@/lib/story-input";
import { normalizeTokenCode } from "@/lib/token-code";

type Locale = "fr" | "en";

export type ClaimResult =
  | { ok: true; passageNumber: number }
  | { ok: false; reason: "notFound" | "currentHolder" | "dateInFuture" | "dateBeforePrevious" };

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Claims a token: creates the holder, the passage and the story in one transaction.
 * The token row is locked so concurrent claims are serialized and each one reads
 * the previous receiver after the other has committed.
 */
export async function claimToken(
  code: string,
  input: ClaimInput,
  keyHash: string,
  locale: Locale,
  now: Date = new Date(),
): Promise<ClaimResult> {
  const canonical = normalizeTokenCode(code);
  if (!canonical) return { ok: false, reason: "notFound" };
  const data = claimInputSchema.parse(input);

  return db.$transaction(
    async (tx): Promise<ClaimResult> => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM tokens WHERE code = ${canonical} FOR UPDATE`;
      const tokenId = locked[0]?.id;
      if (!tokenId) return { ok: false, reason: "notFound" };

      const last = await tx.passage.findFirst({
        where: { tokenId },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: { date: true, receiverId: true, receiver: { select: { browserToken: true } } },
      });

      if (last && last.receiver.browserToken === keyHash) {
        return { ok: false, reason: "currentHolder" };
      }
      if (data.date > todayInParis(now)) return { ok: false, reason: "dateInFuture" };
      if (last && data.date < isoDay(last.date)) {
        return { ok: false, reason: "dateBeforePrevious" };
      }

      const holder = await tx.holder.create({
        data: { pseudonym: data.pseudonym, browserToken: keyHash },
      });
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
      return { ok: true, passageNumber };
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
  keyHash: string,
  locale: Locale,
): Promise<GiverStoryResult> {
  const clean = storyTextSchema.parse(text);
  const passage = await db.passage.findUnique({
    where: { id: passageId },
    select: {
      disputed: true,
      token: { select: { code: true } },
      giver: { select: { id: true, browserToken: true } },
    },
  });
  if (!passage) return { ok: false, reason: "notFound" };
  if (passage.disputed) return { ok: false, reason: "disputed" };
  if (!passage.giver || passage.giver.browserToken !== keyHash) {
    return { ok: false, reason: "notGiver" };
  }
  try {
    await db.story.create({
      data: {
        passageId,
        authorId: passage.giver.id,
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
