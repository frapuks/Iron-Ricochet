import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

type Tree = { [key: string]: string | Tree };

function flattenEntries(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[`${prefix}${key}`, value] as [string, string]]
      : flattenEntries(value, `${prefix}${key}.`),
  );
}
const flattenKeys = (t: Tree) => flattenEntries(t).map(([k]) => k);
const flattenValues = (t: Tree) => flattenEntries(t).map(([, v]) => v);

describe("messages", () => {
  it("fr and en have exactly the same keys", () => {
    expect(flattenKeys(en).sort()).toEqual(flattenKeys(fr).sort());
  });
  it("no message is empty", () => {
    for (const m of [fr, en]) expect(flattenValues(m).every((v) => v.trim() !== "")).toBe(true);
  });
  it("French punctuation never starts a line alone: a non-breaking space holds it", () => {
    const loose = flattenEntries(fr).filter(([, v]) => / [?!:;»]|« /.test(v)).map(([k]) => k);
    expect(loose).toEqual([]);
  });
});
