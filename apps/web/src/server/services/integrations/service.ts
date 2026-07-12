/**
 * Interoperability & analytics service (PROMPT 3).
 *
 * Assembles IntegrationsData: roster connections + sync health, LTI 1.3 write-back targets, and
 * analytics KPIs COMPUTED from real tables (active learners from the synced roster, goals-on-track
 * from iep_goals, IDEA service-compliance from planned-vs-delivered minutes, mastery growth from
 * decision-trace outcomes) + subgroup outcomes. Operations: connect, runSync (maps a provider
 * payload through the OneRoster/Clever connectors and records sync health), LTI AGS grade passback,
 * and FERPA-scoped export. Admin-gated; mutations audited.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { type ExportArtifact, toCsv, slug, stampDate } from "../../core/export";
import { parseOneRosterCsv, mapOneRosterUser, type RosterRecord } from "./connectors/oneroster";
import { mapCleverUser } from "./connectors/clever";
import { mapGoogleClassroomMember } from "./connectors/google-classroom";
import { buildAgsScore, agsScoresUrl } from "./connectors/lti";
import type { IntegrationsData, EnterpriseKpi, DataExport } from "@/lib/contracts/types";

function relTime(d: Date | null): string | undefined {
  if (!d) return undefined;
  const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60_000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
  return `${Math.round(hrs / 24)} day${Math.round(hrs / 24) === 1 ? "" : "s"} ago`;
}

// Advertised formats are narrowed to what the server actually streams today —
// real CSV / JSON downloads, not XLSX/PDF/ZIP the backend cannot generate
// (RS-P1-01: narrow the contract honestly rather than fake the format).
const STATIC_EXPORTS: DataExport[] = [
  { id: "idea", name: "IDEA Part B compliance report", detail: "Service minutes, planned vs delivered · CSV", cta: "CSV", icon: "idea" },
  { id: "title1", name: "Title I outcomes export", detail: "Subgroup growth · CSV", cta: "CSV", icon: "title1" },
  { id: "cohort", name: "Cohort mastery analytics", detail: "Subgroup analytics · CSV", cta: "CSV", icon: "cohort" },
  { id: "ferpa", name: "Full data export (FERPA)", detail: "Scoped, audit-logged · JSON", cta: "JSON", icon: "ferpa" },
];

const SPECS = ["OneRoster 1.2", "LTI 1.3", "SAML 2.0 / OIDC", "Clever Secure Sync", "Caliper 1.2", "QTI 3.0"];

async function computeKpis(db: Db, tenantId: string, rosterMax: number): Promise<EnterpriseKpi[]> {
  // goals on track
  const goals = await db.select().from(s.iepGoals).where(eq(s.iepGoals.tenantId, tenantId));
  const onTrack = goals.filter((g) => g.statusKind === "on_track").length;
  const goalsPct = goals.length > 0 ? Math.round((onTrack / goals.length) * 100) : 0;

  // IDEA service compliance — planned (minutes/wk × logged weeks) vs delivered
  const services = await db.select().from(s.iepServices).where(eq(s.iepServices.tenantId, tenantId));
  const delivery = await db.select().from(s.iepServiceDelivery).where(eq(s.iepServiceDelivery.tenantId, tenantId));
  const weeksByService = new Map<string, number>();
  for (const d of delivery) weeksByService.set(d.serviceId, (weeksByService.get(d.serviceId) ?? 0) + 1);
  const totalPlanned = services.reduce((a, svc) => a + svc.minutesPerWeek * Math.max(1, weeksByService.get(svc.id) ?? 0), 0);
  const totalDelivered = delivery.reduce((a, d) => a + d.deliveredMinutes, 0);
  const compliance = totalPlanned > 0 ? Math.round((totalDelivered / totalPlanned) * 100) : 0;

  // mastery growth — mean positive delta across decision-trace outcomes
  const traces = await db.select().from(s.decisionTraces).where(eq(s.decisionTraces.tenantId, tenantId));
  const deltas = traces
    .map((t) => t.outcome as { masteryBefore?: number; masteryAfter?: number })
    .filter((o) => typeof o.masteryBefore === "number" && typeof o.masteryAfter === "number")
    .map((o) => (o.masteryAfter! - o.masteryBefore!));
  const growth = deltas.length > 0 ? Math.round((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 1000) / 10 : 0;

  return [
    { label: "Active learners", value: rosterMax.toLocaleString("en-US"), note: "rostered + synced", color: "#7C3AED", noteUp: true },
    { label: "Goals on track", value: `${goalsPct}%`, note: `${onTrack}/${goals.length} goals`, color: "#10B981", noteUp: goalsPct >= 50 },
    { label: "Avg. mastery growth", value: `${growth >= 0 ? "+" : ""}${growth}%`, note: "per decision", color: "#0EA5E9", noteUp: growth >= 0 },
    { label: "IDEA service compliance", value: `${compliance}%`, note: "minutes delivered", color: "#D97706", noteUp: compliance >= 90 },
  ];
}

export async function getIntegrations(db: Db, actor: Actor): Promise<IntegrationsData> {
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_integrations", resource: "integrations" });
  const [tenant] = await db.select().from(s.tenants).where(eq(s.tenants.id, actor.tenantId));
  const conns = await db.select().from(s.rosterConnections).where(eq(s.rosterConnections.tenantId, actor.tenantId));
  const platforms = await db.select().from(s.ltiPlatforms).where(eq(s.ltiPlatforms.tenantId, actor.tenantId));
  const subgroups = await db.select().from(s.subgroupOutcomes).where(eq(s.subgroupOutcomes.tenantId, actor.tenantId));

  const rosterMax = conns.filter((c) => c.connected).reduce((m, c) => Math.max(m, c.records), 0);
  const kpis = await computeKpis(db, actor.tenantId, rosterMax);

  return {
    district: tenant?.name ?? "District",
    rostering: conns.map((c) => ({
      id: c.id, name: c.name, mark: c.mark, brand: c.brand, detail: c.detail,
      connected: c.connected,
      records: c.records > 0 ? c.records.toLocaleString("en-US") : undefined,
      lastSync: relTime(c.lastSyncAt),
    })),
    writeback: platforms.map((p) => ({
      id: p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: p.name, icon: p.icon, iconBg: p.iconBg,
      detail: p.detail, status: p.statusKind === "active" ? "Active" : "Available", statusKind: p.statusKind as "active" | "available",
    })),
    specs: SPECS,
    analytics: {
      kpis,
      subgroups: subgroups.map((g) => ({ id: g.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: g.name, growth: g.growth, n: g.n, pct: g.pct })),
      exports: STATIC_EXPORTS,
    },
  };
}

export async function connectIntegration(db: Db, actor: Actor, id: string): Promise<{ connected: true }> {
  await db.update(s.rosterConnections).set({ connected: true, lastSyncAt: new Date() }).where(and(eq(s.rosterConnections.tenantId, actor.tenantId), eq(s.rosterConnections.id, id)));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "connect_integration", resource: `integration/${id}` });
  return { connected: true };
}

export interface SyncPayload { csv?: string; cleverUsers?: Record<string, unknown>[]; oneRosterUsers?: Record<string, unknown>[]; googleClassroomStudents?: Record<string, unknown>[]; googleClassroomTeachers?: Record<string, unknown>[]; }

/** Run a roster sync: map the provider payload through the connectors, record sync health. */
export async function runSync(db: Db, actor: Actor, connectionId: string, payload: SyncPayload = {}): Promise<{ added: number; updated: number; errors: number }> {
  const [conn] = await db.select().from(s.rosterConnections).where(and(eq(s.rosterConnections.tenantId, actor.tenantId), eq(s.rosterConnections.id, connectionId)));
  if (!conn) throw new Error("connection_not_found");

  let records: RosterRecord[] = [];
  let errors = 0;
  try {
    if (payload.csv) records = parseOneRosterCsv(payload.csv);
    else if (payload.oneRosterUsers) records = payload.oneRosterUsers.map(mapOneRosterUser);
    else if (payload.cleverUsers) records = payload.cleverUsers.map(mapCleverUser);
    else if (payload.googleClassroomStudents || payload.googleClassroomTeachers)
      records = [
        ...(payload.googleClassroomTeachers ?? []).map((m) => mapGoogleClassroomMember(m, "teacher")),
        ...(payload.googleClassroomStudents ?? []).map((m) => mapGoogleClassroomMember(m, "student")),
      ];
  } catch { errors = 1; }
  const valid = records.filter((r) => r.externalId && r.status === "active");
  const added = valid.length;

  const hasPayload = payload.csv || payload.cleverUsers || payload.oneRosterUsers || payload.googleClassroomStudents || payload.googleClassroomTeachers;
  await db.insert(s.syncRuns).values({ tenantId: actor.tenantId, connectionId, type: hasPayload ? "delta" : "full", status: errors ? "failed" : "success", added, updated: 0, errors, finishedAt: new Date() });
  await db.update(s.rosterConnections).set({ connected: true, lastSyncAt: new Date(), records: conn.records + added }).where(eq(s.rosterConnections.id, connectionId));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "run_sync", resource: `integration/${connectionId}`, details: { added, errors } });
  return { added, updated: 0, errors };
}

/** LTI 1.3 AGS grade passback — build the spec Score payload and record the last score. */
export async function postLtiScore(db: Db, actor: Actor, lineItemId: string, input: { userId: string; scoreGiven: number; comment?: string }): Promise<{ posted: true; url: string; envelope: Record<string, unknown> }> {
  const [line] = await db.select().from(s.ltiLineItems).where(and(eq(s.ltiLineItems.tenantId, actor.tenantId), eq(s.ltiLineItems.id, lineItemId)));
  if (!line) throw new Error("line_item_not_found");
  const envelope = buildAgsScore({ userId: input.userId, scoreGiven: input.scoreGiven, scoreMaximum: line.scoreMaximum, comment: input.comment });
  await db.update(s.ltiLineItems).set({ lastScore: input.scoreGiven, lastUserId: input.userId, lastPostedAt: new Date() }).where(eq(s.ltiLineItems.id, lineItemId));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "lti_grade_passback", resource: `lti/lineitem/${lineItemId}`, subjectId: input.userId });
  return { posted: true, url: agsScoresUrl(line.lineItemUrl), envelope };
}

/**
 * District data export — a REAL, tenant-scoped, downloadable artifact (CSV or
 * JSON), never an `export://` placeholder. Aggregate/redacted analytics only
 * (no per-student PII in these district reports). Every export is audited after
 * the artifact is built; the FERPA kind is explicitly scope-limited.
 */
export async function exportData(db: Db, actor: Actor, kind: string): Promise<ExportArtifact> {
  const [tenant] = await db.select().from(s.tenants).where(eq(s.tenants.id, actor.tenantId));
  const tname = tenant?.name ?? actor.tenantId;
  const date = stampDate();
  let artifact: ExportArtifact;

  if (kind === "ferpa") {
    const conns = await db.select().from(s.rosterConnections).where(eq(s.rosterConnections.tenantId, actor.tenantId));
    const subgroups = await db.select().from(s.subgroupOutcomes).where(eq(s.subgroupOutcomes.tenantId, actor.tenantId));
    const doc = {
      schema: "aivo.ferpa-export.v1",
      tenant: tname,
      tenantId: actor.tenantId,
      generatedAt: new Date().toISOString(),
      scope: "district-aggregate", // redacted aggregate analytics — no per-student PII
      rostering: conns.map((c) => ({ id: c.id, name: c.name, connected: c.connected, records: c.records })),
      subgroupOutcomes: subgroups.map((g) => ({ name: g.name, n: g.n, growth: g.growth, pct: g.pct })),
    };
    artifact = { filename: `ferpa-export-${slug(tname)}-${date}.json`, contentType: "application/json; charset=utf-8", body: JSON.stringify(doc, null, 2) };
  } else if (kind === "idea") {
    const services = await db.select().from(s.iepServices).where(eq(s.iepServices.tenantId, actor.tenantId));
    const delivery = await db.select().from(s.iepServiceDelivery).where(eq(s.iepServiceDelivery.tenantId, actor.tenantId));
    const deliveredByService = new Map<string, number>();
    const weeksByService = new Map<string, number>();
    for (const d of delivery) {
      deliveredByService.set(d.serviceId, (deliveredByService.get(d.serviceId) ?? 0) + d.deliveredMinutes);
      weeksByService.set(d.serviceId, (weeksByService.get(d.serviceId) ?? 0) + 1);
    }
    const body = toCsv(
      ["serviceId", "minutesPerWeek", "weeksLogged", "plannedMinutes", "deliveredMinutes", "compliancePct"],
      services.map((svc) => {
        const weeks = weeksByService.get(svc.id) ?? 0;
        const planned = svc.minutesPerWeek * Math.max(1, weeks);
        const delivered = deliveredByService.get(svc.id) ?? 0;
        return [svc.id, svc.minutesPerWeek, weeks, planned, delivered, planned > 0 ? Math.round((delivered / planned) * 100) : 0];
      }),
    );
    artifact = { filename: `idea-compliance-${slug(tname)}-${date}.csv`, contentType: "text/csv; charset=utf-8", body };
  } else {
    // title1 / cohort / other → subgroup outcomes CSV
    const subgroups = await db.select().from(s.subgroupOutcomes).where(eq(s.subgroupOutcomes.tenantId, actor.tenantId));
    const body = toCsv(
      ["subgroup", "n", "growth", "pct"],
      subgroups.map((g) => [g.name, g.n, g.growth, g.pct]),
    );
    artifact = { filename: `${slug(kind)}-outcomes-${slug(tname)}-${date}.csv`, contentType: "text/csv; charset=utf-8", body };
  }

  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "export_data", resource: `export/${kind}`, details: { scoped: kind === "ferpa", contentType: artifact.contentType } });
  return artifact;
}

/** Recent sync-run health for a connection (sync-health surface). */
export async function listSyncRuns(db: Db, actor: Actor, connectionId: string) {
  return db.select().from(s.syncRuns).where(and(eq(s.syncRuns.tenantId, actor.tenantId), eq(s.syncRuns.connectionId, connectionId))).orderBy(desc(s.syncRuns.createdAt)).limit(10);
}
