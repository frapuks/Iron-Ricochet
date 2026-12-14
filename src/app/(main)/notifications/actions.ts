"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/current-user";
import { markAllNotificationsRead, openNotification } from "@/server/notifications";

/** The id comes from the form: openNotification only touches a row owned by the current user. */
export async function openNotificationAction(id: unknown): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Fnotifications");
  const href = await openNotification(user.id, String(id));
  revalidatePath("/", "layout");
  redirect(href);
}

export async function markAllReadAction(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  await markAllNotificationsRead(user.id);
  revalidatePath("/", "layout");
}
