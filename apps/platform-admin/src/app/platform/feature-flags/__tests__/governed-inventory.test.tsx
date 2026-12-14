import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PlatformSession } from "@/lib/auth/claims";
import { readFlagInventory, rolloutGap } from "@/lib/platform-api/flag-inventory";
import { flagInventoryPanel } from "@/components/workforce/FlagInventory";
import FeatureFlagsPage from "../page";

const deps = vi.hoisted(() => ({
  verify: vi.fn(),
  authority: vi.fn(),
  legacy: vi.fn(),
  owner: vi.fn(),
  gate: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@aivo/security", () => ({
  verifyJWT: deps.verify,
  fetchWorkforceContext: deps.authority,
  Permission: { FeatureFlagsRead: "flags:read" },
  STAFF_POLICY_VERSION: "workforce.v1",
}));
vi.mock("@/lib/auth/console", () => ({ requireConsole: deps.gate }));
vi.mock("@/lib/platform-api/server", () => ({ readFeatureFlagsSource: deps.legacy }));
vi.mock("@/components/primitives", () => ({ PageHeader: () => null }));
vi.mock("@/components/ui/StatStrip", () => ({ ReadOnlyPill: () => null }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("../FeatureFlagsClient", () => ({ FeatureFlagsClient: () => <button>toggle</button> }));

const session = {
  userId: "op",
  accessToken: "signed",
  credentialFamily: "workforce.v1",
  mfa: true,
  role: "DEVOPS",
  issuer: "identity",
  audience: "platform",
  assuranceLevel: "aal2",
  issuedAt: 1,
} satisfies PlatformSession;
const claims = {
  sub: "op",
  sid: "session",
  role: "DEVOPS",
  token_use: "access",
  aud: "aivo:workforce",
  workforceRealm: "workforce.v1",
  permissions: ["flags:read"],
};
const principal = {
  staffId: "op",
  sessionId: "session",
  epoch: 2,
  expiresAtMs: Date.now() + 100000,
  phishingResistant: true,
  policyVersion: "workforce.v1",
};
const assignment = {
  id: "current",
  role: "ops",
  kind: "permanent",
  currentEpoch: 2,
  permissions: ["featureFlags.view"],
};
const context = { assignment, principal, scopeKeys: ["environment:test/service:admin-svc"] };

beforeEach(() => {
  vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", "true");
  vi.stubEnv("IDENTITY_SVC_URL", "https://identity.test");
  vi.stubEnv("ADMIN_SVC_URL", "https://admin.test");
  vi.stubGlobal("fetch", deps.owner);
  deps.verify.mockResolvedValue(claims);
  deps.authority.mockResolvedValue(context);
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("B10f workforce inventory", () => {
  it("does not mount legacy reads or toggles in the v2 console", async () => {
    const html = renderToStaticMarkup(await FeatureFlagsPage());
    expect(deps.gate).toHaveBeenCalledWith("feature-flags");
    expect(deps.legacy).not.toHaveBeenCalled();
    expect(deps.owner).not.toHaveBeenCalled();
    expect(html).toContain("not_configured");
    expect(html).not.toMatch(/button|toggle|%/);
    expect(rolloutGap().data).toBeNull();
  });
  it("withholds unsupported roles, unverified assignments and stale scope before calling the owner", async () => {
    for (const role of [
      "SUPPORT",
      "CUSTOMER_CARE",
      "SECURITY",
      "MARKETING",
      "FINANCE",
      "SALES",
      "DISTRICT_ADMIN",
    ]) {
      expect(await readFlagInventory({ ...session, role })).toBeNull();
    }
    for (const change of [
      { credentialFamily: undefined },
      { mfa: false },
      { tenantId: "wrong" },
      { impSessionId: "other" },
    ]) {
      expect(await readFlagInventory({ ...session, ...change })).toBeNull();
    }
    for (const bad of [{ permissions: [] }, { sid: "other" }, { imp: true }, { aud: "customer" }]) {
      deps.verify.mockResolvedValueOnce({ ...claims, ...bad });
      expect(await readFlagInventory(session)).toBeNull();
    }
    for (const bad of [
      { scopeKeys: [] },
      { assignment: { ...assignment, permissions: [] } },
      { assignment: { ...assignment, currentEpoch: 3 } },
      { assignment: { ...assignment, kind: "emergency" } },
    ]) {
      deps.authority.mockResolvedValueOnce({ ...context, ...bad });
      expect(await readFlagInventory(session)).toBeNull();
    }
    expect(deps.owner).not.toHaveBeenCalled();
  });
  it("renders only approved key and owner boolean, including a forced-off flag", async () => {
    deps.owner.mockResolvedValueOnce(
      Response.json({
        rows: [
          {
            key: "learnerStageV1",
            active: false,
            defaultValue: true,
            envVar: "SECRET",
            description: "private",
          },
        ],
      }),
    );
    const result = await flagInventoryPanel(session);
    const html = renderToStaticMarkup(result!.panel);
    expect(deps.owner).toHaveBeenCalledWith(
      "https://admin.test/api/admin-svc/feature-flags",
      expect.objectContaining({ method: "GET", cache: "no-store", redirect: "error" }),
    );
    expect(html).toContain("learnerStageV1");
    expect(html).toContain("disabled");
    expect(html).not.toMatch(/SECRET|private|button|%|toggle|signed/);
    expect(result?.epoch).toBe(2);
  });
  it("does not turn refused or malformed inventories into empty or disabled rows", async () => {
    deps.owner.mockResolvedValueOnce(new Response("", { status: 403 }));
    expect(await readFlagInventory(session)).toBeNull();
    for (const rows of [
      [{ key: "bad/key", active: false }],
      [{ key: "alpha", active: "false" }],
      [
        { key: "a", active: true },
        { key: "a", active: false },
      ],
    ]) {
      deps.owner.mockResolvedValueOnce(Response.json({ rows }));
      expect(await readFlagInventory(session)).toMatchObject({ state: "unavailable", rows: null });
    }
    vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", "false");
    expect(await readFlagInventory(session)).toBeNull();
    expect(deps.owner).toHaveBeenCalledTimes(4);
  });
});
