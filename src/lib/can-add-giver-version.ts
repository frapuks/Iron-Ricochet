import type { PassageView } from "./token-view-types";

/**
 * The giver may add their version to a passage they gave, if none exists, it is not disputed,
 * and moderation did not remove an earlier one.
 */
export function canAddGiverVersion(
  passage: Pick<PassageView, "id" | "giverStory" | "disputed" | "giverVersionClosed">,
  givenPassageIds: readonly string[],
): boolean {
  return (
    givenPassageIds.includes(passage.id) && passage.giverStory === null && !passage.disputed && !passage.giverVersionClosed
  );
}
