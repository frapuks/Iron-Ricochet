export type NavKey = "home" | "tokens" | "scan" | "notifications" | "account";

export const NAV_ITEMS: readonly { key: NavKey; href: string; central?: true }[] = [
  { key: "home", href: "/" },
  { key: "tokens", href: "/tokens" },
  { key: "scan", href: "/scan", central: true },
  { key: "notifications", href: "/notifications" },
  { key: "account", href: "/account" },
];

/** "/" is active on "/" only; other entries are active on their sub-pages too. */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
