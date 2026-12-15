import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminDashboardsV3Enabled } from "./admin-dashboards-v3";

const f = vi.hoisted(() => ({ session: vi.fn(), flags: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getSession: f.session }));
vi.mock("@/server/services/tenant-flags", () => ({ resolveWebTenantFlags: f.flags }));
vi.mock("react", async (load) => ({ ...await load<object>(), cache: (fn: unknown) => fn }));

const session = { role: "district_admin", userId: "operator", tenantId: "district" } as const;

beforeEach(() => {
  vi.resetAllMocks();
  f.session.mockResolvedValue(session);
  f.flags.mockResolvedValue({ adminDashboardsV3: true });
});

describe("rebuilt administration dashboards rollout gate (D14)", () => {
  it("is on when the signed-in administrator's tenant has the flag", async () => {
    expect(await adminDashboardsV3Enabled()).toBe(true);
    expect(f.flags).toHaveBeenCalledTimes(1);
    expect(f.flags).toHaveBeenCalledWith("district");
  });

  it.each([null, undefined, { ...session, tenantId: null }, { ...session, tenantId: "" }, { ...session, tenantId: "  " }])(
    "is off without a session or a tenant, and reads no flag: %j",
    async (input) => {
      f.session.mockResolvedValue(input);
      expect(await adminDashboardsV3Enabled()).toBe(false);
      expect(f.flags).not.toHaveBeenCalled();
    },
  );

  it.each([{}, { adminDashboardsV3: false }, { adminDashboardsV3: "true" }, { adminDashboardsV3: 1 }, { adminDashboardsV3: null }])(
    "is off unless the resolved value is exactly true: %j",
    async (flags) => {
      f.flags.mockResolvedValue(flags);
      expect(await adminDashboardsV3Enabled()).toBe(false);
    },
  );

  it("does not follow the administration workspace flag", async () => {
    f.flags.mockResolvedValue({ orgAdminV2: true });
    expect(await adminDashboardsV3Enabled()).toBe(false);
    f.flags.mockResolvedValue({ orgAdminV2: false, adminDashboardsV3: true });
    expect(await adminDashboardsV3Enabled()).toBe(true);
  });

  it("is off when the flag read fails, so the current pages render", async () => {
    f.flags.mockRejectedValue(new Error("identity-svc tenant flags read failed: 503"));
    expect(await adminDashboardsV3Enabled()).toBe(false);
  });
});
