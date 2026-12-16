import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import fr from "../../../messages/fr.json";
import { ThemeSwitcher } from "./theme-switcher";

describe("ThemeSwitcher", () => {
  afterEach(() => {
    cleanup();
    document.documentElement.className = "";
    document.cookie = "ricochet_theme=; max-age=0; path=/";
  });

  it("applies the choice on the page at once and remembers it in a cookie", async () => {
    render(
      <NextIntlClientProvider locale="fr" messages={fr}>
        <ThemeSwitcher initial="system" />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("button", { name: "Auto" })).toHaveAttribute("aria-pressed", "true");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Sombre" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(document.cookie).toContain("ricochet_theme=dark");
    await user.click(screen.getByRole("button", { name: "Clair" }));
    expect(document.documentElement).toHaveClass("light");
    expect(document.documentElement).not.toHaveClass("dark");
    await user.click(screen.getByRole("button", { name: "Auto" }));
    expect(document.documentElement.classList.contains("light")).toBe(false);
    expect(document.cookie).toContain("ricochet_theme=system");
  });
});

describe("ThemeSwitcher, browser bar", () => {
  afterEach(() => {
    cleanup();
    document.head.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  });

  it("gives the browser bar the colour of the chosen theme, and back to the system on « Auto »", async () => {
    document.head.insertAdjacentHTML(
      "beforeend",
      '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#FFF8F5"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#1A1412">',
    );
    render(
      <NextIntlClientProvider locale="fr" messages={fr}>
        <ThemeSwitcher initial="system" />
      </NextIntlClientProvider>,
    );
    const colours = () => [...document.head.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute("content"));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Sombre" }));
    expect(colours()).toEqual(["#1A1412", "#1A1412"]);
    await user.click(screen.getByRole("button", { name: "Auto" }));
    expect(colours()).toEqual(["#FFF8F5", "#1A1412"]);
  });
});
