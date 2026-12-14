import { beforeEach, describe, expect, it, vi } from "vitest";
import { Permission } from "@aivo/security/permissions";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator } from "next-intl";
import type { PlatformSessionView } from "@/lib/auth/console";
import { readControlRecord, recordPanes, caseUnavailable } from "../control-records";
import { Records, LearnerBoundary } from "@/components/control-records/records";
import { workforcePanes } from "@/components/control-records/workforce";
import type { Me } from "@/components/workforce/api";
import en from "../../../../messages/en.json";
const { get, session } = vi.hoisted(() => ({ get: vi.fn(), session: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../server", () => ({ svcJsonMeta: get }));
vi.mock("@/lib/auth/session", () => ({ readPlatformSession: session }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => createTranslator({ locale: "en", messages: en, onError: error => { throw error; } }),
}));

const id = "80000000-0000-4000-8000-000000000001";
const other = "80000000-0000-4000-8000-000000000002";
const viewer: PlatformSessionView = {
  name: "", email: "", operatorId: other, role: "super", wireRole: "PLATFORM_ADMIN",
  permissions: [Permission.All], mfaVerified: true, stepUpUntil: 0,
};
const page = { nextCursor: null, prevCursor: null, asOf: "2024-01-01T00:00:00.000Z" };
const row = { id, name: "Example", type: "B2B_DISTRICT", status: "active", plan: "private-tier" };
function summary(section: string, data: unknown, state = "ok") {
  return { ok: true, body: { section, result: {
    data, source: "admin-svc.tenant." + section, sourceAsOf: page.asOf, readAt: page.asOf,
    state, missingSources: [], reasonCode: null,
  } } };
}
const first = summary("overview", { id, name: row.name, type: row.type, status: row.status, licensingTier: "seat" });
const query = { record: id };
beforeEach(() => {
  get.mockReset();
  session.mockReset().mockResolvedValue({ userId: other, role: viewer.wireRole });
});

describe("control records", () => {
  it("intersects console ceilings with current grants", () => {
    const families = ["super","finance","sales","marketing","care","support","devops","engineering","security"] as const;
    expect(families.filter(role => recordPanes({ ...viewer, role }, "tenants").length)).toEqual(families.slice(0,6));
    expect(families.filter(role => recordPanes({ ...viewer, role }, "access").length)).toEqual(["super"]);
    expect(recordPanes({ ...viewer, permissions: [] }, "tenants")).toEqual([]);
    expect(recordPanes({ ...viewer, permissions: [Permission.TenantRead] }, "tenants")).toEqual(["overview", "seats", "pilots", "deployments"]);
  });
  it("refuses pins, invalid references and empty grants before the read", async () => {
    session.mockResolvedValueOnce({ userId: other, role: viewer.wireRole, tenantId: other });
    await readControlRecord(viewer, "tenants", query);
    await readControlRecord(viewer, "tenants", { record: "../x" });
    await readControlRecord({ ...viewer, permissions: [] }, "tenants", query);
    expect(get).not.toHaveBeenCalled();
  });
  it("uses only the selected row and never infers billing from the licensing tier", async () => {
    get.mockResolvedValue(first);
    const model = await readControlRecord(viewer, "tenants", query);
    expect(model.detail).toBeNull();
    expect(get).toHaveBeenCalledWith("admin", "/api/admin-svc/platform/tenants/" + id + "/summary?section=overview");
    expect(model.source.data?.items).toHaveLength(1);
    expect(JSON.stringify(model)).not.toMatch(/private-tier|80000000-0000-4000-8000-000000000002/);
    expect(get).toHaveBeenCalledTimes(1);
  });
  it("refuses a mismatched exact identity and does not scan the fleet", async () => {
    get.mockResolvedValueOnce(summary("overview", { id: other, name: row.name, type: row.type, status: row.status, licensingTier: null }));
    const model = await readControlRecord(viewer, "tenants", { ...query, pane: "billing" });
    expect(model.entry).toBeNull();
    expect(get).toHaveBeenCalledTimes(1);
  });
  it("rejects cross-section responses without losing the verified tenant", async () => {
    get.mockResolvedValueOnce(first).mockResolvedValueOnce(summary("billing", { subscriptionId: null, plan: null, paymentStatus: null, status: null }));
    const model = await readControlRecord(viewer, "tenants", { ...query, pane: "seats" });
    expect(model.entry?.id).toBe(id);
    expect(model.detail).toMatchObject({ state: "unavailable", data: null });
  });
  it("keeps a pool without a subscription distinct from no account", async () => {
    get.mockResolvedValueOnce(first).mockResolvedValueOnce(summary("billing", { subscriptionId: null, plan: null, paymentStatus: null, status: null }));
    const html = renderToStaticMarkup(await Records({ session: viewer, owner: "tenants", query: { ...query, pane: "billing" } }));
    expect(html).toContain(en.platformB.controlRecords.poolOnly);
  });
  it("preserves zero occupancy and an unknown cap separately", async () => {
    get.mockResolvedValueOnce(first).mockResolvedValueOnce(summary("seats", { used: 0, allocated: null, cap: null, capMode: "unknown" }));
    const html = renderToStaticMarkup(await Records({ session: viewer, owner: "tenants", query: { ...query, pane: "seats" } }));
    expect(html).toContain(">0<");
    expect(html).not.toContain("Unlimited");
  });
  it("never reads a contract outside the current authorized page", async () => {
    get.mockResolvedValueOnce(first).mockResolvedValueOnce(summary("contracts", { items: [{ id, status: "active" }], nextCursor: null }));
    const model = await readControlRecord(viewer, "tenants", { ...query, pane: "contracts", contract: other });
    expect(model.limits?.data).toBeNull();
    expect(get).toHaveBeenCalledTimes(2);
  });
  it("drops collaboration limits if ownership changes during the read", async () => {
    get.mockResolvedValueOnce(first).mockResolvedValueOnce(summary("contracts", { items: [{ id: other, status: "active" }], nextCursor: null }))
      .mockResolvedValueOnce({ ok: true, body: { contractId: other, collaborationLimitsProvisioned: true, readAt: page.asOf,
        limits: { parentsPerLearner: 3, caregiversPerLearner: 5, parentInvitedTherapistsPerLearner: 1,
          parentInvitedTeachersPerLearner: null, districtAssignedTeachers: null, districtAssignedTherapists: null } } })
      .mockResolvedValueOnce(summary("contracts", { items: [], nextCursor: null }, "empty"));
    const model = await readControlRecord(viewer, "tenants", { ...query, pane: "contracts", contract: other });
    expect(model.limits).toMatchObject({ state: "unavailable", data: null });
    expect(get).toHaveBeenCalledTimes(4);
  });
  it("rejects mismatched support and preserves the verified parent", async () => {
    get.mockResolvedValueOnce(first).mockResolvedValueOnce({ ok: true, body: {
      ...page, tickets: [{ id: other, tenantId: other, status: "open", priority: "low", assigneeId: null, body: "private-note" }],
    } });
    const model = await readControlRecord(viewer, "tenants", { ...query, pane: "support" });
    expect(model.detail).toMatchObject({ state: "unavailable", data: null });
    expect(model.entry?.name).toBe(row.name);
    expect(JSON.stringify(model)).not.toContain("private-note");
  });
  it("discloses only assignment status and a validated case link on an exact match", async () => {
    get.mockResolvedValueOnce(first).mockResolvedValueOnce({ ok: true, body: {
      ...page, tickets: [{ id: other, tenantId: id, status: "open", priority: "low", assigneeId: other, body: "private-note" }],
    } });
    const html = renderToStaticMarkup(await Records({ session: viewer, owner: "tenants", query: { ...query, pane: "support" } }));
    expect(html).toContain("/platform/support?record=" + other);
    expect(html).not.toContain("private-note");
  });
  it("distinguishes a successful empty page from malformed and forbidden sources", async () => {
    for (const [response, state] of [
      [{ ok: true, body: { ...page, rows: [] } }, "empty"],
      [{ ok: true, body: { ...page } }, "unavailable"],
      [{ ok: false, reason: "forbidden" }, "permission_limited"],
      [{ ok: false, reason: "unconfigured" }, "not_configured"],
    ] as const) {
      get.mockResolvedValueOnce(response);
      const model = await readControlRecord(viewer, "tenants", {});
      expect(model.source.state).toBe(state);
    }
  });
  it("never mixes a platform operator and a workforce assignment", async () => {
    get.mockResolvedValueOnce({ ok: true, body: { staff: [{ id, name: "Operator", role: "SALES", active: true, email: "private-address" }] } });
    const html = renderToStaticMarkup(await Records({ session: viewer, owner: "access", query }));
    expect(html).toContain("Sales / Revenue");
    expect(html).not.toMatch(/private-address|API085|API016|auth\/sessions/);
    expect(get).toHaveBeenCalledTimes(1);
  });
  it("does not prefetch forbidden panes or serialize them in markup", async () => {
    get.mockResolvedValueOnce(first);
    const html = renderToStaticMarkup(await Records({
      session: { ...viewer, permissions: [Permission.TenantRead] }, owner: "tenants", query: { ...query, pane: "support", from: "//evil.test" },
    }));
    expect(html).toContain("admin-svc.tenant.overview");
    expect(html).not.toMatch(/evil.test|pane=support|pane=billing|pane=audit|private-tier/);
    expect(get).toHaveBeenCalledTimes(1);
  });
  it("verifies deployment and renders matching visual and table evidence", async () => {
    const deployment = { id: other, tenantId: id, status: "launching" };
    get.mockResolvedValueOnce(first)
      .mockResolvedValueOnce({ ok: true, body: { ...page, deployments: [deployment], filters: { tenantId: id } } })
      .mockResolvedValueOnce({ ok: true, body: { ...page, deployment, milestones: [{ key: "devices_ready", status: "blocked" }] } });
    const html = renderToStaticMarkup(await Records({ session: viewer, owner: "tenants", query: { ...query, pane: "deployments", deployment: other } }));
    expect(html).toContain("<svg");
    expect(html).toContain("<table");
    expect(html.match(/Devices ready/g)).toHaveLength(2);
  });
  it("keeps the learner boundary closed without a subject reference or roster fallback", async () => {
    expect(caseUnavailable()).toMatchObject({ state: "not_configured", data: null });
    const html = renderToStaticMarkup(await LearnerBoundary());
    expect(html).toContain("identity-svc.B4.caseContext");
    expect(html).not.toMatch(/impersonat|learnerId|record=/i);
    expect(get).not.toHaveBeenCalled();
  });
  it("requires a workforce target mandate before another operator's sessions", () => {
    const me = { staffId: other, activeRole: "sys", scopeKeys: ["platform"], permissions: ["staff.view","sessions.view"] } as Me;
    expect(workforcePanes(me,id)).toEqual(["role"]);
    expect(workforcePanes({ ...me, scopeKeys: ["platform", "staff:" + id] },id)).toEqual(["role","sessions"]);
    expect(workforcePanes({ ...me, activeRole: "support" },id)).toEqual([]);
  });
});
