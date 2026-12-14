import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import fr from "../../../../../../messages/fr.json";
import { AccountBlock } from "./account-block";

const h = vi.hoisted(() => ({ thanksSignupAction: vi.fn() }));
vi.mock("./actions", () => ({ thanksSignupAction: h.thanksSignupAction }));

afterEach(() => {
  cleanup();
  h.thanksSignupAction.mockReset();
});

async function submitWith(error: string) {
  h.thanksSignupAction.mockResolvedValue({ error });
  render(
    <NextIntlClientProvider locale="fr" messages={fr} timeZone="Europe/Paris">
      <AccountBlock code="4F7K-2QXM-H8TB" focusEmail={false} />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(fr.auth.email), "alice@example.org");
  await user.type(screen.getByLabelText(fr.auth.password), "motdepasse1");
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: fr.auth.signupSubmit }));
  return screen.findByRole("alert");
}

describe("AccountBlock", () => {
  it("offers to log in when the address already has an account", async () => {
    const alert = await submitWith("emailTaken");
    expect(alert).toHaveTextContent(fr.auth.serverErrors.emailTaken);
    const link = screen.getByRole("link", { name: fr.auth.tabLoginLink });
    expect(link).toHaveAttribute("href", "/login?next=%2Fj%2F4F7K-2QXM-H8TB");
  });

  it("says to check the fields, not that the login failed, on an invalid signup", async () => {
    const alert = await submitWith("invalid");
    expect(alert).toHaveTextContent(fr.auth.serverErrors.signupInvalid);
    expect(alert).not.toHaveTextContent(fr.auth.serverErrors.invalid);
  });
});
