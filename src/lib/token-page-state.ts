export type TokenPageState = "unscanned" | "neuf" | "scan" | "actuel" | "ancien" | "admin";

/** `admin`: an admin may read any token's journey, without the scan marker and without having held it. */
export function tokenPageState(input: {
  scanned: boolean;
  hasPassages: boolean;
  viewer: { isCurrentHolder: boolean; isFormerHolder: boolean };
  admin?: boolean;
}): TokenPageState {
  const { scanned, hasPassages, viewer, admin = false } = input;
  if (viewer.isCurrentHolder) return "actuel";
  if (!hasPassages) return scanned ? "neuf" : admin ? "admin" : "unscanned";
  if (scanned) return "scan";
  if (viewer.isFormerHolder) return "ancien";
  return admin ? "admin" : "unscanned";
}
