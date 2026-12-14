import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "./current-user";
import type { SessionUser } from "./sessions";

export function isAdminUser(user: SessionUser | null): boolean {
  return user?.role === "ADMIN";
}

/** Pages and layouts: logged out goes to the login screen, a non-admin sees a 404. */
export async function requireAdminPage(next: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!isAdminUser(user)) notFound();
  return user;
}
