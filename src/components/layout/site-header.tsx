import { LanguageSwitcher } from "./language-switcher";
import { Logo } from "./logo";

export function SiteHeader() {
  return (
    <header className="flex items-center justify-between px-5 py-3.5">
      <Logo />
      <LanguageSwitcher />
    </header>
  );
}
