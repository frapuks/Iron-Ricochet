import type { Metadata, Viewport } from "next";
import { Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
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

export const viewport: Viewport = { themeColor: "#FFF8F5" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${newsreader.variable} ${plusJakarta.variable}`}>
      <body className="bg-linen text-ink font-sans antialiased"><NextIntlClientProvider>{children}</NextIntlClientProvider></body>
    </html>
  );
}
