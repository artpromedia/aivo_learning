/**
 * Verified header identity (WS-F): the district name comes from
 * identity-svc memberships — never from the failing analytics overview —
 * and the failure posture is honest (null, then fallbacks).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/services/auth", () => ({
  mintServiceToken: vi.fn(async () => "minted-token"),
}));

import { orgKindFromTenantType, readVerifiedTenantIdentity } from "../tenant-identity";
import type { SessionData } from "@/lib/auth/session";

const session = {
  userId: "u1",
  role: "district_admin",
  tenantId: "tenant-1",
  accessToken: undefined,
} as unknown as SessionData;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  process.env.IDENTITY_SVC_URL = "http://identity.test";
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.IDENTITY_SVC_URL;
});

describe("orgKindFromTenantType", () => {
  it("mirrors the admin-svc mapping", () => {
    expect(orgKindFromTenantType("B2B_NONPROFIT")).toBe("nonprofit");
    expect(orgKindFromTenantType("B2B_FOUNDATION")).toBe("foundation");
    expect(orgKindFromTenantType("B2B_DISTRICT")).toBe("district");
    expect(orgKindFromTenantType(undefined)).toBe("district");
  });
});

describe("readVerifiedTenantIdentity", () => {
  it("resolves the caller's OWN membership for the session tenant", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          workspaces: [
            { tenantId: "other", tenantName: "Someone Else USD", type: "B2B_DISTRICT" },
            { tenantId: "tenant-1", tenantName: "Riverbend Unified School District", type: "B2B_NONPROFIT" },
          ],
        }),
      ),
    );
    const identity = await readVerifiedTenantIdentity(session, "tenant-1");
    expect(identity).toEqual({ name: "Riverbend Unified School District", orgKind: "nonprofit" });
  });

  it("returns null when the tenant is not among the caller's memberships", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ workspaces: [{ tenantId: "other", tenantName: "X", type: "B2B_DISTRICT" }] })),
    );
    expect(await readVerifiedTenantIdentity(session, "tenant-1")).toBeNull();
  });

  it("returns null (never throws) when identity-svc is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const err = new Error("refused") as Error & { cause: { code: string } };
        err.cause = { code: "ECONNREFUSED" };
        throw err;
      }),
    );
    expect(await readVerifiedTenantIdentity(session, "tenant-1")).toBeNull();
  });
});
