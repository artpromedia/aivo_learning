import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { eq, and } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getIntegrations, connectIntegration, reconcileIntegrationConnection, runSync, postLtiScore, exportData } from "../services/integrations/service";
import { _setIntegrationFetchForTest } from "../services/integrations/remote";

// The write paths proxy to the canonical integration-svc; give the bridge a
// session identity (token mint) and a stubbed upstream transport.
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ userId: "ppl-okafor", role: "district_admin", tenantId: "tenant-demo", accessToken: "test-service-token" }),
}));

interface UpstreamCall { path: string; body: any; headers: Record<string, string> }
const upstreamCalls: UpstreamCall[] = [];
/** Stub the canonical service: 2xx JSON per route, capturing every call. */
function stubUpstream(overrides: Partial<Record<string, { status: number; body: unknown }>> = {}) {
  process.env.INTEGRATION_SVC_URL = "http://integration-svc.test";
  upstreamCalls.length = 0;
  _setIntegrationFetchForTest(async (url, init) => {
    const path = new URL(url as string).pathname;
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    upstreamCalls.push({ path, body, headers: (init?.headers ?? {}) as Record<string, string> });
    const hit = Object.entries(overrides).find(([prefix]) => path.startsWith(prefix))?.[1];
    if (hit) return new Response(JSON.stringify(hit.body), { status: hit.status, headers: { "content-type": "application/json" } });
    if (path.includes("/api/integrations/oauth/") && path.endsWith("/authorize"))
      return new Response(
        JSON.stringify({
          authorizationUrl: "https://provider.test/oauth/authorize?state=opaque",
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
        }),
        { status: 200 },
      );
    if (path === "/api/integrations/connection/rc-uuid-1")
      return new Response(
        JSON.stringify({
          id: "rc-uuid-1",
          tenantId: T,
          connectorId: "clever",
          status: "authorized",
          connectedBy: admin.id,
        }),
        { status: 200 },
      );
    if (path === "/api/integrations/connect")
      return new Response(JSON.stringify({ connection: { id: "rc-uuid-1", status: "active", connectorId: body?.connectorId, tenantId: T } }), { status: 200 });
    if (path.startsWith("/api/integrations/sync/"))
      return new Response(JSON.stringify({ status: "sync_queued", syncId: "sl-1", connectionId: path.split("/").pop() }), { status: 200 });
    if (path === "/api/sis/import-export")
      return new Response(JSON.stringify({ jobId: "job-1", summary: { students: body?.export?.students?.length ?? 0, teachers: body?.export?.teachers?.length ?? 0 } }), { status: 200 });
    if (path === "/api/lti/ags/score")
      return new Response(JSON.stringify({ ok: true, postedAt: new Date().toISOString() }), { status: 200 });
    return new Response(JSON.stringify({ error: "unexpected upstream path " + path }), { status: 404 });
  });
}
afterEach(() => {
  _setIntegrationFetchForTest(null);
  delete process.env.INTEGRATION_SVC_URL;
});
import { parseOneRosterCsv, mapOneRosterUser } from "../services/integrations/connectors/oneroster";
import { mapCleverUser, mapScimUser } from "../services/integrations/connectors/clever";
import { mapGoogleClassroomMember } from "../services/integrations/connectors/google-classroom";
import { buildAgsScore, agsScoresUrl, buildLineItem } from "../services/integrations/connectors/lti";
import { buildSpMetadata, oidcDiscoveryUrl } from "../services/integrations/connectors/sso";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("connector mapping (spec-shaped)", () => {
  it("OneRoster 1.2 REST user → RosterRecord", () => {
    const r = mapOneRosterUser({ sourcedId: "u1", givenName: "Liam", familyName: "Hill", roles: [{ role: "student" }], grades: ["3"], email: "liam@x.edu", orgs: [{ sourcedId: "school-1" }], status: "active" });
    expect(r).toMatchObject({ externalId: "u1", firstName: "Liam", role: "student", grade: "3", orgIds: ["school-1"] });
  });
  it("OneRoster CSV (RFC-4180 quoted fields) → records", () => {
    const csv = 'sourcedId,givenName,familyName,role,grades,email,status\n"u2","Maya, J.","Chen","teacher","4","m@x.edu","active"';
    const recs = parseOneRosterCsv(csv);
    expect(recs.length).toBe(1);
    expect(recs[0].firstName).toBe("Maya, J."); // embedded comma preserved
    expect(recs[0].role).toBe("teacher");
  });
  it("Clever + SCIM users → records", () => {
    expect(mapCleverUser({ id: "c1", name: { first: "Ava", last: "Singh" }, roles: { student: { grade: "2" } }, email: "ava@x.edu", schools: ["s1"] })).toMatchObject({ externalId: "c1", role: "student", grade: "2" });
    expect(mapScimUser({ id: "sc1", userName: "noah@x.edu", name: { givenName: "Noah", familyName: "Park" }, emails: [{ value: "noah@x.edu", primary: true }], active: true })).toMatchObject({ externalId: "sc1", firstName: "Noah", email: "noah@x.edu" });
  });
  it("Google Classroom members → records (given/family + fullName split)", () => {
    expect(mapGoogleClassroomMember({ userId: "g1", profile: { name: { givenName: "Zoe", familyName: "Diaz" }, emailAddress: "zoe@x.edu" } }, "student")).toMatchObject({ externalId: "g1", firstName: "Zoe", lastName: "Diaz", role: "student", email: "zoe@x.edu" });
    expect(mapGoogleClassroomMember({ userId: "g2", profile: { name: { fullName: "Grace Hopper" } } }, "teacher")).toMatchObject({ externalId: "g2", firstName: "Grace", lastName: "Hopper", role: "teacher" });
  });
  it("LTI 1.3 AGS Score payload + scores URL + line item are spec-shaped", () => {
    const score = buildAgsScore({ userId: "lti-sub-9", scoreGiven: 88, scoreMaximum: 100 });
    expect(score.scoreGiven).toBe(88);
    expect(score.gradingProgress).toBe("FullyGraded");
    expect(score["https://purl.imsglobal.org/spec/lti-ags/claim/scope"]).toContain("score");
    expect(agsScoresUrl("https://lms/line_items/1?type_id=2")).toBe("https://lms/line_items/1/scores?type_id=2");
    expect(buildLineItem({ resourceLinkId: "rl1", label: "X", scoreMaximum: 100 }).scoreMaximum).toBe(100);
  });
  it("clamps an out-of-range score to [0, max]", () => {
    expect(buildAgsScore({ userId: "u", scoreGiven: 150, scoreMaximum: 100 }).scoreGiven).toBe(100);
  });
  it("SSO metadata + OIDC discovery are well-formed", () => {
    expect(buildSpMetadata({ acsUrl: "https://aivo/saml/acs" })).toContain("AssertionConsumerService");
    expect(oidcDiscoveryUrl("https://login.microsoftonline.com/tenant/v2.0")).toContain("/.well-known/openid-configuration");
  });
});

describe("getIntegrations (computed analytics)", () => {
  it("computes KPIs from real tables (goals on track, IDEA compliance, mastery growth)", async () => {
    const d = await getIntegrations(db, admin);
    expect(d.district).toBe("Oakland Unified");
    expect(d.rostering.length).toBeGreaterThan(0);
    expect(d.writeback.some((w) => w.name === "Canvas LMS")).toBe(true);
    expect(d.specs).toContain("OneRoster 1.2");
    const compliance = d.analytics.kpis.find((k) => k.label === "IDEA service compliance")!;
    expect(compliance.value.endsWith("%")).toBe(true);
    expect(parseInt(compliance.value)).toBeGreaterThan(50); // delivered vs planned, computed
    expect(d.analytics.subgroups.length).toBe(5);
  });
});

describe("sync, passback, export (all audited)", () => {
  it("a CSV roster payload flows through the durable SIS import pipeline", async () => {
    stubUpstream();
    const csv = "sourcedId,givenName,familyName,role,grades,status\nu10,A,B,student,3,active\nu11,C,D,student,3,active";
    const r = await runSync(db, admin, "clever", { csv });
    expect(r).toMatchObject({ accepted: true, mode: "roster_import", jobId: "job-1" });
    // The canonical pipeline received the NORMALIZED export (not a row count).
    const call = upstreamCalls.find((c) => c.path === "/api/sis/import-export")!;
    expect(call.body.vendor).toBe("clever");
    expect(call.body.export.students).toHaveLength(2);
    const runs = await db.select().from(s.syncRuns).where(eq(s.syncRuns.connectionId, "clever"));
    expect(runs[runs.length - 1].status).toBe("queued");
  });
  it("an OAuth provider sync starts only after callback reconciliation", async () => {
    stubUpstream();
    const authorization = await connectIntegration(db, admin, "clever");
    expect(authorization).toMatchObject({
      connected: false,
      status: "authorization_required",
      authorizationUrl: expect.stringContaining("provider.test"),
    });
    let [mirror] = await db
      .select()
      .from(s.rosterConnections)
      .where(eq(s.rosterConnections.id, "clever"));
    expect(mirror.remoteConnectionId).toBeNull();

    await reconcileIntegrationConnection(db, admin, "clever", "rc-uuid-1");
    [mirror] = await db
      .select()
      .from(s.rosterConnections)
      .where(eq(s.rosterConnections.id, "clever"));
    expect(mirror.remoteConnectionId).toBe("rc-uuid-1");

    const r = await runSync(db, admin, "clever");
    expect(r).toMatchObject({ accepted: true, mode: "provider_sync", syncId: "sl-1" });
    const call = upstreamCalls.find((item) => item.path.startsWith("/api/integrations/sync/"))!;
    expect(call.path).toBe("/api/integrations/sync/rc-uuid-1");
  });
  it("sync fails honestly when the canonical service is unconfigured", async () => {
    delete process.env.INTEGRATION_SVC_URL;
    const csv = "sourcedId,givenName,familyName,role,grades,status\nu10,A,B,student,3,active";
    await expect(runSync(db, admin, "clever", { csv })).rejects.toThrow(/INTEGRATION_SVC_UNCONFIGURED/);
  });
  it("posts an LTI AGS grade — posted:true ONLY after the platform-confirmed 2xx", async () => {
    stubUpstream();
    const r = await postLtiScore(db, admin, "li-canvas-reading", { userId: "lti-sub-1", scoreGiven: 92 });
    expect(r.posted).toBe(true);
    expect(r.url).toContain("/scores");
    const call = upstreamCalls.find((c) => c.path === "/api/lti/ags/score")!;
    expect(call.body).toMatchObject({ lineitem_url: expect.stringContaining("line_items/88"), score: 92, user_id: "lti-sub-1" });
    const [li] = await db.select().from(s.ltiLineItems).where(eq(s.ltiLineItems.id, "li-canvas-reading"));
    expect(li.lastScore).toBe(92);
  });
  it("a platform rejection surfaces as failure and leaves the mirror untouched", async () => {
    stubUpstream({ "/api/lti/ags/score": { status: 502, body: { error: "platform_rejected_score" } } });
    await expect(postLtiScore(db, admin, "li-ps-math", { userId: "lti-sub-2", scoreGiven: 55 })).rejects.toThrow(/platform_rejected_score|AGS passback failed/);
    const [li] = await db.select().from(s.ltiLineItems).where(eq(s.ltiLineItems.id, "li-ps-math"));
    expect(li.lastScore).toBeNull(); // no fabricated local success
  });
  it("passback fails honestly when the canonical service is unconfigured", async () => {
    delete process.env.INTEGRATION_SVC_URL;
    await expect(postLtiScore(db, admin, "li-ps-math", { userId: "lti-sub-3", scoreGiven: 70 })).rejects.toThrow(/INTEGRATION_SVC_UNCONFIGURED/);
  });
  it("streams the honestly named district-aggregate JSON artifact and audits it", async () => {
    const art = await exportData(db, admin, "district-aggregate");
    // Real, downloadable, non-placeholder artifact.
    expect(art.contentType).toContain("application/json");
    expect(art.filename).toMatch(/^district-aggregate-.*\.json$/);
    expect(art.body).not.toContain("export://");
    const doc = JSON.parse(art.body) as { schema: string; tenantId: string; scope: string };
    expect(doc.schema).toBe("aivo.district-aggregate.v1");
    expect(doc.tenantId).toBe(T); // tenant-scoped
    expect(doc.scope).toBe("district-aggregate"); // no per-student PII
    const audits = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "export_data")));
    expect(audits.length).toBeGreaterThan(0);
  });
  it("streams a real CSV artifact for subgroup outcomes exports", async () => {
    const art = await exportData(db, admin, "title1");
    expect(art.contentType).toContain("text/csv");
    expect(art.filename).toMatch(/\.csv$/);
    expect(art.body).not.toContain("export://");
    const header = art.body.replace(/^﻿/, "").trim().split(/\r\n/)[0];
    expect(header).toBe("subgroup,n,growth,pct");
  });
  it("connect starts OAuth and does not fabricate a connected mirror", async () => {
    stubUpstream();
    const result = await connectIntegration(db, admin, "google");
    expect(result).toMatchObject({
      connected: false,
      status: "authorization_required",
      authorizationUrl: expect.stringContaining("state=opaque"),
    });
    const call = upstreamCalls.find((item) =>
      item.path.includes("/api/integrations/oauth/google_classroom/authorize"),
    );
    expect(call).toBeTruthy();
    const [mirror] = await db
      .select()
      .from(s.rosterConnections)
      .where(eq(s.rosterConnections.id, "google"));
    expect(mirror.connected).toBe(false);
    expect(mirror.remoteConnectionId).toBeNull();
  });
  it("connect never fabricates success when the canonical service is unconfigured", async () => {
    delete process.env.INTEGRATION_SVC_URL;
    await expect(connectIntegration(db, admin, "saml")).rejects.toThrow(/no remote connector|INTEGRATION_SVC_UNCONFIGURED/);
  });
});

describe("Caliper/xAPI egress (off the event spine)", () => {
  it("emits Caliper + xAPI envelopes when a mastery event publishes", async () => {
    const { registerAnalyticsEgress } = await import("../services/integrations/egress");
    const { publish, _resetSubscribers } = await import("../events/bus");
    const { EVENTS } = await import("../events/types");
    _resetSubscribers(); registerAnalyticsEgress();
    await publish(db, { type: EVENTS.MASTERY_UPDATED, tenantId: T, subjectId: "liam", source: "test", payload: { learnerId: "liam", subject: "reading", skill: "rf.3.3", before: 0.7, after: 0.75 } });
    const rows = await db.select().from(s.analyticsEgress).where(eq(s.analyticsEgress.tenantId, T));
    expect(rows.some((r) => r.format === "caliper")).toBe(true);
    expect(rows.some((r) => r.format === "xapi")).toBe(true);
  });
});
