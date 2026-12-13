import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { isBusyError } from "./busy-error";

const known = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError("x", { code, clientVersion: "test", meta });

describe("isBusyError", () => {
  it("detects a transaction timeout (P2028)", () => expect(isBusyError(known("P2028"))).toBe(true));
  it("detects a write conflict (P2034)", () => expect(isBusyError(known("P2034"))).toBe(true));
  it("detects a pg lock_timeout carried by a raw error code", () => {
    expect(isBusyError(Object.assign(new Error("canceling statement"), { code: "55P03" }))).toBe(true);
  });
  it("detects a pg lock_timeout in the cause or in the meta of a Prisma error", () => {
    expect(isBusyError(new Error("wrapped", { cause: { originalCode: "55P03" } }))).toBe(true);
    expect(isBusyError(known("P2010", { code: "55P03" }))).toBe(true);
    expect(isBusyError(known("P2010", { driverAdapterError: { cause: { originalCode: "55P03" } } }))).toBe(true);
  });
  it("ignores unrelated errors", () => {
    expect(isBusyError(new Error("boom"))).toBe(false);
    expect(isBusyError(known("P2002"))).toBe(false);
    expect(isBusyError(null)).toBe(false);
  });
});
