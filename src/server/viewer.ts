import { db } from "@/lib/db";
import { isHolderOf } from "./holder-match";
import type { ViewerIdentity } from "./viewer-identity";

export type Viewer = {
  isCurrentHolder: boolean;
  isFormerHolder: boolean;
  givenPassageIds: string[];
  receivedPassageIds: string[];
  knownPseudonym: string | null;
  /** Stories of this token written by the logged-in account. */
  editableStoryIds: string[];
};

const NONE: Viewer = {
  isCurrentHolder: false,
  isFormerHolder: false,
  givenPassageIds: [],
  receivedPassageIds: [],
  knownPseudonym: null,
  editableStoryIds: [],
};

type HolderRef = { browserToken: string | null; userId: string | null } | null;

/** What this browser key and/or account is to this token. */
export async function getViewer(tokenId: string, identity: ViewerIdentity): Promise<Viewer> {
  const { keyHash, user } = identity;
  if (!keyHash && !user) return { ...NONE, givenPassageIds: [], receivedPassageIds: [], editableStoryIds: [] };

  const mine = (h: HolderRef) => h != null && isHolderOf(h, identity);
  const holderSelect = { browserToken: true, userId: true } as const;

  const [passages, known, stories] = await Promise.all([
    db.passage.findMany({
      where: { tokenId },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        disputed: true,
        receiver: { select: holderSelect },
        giver: { select: holderSelect },
      },
    }),
    // Logged in: the account's pseudonym. Otherwise the browser's latest holder with a pseudonym.
    // Holder has no createdAt; a Holder is created with its passage, so the latest
    // passage received by this browser carries its most recently created Holder.
    user || !keyHash
      ? null
      : db.passage.findMany({
          where: { receiver: { browserToken: keyHash, pseudonym: { not: null }, pseudonymMasked: false } },
          orderBy: { createdAt: "desc" },
          select: { receiver: { select: { pseudonym: true } } },
        }),
    user
      ? db.story.findMany({ where: { passage: { tokenId }, author: { userId: user.id } }, select: { id: true } })
      : [],
  ]);

  // A disputed passage is not part of the chain: its receiver is neither the current holder nor a
  // former one, and the holder before it is current again.
  const chain = passages.filter((p) => !p.disputed);
  const isCurrentHolder = mine(chain[0]?.receiver ?? null);
  const receivedPassageIds = passages.filter((p) => mine(p.receiver)).map((p) => p.id);
  const heldIt = chain.some((p) => mine(p.receiver));
  const knownPseudonym = user
    ? user.pseudonymMasked
      ? null
      : user.pseudonym
    : (known?.[0]?.receiver.pseudonym ?? null);
  return {
    isCurrentHolder,
    isFormerHolder: heldIt && !isCurrentHolder,
    givenPassageIds: passages.filter((p) => mine(p.giver)).map((p) => p.id),
    receivedPassageIds,
    knownPseudonym,
    editableStoryIds: stories.map((x) => x.id),
  };
}
