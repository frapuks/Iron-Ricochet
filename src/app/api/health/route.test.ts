import { describe, expect, it } from "vitest";
import { checkHealth } from "./route";

describe("checkHealth", () => {
  it("returns 200 when the database answers", async () => {
    const res = await checkHealth(async () => 1);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("returns 503 when the database is down", async () => {
    const res = await checkHealth(async () => {
      throw new Error("ECONNREFUSED");
    });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "error" });
  });
});
