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

  it("greets without a name and renders no link block when there is no link", async () => {
    const m = await renderEmail("reportAccepted", "fr", {
      values: { code: "4F7K-2QXM-H8TB", decision: "MARK_DISPUTED" },
    });
    expect(m.subject).toBe("Ton signalement a été traité");
    expect(m.text.startsWith("Bonjour,")).toBe(true);
    expect(m.text).toContain("le passage est marqué comme contesté");
    expect(m.html).not.toContain("<a ");
  });

  it("pluralises the admin recap subject", async () => {
    const two = await renderEmail("adminRecap", "fr", {
      values: { count: 2, date: "1 décembre" },
      link: "https://x.test/admin/reports",
    });
    expect(two.subject).toBe("Ricochet : 2 signalements en attente");
    const one = await renderEmail("adminRecap", "fr", { values: { count: 1, date: "1 décembre" } });
    expect(one.subject).toBe("Ricochet : 1 signalement en attente");
    expect(two.html).toContain("<a ");
  });

  it("renders the English rejected subject", async () => {
    const m = await renderEmail("reportRejected", "en", { values: { code: "X" } });
    expect(m.subject).toBe("Your report has been reviewed");
  });

  it("renders the outro only when the kind has one", async () => {
    const hidden = await renderEmail("storyHidden", "fr", {
      pseudonym: "Lou",
      link: "https://x.test/account",
      values: { code: "C" },
    });
    expect(hidden.text).toContain("Tu le retrouves dans Mon compte.");
    const deleted = await renderEmail("storyDeleted", "fr", { values: { code: "C" } });
    expect(deleted.text).not.toContain("undefined");
    expect(deleted.text.split("\n\n")).toHaveLength(3);
  });
});
