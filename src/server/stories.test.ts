import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { generateTokenCode } from "@/lib/token-code";
import { deleteStory, editStory, getEditableStory } from "./stories";

const run = Boolean(process.env.DATABASE_URL);

describe.skipIf(!run)("stories", () => {
  const salt = Math.random().toString(36).slice(2, 10);
  let batchId = "";
  const userIds: string[] = [];
  const holderIds: string[] = [];
  let u = "";
  let other = "";
  let code1 = "";
  let code2 = "";

  async function mkUser(tag: string) {
    const x = await db.user.create({ data: { email: `${tag}-${salt}@test.local`, passwordHash: "x", pseudonym: tag } });
    userIds.push(x.id);
    return x.id;
  }
  async function mkStory(tokenCode: string, userId: string, date: string, text: string, hidden = false) {
    const token = await db.token.findUniqueOrThrow({ where: { code: tokenCode } });
    const h = await db.holder.create({ data: { pseudonym: "H", userId } });
    holderIds.push(h.id);
    const p = await db.passage.create({
      data: {
        tokenId: token.id,
        receiverId: h.id,
        type: "ORIGIN",
        date: new Date(`${date}T00:00:00Z`),
        lat: 45,
        lng: 4,
        locationPrecision: "CITY",
        locationLabel: "Lyon",
      },
    });
    return db.story.create({
      data: { passageId: p.id, authorId: h.id, authorRole: "ORIGIN", text, language: "fr", hidden },
    });
  }

  beforeAll(async () => {
    batchId = (await db.batch.create({ data: { name: `stories-${salt}`, quantity: 0 } })).id;
    code1 = generateTokenCode();
    code2 = generateTokenCode();
    await db.token.create({ data: { code: code1, batchId } });
    await db.token.create({ data: { code: code2, batchId } });
    u = await mkUser("u");
    other = await mkUser("o");
  });

  afterAll(async () => {
    await db.story.deleteMany({ where: { passage: { token: { batchId } } } });
    await db.passage.deleteMany({ where: { token: { batchId } } });
    await db.token.deleteMany({ where: { batchId } });
    await db.batch.delete({ where: { id: batchId } });
    await db.holder.deleteMany({ where: { id: { in: holderIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("keeps the old text as a version on each edit, oldest first", async () => {
    const s = await mkStory(code1, u, "2026-01-01", "first");
    const t1 = new Date("2026-12-14T10:00:00Z");
    expect(await editStory(s.id, u, "second", t1)).toEqual({ ok: true, code: code1 });
    let row = await db.story.findUniqueOrThrow({ where: { id: s.id }, include: { versions: { orderBy: { createdAt: "asc" } } } });
    expect(row.text).toBe("second");
    expect(row.editedAt).toEqual(t1);
    expect(row.versions.map((v) => v.text)).toEqual(["first"]);
    await editStory(s.id, u, "third", new Date("2026-12-14T11:00:00Z"));
    row = await db.story.findUniqueOrThrow({ where: { id: s.id }, include: { versions: { orderBy: { createdAt: "asc" } } } });
    expect(row.versions.map((v) => v.text)).toEqual(["first", "second"]);
  });

  it("writes nothing when the trimmed text is unchanged", async () => {
    const s = await mkStory(code1, u, "2026-01-02", "same");
    expect(await editStory(s.id, u, "  same  ")).toEqual({ ok: true, code: code1 });
    const row = await db.story.findUniqueOrThrow({ where: { id: s.id }, include: { versions: true } });
    expect(row.versions).toHaveLength(0);
    expect(row.editedAt).toBeNull();
  });

  it("refuses another user and unknown ids", async () => {
    const s = await mkStory(code1, u, "2026-01-03", "mine");
    expect(await editStory(s.id, other, "hacked")).toEqual({ ok: false, reason: "notAuthor" });
    expect((await db.story.findUniqueOrThrow({ where: { id: s.id } })).text).toBe("mine");
    expect(await editStory("nope", u, "x")).toEqual({ ok: false, reason: "notFound" });
    expect(await deleteStory(s.id, other)).toEqual({ ok: false, reason: "notAuthor" });
    expect(await deleteStory("nope", u)).toEqual({ ok: false, reason: "notFound" });
    expect(await getEditableStory(s.id, other)).toBeNull();
  });

  it("keeps hidden when a hidden story is edited", async () => {
    const s = await mkStory(code1, u, "2026-01-04", "moderated", true);
    await editStory(s.id, u, "reworded");
    expect((await db.story.findUniqueOrThrow({ where: { id: s.id } })).hidden).toBe(true);
  });

  async function mkGiverStory(hidden: boolean) {
    const receiverStory = await mkStory(code2, other, "2026-02-01", "received");
    const giver = await db.holder.create({ data: { pseudonym: "G", userId: u } });
    holderIds.push(giver.id);
    await db.passage.update({ where: { id: receiverStory.passageId }, data: { giverId: giver.id } });
    return db.story.create({
      data: { passageId: receiverStory.passageId, authorId: giver.id, authorRole: "GIVER", text: "my note", language: "fr", hidden },
    });
  }

  it("closes the passage to its giver when a hidden giver version is deleted", async () => {
    const s = await mkGiverStory(true);
    expect(await deleteStory(s.id, u)).toEqual({ ok: true });
    expect((await db.passage.findUniqueOrThrow({ where: { id: s.passageId } })).giverVersionClosed).toBe(true);
  });

  it("keeps the passage open to its giver when a visible giver version is deleted", async () => {
    const s = await mkGiverStory(false);
    expect(await deleteStory(s.id, u)).toEqual({ ok: true });
    expect((await db.passage.findUniqueOrThrow({ where: { id: s.passageId } })).giverVersionClosed).toBe(false);
  });

  it("deletes the story with its versions", async () => {
    const s = await mkStory(code1, u, "2026-01-05", "gone");
    await editStory(s.id, u, "gone soon");
    expect(await deleteStory(s.id, u)).toEqual({ ok: true });
    expect(await db.story.count({ where: { id: s.id } })).toBe(0);
    expect(await db.storyVersion.count({ where: { storyId: s.id } })).toBe(0);
  });

  it("gives the editable story with its context", async () => {
    const s = await mkStory(code2, u, "2026-02-01", "ctx");
    expect(await getEditableStory(s.id, u)).toEqual({
      id: s.id,
      text: "ctx",
      code: code2,
      date: "2026-02-01",
      locationLabel: "Lyon",
      hidden: false,
    });
    const h = await mkStory(code2, u, "2026-02-02", "masked", true);
    expect(await getEditableStory(h.id, u)).toMatchObject({ hidden: true });
  });

  it("serializes concurrent edits: no lost version", async () => {
    const s = await mkStory(code1, u, "2026-02-03", "original");
    await Promise.all([editStory(s.id, u, "Texte A"), editStory(s.id, u, "Texte B")]);
    const row = await db.story.findUniqueOrThrow({ where: { id: s.id }, include: { versions: true } });
    expect(row.versions).toHaveLength(2);
    expect([...row.versions.map((v) => v.text), row.text].sort()).toEqual(["Texte A", "Texte B", "original"]);
    expect(row.versions.map((v) => v.text)).toContain("original");
  });

});
