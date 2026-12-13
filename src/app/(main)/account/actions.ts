"use server";

import { redirect } from "next/navigation";
import { endSession } from "@/server/current-user";

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/");
}
