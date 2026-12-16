import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ getCurrentUser: vi.fn(), findUnique: vi.fn() }));
vi.mock("@/server/current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/lib/db", () => ({ db: { batch: { findUnique: h.findUnique } } }));

import { GET } from "./route";

const call = () => GET(new Request("http://x/admin/batches/b1/pdf"), { params: Promise.resolve({ id: "b1" }) });
const user = (role: "USER" | "ADMIN") => ({ id: "u", sessionId: "s", email: "a@b.test", pseudonym: "A", role, locale: "fr", emailVerified: true, alertsEnabled: true });

describe("GET /admin/batches/[id]/pdf", () => {
  beforeEach(() => {
    h.getCurrentUser.mockReset();
    h.findUnique.mockReset().mockResolvedValue(null);
  });

  it("answers 404 without a session, without reading the batch", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
    expect(h.findUnique).not.toHaveBeenCalled();
  });
  it("answers 404 to a plain user", async () => {
    h.getCurrentUser.mockResolvedValue(user("USER"));
    expect((await call()).status).toBe(404);
    expect(h.findUnique).not.toHaveBeenCalled();
  });
  it("answers 404 to an admin for an unknown batch", async () => {
    h.getCurrentUser.mockResolvedValue(user("ADMIN"));
    expect((await call()).status).toBe(404);
    expect(h.findUnique).toHaveBeenCalled();
  });
});
