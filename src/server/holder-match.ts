/**
 * Whether a holder belongs to whoever is looking. The account always matches its own holders. The
 * browser key matches too, except for a holder linked to another account: on a shared browser, a
 * second account must not act as the first account's holder. Logged out, the browser key still
 * recognises every holder it created.
 */
export function isHolderOf(
  holder: { browserToken: string | null; userId: string | null },
  identity: { keyHash: string | null; user: { id: string } | null },
): boolean {
  const { keyHash, user } = identity;
  if (user != null && holder.userId === user.id) return true;
  return (
    keyHash != null &&
    holder.browserToken === keyHash &&
    (holder.userId == null || user == null || holder.userId === user.id)
  );
}
