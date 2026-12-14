"use server";

import { cookies } from "next/headers";
import { getCurrentUser } from "@/server/current-user";
import { setUserLocale } from "@/server/profile";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type Locale } from "./config";

export async function setLocale(locale: Locale): Promise<void> {
  // Server actions are callable from any client: never trust the argument's type.
  if (!isLocale(locale)) return;
  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE, locale, {
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: "lax",
    path: "/",
  });
  const user = await getCurrentUser();
  if (user) await setUserLocale(user.id, locale);
}
