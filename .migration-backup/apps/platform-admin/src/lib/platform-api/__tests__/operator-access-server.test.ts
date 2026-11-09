import { afterEach, describe, expect, it, vi } from "vitest";
import { assignableOperatorRoles } from "@aivo/security";

const mocks = vi.hoisted(() => ({
  readPlatformSession: vi.fn(async () => ({
    userId: "operator-1",
    role: "PLATFORM_ADMIN",
    accessToken: "session-token",
  })),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ readPlatformSession: mocks.readPlatformSession }));
vi.mock("@/lib/auth/claims", () => ({ validatePlatformClaims: () => ({ ok: true }) }));
vi.mock("@/lib/auth/mint", () => ({
  isJwtExpired: () => false,
  mintPlatformServiceToken: vi.fn(),
}));
vi.mock("@/lib/env", () => ({ SESSION: { audience: "platform-admin", issuer: "aivo" } }));
vi.mock("../service-registry", () => ({ serviceBaseUrl: () => "https://identity.example.test" }));
vi.mock("../model-serving-identity", () => ({ modelServingAuthorization: () => null }));

import { readAssignableRolesSource } from "../server";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("assignable operator role source", () => {
  it("reads the dedicated route and adapts the shared contract", async () => {
    const fetch = vi.fn().mockResolvedValue(response({ roles: assignableOperatorRoles() }));
    vi.stubGlobal("fetch", fetch);

    const result = await readAssignableRolesSource();

    expect(result.state).toBe("available");
    if (result.state === "available") {
      expect(result.provisionable).toHaveLength(8);
      expect(result.privileged.map((role) => role.role)).toEqual(["PLATFORM_ADMIN"]);
    }
    expect(fetch).toHaveBeenCalledWith(
      "https://identity.example.test/api/admin/staff/assignable-roles",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("reports permission denial distinctly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ error: "forbidden" }, 403)));
    expect(await readAssignableRolesSource()).toEqual({ state: "unavailable", reason: "denied" });
  });

  it("maps server and network failures to unavailable", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(response({ error: "temporarily unavailable" }, 500))
      .mockRejectedValueOnce(new Error("connection refused"));
    vi.stubGlobal("fetch", fetch);

    expect(await readAssignableRolesSource()).toEqual({ state: "unavailable", reason: "unavailable" });
    expect(await readAssignableRolesSource()).toEqual({ state: "unavailable", reason: "unavailable" });
  });
});
