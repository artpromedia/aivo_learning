/**
 * Platform Focus Ops (Phase 19) — /api/admin-svc/focus-ops/*.
 *
 * Registered inside the PLATFORM namespace (requirePlatformActor preHandler
 * in index.ts); every route re-checks its granular permission underneath:
 *   - reads:      Permission.PlatformRead
 *   - mutations:  Permission.DeviceManage + a FRESH step-up token in scope
 *                 `focus:release` (HIGH_RISK_OPERATIONS focus.release.
 *                 crossTenant / focus.quarantine) + reason + appendAudit.
 *
 * Data sources:
 *   - apps/web-owned Focus tables via the READ-ONLY local projections in
 *     lib/web-focus-projections.ts (WEB_DATABASE_URL). When unreachable the
 *     responses say so (`webFocusAvailable: false` / missingSources) — no
 *     fabricated zeros.
 *   - focus_addon_subscriptions from @aivo/db (billing-svc-owned, same main
 *     database as the rest of admin-svc) for entitlement visibility.
 *
 * PII safety (house rule for platform scope): learner ids are OPAQUE and no
 * learner names ever cross this surface. The apps/web `devices.assigned_to`
 * legacy DISPLAY-NAME column is deliberately never selected here.
 *
 * Truthfulness: the cross-tenant release inserts a focus_release_commands
 * row with state 'requested' and returns exactly that — every later state
 * (delivered → device_acknowledged → platform_release_verified → completed)
 * comes from device evidence through the apps/web rail, never from here.
 * Counters this deployment does not persist (standard-Android pinning-exit
 * failures, AivoOS native engage/release failure totals) are OMITTED with a
 * machine-readable reason instead of being invented.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { or, and, count, eq, gte, lt, sql } from "drizzle-orm";
import { adminAuditLog, appendAudit, focusAddonSubscriptions } from "@aivo/db";
import { Permission, verifyJWT } from "@aivo/security";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import { requirePermission } from "../lib/permissions.js";
import { keysetEnvelope } from "./platform.js";
import {
  webDevices,
  webDeviceCommands,
  webFocusDb,
  webFocusReleaseCommands,
  webFocusSessions,
} from "../lib/web-focus-projections.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** A session active this long past its local deadline with no settle is STRANDED. */
const STRANDED_GRACE_MS = 30 * 60 * 1000;
/** A pending store purchase older than this counts as reconciliation-stale. */
const STALE_PENDING_MS = 60 * 60 * 1000;

/** Exact-scope step-up verification (house pattern, routes/platform.ts). */
// Round 9 (verification fold-back): delegate to identity-svc's authoritative
// verify-internal gate — single-use jti + sub + sid + stepUpCtx binding —
// instead of a local signature+scope-only check that was replayable and
// unbound. See lib/step-up-internal.ts.

/** Nearest-rank percentile over an UNSORTED sample (exported for tests). */
export function percentileMs(samples: readonly number[], p: number): number | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[rank];
}

/** Session queue tab → where fragment (exported for tests). */
export function sessionTabWhere(tab: string | undefined, now: Date) {
  const stranded = new Date(now.getTime() - STRANDED_GRACE_MS);
  switch (tab) {
    case "Beyond deadline":
      return and(eq(webFocusSessions.state, "active"), lt(webFocusSessions.localDeadline, now));
    case "Stranded":
      // Two ways a device is stranded: an ACTIVE session well past its local
      // deadline (the device never reported at all), and a SETTLED session
      // whose native release the device could not verify (release_verified
      // false, or null on a native-capability row) — the recovery queue.
      // Quarantine does not clear it; only verified evidence does.
      return or(
        and(eq(webFocusSessions.state, "active"), lt(webFocusSessions.localDeadline, stranded)),
        and(
          eq(webFocusSessions.state, "settled"),
          sql`${webFocusSessions.releaseVerified} is distinct from true`,
          sql`coalesce(${webFocusSessions.verifiedCapability}, 'in_app_focus_only') not in ('in_app_focus_only', 'unavailable')`,
        ),
      );
    case "Settled":
      return eq(webFocusSessions.state, "settled");
    case "Active":
    default:
      return eq(webFocusSessions.state, "active");
  }
}

/** Release queue tab → where fragment. */
export function releaseTabWhere(tab: string | undefined) {
  switch (tab) {
    case "Failed":
      return eq(webFocusReleaseCommands.state, "failed");
    case "Timed out":
      return eq(webFocusReleaseCommands.state, "timed_out");
    case "Completed":
      return eq(webFocusReleaseCommands.state, "completed");
    case "In flight":
      return sql`${webFocusReleaseCommands.state} in ('requested','delivered','device_acknowledged','platform_release_verified')`;
    default:
      return undefined;
  }
}

/** PII-safe session row projection (opaque ids only). */
function sessionRow(r: typeof webFocusSessions.$inferSelect, now: Date) {
  const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  return {
    id: r.id,
    tenantId: r.tenantId,
    deviceId: r.deviceId,
    learnerId: r.learnerId, // opaque id — names never cross platform scope
    sessionType: r.sessionType,
    entitlementSource: r.entitlementSource,
    requestedCapability: r.requestedCapability,
    verifiedCapability: r.verifiedCapability,
    state: r.state,
    outcome: r.outcome,
    releaseReason: r.releaseReason,
    startedAt: iso(r.startedAt),
    localDeadline: iso(r.localDeadline),
    settledAt: iso(r.settledAt),
    beyondDeadline: r.state === "active" && r.localDeadline < now,
  };
}

function releaseRow(r: typeof webFocusReleaseCommands.$inferSelect) {
  const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  const latencyMs =
    r.completedAt && r.requestedAt ? new Date(r.completedAt).getTime() - new Date(r.requestedAt).getTime() : null;
  return {
    id: r.id,
    tenantId: r.tenantId,
    deviceId: r.deviceId,
    sessionId: r.sessionId,
    requestedRole: r.requestedRole,
    state: r.state,
    detail: r.detail,
    requestedAt: iso(r.requestedAt),
    deliveredAt: iso(r.deliveredAt),
    acknowledgedAt: iso(r.acknowledgedAt),
    verifiedAt: iso(r.verifiedAt),
    completedAt: iso(r.completedAt),
    latencyMs,
  };
}

/** PII-safe device row (assigned_to display name deliberately excluded). */
function deviceRow(r: typeof webDevices.$inferSelect) {
  const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  return {
    id: r.id,
    tenantId: r.tenantId,
    name: r.name,
    serial: r.serial,
    status: r.status,
    platform: r.platform,
    deviceClass: r.deviceClass,
    managementMode: r.managementMode,
    mdmProvider: r.mdmProvider,
    capability: r.focusCapability,
    capabilityStatus: r.focusCapabilityStatus,
    needsAttentionReason: r.needsAttentionReason,
    entitlementSource: r.entitlementSource,
    lastFocusTestAt: iso(r.lastFocusTestAt),
    lastFocusTestPassed: r.lastFocusTestPassed,
    quarantined: r.quarantined,
    lastSeenAt: iso(r.lastSeenAt),
  };
}

function entitlementRow(r: typeof focusAddonSubscriptions.$inferSelect) {
  const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  return {
    id: r.id,
    tenantId: r.tenantId,
    learnerId: r.learnerId, // opaque uuid
    addOnId: r.addOnId,
    origin: r.provider,
    status: r.status,
    currentPeriodEnd: iso(r.currentPeriodEnd),
    graceExpiresAt: iso(r.graceExpiresAt),
    cancelAtPeriodEnd: r.cancelAtPeriodEnd,
    pendingPurchase: r.pendingPurchase,
    ackState: r.ackState,
    /** Replay/resignup chain marker (audit continuity only). */
    replacedTransaction: r.linkedReplacementTransactionId ?? null,
    updatedAt: iso(r.updatedAt),
  };
}

const UNAVAILABLE = { webFocusAvailable: false as const, missingSources: ["web_focus_tables"] };

export function registerFocusOpsRoutes(app: FastifyInstance, db: any): void {
  // ── Summary tiles ─────────────────────────────────────────────────────────
  app.get("/api/admin-svc/focus-ops/summary", {
    preHandler: [requirePlatformPermissionPolicy, (req: any, reply: any) => requirePermission(req, reply, Permission.PlatformRead)],
  }, async () => {
    const now = new Date();
    const asOf = now.toISOString();

    // Entitlements live in the main database (@aivo/db) — always attempted.
    let entitlements: Record<string, unknown> | null = null;
    try {
      const byStatusRows = (await db
        .select({ status: focusAddonSubscriptions.status, n: count() })
        .from(focusAddonSubscriptions)
        .groupBy(focusAddonSubscriptions.status)) as { status: string; n: number | string }[];
      const [ackExhausted] = await db
        .select({ n: count() })
        .from(focusAddonSubscriptions)
        .where(eq(focusAddonSubscriptions.ackState, "exhausted"));
      const [stalePending] = await db
        .select({ n: count() })
        .from(focusAddonSubscriptions)
        .where(
          and(
            eq(focusAddonSubscriptions.pendingPurchase, true),
            lt(focusAddonSubscriptions.updatedAt, new Date(now.getTime() - STALE_PENDING_MS)),
          ),
        );
      entitlements = {
        byStatus: Object.fromEntries(byStatusRows.map((r) => [r.status, Number(r.n)])),
        ackExhausted: Number(ackExhausted?.n ?? 0),
        stalePending: Number(stalePending?.n ?? 0),
      };
    } catch {
      entitlements = null; // reported as unavailable, never zeroed
    }

    const web = webFocusDb();
    if (!web) {
      return { asOf, ...UNAVAILABLE, sessions: null, releases: null, commands: null, protection: null, entitlements, omitted: OMITTED };
    }
    try {
      const sessions = (await web.select().from(webFocusSessions).where(eq(webFocusSessions.state, "active"))) as (typeof webFocusSessions.$inferSelect)[];
      const beyond = sessions.filter((r) => r.localDeadline < now);
      const stranded = sessions.filter((r) => r.localDeadline < new Date(now.getTime() - STRANDED_GRACE_MS));

      const since7d = new Date(now.getTime() - 7 * DAY_MS);
      const releases = (await web
        .select()
        .from(webFocusReleaseCommands)
        .where(gte(webFocusReleaseCommands.requestedAt, since7d))) as (typeof webFocusReleaseCommands.$inferSelect)[];
      const latencies = releases
        .filter((r) => r.state === "completed" && r.completedAt)
        .map((r) => new Date(r.completedAt as Date).getTime() - new Date(r.requestedAt).getTime());
      const releaseSummary = {
        last7d: {
          completed: releases.filter((r) => r.state === "completed").length,
          failed: releases.filter((r) => r.state === "failed").length,
          timedOut: releases.filter((r) => r.state === "timed_out").length,
          inFlight: releases.filter((r) => ["requested", "delivered", "device_acknowledged", "platform_release_verified"].includes(r.state)).length,
        },
        slaMs: { p50: percentileMs(latencies, 50), p95: percentileMs(latencies, 95), samples: latencies.length },
      };

      const since24h = new Date(now.getTime() - DAY_MS);
      const [cmdFailed] = (await web
        .select({ n: count() })
        .from(webDeviceCommands)
        .where(and(gte(webDeviceCommands.createdAt, since24h), eq(webDeviceCommands.status, "failed")))) as { n: number | string }[];
      const [cmdTimedOut] = (await web
        .select({ n: count() })
        .from(webDeviceCommands)
        .where(and(gte(webDeviceCommands.createdAt, since24h), eq(webDeviceCommands.status, "timed_out")))) as { n: number | string }[];

      const devices = (await web.select().from(webDevices)) as (typeof webDevices.$inferSelect)[];
      const failuresByPlatform = (platform: string) =>
        devices.filter((d) => d.platform === platform && d.lastFocusTestPassed === false).length;
      const protection = {
        testFailures: { aivoos: failuresByPlatform("aivoos"), android: failuresByPlatform("android"), ios: failuresByPlatform("ios") },
        iosAuthorization: {
          denied: devices.filter((d) => d.iosAuthorization === "denied").length,
          restricted: devices.filter((d) => d.iosAuthorization === "restricted").length,
        },
        needsAttention: {
          drift: devices.filter((d) => d.needsAttentionReason === "drift").length,
          permission_lost: devices.filter((d) => d.needsAttentionReason === "permission_lost").length,
          version: devices.filter((d) => d.needsAttentionReason === "version").length,
        },
        quarantined: devices.filter((d) => d.quarantined).length,
      };

      return {
        asOf,
        webFocusAvailable: true,
        missingSources: [],
        sessions: { active: sessions.length, beyondDeadline: beyond.length, stranded: stranded.length },
        releases: releaseSummary,
        commands: { failed24h: Number(cmdFailed?.n ?? 0), timedOut24h: Number(cmdTimedOut?.n ?? 0) },
        protection,
        entitlements,
        omitted: OMITTED,
      };
    } catch {
      return { asOf, ...UNAVAILABLE, sessions: null, releases: null, commands: null, protection: null, entitlements, omitted: OMITTED };
    }
  });

  // ── Sessions grid (tenant-scoped drill-down; global device-id search) ────
  app.get("/api/admin-svc/focus-ops/sessions", {
    preHandler: [requirePlatformPermissionPolicy, (req: any, reply: any) => requirePermission(req, reply, Permission.PlatformRead)],
  }, async (req: any, reply: any) => {
    const q = (req.query ?? {}) as Record<string, string | undefined>;
    const web = webFocusDb();
    if (!web) return { rows: [], nextCursor: null, prevCursor: null, total: null, offset: 1, hiddenColumns: [], ...UNAVAILABLE, asOf: new Date().toISOString() };
    const tenantId = (q.tenantId ?? "").trim();
    const search = (q.q ?? q.search ?? "").trim();
    // House PII rule: cross-tenant listing needs an explicit tenant target;
    // the only global path is an opaque device-id/exact search.
    if (!tenantId && !search) {
      return reply.status(400).send({ error: "tenant_required", detail: "Pass tenantId=<tenant> or an opaque device-id search (q=)." });
    }
    const now = new Date();
    const base = and(
      ...(tenantId ? [eq(webFocusSessions.tenantId, tenantId)] : []),
      sessionTabWhere(q.tab, now),
    );
    try {
      const env = await keysetEnvelope(
        web,
        webFocusSessions,
        base,
        { sortable: { startedAt: webFocusSessions.startedAt }, idColumn: webFocusSessions.id, searchColumn: webFocusSessions.deviceId },
        q,
      );
      env.rows = (env.rows as (typeof webFocusSessions.$inferSelect)[]).map((r) => sessionRow(r, now));
      return { ...env, webFocusAvailable: true };
    } catch {
      return { rows: [], nextCursor: null, prevCursor: null, total: null, offset: 1, hiddenColumns: [], ...UNAVAILABLE, asOf: now.toISOString() };
    }
  });

  // ── Device search (opaque ids; assigned_to display name never selected) ──
  app.get("/api/admin-svc/focus-ops/devices", {
    preHandler: [requirePlatformPermissionPolicy, (req: any, reply: any) => requirePermission(req, reply, Permission.PlatformRead)],
  }, async (req: any, reply: any) => {
    const q = (req.query ?? {}) as Record<string, string | undefined>;
    const web = webFocusDb();
    if (!web) return { rows: [], nextCursor: null, prevCursor: null, total: null, offset: 1, hiddenColumns: [], ...UNAVAILABLE, asOf: new Date().toISOString() };
    const tenantId = (q.tenantId ?? "").trim();
    const search = (q.q ?? q.search ?? "").trim();
    if (!tenantId && !search) {
      return reply.status(400).send({ error: "tenant_required", detail: "Pass tenantId=<tenant> or a serial/device search (q=)." });
    }
    const base = tenantId ? eq(webDevices.tenantId, tenantId) : undefined;
    try {
      const env = await keysetEnvelope(
        web,
        webDevices,
        base,
        { sortable: { createdAt: webDevices.createdAt, serial: webDevices.serial, status: webDevices.status }, idColumn: webDevices.id, searchColumn: webDevices.serial },
        q,
      );
      env.rows = (env.rows as (typeof webDevices.$inferSelect)[]).map(deviceRow);
      return { ...env, webFocusAvailable: true };
    } catch {
      return { rows: [], nextCursor: null, prevCursor: null, total: null, offset: 1, hiddenColumns: [], ...UNAVAILABLE, asOf: new Date().toISOString() };
    }
  });

  // ── Release commands grid (SLA/failure queues) ───────────────────────────
  app.get("/api/admin-svc/focus-ops/releases", {
    preHandler: [requirePlatformPermissionPolicy, (req: any, reply: any) => requirePermission(req, reply, Permission.PlatformRead)],
  }, async (req: any) => {
    const q = (req.query ?? {}) as Record<string, string | undefined>;
    const web = webFocusDb();
    if (!web) return { rows: [], nextCursor: null, prevCursor: null, total: null, offset: 1, hiddenColumns: [], ...UNAVAILABLE, asOf: new Date().toISOString() };
    const tenantId = (q.tenantId ?? "").trim();
    const base = and(
      ...(tenantId ? [eq(webFocusReleaseCommands.tenantId, tenantId)] : []),
      ...(releaseTabWhere(q.tab) ? [releaseTabWhere(q.tab)!] : []),
    );
    try {
      const env = await keysetEnvelope(
        web,
        webFocusReleaseCommands,
        base,
        { sortable: { requestedAt: webFocusReleaseCommands.requestedAt }, idColumn: webFocusReleaseCommands.id, searchColumn: webFocusReleaseCommands.deviceId },
        q,
      );
      env.rows = (env.rows as (typeof webFocusReleaseCommands.$inferSelect)[]).map(releaseRow);
      return { ...env, webFocusAvailable: true };
    } catch {
      return { rows: [], nextCursor: null, prevCursor: null, total: null, offset: 1, hiddenColumns: [], ...UNAVAILABLE, asOf: new Date().toISOString() };
    }
  });

  // ── Entitlement admin visibility (read-only, @aivo/db) ───────────────────
  app.get("/api/admin-svc/focus-ops/entitlements", {
    preHandler: [requirePlatformPermissionPolicy, (req: any, reply: any) => requirePermission(req, reply, Permission.PlatformRead)],
  }, async (req: any) => {
    const q = (req.query ?? {}) as Record<string, string | undefined>;
    const tenantId = (q.tenantId ?? "").trim();
    const tabWhere =
      q.tab && q.tab !== "All"
        ? q.tab === "Live"
          ? sql`${focusAddonSubscriptions.status} in ('pending','active','grace','billing_retry','on_hold','paused')`
          : q.tab === "Reconciliation"
            ? sql`(${focusAddonSubscriptions.pendingPurchase} = true or ${focusAddonSubscriptions.ackState} = 'exhausted')`
            : sql`${focusAddonSubscriptions.status} in ('canceled','expired','revoked','refunded')`
        : undefined;
    const base = and(
      ...(tenantId ? [eq(focusAddonSubscriptions.tenantId, tenantId)] : []),
      ...(tabWhere ? [tabWhere] : []),
    );
    const env = await keysetEnvelope(
      db,
      focusAddonSubscriptions,
      base,
      { sortable: { updatedAt: focusAddonSubscriptions.updatedAt, status: focusAddonSubscriptions.status }, idColumn: focusAddonSubscriptions.id, searchColumn: focusAddonSubscriptions.learnerId },
      q,
    );
    env.rows = (env.rows as (typeof focusAddonSubscriptions.$inferSelect)[]).map(entitlementRow);
    return env;
  });

  // ── Cross-tenant remote release (HIGH RISK) ──────────────────────────────
  app.post("/api/admin-svc/focus-ops/release", {
    preHandler: [requirePlatformPermissionPolicy, (req: any, reply: any) => requirePermission(req, reply, Permission.DeviceManage)],
  }, async (req: any, reply: any) => {
    const stepUp = req.headers["x-step-up-token"];
    if (!(await verifyStepUpViaIdentity(req, "focus:release"))) {
      return reply.status(401).send({ error: "step_up_required", code: "step_up_required", scope: "focus:release" });
    }
    const body = (req.body ?? {}) as { tenantId?: string; deviceId?: string; reason?: string };
    const tenantId = String(body.tenantId ?? "").trim();
    const deviceId = String(body.deviceId ?? "").trim();
    const reason = String(body.reason ?? "").trim().slice(0, 500);
    if (!tenantId || !deviceId) return reply.status(400).send({ error: "tenantId and deviceId are required" });
    if (reason.length < 3) return reply.status(400).send({ error: "reason_required" });

    const web = webFocusDb();
    if (!web) return reply.status(503).send({ error: "web_focus_tables_unavailable" });

    let active: typeof webFocusSessions.$inferSelect | undefined;
    const commandId = randomUUID();
    try {
      const [device] = (await web
        .select()
        .from(webDevices)
        .where(and(eq(webDevices.tenantId, tenantId), eq(webDevices.id, deviceId)))
        .limit(1)) as (typeof webDevices.$inferSelect)[];
      if (!device) return reply.status(404).send({ error: "device_not_found" });

      const now = new Date();
      const rows = (await web
        .select()
        .from(webFocusSessions)
        .where(and(eq(webFocusSessions.tenantId, tenantId), eq(webFocusSessions.deviceId, deviceId), eq(webFocusSessions.state, "active")))
        .limit(1)) as (typeof webFocusSessions.$inferSelect)[];
      if (!rows[0]) return reply.status(409).send({ error: "no_active_session" });
      active = rows[0];

      // The SAME evidence-gated rail apps/web serves: a 'requested' row the
      // device pulls via its authenticated sync. NOTHING here claims progress.
      await web.insert(webFocusReleaseCommands).values({
        id: commandId,
        tenantId,
        deviceId,
        sessionId: active.id,
        requestedBy: `platform:${req.user?.sub ?? "unknown"}`,
        requestedRole: "platform_support",
        state: "requested",
        detail: "platform_focus_ops",
        requestedAt: now,
        createdAt: now,
      });
    } catch {
      return reply.status(503).send({ error: "web_focus_tables_unavailable" });
    }
    if (!active) return reply.status(409).send({ error: "no_active_session" });

    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "focus.release.crossTenant",
      actorId: req.user?.sub ?? "unknown",
      actorEmail: req.user?.email ?? null,
      actorRole: String(req.user?.role ?? "UNKNOWN"),
      onBehalfOfId: null,
      resourceType: "focus_release_command",
      resourceId: commandId,
      tenantId,
      details: { reason, deviceId, sessionId: active.id, learnerId: active.learnerId, state: "requested" },
      ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
      userAgent: (req.headers["user-agent"] as string) || null,
    });
    return { requested: true, commandId, state: "requested", sessionId: active.id };
  });

  // ── Quarantine flip (HIGH RISK) ──────────────────────────────────────────
  app.post("/api/admin-svc/focus-ops/quarantine", {
    preHandler: [requirePlatformPermissionPolicy, (req: any, reply: any) => requirePermission(req, reply, Permission.DeviceManage)],
  }, async (req: any, reply: any) => {
    const stepUp = req.headers["x-step-up-token"];
    if (!(await verifyStepUpViaIdentity(req, "focus:release"))) {
      return reply.status(401).send({ error: "step_up_required", code: "step_up_required", scope: "focus:release" });
    }
    const body = (req.body ?? {}) as { tenantId?: string; deviceId?: string; reason?: string; quarantined?: boolean };
    const tenantId = String(body.tenantId ?? "").trim();
    const deviceId = String(body.deviceId ?? "").trim();
    const reason = String(body.reason ?? "").trim().slice(0, 500);
    const quarantined = body.quarantined !== false; // default: quarantine ON
    if (!tenantId || !deviceId) return reply.status(400).send({ error: "tenantId and deviceId are required" });
    if (reason.length < 3) return reply.status(400).send({ error: "reason_required" });

    const web = webFocusDb();
    if (!web) return reply.status(503).send({ error: "web_focus_tables_unavailable" });
    let device: typeof webDevices.$inferSelect | undefined;
    try {
      const rows = (await web
        .select()
        .from(webDevices)
        .where(and(eq(webDevices.tenantId, tenantId), eq(webDevices.id, deviceId)))
        .limit(1)) as (typeof webDevices.$inferSelect)[];
      if (!rows[0]) return reply.status(404).send({ error: "device_not_found" });
      device = rows[0];
      await web.update(webDevices).set({ quarantined }).where(and(eq(webDevices.tenantId, tenantId), eq(webDevices.id, deviceId)));
    } catch {
      return reply.status(503).send({ error: "web_focus_tables_unavailable" });
    }
    if (!device) return reply.status(404).send({ error: "device_not_found" });
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "focus.quarantine",
      actorId: req.user?.sub ?? "unknown",
      actorEmail: req.user?.email ?? null,
      actorRole: String(req.user?.role ?? "UNKNOWN"),
      onBehalfOfId: null,
      resourceType: "device",
      resourceId: deviceId,
      tenantId,
      details: { reason, before: device.quarantined, after: quarantined },
      ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
      userAgent: (req.headers["user-agent"] as string) || null,
    });
    return { deviceId, quarantined };
  });
}

/** Metrics this deployment cannot truthfully report (no persisted counter). */
const OMITTED = [
  { metric: "android_pinning_exit_failures", reason: "not persisted per-device; only the lock_task_state snapshot exists" },
  { metric: "aivoos_native_failure_total", reason: "native engage/release failures surface as protection-test failures + needs_attention, not a dedicated counter" },
  { metric: "ios_extension_failure_total", reason: "extension failures surface as protection-test failures on ios devices, not a dedicated counter" },
] as const;
