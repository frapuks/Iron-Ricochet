import { redirect } from "next/navigation";
import { safeNext } from "@/lib/safe-next";
import { listAttachableHolders } from "./accounts";
import { getBrowserKeyHash } from "./holder-session";

/** After a login or signup: offer to attach this browser's holders, else go to `next`. */
export async function postAuthRedirect(next: unknown): Promise<never> {
  const target = safeNext(next);
  const keyHash = await getBrowserKeyHash();
  if (keyHash && (await listAttachableHolders(keyHash)).length > 0) {
    redirect(`/account/attach?next=${encodeURIComponent(target)}`);
  }
  redirect(target);
}
