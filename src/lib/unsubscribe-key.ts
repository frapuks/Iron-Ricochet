/** Keys are 32 random bytes in base64url (43 characters); anything else cannot be in the database. */
export function isUnsubscribeKeyShape(key: unknown): key is string {
  return typeof key === "string" && key.length >= 16 && key.length <= 128 && /^[A-Za-z0-9_-]+$/.test(key);
}
