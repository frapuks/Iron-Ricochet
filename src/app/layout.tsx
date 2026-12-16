import type { Metadata, Viewport } from "next";
import { Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { THEME_COLORS, themeClass } from "@/lib/theme";
import { getTheme } from "@/server/theme";
import "./globals.css";

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: ["400", "500"],
  style: ["normal", "italic"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Ricochet",
  appleWebApp: { capable: true, title: "Ricochet", statusBarStyle: "default" },
};

/** The browser bar follows the theme chosen in the settings, or the system one on « Auto ». */
export async function generateViewport(): Promise<Viewport> {
  const theme = themeClass(await getTheme());
  if (theme) return { themeColor: THEME_COLORS[theme] };
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
      { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
    ],
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const theme = themeClass(await getTheme());
  return (
    <html lang={locale} className={`${newsreader.variable} ${plusJakarta.variable}${theme ? ` ${theme}` : ""}`}>
      <body className="bg-linen text-ink font-sans antialiased"><NextIntlClientProvider>{children}</NextIntlClientProvider></body>
    </html>
  );
}
