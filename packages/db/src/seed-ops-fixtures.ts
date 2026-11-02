/**
 * C9 (WS3): local / non-production ops fixtures.
 *
 * Populates, in a LOCAL database only, the three operator surfaces that
 * otherwise read empty outside production:
 *
 *   - provider registry (integration-svc /api/platform/providers): three
 *     non-builtin provider definitions on INSTALLED adapter families, in
 *     VALIDATED / NEEDS_CONFIGURATION / PAUSED, with a passed test receipt
 *     and a published snapshot;
 *   - model readiness (model-serving-svc /api/model-serving/readiness):
 *     offline / shadow / staging bindings for three family models with a
 *     SYNTHETIC scorecard and receipt_status unverified_legacy. Canary and
 *     production are deliberately absent: the schema requires a verified
 *     receipt there and this seed never fabricates one, so the readiness
 *     matrix honestly reports these models as not servable;
 *   - tutor ops (tutor-svc /api/tutor/agent/ops/*): lifecycle rows that
 *     never admit traffic (rolloutPercent 0, no canary/production stage),
 *     a spread of decision traces over the last six days, an open incident
 *     and a lifecycle audit event.
 *
 * Every row is marked (`fixture-` ids/prefixes, the "aivo-local-fixture"
 * marker, a dedicated tenant) and the seed is idempotent: re-running it
 * refreshes the traces and leaves everything else as it was.
 *
 * assertLocalFixtureEnvironment() runs FIRST — before any database handle
 * is touched — so the seed is unconditionally refused in production and
 * staging (see local-fixture-guard.ts for the exact rule).
 *
 *   AIVO_LOCAL_FIXTURES=1 NODE_ENV=development pnpm --filter @aivo/db run db:seed:ops-fixtures
 */
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { and, eq, like, sql } from "drizzle-orm";
import {
  integrationProviders,
  integrationProviderTestReceipts,
  integrationProviderVersions,
  learners,
  tenants,
  tutorAgentIncidents,
  tutorAgentLifecycle,
  tutorDecisionTraces,
  tutorSessions,
  users,
  auditEvents,
} from "./schema/index.js";
import { appendAudit } from "./audit-append.js";
import { assertLocalFixtureEnvironment } from "./local-fixture-guard.js";

export const OPS_FIXTURE_MARKER = "aivo-local-fixture";

export const OPS_FIXTURE_IDS = {
  tenant: "f1c5f1c5-0000-4000-8000-000000000001",
  parentUser: "f1c5f1c5-0000-4000-8000-000000000002",
  learnerUser: "f1c5f1c5-0000-4000-8000-000000000003",
  learner: "f1c5f1c5-0000-4000-8000-000000000004",
  session: "f1c5f1c5-0000-4000-8000-000000000005",
  incident: "f1c5f1c5-0000-4000-8000-000000000006",
} as const;

/**
 * Provider definitions. `adapterFamily` must be an installed adapter and
 * `capabilities` a subset of what it implements — integration-svc's test
 * suite runs runProviderChecks over exactly this list, so drift fails CI.
 */
export const OPS_FIXTURE_PROVIDERS = [
  {
    canonicalId: "fixture-canvas-district",
    displayName: "Canvas (local fixture, validated)",
    adapterFamily: "canvas_lms",
    authType: "oauth2" as const,
    lifecycle: "VALIDATED",
    capabilities: ["COURSE_DISCOVERY", "CLASSWORK_READ"],
    approvedOrigins: ["https://canvas.fixture.invalid"],
    secretRefs: ["FIXTURE_CANVAS_CLIENT_SECRET"],
    configSchema: [{ key: "baseUrl", label: "Base URL", kind: "url", required: true }],
    receipt: "passed" as const,
    published: false,
  },
  {
    canonicalId: "fixture-schoology-pilot",
    displayName: "Schoology (local fixture, needs configuration)",
    adapterFamily: "schoology",
    authType: "oauth2" as const,
    lifecycle: "NEEDS_CONFIGURATION",
    capabilities: ["COURSE_DISCOVERY"],
    approvedOrigins: [],
    secretRefs: [],
    configSchema: [],
    receipt: null,
    published: false,
  },
  {
    canonicalId: "fixture-classroom-paused",
    displayName: "Google Classroom (local fixture, paused)",
    adapterFamily: "google_classroom",
    authType: "oauth2" as const,
    lifecycle: "PAUSED",
    capabilities: ["COURSE_DISCOVERY", "CLASSWORK_READ"],
    approvedOrigins: ["https://classroom.googleapis.com"],
    secretRefs: ["FIXTURE_GOOGLE_CLIENT_SECRET"],
    configSchema: [],
    receipt: "passed" as const,
    published: true,
  },
] as const;

/** Model bindings: never canary/production (those need a verified receipt). */
export const OPS_FIXTURE_MODEL_BINDINGS = [
  { modelId: "aivo-educore", stage: "staging" },
  { modelId: "aivo-safety", stage: "shadow" },
  { modelId: "aivo-embed", stage: "offline" },
] as const;

/** Lifecycle rows: rolloutPercent 0 everywhere — fixtures never admit traffic. */
export const OPS_FIXTURE_LIFECYCLES = [
  { tutorKey: "nova", stage: "shadow", recertRequired: false },
  { tutorKey: "sage", stage: "evaluated", recertRequired: true },
  { tutorKey: "spark", stage: "trained", recertRequired: false },
] as const;

const DECISIONS = [
  ["accepted:insert_scaffold", null, "aivo_self_hosted", 120],
  ["accepted:advance_step", null, "aivo_self_hosted", 95],
  ["fallback:model_timeout", "model_timeout", "deterministic_fallback", 2100],
  ["rejected:unsafe_action", null, "aivo_self_hosted", 60],
] as const;

export interface OpsFixtureSummary {
  providers: number;
  modelBindings: number;
  lifecycles: number;
  traces: number;
  incidents: number;
  auditEvents: number;
}

const rowsOf = (r: any): any[] => (Array.isArray(r) ? r : (r?.rows ?? []));
const digestOf = (s: string) => `sha256:${createHash("sha256").update(s).digest("hex")}`;

export async function seedOpsFixtures(
  db: any,
  opts: { env?: Record<string, string | undefined>; databaseUrl?: string } = {},
): Promise<OpsFixtureSummary> {
  const env = opts.env ?? process.env;
  // FIRST, before any database access.
  assertLocalFixtureEnvironment(env, opts.databaseUrl ?? env.DATABASE_URL);

  const now = Date.now();
  const ids = OPS_FIXTURE_IDS;

  // ── Fixture tenant, learner and tutor session (FK anchors for traces) ──
  await db
    .insert(tenants)
    .values({ id: ids.tenant, name: "Local ops fixtures (non-production)", type: "B2C_FAMILY" })
    .onConflictDoNothing();
  await db
    .insert(users)
    .values([
      { id: ids.parentUser, tenantId: ids.tenant, name: "Fixture Parent", role: "PARENT" },
      { id: ids.learnerUser, tenantId: ids.tenant, name: "Fixture Learner", role: "LEARNER" },
    ])
    .onConflictDoNothing();
  await db
    .insert(learners)
    .values({ id: ids.learner, tenantId: ids.tenant, userId: ids.learnerUser, parentId: ids.parentUser, name: "Fixture Learner" })
    .onConflictDoNothing();
  await db
    .insert(tutorSessions)
    .values({
      id: ids.session,
      tenantId: ids.tenant,
      learnerId: ids.learner,
      tutorSku: "AGENT_NOVA",
      tutorName: "Nova",
      sessionType: "agent_lesson",
      completedAt: new Date(now - 3_600_000),
    })
    .onConflictDoNothing();

  // ── Provider registry ─────────────────────────────────────────────────
  let providers = 0;
  for (const p of OPS_FIXTURE_PROVIDERS) {
    const at = new Date(now).toISOString();
    const inserted = rowsOf(
      await db
        .insert(integrationProviders)
        .values({
          canonicalId: p.canonicalId,
          displayName: p.displayName,
          adapterFamily: p.adapterFamily,
          adapterVersion: `${OPS_FIXTURE_MARKER}-1`,
          authType: p.authType,
          configSchema: p.configSchema,
          capabilities: p.capabilities,
          approvedOrigins: p.approvedOrigins,
          secretRefs: p.secretRefs,
          lifecycle: p.lifecycle,
          builtin: false,
          statusEvents: [{ at, to: p.lifecycle, reason: OPS_FIXTURE_MARKER }],
        })
        .onConflictDoNothing({ target: [integrationProviders.canonicalId] })
        .returning(),
    );
    const [row] = inserted;
    if (!row) continue; // already seeded: leave operator edits alone
    providers += 1;
    if (p.receipt) {
      await db.insert(integrationProviderTestReceipts).values({
        providerId: row.id,
        version: row.version,
        outcome: p.receipt,
        checks: [{ key: "adapter_installed", ok: true, detail: `fixture receipt (${OPS_FIXTURE_MARKER})` }],
        correlationId: `${OPS_FIXTURE_MARKER}:${p.canonicalId}`,
      });
    }
    if (p.published) {
      const [version] = rowsOf(
        await db
          .insert(integrationProviderVersions)
          .values({ providerId: row.id, version: row.version, snapshot: { ...p, marker: OPS_FIXTURE_MARKER } })
          .returning(),
      );
      await db
        .update(integrationProviders)
        .set({ publishedVersionId: version.id })
        .where(eq(integrationProviders.id, row.id));
    }
  }

  // ── Model readiness bindings ──────────────────────────────────────────
  let modelBindings = 0;
  for (const b of OPS_FIXTURE_MODEL_BINDINGS) {
    const deploymentId = `fixture-${b.modelId}-${b.stage}-1`;
    const modelVersion = `${OPS_FIXTURE_MARKER}-0.1.0`;
    const scorecard = {
      scorecardId: `fixture-scorecard-${b.modelId}`,
      modelId: b.modelId,
      modelVersion,
      evaluatedAt: new Date(now).toISOString(),
      dataOrigin: "synthetic",
      datasetManifestIds: [`fixture-manifest-${b.modelId}`],
    };
    const res = rowsOf(
      await db.execute(sql`INSERT INTO model_deployment_bindings
          (deployment_id, model_id, model_version, artifact_digest, stage, scorecard, gateway_route, receipt_status)
        VALUES (${deploymentId}, ${b.modelId}, ${modelVersion}, ${digestOf(deploymentId)}, ${b.stage},
                ${JSON.stringify(scorecard)}::jsonb, ${`model-serving-svc:/v1/${b.modelId}`}, 'unverified_legacy')
        ON CONFLICT (deployment_id) DO NOTHING RETURNING deployment_id`),
    );
    modelBindings += res.length;
  }

  // ── Tutor ops: lifecycle, traces, incident, audit ─────────────────────
  let lifecycles = 0;
  for (const l of OPS_FIXTURE_LIFECYCLES) {
    const res = rowsOf(
      await db
        .insert(tutorAgentLifecycle)
        .values({
          tutorKey: l.tutorKey,
          stage: l.stage,
          rolloutPercent: 0,
          recertRequired: l.recertRequired,
          reason: OPS_FIXTURE_MARKER,
          updatedBy: OPS_FIXTURE_MARKER,
        })
        .onConflictDoNothing()
        .returning(),
    );
    lifecycles += res.length;
  }

  // Traces are refreshed each run so the 7-day windows stay populated.
  await db.delete(tutorDecisionTraces).where(like(tutorDecisionTraces.correlationId, `${OPS_FIXTURE_MARKER}:%`));
  const traceRows = [];
  let seq = 0;
  for (const tutorKey of ["nova", "sage"]) {
    for (let day = 0; day < 6; day++) {
      for (const [decision, fallbackReason, servingMode, latencyMs] of DECISIONS) {
        traceRows.push({
          tenantId: ids.tenant,
          sessionId: ids.session,
          learnerId: ids.learner,
          tutorKey,
          seq: seq++,
          observationDigest: "fixture",
          action: decision.startsWith("accepted:") ? { kind: decision.slice("accepted:".length) } : null,
          rationale: "",
          decision,
          rung: "full",
          latencyMs: latencyMs + day * 3,
          profileVersion: "1.0.0",
          servingMode,
          fallbackReason,
          modelId: "aivo-educore",
          deploymentId: "fixture-aivo-educore-staging-1",
          correlationId: `${OPS_FIXTURE_MARKER}:${tutorKey}:${day}:${seq}`,
          createdAt: new Date(now - day * 86_400_000 - seq * 60_000),
        });
      }
    }
  }
  await db.insert(tutorDecisionTraces).values(traceRows);

  const incident = rowsOf(
    await db
      .insert(tutorAgentIncidents)
      .values({
        id: ids.incident,
        tutorKey: "nova",
        title: "Fixture: elevated fallback rate",
        status: "open",
        openedBy: OPS_FIXTURE_MARKER,
        reason: "local fixture incident",
        traceIds: [],
      })
      .onConflictDoNothing()
      .returning(),
  );

  // The audit chain is append-only: write the fixture event once.
  let auditCount = 0;
  const existing = rowsOf(
    await db
      .select({ id: auditEvents.id })
      .from(auditEvents)
      .where(and(eq(auditEvents.resourceId, "nova"), sql`${auditEvents.details}->>'fixture' = ${OPS_FIXTURE_MARKER}`))
      .limit(1),
  );
  if (!existing.length) {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: null,
      userId: null,
      eventType: "TUTOR_AGENT_OPS_STAGE_CHANGED",
      resourceType: "tutor_agent_lifecycle",
      resourceId: "nova",
      details: {
        tutorKey: "nova",
        callerRole: "service",
        updatedBy: OPS_FIXTURE_MARKER,
        action: "enable_shadow",
        reason: "local fixture lifecycle event",
        fromStage: "evaluated",
        toStage: "shadow",
        fromRollout: 0,
        toRollout: 0,
        fixture: OPS_FIXTURE_MARKER,
      },
    });
    auditCount = 1;
  }

  return {
    providers,
    modelBindings,
    lifecycles,
    traces: traceRows.length,
    incidents: incident.length,
    auditEvents: auditCount,
  };
}

const isMain = (() => {
  try {
    return process.argv[1] === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isMain) {
  (async () => {
    // Refuse before even opening a connection.
    assertLocalFixtureEnvironment(process.env, process.env.DATABASE_URL);
    const { createDb } = await import("./index.js");
    const db = createDb(process.env.DATABASE_URL!);
    try {
      const summary = await seedOpsFixtures(db);
      console.log("[seed-ops-fixtures] seeded", summary);
    } finally {
      await (db as any).$client?.end?.();
    }
  })().catch((err) => {
    console.error("[seed-ops-fixtures]", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
