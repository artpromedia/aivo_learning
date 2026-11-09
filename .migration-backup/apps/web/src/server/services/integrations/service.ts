/**
 * Interoperability & analytics service (PROMPT 3).
 *
 * Assembles IntegrationsData: roster connections + sync health, LTI 1.3 write-back targets, and
 * analytics KPIs COMPUTED from real tables (active learners from the synced roster, goals-on-track
 * from iep_goals, IDEA service-compliance from planned-vs-delivered minutes, mastery growth from
 * decision-trace outcomes) + subgroup outcomes. Reads/analytics are web-owned; the WRITE
 * operations (connect, runSync, LTI AGS passback) proxy to the CANONICAL
 * services/integration-svc via ./remote — real provider handshakes, the durable
 * sync queue, and platform-confirmed grade passback (see PR3-P0-02). Admin-gated;
 * mutations audited.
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
import { integrationSvcConfigured, providerToConnector, remoteAgsScore, remoteAuthorize, remoteConnect, remoteGetConnection, remoteListConnections, remoteSisImport, remoteTriggerSync } from "./remote";
import { PROVIDER_DISPLAY, REMOTE_CONNECTOR_IDS, canonicalProviderId } from "./canonical-provider";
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
  // Honest name (PR3-P1-08): this artifact is REDACTED DISTRICT-AGGREGATE
  // analytics. The full legally scoped FERPA/DSAR subject export is the
  // durable data-governance-svc DSAR pipeline (per-subject artifact with
  // manifest/checksums + one-time expiring download), not this file.
  { id: "district-aggregate", name: "District aggregate analytics", detail: "Redacted subgroup + roster analytics · JSON", cta: "JSON", icon: "ferpa" },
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
    { label: "Active learners", value: rosterMax.toLocaleString("en-US"), note: "rostered + synced", color: "var(--brand-600)", noteUp: true },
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

  // R02: published providers render INDEPENDENTLY of local rows, and the
  // canonical connection list reconciles the truth — a fresh district with
  // zero seeded roster_connections still sees the full catalog, and a
  // canonical connection created upstream shows connected even before a
  // local mirror row exists. Remote unreachable → the local mirror renders
  // as last-known (never invented connections).
  const localByProvider = new Map(conns.map((c) => [canonicalProviderId(c.provider), c]));
  const remoteList = integrationSvcConfigured() ? await remoteListConnections(actor.tenantId) : null;
  const remoteByConnector = new Map<string, { id: string; status: string }>();
  if (remoteList?.ok) {
    for (const rc of remoteList.data.connections) {
      const current = remoteByConnector.get(rc.connectorId);
      const live = ["active", "syncing"].includes(rc.status);
      if (!current || live) remoteByConnector.set(rc.connectorId, { id: rc.id, status: rc.status });
    }
  }

  const rostering: IntegrationsData["rostering"] = [];
  const seen = new Set<string>();
  for (const providerId of REMOTE_CONNECTOR_IDS) {
    const local = localByProvider.get(providerId);
    const remote = remoteByConnector.get(providerId);
    const display = PROVIDER_DISPLAY[providerId];
    if (!local && !remote && !display) continue;
    seen.add(providerId);
    const remoteLive = remote ? ["active", "syncing"].includes(remote.status) : false;
    // B02: a successful OAuth callback writes `authorized` — a usable
    // next-step state (discovery comes next), never projected back to
    // disconnected. Unreadable remote keeps the local last-known phase.
    const phase: "connected" | "authorized" | "disconnected" = remoteList?.ok
      ? remoteLive
        ? "connected"
        : remote?.status === "authorized"
          ? "authorized"
          : "disconnected"
      : (local?.connected ?? false)
        ? "connected"
        : "disconnected";
    rostering.push({
      phase,
      id: local?.id ?? providerId,
      name: local?.name ?? display?.name ?? providerId,
      mark: local?.mark ?? display?.mark ?? "",
      brand: local?.brand ?? display?.brand ?? "#7C3AED",
      detail: local?.detail ?? display?.detail ?? "",
      // Canonical truth wins when readable; the local mirror is last-known.
      connected: remoteList?.ok ? remoteLive : (local?.connected ?? false),
      records: local && local.records > 0 ? local.records.toLocaleString("en-US") : undefined,
      lastSync: relTime(local?.lastSyncAt ?? null),
      provider: providerId,
      remoteConnectionId: remote?.id ?? local?.remoteConnectionId ?? null,
    });
  }
  // Local-only providers (e.g. OneRoster CSV import) keep their rows.
  for (const c of conns) {
    if (seen.has(canonicalProviderId(c.provider))) continue;
    rostering.push({
      id: c.id, name: c.name, mark: c.mark, brand: c.brand, detail: c.detail,
      connected: c.connected,
      records: c.records > 0 ? c.records.toLocaleString("en-US") : undefined,
      lastSync: relTime(c.lastSyncAt),
      provider: canonicalProviderId(c.provider),
      remoteConnectionId: c.remoteConnectionId,
    });
  }

  return {
    district: tenant?.name ?? "District",
    rostering,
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

/**
 * Connect an integration via the CANONICAL service (integration-svc): a real
 * upstream connection is created (api_key connectors activate immediately;
 * OAuth connectors return pending until the provider grant completes through
 * the service's authorize/callback flow). The local roster_connections row is
 * a read-model mirror: `connected` flips ONLY on a real upstream outcome, and
 * the upstream connection uuid persists on `remoteConnectionId`. No upstream
 * → honest typed error, never a fabricated success.
 */
export interface IntegrationConnectionInput {
  credentials?: Record<string, unknown>;
  config?: Record<string, unknown>;
}

export interface IntegrationConnectionResult {
  connected: boolean;
  status: string;
  remoteConnectionId?: string;
  authorizationUrl?: string;
  expiresAt?: string;
}

const OAUTH_CONNECTORS = new Set(["google_classroom", "clever", "classlink"]);

export async function connectIntegration(
  db: Db,
  actor: Actor,
  id: string,
  input: IntegrationConnectionInput = {},
): Promise<IntegrationConnectionResult> {
  let [conn] = await db
    .select()
    .from(s.rosterConnections)
    .where(
      and(
        eq(s.rosterConnections.tenantId, actor.tenantId),
        eq(s.rosterConnections.id, id),
      ),
    );
  if (!conn) {
    // R02: a FRESH district has no seeded mirror rows — the catalog renders
    // published providers by canonical id, and first connect creates the
    // local mirror on demand (idempotently) instead of demanding a seed.
    const providerId = canonicalProviderId(id);
    if (REMOTE_CONNECTOR_IDS.has(providerId)) {
      const [existing] = await db
        .select()
        .from(s.rosterConnections)
        .where(
          and(
            eq(s.rosterConnections.tenantId, actor.tenantId),
            eq(s.rosterConnections.provider, providerId),
          ),
        );
      if (existing) {
        conn = existing;
      } else {
        // B02: first-connect is backed by the (tenant, provider) unique
        // index — a concurrent create loses the insert and re-reads the
        // winner's row instead of minting a duplicate mirror.
        const display = PROVIDER_DISPLAY[providerId];
        const [created] = await db
          .insert(s.rosterConnections)
          .values({
            tenantId: actor.tenantId,
            provider: providerId,
            name: display?.name ?? providerId,
            mark: display?.mark ?? "",
            brand: display?.brand ?? "#7C3AED",
            detail: display?.detail ?? "",
            connected: false,
          })
          .onConflictDoNothing({
            target: [s.rosterConnections.tenantId, s.rosterConnections.provider],
          })
          .returning();
        if (created) {
          conn = created;
        } else {
          const [winner] = await db
            .select()
            .from(s.rosterConnections)
            .where(
              and(
                eq(s.rosterConnections.tenantId, actor.tenantId),
                eq(s.rosterConnections.provider, providerId),
              ),
            );
          conn = winner;
        }
      }
      id = conn.id;
    }
  }
  if (!conn) throw new Error("connection_not_found");
  const connectorId = providerToConnector(conn.provider);
  if (!connectorId) {
    throw new Error(
      `provider ${conn.provider} has no remote connector — use the roster import flow`,
    );
  }

  if (OAUTH_CONNECTORS.has(connectorId)) {
    const authorization = await remoteAuthorize({
      tenantId: actor.tenantId,
      connectorId,
      clientConnectionId: id,
    });
    if (!authorization.ok) {
      await appendAudit(db, {
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorRole: actor.role,
        action: "connect_integration",
        resource: `integration/${id}`,
        outcome: "Blocked",
        details: { error: authorization.error, status: authorization.status },
      });
      throw new Error(authorization.error);
    }
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "authorize_integration",
      resource: `integration/${id}`,
      details: { connectorId, expiresAt: authorization.data.expiresAt },
    });
    return {
      connected: false,
      status: "authorization_required",
      authorizationUrl: authorization.data.authorizationUrl,
      expiresAt: authorization.data.expiresAt,
    };
  }

  const res = await remoteConnect({
    tenantId: actor.tenantId,
    connectorId,
    credentials: input.credentials,
    config: input.config,
    clientConnectionId: id,
  });

  if (res.ok && res.data.authorizationUrl) {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "authorize_integration",
      resource: `integration/${id}`,
      details: { connectorId, remoteConnectionId: res.data.connection.id, expiresAt: res.data.expiresAt },
    });
    return {
      connected: false,
      status: "authorization_required",
      remoteConnectionId: res.data.connection.id,
      authorizationUrl: res.data.authorizationUrl,
      expiresAt: res.data.expiresAt,
    };
  }

  let upstream:
    | { id: string; status: string; connectorId: string; tenantId?: string }
    | undefined;
  if (res.ok) {
    upstream = res.data.connection;
  } else if (res.status === 409) {
    const list = await remoteListConnections(actor.tenantId);
    if (list.ok) {
      upstream = list.data.connections.find(
        (item) =>
          item.connectorId === connectorId &&
          ["active", "authorized", "syncing", "pending"].includes(item.status),
      );
    }
    if (!upstream) {
      await appendAudit(db, {
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorRole: actor.role,
        action: "connect_integration",
        resource: `integration/${id}`,
        outcome: "Blocked",
        details: { error: res.error, status: res.status, reconciliation: "not_found" },
      });
      throw new Error("upstream conflict could not be reconciled to a canonical connection");
    }
  } else {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "connect_integration",
      resource: `integration/${id}`,
      outcome: "Blocked",
      details: { error: res.error, status: res.status },
    });
    throw new Error(res.error);
  }

  const active = upstream.status === "active" || upstream.status === "authorized";
  await db
    .update(s.rosterConnections)
    .set({
      connected: active,
      remoteConnectionId: upstream.id,
      ...(active ? { lastSyncAt: new Date() } : {}),
    })
    .where(
      and(
        eq(s.rosterConnections.tenantId, actor.tenantId),
        eq(s.rosterConnections.id, id),
      ),
    );
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "connect_integration",
    resource: `integration/${id}`,
    details: { remoteConnectionId: upstream.id, upstreamStatus: upstream.status },
  });
  return {
    connected: active,
    status: upstream.status,
    remoteConnectionId: upstream.id,
  };
}

/** Complete the visible OAuth journey using an authenticated actor session. */
export async function reconcileIntegrationConnection(
  db: Db,
  actor: Actor,
  localConnectionId: string,
  remoteConnectionId: string,
): Promise<{ connected: true; remoteConnectionId: string }> {
  const [local] = await db
    .select()
    .from(s.rosterConnections)
    .where(
      and(
        eq(s.rosterConnections.tenantId, actor.tenantId),
        eq(s.rosterConnections.id, localConnectionId),
      ),
    );
  if (!local) throw new Error("connection_not_found");
  const expectedConnectorId = providerToConnector(local.provider);
  if (!expectedConnectorId) throw new Error("provider_not_supported");

  const result = await remoteGetConnection(remoteConnectionId);
  if (!result.ok) throw new Error(result.error);
  const remote = result.data;
  if (
    remote.tenantId !== actor.tenantId ||
    remote.connectorId !== expectedConnectorId ||
    !["active", "authorized"].includes(remote.status)
  ) {
    throw new Error("canonical_connection_does_not_match_initiating_tenant_or_provider");
  }
  if (remote.connectedBy && remote.connectedBy !== actor.id) {
    throw new Error("canonical_connection_was_initiated_by_another_actor");
  }

  await db
    .update(s.rosterConnections)
    .set({
      connected: true,
      remoteConnectionId: remote.id,
      lastSyncAt: new Date(),
    })
    .where(
      and(
        eq(s.rosterConnections.tenantId, actor.tenantId),
        eq(s.rosterConnections.id, localConnectionId),
      ),
    );
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "complete_integration_oauth",
    resource: `integration/${localConnectionId}`,
    details: { remoteConnectionId: remote.id, connectorId: remote.connectorId },
  });
  return { connected: true, remoteConnectionId: remote.id };
}

export interface SyncPayload { csv?: string; cleverUsers?: Record<string, unknown>[]; oneRosterUsers?: Record<string, unknown>[]; googleClassroomStudents?: Record<string, unknown>[]; googleClassroomTeachers?: Record<string, unknown>[]; }

/** Map web RosterRecords into the canonical NormalizedRosterExport the SIS
 *  import pipeline applies (teachers/students split by role; org links). */
function toNormalizedExport(records: RosterRecord[]) {
  const active = records.filter((r) => r.externalId && r.status === "active");
  const schoolIds = new Set<string>();
  for (const r of active) for (const org of r.orgIds) if (org) schoolIds.add(org);
  return {
    schools: [...schoolIds].map((sid) => ({ externalId: sid, name: sid })),
    teachers: active
      .filter((r) => r.role === "teacher" || r.role === "administrator" || r.role === "aide")
      .map((r) => ({ externalId: r.externalId, givenName: r.firstName, familyName: r.lastName, email: r.email || undefined, schoolExternalIds: r.orgIds.filter(Boolean) })),
    students: active
      .filter((r) => r.role === "student")
      .map((r) => ({ externalId: r.externalId, givenName: r.firstName, familyName: r.lastName, schoolExternalId: r.orgIds[0] ?? "", grade: r.grade || undefined })),
    classes: [] as { externalId: string; name: string; schoolExternalId: string; teacherExternalIds: string[] }[],
    enrollments: [] as { classExternalId: string; studentExternalId: string }[],
  };
}

/**
 * Run a roster sync via the CANONICAL service (PR3-P0-02):
 *
 *   - no payload → trigger a provider sync on the upstream connection: the
 *     SERVICE fetches the provider with its stored credentials and applies
 *     records through the durable BullMQ queue (survives pod restarts);
 *   - CSV / normalized-record payload (the file IS the source) → the durable
 *     SIS import pipeline, which upserts canonical roster records into
 *     identity-svc/tenant-svc with per-record audits — never a row-count
 *     with no durable apply.
 *
 * The local syncRuns row mirrors the ACCEPTED upstream run (queued) or the
 * import job outcome; nothing reports success the upstream didn't confirm.
 */
export async function runSync(
  db: Db,
  actor: Actor,
  connectionId: string,
  payload: SyncPayload = {},
): Promise<{ accepted: true; mode: "provider_sync" | "roster_import"; syncId?: string; jobId?: string; counts?: Record<string, number> }> {
  const [conn] = await db.select().from(s.rosterConnections).where(and(eq(s.rosterConnections.tenantId, actor.tenantId), eq(s.rosterConnections.id, connectionId)));
  if (!conn) throw new Error("connection_not_found");

  const hasPayload = payload.csv || payload.cleverUsers || payload.oneRosterUsers || payload.googleClassroomStudents || payload.googleClassroomTeachers;

  if (!hasPayload) {
    // Provider sync — server-side fetch with stored credentials, durable queue.
    if (!conn.remoteConnectionId) {
      throw new Error("connection_not_linked: connect this integration first (no canonical connection to sync)");
    }
    const res = await remoteTriggerSync(conn.remoteConnectionId, "full");
    if (!res.ok) {
      await db.insert(s.syncRuns).values({ tenantId: actor.tenantId, connectionId, type: "full", status: "failed", added: 0, updated: 0, errors: 1, finishedAt: new Date() });
      await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "run_sync", resource: `integration/${connectionId}`, outcome: "Blocked", details: { error: res.error } });
      throw new Error(res.error);
    }
    await db.insert(s.syncRuns).values({ tenantId: actor.tenantId, connectionId, type: "full", status: "queued", added: 0, updated: 0, errors: 0 });
    await db.update(s.rosterConnections).set({ lastSyncAt: new Date() }).where(eq(s.rosterConnections.id, connectionId));
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "run_sync", resource: `integration/${connectionId}`, details: { mode: "provider_sync", syncId: res.data.syncId } });
    return { accepted: true, mode: "provider_sync", syncId: res.data.syncId };
  }

  // Payload import — parse/map locally (validation), then hand the normalized
  // export to the durable SIS import pipeline for the real roster apply.
  let records: RosterRecord[] = [];
  if (payload.csv) records = parseOneRosterCsv(payload.csv);
  else if (payload.oneRosterUsers) records = payload.oneRosterUsers.map(mapOneRosterUser);
  else if (payload.cleverUsers) records = payload.cleverUsers.map(mapCleverUser);
  else if (payload.googleClassroomStudents || payload.googleClassroomTeachers)
    records = [
      ...(payload.googleClassroomTeachers ?? []).map((m) => mapGoogleClassroomMember(m, "teacher")),
      ...(payload.googleClassroomStudents ?? []).map((m) => mapGoogleClassroomMember(m, "student")),
    ];
  const normalized = toNormalizedExport(records);
  const vendor = conn.provider === "classlink" ? "classlink" as const : "clever" as const;
  const res = await remoteSisImport({ vendor, export: normalized });
  if (!res.ok) {
    await db.insert(s.syncRuns).values({ tenantId: actor.tenantId, connectionId, type: "delta", status: "failed", added: 0, updated: 0, errors: 1, finishedAt: new Date() });
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "run_sync", resource: `integration/${connectionId}`, outcome: "Blocked", details: { error: res.error } });
    throw new Error(res.error);
  }
  const applied = normalized.students.length + normalized.teachers.length;
  await db.insert(s.syncRuns).values({ tenantId: actor.tenantId, connectionId, type: "delta", status: "queued", added: applied, updated: 0, errors: 0 });
  await db.update(s.rosterConnections).set({ connected: true, lastSyncAt: new Date(), records: conn.records + applied }).where(eq(s.rosterConnections.id, connectionId));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "run_sync", resource: `integration/${connectionId}`, details: { mode: "roster_import", jobId: res.data.jobId, counts: res.data.summary } });
  return { accepted: true, mode: "roster_import", jobId: res.data.jobId, counts: res.data.summary };
}

/**
 * LTI 1.3 AGS grade passback — via the CANONICAL service, which mints the
 * platform's client-credentials token and POSTs the score to the remote
 * /scores endpoint. `posted: true` is returned ONLY after the platform's
 * 2xx (PR3-P0-02); the local line-item mirror updates only on that success.
 */
export async function postLtiScore(db: Db, actor: Actor, lineItemId: string, input: { userId: string; scoreGiven: number; comment?: string }): Promise<{ posted: true; url: string; envelope: Record<string, unknown>; deduplicated?: boolean }> {
  const [line] = await db.select().from(s.ltiLineItems).where(and(eq(s.ltiLineItems.tenantId, actor.tenantId), eq(s.ltiLineItems.id, lineItemId)));
  if (!line) throw new Error("line_item_not_found");
  const [platform] = await db.select().from(s.ltiPlatforms).where(and(eq(s.ltiPlatforms.tenantId, actor.tenantId), eq(s.ltiPlatforms.id, line.platformId)));
  const envelope = buildAgsScore({ userId: input.userId, scoreGiven: input.scoreGiven, scoreMaximum: line.scoreMaximum, comment: input.comment });

  const res = await remoteAgsScore({
    lineItemUrl: line.lineItemUrl,
    score: input.scoreGiven,
    maxScore: line.scoreMaximum,
    userId: input.userId,
    platformIssuer: platform?.issuer,
    tenantId: actor.tenantId,
    comment: input.comment,
  });
  if (!res.ok) {
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "lti_grade_passback", resource: `lti/lineitem/${lineItemId}`, subjectId: input.userId, outcome: "Blocked", details: { error: res.error, status: res.status } });
    throw new Error(`AGS passback failed: ${res.error}`);
  }
  // Platform confirmed (2xx) → now (and only now) record the local mirror.
  await db.update(s.ltiLineItems).set({ lastScore: input.scoreGiven, lastUserId: input.userId, lastPostedAt: new Date() }).where(eq(s.ltiLineItems.id, lineItemId));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "lti_grade_passback", resource: `lti/lineitem/${lineItemId}`, subjectId: input.userId, details: { confirmed: true, deduplicated: res.data.deduplicated ?? false } });
  return { posted: true, url: agsScoresUrl(line.lineItemUrl), envelope, ...(res.data.deduplicated ? { deduplicated: true } : {}) };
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

  // "ferpa" remains a back-compat alias for older clients; both produce the
  // honestly named district-aggregate artifact.
  if (kind === "district-aggregate" || kind === "ferpa") {
    const conns = await db.select().from(s.rosterConnections).where(eq(s.rosterConnections.tenantId, actor.tenantId));
    const subgroups = await db.select().from(s.subgroupOutcomes).where(eq(s.subgroupOutcomes.tenantId, actor.tenantId));
    const doc = {
      schema: "aivo.district-aggregate.v1",
      tenant: tname,
      tenantId: actor.tenantId,
      generatedAt: new Date().toISOString(),
      scope: "district-aggregate", // redacted aggregate analytics — no per-student PII
      rostering: conns.map((c) => ({ id: c.id, name: c.name, connected: c.connected, records: c.records })),
      subgroupOutcomes: subgroups.map((g) => ({ name: g.name, n: g.n, growth: g.growth, pct: g.pct })),
    };
    artifact = { filename: `district-aggregate-${slug(tname)}-${date}.json`, contentType: "application/json; charset=utf-8", body: JSON.stringify(doc, null, 2) };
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

  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "export_data", resource: `export/${kind}`, details: { scoped: kind === "district-aggregate" || kind === "ferpa", contentType: artifact.contentType } });
  return artifact;
}

/** Recent sync-run health for a connection (sync-health surface). */
export async function listSyncRuns(db: Db, actor: Actor, connectionId: string) {
  return db.select().from(s.syncRuns).where(and(eq(s.syncRuns.tenantId, actor.tenantId), eq(s.syncRuns.connectionId, connectionId))).orderBy(desc(s.syncRuns.createdAt)).limit(10);
}
