import { db } from "@/lib/db";

export type Viewer = {
  isCurrentHolder: boolean;
  isFormerHolder: boolean;
  givenPassageIds: string[];
  knownPseudonym: string | null;
};

const NONE: Viewer = {
  isCurrentHolder: false,
  isFormerHolder: false,
  givenPassageIds: [],
  knownPseudonym: null,
};

/** What this browser (identified by its key hash) is to this token. */
export async function getViewer(tokenId: string, keyHash: string | null): Promise<Viewer> {
  if (!keyHash) return { ...NONE };

  const [passages, latestReceived] = await Promise.all([
    db.passage.findMany({
      where: { tokenId },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        receiver: { select: { browserToken: true } },
        giver: { select: { browserToken: true } },
      },
    }),
    // Holder has no createdAt; a Holder is created with its passage, so the latest
    // passage received by this browser carries its most recently created Holder.
    db.passage.findFirst({
      where: { receiver: { browserToken: keyHash } },
      orderBy: { createdAt: "desc" },
      select: { receiver: { select: { pseudonym: true } } },
    }),
  ]);

  const isCurrentHolder = passages[0]?.receiver.browserToken === keyHash;
  const receivedAny = passages.some((p) => p.receiver.browserToken === keyHash);
  return {
    isCurrentHolder,
    isFormerHolder: receivedAny && !isCurrentHolder,
    givenPassageIds: passages.filter((p) => p.giver?.browserToken === keyHash).map((p) => p.id),
    knownPseudonym: latestReceived?.receiver.pseudonym ?? null,
  };
}
