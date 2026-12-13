import type { PassageView } from "./token-view-types";

/** The giver may add their version to a passage they gave, if none exists and it is not disputed. */
export function canAddGiverVersion(
  passage: Pick<PassageView, "id" | "giverStory" | "disputed">,
  givenPassageIds: readonly string[],
): boolean {
  return givenPassageIds.includes(passage.id) && passage.giverStory === null && !passage.disputed;
}
