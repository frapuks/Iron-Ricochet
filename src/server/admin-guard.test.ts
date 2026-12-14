import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("./current-user", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

import { isAdminUser, requireAdminPage } from "./admin-guard";

const user = (role: "USER" | "ADMIN") => ({
  id: "u1",
  sessionId: "s1",
  email: "a@b.test",
  pseudonym: "A",
  role,
  locale: "fr" as const,
  emailVerified: true,
});

describe("requireAdminPage", () => {
  beforeEach(() => {
    h.getCurrentUser.mockReset();
  });

  it("redirects a logged-out visitor to the login with next", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    await expect(requireAdminPage("/admin/tokens")).rejects.toThrow("REDIRECT /login?next=%2Fadmin%2Ftokens");
  });
  it("answers 404 to a plain user", async () => {
    h.getCurrentUser.mockResolvedValue(user("USER"));
    await expect(requireAdminPage("/admin/tokens")).rejects.toThrow("NOT_FOUND");
  });
  it("returns the admin", async () => {
    const admin = user("ADMIN");
    h.getCurrentUser.mockResolvedValue(admin);
    await expect(requireAdminPage("/admin/tokens")).resolves.toBe(admin);
  });
});

describe("isAdminUser", () => {
  it("is true only for an admin", () => {
    expect(isAdminUser(null)).toBe(false);
    expect(isAdminUser(user("USER") as never)).toBe(false);
    expect(isAdminUser(user("ADMIN") as never)).toBe(true);
  });
});
