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
      values: { decision: "MARK_DISPUTED" },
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
    expect(two.subject).toBe("Ricochet\u00a0: 2 signalements en attente");
    const one = await renderEmail("adminRecap", "fr", { values: { count: 1, date: "1 décembre" } });
    expect(one.subject).toBe("Ricochet\u00a0: 1 signalement en attente");
    expect(two.html).toContain("<a ");
  });

  it("renders the English rejected subject", async () => {
    const m = await renderEmail("reportRejected", "en", { values: {} });
    expect(m.subject).toBe("Your report has been reviewed");
  });

  it("never puts the token code in a reporter mail, even when one is passed (R8)", async () => {
    const code = "4F7K-2QXM-H8TB";
    for (const kind of ["reportAccepted", "reportRejected"] as const) {
      for (const locale of ["fr", "en"] as const) {
        const m = await renderEmail(kind, locale, { values: { code, decision: "HIDE" } });
        for (const part of [m.subject, m.text, m.html]) expect(part).not.toContain(code);
      }
    }
  });

  it("renders the outro only when the kind has one", async () => {
    const hidden = await renderEmail("storyHidden", "fr", {
      pseudonym: "Lou",
      link: "https://x.test/j/C",
      values: { code: "C" },
    });
    expect(hidden.text).toContain("Tu peux le modifier ou le supprimer depuis la page du jeton.");
    const deleted = await renderEmail("storyDeleted", "fr", { values: { code: "C" } });
    expect(deleted.text).not.toContain("undefined");
    expect(deleted.text.split("\n\n")).toHaveLength(3);
  });

  it("renders the unsubscribe link after the outro, escaped in html", async () => {
    const m = await renderEmail("newPassage", "fr", {
      pseudonym: "Lou",
      link: "https://x.test/j/4F7K-2QXM-H8TB",
      unsubscribeLink: "https://x.test/unsubscribe/a&b<c>",
      values: { code: "4F7K-2QXM-H8TB", city: "Colmar" },
    });
    expect(m.subject).toBe("Ton jeton 4F7K-2QXM-H8TB vient d’arriver à Colmar");
    expect(m.text).toContain(
      "Ton jeton 4F7K-2QXM-H8TB a fait un nouveau passage\u00a0: il vient d’arriver à Colmar. Découvre ce qui s’est passé\u00a0:",
    );
    const parts = m.text.split("\n\n");
    expect(parts.slice(-2)).toEqual(["Ne plus recevoir d’email pour ce jeton\u00a0:\nhttps://x.test/unsubscribe/a&b<c>", "Ricochet"]);
    expect(m.html).toContain(`href="https://x.test/unsubscribe/a&amp;b&lt;c&gt;"`);
    expect(m.html).toContain("font-size:13px");
    expect(m.html).toContain(">Ne plus recevoir d’email pour ce jeton</a>");
    expect(m.html).not.toContain("<c>");
  });

  it("renders no unsubscribe block without the link", async () => {
    const m = await renderEmail("giverVersion", "en", { link: "https://x.test/j/C", values: { code: "C" } });
    expect(m.subject).toBe("A new version of your passage");
    expect(m.text).not.toContain("Stop receiving");
    expect(m.html).not.toContain("unsubscribe");
  });

  it("labels the html unsubscribe link without the trailing colon, in English too", async () => {
    const m = await renderEmail("giverVersion", "en", {
      link: "https://x.test/j/C",
      unsubscribeLink: "https://x.test/unsubscribe/k",
      values: { code: "C" },
    });
    expect(m.text).toContain("Stop receiving emails for this token:\nhttps://x.test/unsubscribe/k");
    expect(m.html).toContain(">Stop receiving emails for this token</a>");
  });
});
