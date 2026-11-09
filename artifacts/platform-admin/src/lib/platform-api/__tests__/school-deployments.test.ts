import { afterEach, describe, expect, it, vi } from "vitest";
import {
  attestMilestone,
  blockMilestone,
  createDeployment,
  createDeploymentTask,
  listDeployments,
  patchDeployment,
  patchDeploymentTask,
  previewDeploymentReview,
  refreshDeploymentSignals,
  submitDeploymentReview,
  unblockMilestone,
} from "../school-deployments";
import { canManage, canSee } from "@/lib/rbac/roles";

const id = "deployment-1";

describe("school deployment request contracts", () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  afterEach(() => {
    requests.length = 0;
    vi.unstubAllGlobals();
  });
  const mockFetch = () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      requests.push({ url, init });
      return new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } });
    }));
  };
  const bodyAt = (index: number) => JSON.parse(String(requests[index].init?.body));

  it("passes only supported deployment list filters", async () => {
    mockFetch();
    await listDeployments({ tenantId: "tenant-1" });
    await listDeployments({ status: "active" });
    expect(requests.map((request) => request.url)).toEqual([
      "/api/bff/admin/api/admin-svc/platform/deployments?tenantId=tenant-1",
      "/api/bff/admin/api/admin-svc/platform/deployments?status=active",
    ]);
  });

  it("sends the create and plan patch payloads", async () => {
    mockFetch();
    const input = {
      tenantId: "tenant-1", schoolContact: { name: "A", email: "a@example.test", role: "Principal" },
      aivoOwnerUserId: "owner", aivoOwnerRole: "CS", launchScope: { grades: ["4"] },
      objectives: [{ id: "objective-1" }], milestonePlan: { roster_ready: "2027-01-01" }, reviewSchedule: [{ at: "2027-02-01", kind: "midpoint" as const }],
    };
    await createDeployment(input);
    await patchDeployment(id, { expectedVersion: 4, launchScope: input.launchScope });
    expect(bodyAt(0)).toEqual(input);
    expect(bodyAt(1)).toEqual({ expectedVersion: 4, launchScope: input.launchScope });
  });

  it("sends expected versions and milestone evidence for mutations", async () => {
    mockFetch();
    await refreshDeploymentSignals(id, 2);
    await attestMilestone(id, "roster_ready", 3, ["exportDigest:sha256:test"], "Reviewed");
    await blockMilestone(id, "roster_ready", 4, "Waiting for roster");
    await unblockMilestone(id, "roster_ready", 5);
    expect(requests.map((_, i) => bodyAt(i))).toEqual([
      { expectedVersion: 2 },
      { expectedVersion: 3, evidenceRefs: ["exportDigest:sha256:test"], note: "Reviewed" },
      { expectedVersion: 4, blocker: "Waiting for roster" },
      { expectedVersion: 5 },
    ]);
  });

  it("sends task, preview and review bodies with the preview digest", async () => {
    mockFetch();
    await createDeploymentTask(id, { expectedVersion: 6, kind: "manual", title: "Prepare staff" });
    await patchDeploymentTask(id, "task-1", { expectedVersion: 7, status: "done", note: "Complete" });
    await previewDeploymentReview(id, 8, "extend", { extendDays: 30 });
    await submitDeploymentReview(id, {
      expectedVersion: 8, kind: "renewal", outcome: "extend", reasons: ["Evidence reviewed"], evidence: {},
      entitlementPreviewDigest: `sha256:${"a".repeat(64)}`, execute: false, proposedEntitlement: { extendDays: 30 },
    });
    expect(bodyAt(0)).toEqual({ expectedVersion: 6, kind: "manual", title: "Prepare staff" });
    expect(bodyAt(1)).toEqual({ expectedVersion: 7, status: "done", note: "Complete" });
    expect(bodyAt(2)).toEqual({ expectedVersion: 8, outcome: "extend", proposedEntitlement: { extendDays: 30 } });
    expect(bodyAt(3)).toMatchObject({ expectedVersion: 8, entitlementPreviewDigest: `sha256:${"a".repeat(64)}`, execute: false });
  });

  it("uses the existing tenants access matrix for read and manage gates", () => {
    expect(canManage("super", "tenants")).toBe(true);
    expect(canManage("sales", "tenants")).toBe(true);
    expect(canSee("finance", "tenants")).toBe(true);
    expect(canManage("finance", "tenants")).toBe(false);
    expect(canSee("support", "tenants")).toBe(true);
    expect(canManage("support", "tenants")).toBe(false);
  });
});
