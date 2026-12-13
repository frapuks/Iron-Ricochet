export type TokenPageState = "unscanned" | "neuf" | "scan" | "actuel" | "ancien";

export function tokenPageState(input: {
  scanned: boolean;
  hasPassages: boolean;
  viewer: { isCurrentHolder: boolean; isFormerHolder: boolean };
}): TokenPageState {
  const { scanned, hasPassages, viewer } = input;
  if (viewer.isCurrentHolder) return "actuel";
  if (!hasPassages) return scanned ? "neuf" : "unscanned";
  if (scanned) return "scan";
  return viewer.isFormerHolder ? "ancien" : "unscanned";
}
