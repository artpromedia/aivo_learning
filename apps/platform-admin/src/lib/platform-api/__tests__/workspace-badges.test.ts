import { describe, it, expect, vi } from "vitest";
import type { PlatformSessionView } from "@/lib/auth/console";
import { svcJsonMeta } from "../server";
import { navigationCounts } from "../workspace-badges";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/control-plane", () => ({ controlPlaneEnabled: () => true }));
vi.mock("@/lib/auth/session", () => ({
  readPlatformSession: async () => ({ userId: "me", role: "ENGINEERING", mfa: true }),
}));
vi.mock("../server", () => ({ svcJsonMeta: vi.fn() }));
const view: PlatformSessionView = {
  operatorId: "me",
  role: "engineering",
  wireRole: "ENGINEERING",
  name: "Staff",
  email: "",
  permissions: ["platform:read", "jobs:read", "audit:read"],
  mfaVerified: true,
  stepUpUntil: 0,
};
const value = {
  state: "ok",
  source: "owner.jobs",
  readAt: "2024-01-01T00:00:00Z",
  data: { count: 2 },
  missingSources: [],
  reasonCode: null,
  sourceAsOf: null,
};
const t = (key: string) => key;
describe("B8 one shell read", () => {
  it("projects one validated result and suppresses unknown, stale or forbidden counts", async () => {
    vi.mocked(svcJsonMeta).mockResolvedValueOnce({
      ok: true,
      body: {
        jobsFailed: value,
        notificationsUnread: { ...value, data: null, state: "unavailable", reasonCode: "no_state" },
      },
    });
    expect(await navigationCounts(view, "en", t)).toEqual({
      jobs: { count: "2", label: "shell.workspaceBadges.jobsFailed" },
    });
    expect(svcJsonMeta).toHaveBeenCalledOnce();
    vi.mocked(svcJsonMeta).mockResolvedValueOnce({
      ok: true,
      body: { jobsFailed: value, securityOpen: value },
    });
    expect(await navigationCounts(view, "en", t)).toEqual({});
    vi.mocked(svcJsonMeta).mockResolvedValueOnce({
      ok: true,
      body: { jobsFailed: { ...value, state: "stale", sourceAsOf: value.readAt } },
    });
    expect(await navigationCounts(view, "en", t)).toEqual({});
    expect(await navigationCounts({ ...view, permissions: [] }, "en", t)).toEqual({});
    expect(svcJsonMeta).toHaveBeenCalledTimes(3);
  });
});
