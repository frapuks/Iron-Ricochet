import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/current-user";
import { hasUnreadNotifications } from "@/server/notifications";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(): Promise<NextResponse> {
  const user = await getCurrentUser();
  const unread = user ? await hasUnreadNotifications(user.id) : false;
  return NextResponse.json({ unread }, { headers: NO_STORE });
}
