import { describe, expect, it } from "vitest";
import { renderEmail } from "./email-templates";

const link = "https://x.test/reset-password?token=abc";

describe("renderEmail", () => {
  it("renders the French reset email", async () => {
    const m = await renderEmail("resetPassword", "fr", { pseudonym: "Lou", link });
    expect(m.subject).toBe("Ton lien pour changer de mot de passe");
    expect(m.text).toContain(link);
    expect(m.text).toContain("Il est valable 1 heure.");
    expect(m.html).toContain("#A13923");
  });

  it("renders the English verify subject", async () => {
    const m = await renderEmail("verifyEmail", "en", { pseudonym: "Lou", link });
    expect(m.subject).toBe("Confirm your email address");
  });

  it("escapes the pseudonym in html", async () => {
    const m = await renderEmail("changeEmail", "fr", { pseudonym: "<script>x</script>", link });
    expect(m.html).toContain("&lt;script&gt;");
    expect(m.html).not.toContain("<script>");
  });
});
