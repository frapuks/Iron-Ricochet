import { getCurrentUser } from "./current-user";
import { getBrowserKeyHash } from "./holder-session";

export type ViewerIdentity = {
  keyHash: string | null;
  user: { id: string; pseudonym: string; pseudonymMasked: boolean } | null;
};

/** Who is looking: the browser key and/or the logged-in account. */
export async function getViewerIdentity(): Promise<ViewerIdentity> {
  const [keyHash, user] = await Promise.all([getBrowserKeyHash(), getCurrentUser()]);
  return { keyHash, user: user ? { id: user.id, pseudonym: user.pseudonym, pseudonymMasked: user.pseudonymMasked } : null };
}
