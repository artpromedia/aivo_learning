/**
 * District overview route — bounded SQL aggregation at ministry scale.
 *
 * The read model itself lives in ../lib/district-overview-read.ts (nine
 * bounded aggregate statements, WS-A) executed through the bounded runner
 * (timeouts / abort / semaphore / circuit breaker, WS-B) with last-known-
 * good snapshot fallback (WS-D), an off-path durable read audit (WS-G),
 * allowlisted activity presentation (WS-H), and the real tenant compliance
 * model (WS-F). This route owns what it always owned:
 *
 *   - authorization: verified district/sponsor admin, tenant-pinned —
 *     every caller reads their OWN tenant only (403 cross-tenant);
 *   - period resolution (fixed windows are statement-free; term/year adds
 *     at most two bounded calendar lookups);
 *   - per-source envelope assembly. The honesty rules are unchanged and
 *     extended: a failed read NEVER renders as a zero; a successful empty
 *     read is `empty`; a failed read with a verified snapshot inside the
 *     max-stale window serves as `stale` with its REAL age (`snapshotAt`);
 *     a failed read with no usable snapshot is `unavailable`. All nine
 *     aggregates share failureDomain "district-overview" so one database
 *     incident presents as ONE parent incident.
 */
import type { FastifyInstance } from "fastify";
import {
  DISTRICT_CONTROLS,
  DISTRICT_OVERVIEW_CONTRACT,
} from "@aivo/admin-contracts";
import { verifyJWT } from "@aivo/security";
import { createCounter, createLogger } from "@aivo/observability";
import { resolvePeriodWindow } from "../lib/period-window.js";
import { districtOverviewResponseSchema } from "./district-overview-schema.js";
import { setupFreshness } from "../lib/overview-read-guards.js";
import type { SourceEnvelope } from "../lib/source-read.js";
import {
  OVERVIEW_FAILURE_DOMAIN,
  createDistrictOverviewReader,
  type DistrictOverviewReader,
  type DistrictOverviewSections,
} from "../lib/district-overview-read.js";
import type { BoundedResult } from "../lib/bounded-read.js";
import { createReadAuditQueue, type ReadAuditQueue } from "../lib/read-audit-queue.js";
import { onOwnerPolicyDenial, requireDistrictAdminPolicy } from "../lib/owner-route-policy.js";

const TREND_WINDOW_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

// Sponsor-org admins (nonprofit / foundation) are district-equivalent: they
// land on the SAME district console. PLATFORM_ADMIN is deliberately ABSENT
// (customer read model; operators come through audited impersonation which
// carries the customer role + tenant + impersonatedBy attribution).
const ALLOWED_ROLES = new Set(["DISTRICT_ADMIN", "NONPROFIT_ADMIN", "FOUNDATION_ADMIN"]);

// Denials as a first-class series (release certification WS-I): a spike in
// cross-tenant refusals is a probe or a broken client, and either deserves
// an alert. Labels carry the machine reason only — never tenant ids.
const authzDenials = createCounter("district_overview_authz_denials_total", ["reason"]);

// The owner route policy answers ahead of requireDistrictAdmin below, so its
// refusals of this route feed the same series under the same reasons the
// isolation alert reads (a missing tenant claim never matched a district id:
// it stays a cross_tenant refusal, as before).
const OVERVIEW_DENIAL_REASONS: Readonly<Record<string, string>> = {
  missing_bearer_token: "missing_token",
  invalid_token: "invalid_token",
  role_forbidden: "role",
  tenant_claim_required: "cross_tenant",
  forbidden_cross_tenant: "cross_tenant",
};
onOwnerPolicyDenial((denial) => {
  if (denial.resource !== "district.overview") return;
  const reason = OVERVIEW_DENIAL_REASONS[denial.code];
  if (reason) authzDenials.increment(1, { reason });
});

async function requireDistrictAdmin(req: any, reply: any, districtId: string) {
  const auth = req.headers.authorization as string | undefined;
  if (!auth?.startsWith("Bearer ")) {
    authzDenials.increment(1, { reason: "missing_token" });
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7).trim())) as {
      sub: string;
      role: string;
      tenantId: string;
      email?: string;
      impersonatedBy?: string;
    };
    if (!ALLOWED_ROLES.has(payload.role)) {
      authzDenials.increment(1, { reason: "role" });
      reply.code(403).send({ error: "forbidden", required_roles: [...ALLOWED_ROLES] });
      return null;
    }
    // Tenant ownership: every caller may only read their OWN tenant's
    // overview — district admins, sponsor-org admins, and impersonation
    // tokens alike. There is no cross-tenant path through this route.
    if (payload.tenantId !== districtId) {
      authzDenials.increment(1, { reason: "cross_tenant" });
      reply.code(403).send({ error: "forbidden_cross_tenant" });
      return null;
    }
    return payload;
  } catch {
    authzDenials.increment(1, { reason: "invalid_token" });
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}

interface RegisterDistrictOverviewOptions {
  /**
   * Dedicated bounded pool for the aggregate statements (connection-level
   * statement_timeout + small max). Falls back to the route db so tests
   * can inject stubs.
   */
  overviewDb?: { execute: (q: any) => Promise<any> };
  reader?: DistrictOverviewReader;
  auditQueue?: ReadAuditQueue;
}

export function registerDistrictOverviewRoutes(
  app: FastifyInstance,
  db: any,
  options: RegisterDistrictOverviewOptions = {},
) {
  const log = createLogger("admin-svc-district-overview");
  const reader =
    options.reader ??
    createDistrictOverviewReader({ db: options.overviewDb ?? db, log });
  // Audit + snapshot writes go through the MAIN pool: they must not consume
  // the bounded read pool, and they run off the request path.
  const auditQueue = options.auditQueue ?? createReadAuditQueue({ db, log });
  const pendingSnapshotSaves = new Set<Promise<void>>();

  app.addHook("onClose", async () => {
    await auditQueue.close();
    await Promise.allSettled([...pendingSnapshotSaves]);
    await reader.close();
  });

  app.get<{ Params: { districtId: string }; Querystring: { period?: string } }>(
    "/admin/districts/:districtId/overview",
    { schema: districtOverviewResponseSchema, preHandler: requireDistrictAdminPolicy },
    async (req, reply) => {
      const tid = req.params.districtId;
      reply.header(DISTRICT_OVERVIEW_CONTRACT.header, DISTRICT_OVERVIEW_CONTRACT.headerValue);
      const actor = await requireDistrictAdmin(req, reply, tid);
      if (!actor) return;

      // Tie query dispatch to the caller: when the socket closes before we
      // reply, remaining statements are skipped (running ones are bounded
      // by the pool's statement_timeout).
      const abort = new AbortController();
      req.raw.on("close", () => {
        if (!reply.sent) abort.abort();
      });

      const now = new Date();
      const readAt = now.toISOString();
      const requestId: string | undefined = (req as any).requestId;

      const periodResolution = await resolvePeriodWindow(
        db,
        tid,
        req.query?.period,
        TREND_WINDOW_DAYS,
        now,
      );
      const trendWindowDays = periodResolution.windowDays;
      const trendSince = new Date(now.getTime() - (trendWindowDays - 1) * DAY_MS);
      trendSince.setUTCHours(0, 0, 0, 0);
      const activityWindowStart = new Date(
        now.getTime() - 2 * trendWindowDays * DAY_MS,
      ).toISOString();
      const activityWindowEnd = new Date(
        now.getTime() - trendWindowDays * DAY_MS,
      ).toISOString();
      const previousTrendWindowStart = new Date(
        trendSince.getTime() - trendWindowDays * DAY_MS,
      );

      const sections = await reader.read({
        tenantId: tid,
        requestedPeriod: req.query?.period ?? "",
        trendWindowDays,
        trendSinceKey: trendSince.toISOString().slice(0, 10),
        contractVersion: DISTRICT_OVERVIEW_CONTRACT.version,
        now,
        signal: abort.signal,
        requestId,
      });

      // ------------------------------------------------------------------
      // Snapshot fallback (WS-D): consulted only when something failed —
      // the happy path never pays the lookup.
      // ------------------------------------------------------------------
      const groups = [
        sections.orgSchools,
        sections.learners,
        sections.learnerActivity,
        sections.pilots,
        sections.trend,
        sections.setup,
        sections.activity,
        sections.sped,
        sections.compliance,
      ];
      const anyFailure = groups.some((g) => !g.ok);
      const aborted = abort.signal.aborted;
      const periodKey = `${req.query?.period ?? ""}|${trendWindowDays}`;
      const stored =
        anyFailure && !aborted
          ? await reader.snapshots.load(tid, periodKey, DISTRICT_OVERVIEW_CONTRACT.version)
          : new Map<string, { envelope: SourceEnvelope & { data: unknown }; savedAt: Date }>();

      /**
       * Envelope + data resolution for one source key. Live success wins;
       * a failure consults the snapshot (stale with real age); otherwise
       * unavailable with the shared failure domain. Data is null exactly
       * when nothing verified backs it — never a fabricated zero.
       */
      function resolve<TLive, TData>(
        key: string,
        result: BoundedResult<TLive>,
        toData: (live: TLive) => TData,
        opts: { empty?: (live: TLive) => boolean; sourceAsOf?: (live: TLive) => string | undefined } = {},
      ): { envelope: SourceEnvelope; data: TData | null; stale: boolean } {
        if (result.ok) {
          const empty = opts.empty ? opts.empty(result.value) : false;
          const sourceAsOf = opts.sourceAsOf ? opts.sourceAsOf(result.value) : undefined;
          return {
            envelope: {
              state: empty ? "empty" : "ok",
              readAt,
              ...(sourceAsOf ? { sourceAsOf } : {}),
            },
            data: toData(result.value),
            stale: false,
          };
        }
        const failure = {
          reasonCode: result.reason,
          retryable: result.reason !== "request_aborted",
        };
        const staleEnvelope = reader.snapshots.toStaleEnvelope(stored.get(key), failure, readAt);
        if (staleEnvelope) {
          const { data, ...envelope } = staleEnvelope;
          return { envelope, data: data as TData, stale: true };
        }
        return {
          envelope: {
            state: "unavailable",
            readAt,
            reasonCode: failure.reasonCode,
            retryable: failure.retryable,
            failureDomain: OVERVIEW_FAILURE_DOMAIN,
          },
          data: null,
          stale: false,
        };
      }

      // ------------------------------------------------------------------
      // Sections
      // ------------------------------------------------------------------
      const organization = resolve(
        "organizationSummary",
        sections.orgSchools,
        (v) => ({
          districtName: v.name,
          orgKind: v.tenantExists
            ? v.type === "B2B_NONPROFIT"
              ? ("nonprofit" as const)
              : v.type === "B2B_FOUNDATION"
                ? ("foundation" as const)
                : ("district" as const)
            : null,
          seatLimit: v.seatLimit,
        }),
        { empty: (v) => !v.tenantExists },
      );

      const schools = resolve(
        "schools",
        sections.orgSchools,
        (v) => ({ total: v.schoolsTotal, delta30d: v.schoolsDelta30 }),
        { empty: (v) => v.schoolsTotal === 0 },
      );

      const learners = resolve(
        "learners",
        sections.learners,
        (v) => ({ total: v.total, delta30d: v.delta30 }),
        { empty: (v) => v.total === 0 },
      );

      const learnerActivity = resolve(
        "learnerActivity",
        sections.learnerActivity,
        (v) => v,
        {
          empty: (v) =>
            v.activeInPeriod === 0 &&
            v.previousActiveInPeriod === 0 &&
            v.newInPeriod === 0 &&
            v.previousNewInPeriod === 0,
        },
      );

      const learnersBySchool = resolve(
        "learnersBySchool",
        sections.learners,
        (v) => {
          const slices: Array<{
            schoolId: string;
            name: string | null;
            kind: "school" | "other";
            schoolsInGroup?: number;
            learners: number;
          }> = v.topSlices.map((s) => ({
            schoolId: s.schoolId,
            name: s.name,
            kind: "school" as const,
            learners: s.learners,
          }));
          if (v.otherSchools > 0) {
            slices.push({
              schoolId: "other",
              name: null,
              kind: "other" as const,
              schoolsInGroup: v.otherSchools,
              learners: v.otherLearners,
            });
          }
          return { total: v.assignedTotal, slices };
        },
        { empty: (v) => v.assignedTotal === 0 },
      );

      const pilots = resolve(
        "seats",
        sections.pilots,
        (v) => ({
          activeTotal: v.activeTotal,
          delta30d: v.delta30,
          programsTotal: v.programsTotal,
          list: v.list,
        }),
        { empty: (v) => v.programsTotal === 0 },
      );

      const trendBundle = resolve(
        "participationTrend",
        sections.trend,
        (rows) => {
          const currentStartKey = trendSince.toISOString().slice(0, 10);
          const currentRows = rows.filter((r) => r.day >= currentStartKey);
          const previousRows = rows.filter((r) => r.day < currentStartKey);
          const byDay = new Map(currentRows.map((r) => [r.day, r]));
          const hasTrend = currentRows.length > 0;
          const trendDays = Array.from({ length: trendWindowDays }, (_, index) => {
            const key = new Date(trendSince.getTime() + index * DAY_MS).toISOString().slice(0, 10);
            const point = byDay.get(key);
            return {
              day: key,
              observed: !!point,
              mastery: point?.mastery ?? null,
              onTrack: point?.onTrack ?? null,
              atRisk: point?.atRisk ?? null,
              needsSupport: point?.needsSupport ?? null,
            };
          });
          return {
            trend: hasTrend
              ? trendDays.map((d) => ({
                  day: d.day,
                  mastery: d.mastery ?? 0,
                  onTrack: d.onTrack ?? 0,
                  atRisk: d.atRisk ?? 0,
                  needsSupport: d.needsSupport ?? 0,
                }))
              : [],
            trendDays,
            hasTrend,
            observedTrendDays: byDay.size,
            windowDays: trendWindowDays,
            previousWindow: {
              windowStart: previousTrendWindowStart.toISOString(),
              windowEnd: trendSince.toISOString(),
              daysObserved: previousRows.length,
              avgMastery: previousRows.length
                ? previousRows.reduce((sum, row) => sum + row.mastery, 0) / previousRows.length
                : null,
              avgOnTrack: previousRows.length
                ? previousRows.reduce((sum, row) => sum + row.onTrack, 0) / previousRows.length
                : null,
            },
          };
        },
        {
          empty: (rows) => rows.every((row) => row.day < trendSince.toISOString().slice(0, 10)),
          sourceAsOf: (rows) => {
            const currentStartKey = trendSince.toISOString().slice(0, 10);
            const currentRows = rows.filter((row) => row.day >= currentStartKey);
            const latest = currentRows[currentRows.length - 1];
            return latest ? `${latest.day}T00:00:00.000Z` : undefined;
          },
        },
      );

      const setupResolved = resolve(
        "setupSignals",
        sections.setup,
        (v) => v,
        {},
      );

      const activity = resolve(
        "auditActivity",
        sections.activity,
        (rows) => rows,
        {
          empty: (rows) => rows.length === 0,
          sourceAsOf: (rows) => rows[0]?.createdAt,
        },
      );

      const sped = resolve(
        "districtSped",
        sections.sped,
        (v) => v,
        {
          empty: (v) =>
            v.activeIepGoals === 0 &&
            v.activeCaseloadAssignments === 0 &&
            v.upcomingIepReviews === 0 &&
            v.activeInterventions === 0,
        },
      );

      const complianceResolved = resolve(
        "compliance",
        sections.compliance,
        (v) => ({
          state: v.configured ? ("ok" as const) : ("not_configured" as const),
          score: v.score,
          calculationVersion: v.calculationVersion,
          controlModel: [...DISTRICT_CONTROLS],
          includedControls: v.includedControls,
          excludedControls: v.excludedControls,
          weights: v.weights,
          missingEvidence: v.missingEvidence,
          reasonCode: v.configured
            ? v.score === null
              ? "no_measurable_controls"
              : "calculated"
            : "compliance_not_started",
          remediationPath: "/admin/district/compliance",
          // Per-control summary for the methodology drawer — statuses and
          // evidence COUNTS/dates only; artifact keys and reviewer notes
          // stay behind the compliance API's own authorization.
          controls: v.controls.map((c) => ({
            id: c.controlId,
            status: c.status,
            weight: c.weight,
            acceptedEvidence: c.acceptedEvidence,
            latestEvidenceAt: c.latestEvidenceAt,
            nextExpiryAt: c.nextExpiryAt,
            remediationHref: c.remediationHref,
          })),
        }),
        {},
      );
      // Compliance envelope honesty: an INTENTIONAL not-set-up tenant is a
      // SETUP state (excluded from page-health counts), never "ok" and
      // never an outage. Only a failed read may say unavailable/stale.
      const compliance =
        sections.compliance.ok && !sections.compliance.value.configured
          ? {
              ...complianceResolved,
              envelope: {
                state: "not_configured" as const,
                readAt,
                reasonCode: "compliance_not_started",
                retryable: false,
              },
            }
          : complianceResolved;

      // Derived sources: rosterHealth + setupSignals compose two statement
      // groups; a missing input degrades them to `partial` NAMING the
      // missing half (never silently, never a zero).
      const setupOk = setupResolved.data !== null;
      const orgOk = schools.data !== null;
      const derivedFreshness = setupFreshness(
        readAt, schools.envelope, setupResolved.envelope, OVERVIEW_FAILURE_DOMAIN,
      );
      const rosterEnvelope: SourceEnvelope =
        setupOk && orgOk
          ? derivedFreshness
          : setupOk || orgOk
            ? {
                state: "partial",
                readAt,
                missingSources: [
                  ...(orgOk ? [] : ["schools"]),
                  ...(setupOk ? [] : ["integration_connections"]),
                ],
                failureDomain: OVERVIEW_FAILURE_DOMAIN,
              }
            : {
                state: "unavailable",
                readAt,
                reasonCode: !sections.setup.ok ? sections.setup.reason : "unavailable",
                retryable: true,
                failureDomain: OVERVIEW_FAILURE_DOMAIN,
              };
      const schoolsNotRostered =
        setupOk && orgOk && setupResolved.data && schools.data
          ? Math.max(0, schools.data.total - setupResolved.data.rosteredSchools)
          : null;

      const setupSignals =
        setupOk && orgOk && setupResolved.data && schools.data
          ? {
              schoolsCount: schools.data.total,
              adminsCount: setupResolved.data.activeInvites,
              rosteringCount: setupResolved.data.rosteredSchools,
              brandingDone: setupResolved.data.brandingDone,
            }
          : null;
      const setupSignalsEnvelope: SourceEnvelope = setupSignals
        ? derivedFreshness
        : setupOk || orgOk
          ? {
              state: "partial",
              readAt,
              missingSources: [
                ...(orgOk ? [] : ["schools"]),
                ...(setupOk ? [] : ["district_admin_invites", "district_settings"]),
              ],
              failureDomain: OVERVIEW_FAILURE_DOMAIN,
            }
          : {
              state: "unavailable",
              readAt,
              reasonCode: !sections.setup.ok ? sections.setup.reason : "unavailable",
              retryable: true,
              failureDomain: OVERVIEW_FAILURE_DOMAIN,
            };

      const sources = {
        organizationSummary: organization.envelope,
        schools: schools.envelope,
        learners: learners.envelope,
        learnerActivity: learnerActivity.envelope,
        seats: pilots.envelope,
        participationTrend: trendBundle.envelope,
        integrationHealth: setupResolved.envelope,
        staffInvites: setupResolved.envelope,
        branding: setupResolved.envelope,
        districtSped: sped.envelope,
        auditActivity: activity.envelope,
        compliance: compliance.envelope,
        learnersBySchool: learnersBySchool.envelope,
        setupSignals: setupSignalsEnvelope,
        rosterHealth: rosterEnvelope,
      } satisfies Record<string, SourceEnvelope>;

      // ------------------------------------------------------------------
      // Sensitive-read audit (WS-G): durable, deduplicated by request id,
      // impersonation-attributed, counts only — enqueued off the path.
      // ------------------------------------------------------------------
      auditQueue.enqueue({
        requestId: requestId ?? `${tid}:${readAt}`,
        action: "district_overview_view",
        actorId: actor.impersonatedBy || actor.sub,
        actorEmail: actor.email || "",
        actorRole: actor.role,
        onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
        resourceType: "district",
        resourceId: tid,
        tenantId: actor.tenantId ?? null,
        details: {
          surface: "district_overview",
          period: req.query?.period ?? null,
          schools: schools.data?.total ?? -1,
          learners: learners.data?.total ?? -1,
          activePilots: pilots.data?.activeTotal ?? -1,
          spedActiveIepGoals: sped.data?.activeIepGoals ?? -1,
          degradedSources: Object.entries(sources)
            .filter(([, s]) => s.state === "unavailable" || s.state === "partial")
            .map(([k]) => k),
          staleSources: Object.entries(sources)
            .filter(([, s]) => s.state === "stale")
            .map(([k]) => k),
          statements: sections.statements,
        },
      });

      // ------------------------------------------------------------------
      // Snapshot refresh (WS-D): persist verified envelopes AFTER assembly,
      // tracked (never fire-and-forget), never blocking the response.
      // ------------------------------------------------------------------
      if (!aborted) {
        const toSave = [
          { key: "organizationSummary", r: organization },
          { key: "schools", r: schools },
          { key: "learners", r: learners },
          { key: "learnerActivity", r: learnerActivity },
          { key: "learnersBySchool", r: learnersBySchool },
          { key: "seats", r: pilots },
          { key: "participationTrend", r: trendBundle },
          { key: "setupSignals", r: setupResolved },
          { key: "auditActivity", r: activity },
          { key: "districtSped", r: sped },
          { key: "compliance", r: compliance },
        ]
          .filter(({ r }) => !r.stale && r.data !== null && (r.envelope.state === "ok" || r.envelope.state === "empty"))
          .map(({ key, r }) => ({
            sourceKey: key,
            envelope: { ...r.envelope, data: r.data } as SourceEnvelope & { data: unknown },
          }));
        if (toSave.length > 0) {
          const save = reader.snapshots
            .save(tid, periodKey, DISTRICT_OVERVIEW_CONTRACT.version, toSave)
            .finally(() => pendingSnapshotSaves.delete(save));
          pendingSnapshotSaves.add(save);
        }
      }

      return {
        districtId: tid,
        districtName: organization.data?.districtName ?? null,
        orgKind: organization.data?.orgKind ?? null,
        seatLimit: organization.data?.seatLimit ?? null,
        generatedAt: readAt,
        windowDays: trendWindowDays,
        periodResolution,
        sources,
        schools: schools.data,
        learners: learners.data
          ? {
              ...learners.data,
              activeInPeriod: sections.learnerActivity.ok
                ? sections.learnerActivity.value.activeInPeriod
                : null,
              previousActiveInPeriod: sections.learnerActivity.ok
                ? sections.learnerActivity.value.previousActiveInPeriod
                : null,
              newInPeriod: sections.learnerActivity.ok
                ? sections.learnerActivity.value.newInPeriod
                : null,
              previousNewInPeriod: sections.learnerActivity.ok
                ? sections.learnerActivity.value.previousNewInPeriod
                : null,
              previousWindow: {
                windowStart: activityWindowStart,
                windowEnd: activityWindowEnd,
              },
              activityState: sections.learnerActivity.ok ? "ok" : "unavailable",
            }
          : null,
        participationTrend: {
          previousWindow:
            sections.trend.ok && trendBundle.data
              ? trendBundle.data.previousWindow
              : null,
          previousWindowState: sections.trend.ok ? "ok" : "unavailable",
        },
        pilots: pilots.data,
        compliance: compliance.data ?? {
          // Compliance completely unreadable with no snapshot: the section
          // stays structurally present (schema) with a null score and the
          // envelope carrying the outage state — never a fabricated setup
          // state, never a zero.
          state: "not_configured" as const,
          score: null,
          calculationVersion: "district-evidence-v1",
          controlModel: [...DISTRICT_CONTROLS],
          includedControls: [],
          excludedControls: [],
          weights: {},
          missingEvidence: [],
          reasonCode: "compliance_unreadable",
          remediationPath: "/admin/district/compliance",
          controls: [],
        },
        setupSignals,
        trend: trendBundle.data?.trend ?? [],
        trendDays: trendBundle.data?.trendDays ?? null,
        hasTrend: trendBundle.data?.hasTrend ?? false,
        observedTrendDays: trendBundle.data?.observedTrendDays ?? 0,
        learnersBySchool: learnersBySchool.data,
        spedSummary: sped.data,
        recentActivity: activity.data,
        schoolsNotRostered,
      };
    },
  );
}
