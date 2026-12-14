import { describe, expect, it } from "vitest";
import { notificationWhen } from "./notification-time";

const now = new Date("2026-12-14T15:00:00Z");
// Intl uses a narrow no-break space before units; compare with plain spaces.
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const between = (created: string, at: string) =>
  plain(notificationWhen(new Date(created), new Date(at), "fr", "à l’instant"));
const when = (iso: string) => between(iso, now.toISOString());

describe("notificationWhen", () => {
  it("says just now under a minute", () => expect(when("2026-12-14T14:59:30Z")).toBe("à l’instant"));
  it("counts minutes", () => expect(when("2026-12-14T14:55:00Z")).toBe("il y a 5 min"));
  it("counts hours on the same Paris day", () => expect(when("2026-12-14T13:00:00Z")).toBe("il y a 2 h"));
  it("says yesterday for the previous Paris day", () => expect(when("2026-12-13T20:00:00Z")).toBe("hier"));

  it("follows the Paris calendar day, not UTC or 24 hours", () => {
    // 00:30 Paris on the 14th: same Paris day although the UTC day differs.
    expect(between("2026-12-13T23:30:00Z", "2026-12-14T09:00:00Z")).toBe("il y a 9 h");
    // 23:30 Paris on the 13th, seen at 10:00 Paris on the 14th: yesterday although only 10 h ago.
    expect(between("2026-12-13T22:30:00Z", "2026-12-14T09:00:00Z")).toBe("hier");
    // Two Paris days ago, although under 48 h.
    expect(between("2026-12-13T22:30:00Z", "2026-12-14T23:00:00Z")).toBe("13 déc.");
  });

  it("shows the day and month for older dates", () => expect(when("2026-11-22T10:00:00Z")).toBe("22 nov."));
  it("adds the year when it differs", () => expect(when("2025-11-22T10:00:00Z")).toContain("2025"));

  it("compares years on the Paris calendar around New Year", () => {
    // 00:30 Paris on 1 Jan 2027 (still 2026 in UTC), seen on 4 Jan 2027 Paris: same Paris year.
    expect(between("2026-12-31T23:30:00Z", "2027-01-03T23:30:00Z")).toBe("1 janv.");
    // Seen at 00:30 Paris on 1 Jan 2027 (still 2026 in UTC): 29 Dec 2026 is last year in Paris.
    expect(between("2026-12-29T10:00:00Z", "2026-12-31T23:30:00Z")).toBe("29 déc. 2026");
  });
  it("works in English", () =>
    expect(plain(notificationWhen(new Date("2026-12-14T14:55:00Z"), now, "en", "just now"))).toBe("5 min. ago"));
});
