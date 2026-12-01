import { describe, expect, it, vi, beforeEach } from "vitest";

const mockAuth = vi.fn();
const mockLimit = vi.fn();

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("@/db", () => ({
  users: {
    id: "id",
    name: "name",
    mobile: "mobile",
    role: "role",
    status: "status",
    sessionVersion: "sessionVersion",
    mustChangePassword: "mustChangePassword",
    deletedAt: "deletedAt",
  },
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: mockLimit,
        }),
      }),
    }),
  }),
}));

import { getVerifiedUser, requireApiUser } from "@/lib/auth-guard";

describe("getVerifiedUser & session revocation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null when session is missing", async () => {
    mockAuth.mockResolvedValue(null);
    expect(await getVerifiedUser()).toBeNull();
  });

  it("rejects immediately when reporter status is blocked", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "u1", sessionVersion: 1, role: "reporter" },
    });
    mockLimit.mockResolvedValue([
      {
        id: "u1",
        name: "Reporter",
        mobile: "9876543210",
        role: "reporter",
        status: "blocked",
        sessionVersion: 1,
        mustChangePassword: false,
      },
    ]);

    expect(await getVerifiedUser()).toBeNull();
    await expect(requireApiUser("reporter")).rejects.toThrow("UNAUTHORIZED");
  });

  it("rejects immediately when sessionVersion was incremented", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "u1", sessionVersion: 1, role: "reporter" },
    });
    mockLimit.mockResolvedValue([
      {
        id: "u1",
        name: "Reporter",
        mobile: "9876543210",
        role: "reporter",
        status: "active",
        sessionVersion: 2,
        mustChangePassword: true,
      },
    ]);

    expect(await getVerifiedUser()).toBeNull();
  });

  it("enforces role access on requireApiUser", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "u1", sessionVersion: 1, role: "reporter" },
    });
    mockLimit.mockResolvedValue([
      {
        id: "u1",
        name: "Reporter",
        mobile: "9876543210",
        role: "reporter",
        status: "active",
        sessionVersion: 1,
        mustChangePassword: false,
      },
    ]);

    await expect(requireApiUser("admin")).rejects.toThrow("FORBIDDEN");
    const okUser = await requireApiUser("reporter");
    expect(okUser.id).toBe("u1");
  });
});
