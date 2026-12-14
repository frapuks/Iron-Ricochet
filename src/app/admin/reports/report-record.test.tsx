import { cleanup, render, screen, within } from "@testing-library/react";
import { createFormatter, createTranslator, NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import fr from "../../../../messages/fr.json";
import type { ReportRecord as Record_ } from "@/server/moderation-queue";

vi.mock("next-intl/server", () => ({
  getTranslations: async () => createTranslator({ locale: "fr", messages: fr }),
  getFormatter: async () => createFormatter({ locale: "fr", timeZone: "Europe/Paris" }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ decideReportAction: vi.fn() }));

import { ReportRecord } from "./report-record";

const NOW = new Date("2026-12-14T12:00:00Z");

function record(overrides: Partial<Record_>): Record_ {
  return {
    key: "STORY.s1",
    targetType: "STORY",
    reason: "INAPPROPRIATE",
    hidden: true,
    count: 2,
    token: { code: "4F7K-2QXM-H8TB" },
    passage: { id: "p1", date: "2026-03-01", locationLabel: "Lyon", disputed: false },
    content: {
      kind: "story",
      storyId: "s1",
      role: "RECEIVER",
      text: "Un texte offensant",
      editedAt: new Date("2026-03-05T10:00:00Z"),
      versions: [{ text: "Ancien texte", createdAt: new Date("2026-03-02T10:00:00Z") }],
    },
    reports: [
      {
        id: "r2",
        reason: "INAPPROPRIATE",
        explanation: "Ce texte est choquant",
        createdAt: new Date("2026-12-14T10:00:00Z"),
        email: "a@x.test",
        reporterName: "Alice",
        relation: "CURRENT_HOLDER",
        history: { total: 3, accepted: 1, rejected: 2 },
      },
      {
        id: "r1",
        reason: "INAPPROPRIATE",
        explanation: "Pas correct",
        createdAt: new Date("2026-12-13T10:00:00Z"),
        email: "b@x.test",
        reporterName: null,
        relation: "SCAN",
        history: { total: 0, accepted: 0, rejected: 0 },
      },
    ],
    author: {
      holderId: "h1",
      pseudonym: "Camille",
      masked: false,
      account: { id: "u1", email: "camille@x.test" },
      links: ["RECEIVER", "CURRENT_HOLDER"],
      published: 2,
      received: [
        { createdAt: new Date("2026-06-01T10:00:00Z"), reason: "OTHER", status: "ACCEPTED", action: "HIDE" },
        { createdAt: new Date("2026-07-01T10:00:00Z"), reason: "OTHER", status: "REJECTED", action: null },
      ],
      disputedPassages: 1,
    },
    available: { REJECT: true, HIDE: true, DELETE: true, MARK_DISPUTED: true, REPLACE_PSEUDONYM: true, DELETE_ACCOUNT: true },
    ...overrides,
  };
}

async function renderRecord(r: Record_) {
  render(
    <NextIntlClientProvider locale="fr" messages={fr}>
      {await ReportRecord({ record: r, index: 1, total: 2, now: NOW })}
    </NextIntlClientProvider>,
  );
}

describe("ReportRecord", () => {
  afterEach(cleanup);

  it("shows the role line, text, versions and ICU-formatted details for a story report", async () => {
    await renderRecord(record({}));
    expect(screen.getByText("Récit de Camille · 1 mars 2026 · Lyon · jeton 4F7K-2QXM-H8TB")).toBeTruthy();
    expect(screen.getByText("« Un texte offensant »")).toBeTruthy();
    expect(screen.getByText("Versions précédentes")).toBeTruthy();
    expect(screen.getByText(/modifié le 5 mars 2026/)).toBeTruthy();
    expect(screen.getByText("3 autres signalements : 1 accepté, 2 rejetés")).toBeTruthy();
    expect(screen.getByText("Premier signalement")).toBeTruthy();
    expect(screen.getByText("2 signalements reçus, 1 masquage")).toBeTruthy();
    expect(screen.getByText("1 juin 2026 · Autre · masqué")).toBeTruthy();
    expect(screen.getByText("1 passage contesté")).toBeTruthy();
    expect(screen.getByText("Receveur de ce passage · Détenteur actuel")).toBeTruthy();
    expect(screen.getAllByText("camille@x.test")).toHaveLength(1);
  });

  it("shows the passage line and the shown pseudonym for a pseudonym report", async () => {
    await renderRecord(record({ key: "PSEUDONYM.h1", targetType: "PSEUDONYM", reason: "PSEUDONYM_INAPPROPRIATE" }));
    expect(screen.getByText("Passage du 1 mars 2026 · Lyon · jeton 4F7K-2QXM-H8TB")).toBeTruthy();
    expect(screen.getByText("Pseudo affiché : « Camille »")).toBeTruthy();
    expect(screen.queryByText("« Un texte offensant »")).toBeNull();
    expect(screen.queryByText("Versions précédentes")).toBeNull();
    expect(screen.queryByText(/modifié le/)).toBeNull();
  });

  it("shows the context story text for a passage report, without versions", async () => {
    await renderRecord(record({ key: "PASSAGE.p1", targetType: "PASSAGE", reason: "ABUSIVE_CLAIM" }));
    expect(screen.getByText("Passage du 1 mars 2026 · Lyon · jeton 4F7K-2QXM-H8TB")).toBeTruthy();
    expect(screen.getByText("« Un texte offensant »")).toBeTruthy();
    expect(screen.queryByText("Versions précédentes")).toBeNull();
  });

  it("shows the account email once for an author without a pseudonym", async () => {
    const base = record({});
    await renderRecord({ ...base, author: { ...base.author, pseudonym: null } });
    const author = screen.getByText("Auteur du contenu").closest("section")!;
    expect(within(author).getByText("Un détenteur anonyme")).toBeTruthy();
    expect(within(author).getAllByText("camille@x.test")).toHaveLength(1);
  });
});
