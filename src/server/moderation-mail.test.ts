import { describe, expect, it } from "vitest";
import { moderationMail } from "./moderation-mail";

describe("moderationMail", () => {
  it("builds the link from the app url and greets by pseudonym", async () => {
    const m = await moderationMail(
      "storyHidden",
      { email: "a@x.fr", locale: "fr", pseudonym: "Léo" },
      { code: "4F7K-2QXM-H8TB" },
      "/account",
    );
    expect(m.to).toBe("a@x.fr");
    expect(m.subject).toBe("Ton récit a été masqué");
    expect(m.text).toContain("Bonjour Léo,");
    expect(m.text).toContain("http://localhost:3000/account");
  });

  it("has no link without a path", async () => {
    const m = await moderationMail("reportRejected", { email: "a@x.fr", locale: "en", pseudonym: null }, { code: "C" });
    expect(m.text).not.toContain("http");
    expect(m.text.startsWith("Hello,")).toBe(true);
  });
});
