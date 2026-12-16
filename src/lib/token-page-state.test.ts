import { describe, expect, it } from "vitest";
import { tokenPageState } from "./token-page-state";

const stranger = { isCurrentHolder: false, isFormerHolder: false };
const current = { isCurrentHolder: true, isFormerHolder: false };
const former = { isCurrentHolder: false, isFormerHolder: true };

describe("tokenPageState", () => {
  it("shows actuel to the current holder, scanned or not", () => {
    expect(tokenPageState({ scanned: true, hasPassages: true, viewer: current })).toBe("actuel");
    expect(tokenPageState({ scanned: false, hasPassages: true, viewer: current })).toBe("actuel");
  });
  it("shows scan to a former holder who scanned", () => {
    expect(tokenPageState({ scanned: true, hasPassages: true, viewer: former })).toBe("scan");
  });
  it("shows ancien to a former holder who did not scan", () => {
    expect(tokenPageState({ scanned: false, hasPassages: true, viewer: former })).toBe("ancien");
  });
  it("shows scan to a stranger who scanned", () => {
    expect(tokenPageState({ scanned: true, hasPassages: true, viewer: stranger })).toBe("scan");
  });
  it("keeps strangers without scan on the unscanned view", () => {
    expect(tokenPageState({ scanned: false, hasPassages: true, viewer: stranger })).toBe("unscanned");
  });
  it("shows neuf when there is no passage and the token was scanned", () => {
    expect(tokenPageState({ scanned: true, hasPassages: false, viewer: stranger })).toBe("neuf");
  });
  it("keeps a new token unscanned without the scan marker", () => {
    expect(tokenPageState({ scanned: false, hasPassages: false, viewer: stranger })).toBe("unscanned");
  });
  it("lets an admin read any token without the scan marker", () => {
    expect(tokenPageState({ scanned: false, hasPassages: true, viewer: stranger, admin: true })).toBe("admin");
    expect(tokenPageState({ scanned: false, hasPassages: false, viewer: stranger, admin: true })).toBe("admin");
  });
  it("keeps the usual states for an admin who scanned or held the token", () => {
    expect(tokenPageState({ scanned: true, hasPassages: true, viewer: stranger, admin: true })).toBe("scan");
    expect(tokenPageState({ scanned: true, hasPassages: false, viewer: stranger, admin: true })).toBe("neuf");
    expect(tokenPageState({ scanned: false, hasPassages: true, viewer: former, admin: true })).toBe("ancien");
    expect(tokenPageState({ scanned: false, hasPassages: true, viewer: current, admin: true })).toBe("actuel");
  });
});
