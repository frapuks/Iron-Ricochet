"use server";

import { redirect } from "next/navigation";
import { safeNext } from "@/lib/safe-next";
import { attachBrowserHolders } from "@/server/accounts";
import { getCurrentUser } from "@/server/current-user";
import { getBrowserKeyHash } from "@/server/holder-session";

export async function attachAction(next: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const keyHash = await getBrowserKeyHash();
  if (keyHash) await attachBrowserHolders(user.id, keyHash);
  redirect(safeNext(next));
}
