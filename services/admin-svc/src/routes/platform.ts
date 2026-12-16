/**
 * Sprint 10 - admin-svc as the BFF for platform reads.
 *
 * Each `/api/admin-svc/{stats,users,learners,tenants}*` GET proxies to
 * identity-svc with the caller's Bearer token + query string forwarded.
 * This consolidates the read surface so identity-svc can focus on
 * writes; the legacy identity-svc reads remain functional for one
 * deprecation cycle (Deprecation/Sunset headers added on that side).
 *
 * Writes (`PUT /config`) stay local because they target tables owned by
 * admin-svc (`platform_config`). Each config write inserts a new
 * append-only history row; `GET /config/history` returns the trail.
 */
import { SEAT_NEAR_CAP_RATIO, seatUtilizationPct } from "@aivo/admin-contracts";
import { FastifyInstance, FastifyReply } from "fastify";
import { adminAuditLog, aiUsageLog, appendAudit, enterpriseSisConnections, iepGoals, integrationConnections, integrationSyncLogs, learners, learnerBrainProfiles, learnerSkillMastery, learnerStreaks, lessonRuns, platformOperatorNotificationPrefs, platformOperatorNotificationReads, seatPools, securityIncidents, subscriptions, tenants, tutorSessions, users } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { Permission, verifyJWT, isPlatformRole } from "@aivo/security";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import { and, asc, count, desc, eq, gt, gte, ilike, inArray, lt, or, sql } from "drizzle-orm";
import { retiredStaffAlias } from "../lib/legacy-staff-boundary.js";
import { requirePermission } from "../lib/permissions.js";
import { computeTrialConversion } from "../lib/trial-conversion.js";
import { readBillingFacts } from "../lib/billing-facts.js";
import { testFaultEnabled } from "./test-helpers.js";
import {
  USAGE_TRENDS_DEFAULT_DAYS,
  buildUsageTrendSeries,
  clampTrendDays,
  trendWindowStart,
  usageTrendWindow,
  utcDayKey,
} from "../lib/usage-trends.js";
import { logAuditEvent, encodeCursor, decodeCursor } from "./audit.js";
import {
  UUID_RE as CONSOLE_UUID_RE,
  decodeKeyset,
  encodeKeyset,
  likePattern,
  parseSearch,
  sendInvalid,
  sendUnavailable,
} from "../lib/console-reads.js";
import { startCsv, EXPORT_ROW_CAP } from "../lib/csv.js";
import {
  adminSvcAiPlaygroundSchema,
  getAdminSvcBillingAccountsSchema,
  getAdminSvcConfigHistorySchema,
  getAdminSvcConfigSchema,
  getAdminSvcLearnersByIdSchema,
  getAdminSvcLearnersExportSchema,
  getAdminSvcLearnersSchema,
  getAdminSvcPlatformAiActivitySchema,
  getAdminSvcPlatformAiCostsSchema,
  getAdminSvcPlatformSystemHealthSchema,
  getAdminSvcPlatformUsageTrendsSchema,
  getAdminSvcStatsSchema,
  getAdminSvcTenantsByIdSchema,
  getAdminSvcTenantsExportSchema,
  getAdminSvcTenantsSchema,
  getAdminSvcUsersByIdSchema,
  getAdminSvcUsersExportSchema,
  getAdminSvcUsersSchema,
  updateAdminSvcConfigSchema,
} from "./schemas.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";

const IS_PROD = process.env.NODE_ENV === "production";
const DAY_MS = 24 * 60 * 60 * 1000;

const logger = createLogger("admin-svc:platform");

function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`admin-svc: ${name} must be set in production`);
  return devDefault;
}

const IDENTITY_URL = requireUrl("IDENTITY_SVC_URL", "http://localhost:3001");
const AI_URL = requireUrl("AI_SVC_URL", "http://localhost:3004");
const BRAIN_URL = requireUrl("BRAIN_SVC_URL", "http://localhost:8000");
const INTERNAL_SERVICE_TOKEN =
  process.env.INTERNAL_SERVICE_TOKEN || process.env.INTERNAL_SERVICE_KEY || null;

/**
 * Verify a step-up assertion for a high-risk operation. The token is a signed
 * StepUpJWT (purpose "step-up") minted by identity-svc for a specific scope and
 * valid ~5 min. We verify the signature/issuer and require an exact scope match
 * — the frontend never asserts the scope itself.
 */
// Round 9 (verification fold-back): delegate to identity-svc's authoritative
// verify-internal gate — single-use jti + sub + sid + stepUpCtx binding —
// instead of a local signature+scope-only check that was replayable and
// unbound. See lib/step-up-internal.ts.

async function requireAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    // Platform-global config/AI endpoints are platform-only. Previously this
    // accepted DISTRICT_ADMIN too (ambiguous middleware); the namespace guard
    // already blocks customer roles, and this is the defense-in-depth backstop.
    if (!isPlatformRole(payload.role as string)) {
      // `code` is the typed denial the redesign contracts name (additive).
      return reply.status(403).send({ error: "Platform access required", code: "platform.forbidden" });
    }
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

/**
 * Forward the request to identity-svc preserving auth, query string,
 * and content-type. The downstream JSON body is streamed back as-is so
 * pagination and shape stay identical to the legacy endpoints.
 */
async function proxyToIdentity(req: any, reply: FastifyReply, downstreamPath: string) {
  const url = new URL(downstreamPath, IDENTITY_URL);
  const incoming = (req.raw?.url || req.url || "") as string;
  const qIdx = incoming.indexOf("?");
  if (qIdx >= 0) url.search = incoming.slice(qIdx);
  let res: Response;
  try {
    res = await fetch(url, {
      method: req.method,
      headers: {
        authorization: req.headers.authorization,
        "content-type": (req.headers["content-type"] as string) || "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch (e: any) {
    adminRouteLog.logger.error({ err: e?.message, downstreamPath }, "identity-svc proxy failed");
    return reply.status(502).send({ error: "Upstream identity-svc unavailable" });
  }

  reply.status(res.status);
  const ct = res.headers.get("content-type");
  if (ct) reply.header("content-type", ct);
  return reply.send(await res.text());
}

/**
 * identity-svc page → AdminDataGrid cursor envelope (packet A3).
 *
 * identity-svc paginates by OFFSET (page/pageSize) while the grid speaks
 * opaque cursors, so the cursor here is base64url({page}) — offset-backed
 * pagination behind an opaque cursor. That is a deliberate, honest bridge:
 * every data operation (page, search, sort) is still fully server-side; only
 * the cursor's INTERNALS are offset-shaped, and the moment identity-svc gains
 * keyset paging this translation swaps without the grid noticing.
 */
// Kept for offset-paged upstreams that still proxy verbatim (billing/coupons
// could adopt it); the learners/tenants lists now use keysetEnvelope locally.
export function identityPageToEnvelope(
  json: Record<string, unknown>,
  key: "learners" | "tenants",
  fallbackPage: number,
  fallbackSize: number,
): Record<string, unknown> {
  const rows = Array.isArray(json[key]) ? (json[key] as unknown[]) : [];
  const page = Number(json.page) >= 1 ? Number(json.page) : fallbackPage;
  const pageSize = Number(json.pageSize) >= 1 ? Number(json.pageSize) : fallbackSize;
  const total = Number.isFinite(Number(json.total)) ? Number(json.total) : null;
  const hasNext = total !== null ? page * pageSize < total : rows.length === pageSize;
  return {
    rows,
    // Pre-envelope readers still index the collection by name.
    [key]: rows,
    nextCursor: hasNext ? encodeCursor({ page: page + 1 }) : null,
    prevCursor: page > 1 ? encodeCursor({ page: page - 1 }) : null,
    total,
    offset: (page - 1) * pageSize + 1,
    hiddenColumns: [],
    missingSources: [],
    asOf: new Date().toISOString(),
  };
}


/**
 * TRUE keyset pagination over a local drizzle table (packet A3's real fix for
 * the learners/tenants lists — the identity proxy's cursor was offset-backed).
 * The cursor pins (sort value, id, direction, page-start offset): stable under
 * concurrent inserts, no OFFSET scans, exact tie-breaks on id. `offset` in the
 * envelope is carried incrementally so "51–100 of N" stays truthful while
 * browsing; like every offset display it can drift if rows land mid-browse.
 */
interface KeysetSpec {
  /** Whitelisted sort columns; the FIRST entry is the default sort. */
  sortable: Record<string, any>;
  idColumn: any;
  searchColumn: any;
  /** Nullable sort columns: sort on coalesce(col, fallback) so the keyset
   *  boundary stays a total order (a null boundary would compare ids only). */
  coalesce?: Record<string, string>;
}

interface KeysetCursor extends Record<string, unknown> {
  /** Last sort value on the boundary row (ISO string for dates). */
  v: string | null;
  id: string;
  /** 'n' = forward from the boundary, 'p' = backward. */
  d: "n" | "p";
  /** Offset (1-based) of the FIRST row of the target page. */
  o: number;
  /** Sort key + dir the cursor was minted under — a changed sort voids it. */
  s: string;
}

export async function keysetEnvelope(
  db: any,
  table: any,
  baseWhere: unknown,
  spec: KeysetSpec,
  q: Record<string, string | undefined>,
): Promise<Record<string, unknown>> {
  const size = Math.max(1, Math.min(200, Number(q.size ?? q.pageSize ?? 50) || 50));
  const sortRaw = q.sort ?? "";
  const [sortColRaw, sortDirRaw] = sortRaw.includes(":") ? sortRaw.split(":") : [sortRaw, q.order];
  const sortKey = spec.sortable[sortColRaw ?? ""] ? (sortColRaw as string) : Object.keys(spec.sortable)[0];
  const dir: "asc" | "desc" = sortDirRaw === "desc" ? "desc" : "asc";
  const sortCol = spec.sortable[sortKey];
  const sortSig = `${sortKey}:${dir}`;
  // Timestamp cursors carry a millisecond ISO string while Postgres stores
  // microseconds, so the sort and the boundary both compare at ms precision
  // (id breaks the tie) and the boundary value is cast back to the column type.
  const isTimestamp = sortCol?.columnType === "PgTimestamp";
  const fallback = spec.coalesce?.[sortKey];
  const sortExpr = isTimestamp
    ? sql`date_trunc('milliseconds', ${sortCol})`
    : fallback !== undefined
      ? sql`coalesce(${sortCol}, ${fallback})`
      : sortCol;
  const boundaryValue = (v: string) =>
    isTimestamp ? (sortCol.withTimezone ? sql`${v}::timestamptz` : sql`${v}::timestamp`) : v;

  const search = (q.q ?? q.search ?? "").trim();
  const searchWhere = search ? ilike(spec.searchColumn, `%${search}%`) : undefined;
  const scoped = [baseWhere, searchWhere].filter(Boolean);

  const cur = decodeCursor<KeysetCursor>(q.cursor);
  const cursor = cur && cur.s === sortSig ? cur : null;

  // Boundary comparison: rows strictly beyond (v, id) in the effective
  // direction. 'p' cursors scan backwards then flip, so page order is stable.
  const forward = cursor?.d !== "p";
  const effDir: "asc" | "desc" = forward === (dir === "asc") ? "asc" : "desc";
  const cmp = effDir === "asc" ? gt : lt;
  let boundary: unknown;
  if (cursor) {
    const v = cursor.v;
    boundary = v === null
      ? cmp(spec.idColumn, cursor.id)
      : or(
          cmp(sortExpr, boundaryValue(v)),
          and(eq(sortExpr, boundaryValue(v)), cmp(spec.idColumn, cursor.id)),
        );
  }
  const where = [...scoped, boundary].filter(Boolean);

  const orderBy = effDir === "asc" ? [asc(sortExpr), asc(spec.idColumn)] : [desc(sortExpr), desc(spec.idColumn)];
  let rows = (await db
    .select()
    .from(table)
    .where(where.length > 1 ? and(...(where as any[])) : (where[0] as any))
    .orderBy(...orderBy)
    .limit(size + 1)) as any[];
  const hasMore = rows.length > size;
  rows = rows.slice(0, size);
  if (!forward) rows.reverse();

  const [totalRow] = await db
    .select({ n: count() })
    .from(table)
    .where(scoped.length > 1 ? and(...(scoped as any[])) : (scoped[0] as any));
  const total = Number(totalRow?.n ?? 0);

  const offset = cursor ? Math.max(1, cursor.o) : 1;
  const sortValOf = (row: any) => {
    const v = row[sortKey === "id" ? "id" : sortKeyField(spec, sortKey)];
    if (v == null) return fallback !== undefined ? fallback : null;
    return v instanceof Date ? v.toISOString() : String(v);
  };
  const first = rows[0];
  const last = rows[rows.length - 1];
  const hasNext = forward ? hasMore : true; // arriving backwards ⇒ a next page existed
  const hasPrev = forward ? cursor !== null : hasMore || offset > 1;

  return {
    rows,
    nextCursor: rows.length && hasNext
      ? encodeCursor({ v: sortValOf(last), id: last.id, d: "n", o: offset + rows.length, s: sortSig } satisfies KeysetCursor)
      : null,
    prevCursor: rows.length && hasPrev && offset > 1
      ? encodeCursor({ v: sortValOf(first), id: first.id, d: "p", o: Math.max(1, offset - size), s: sortSig } satisfies KeysetCursor)
      : null,
    total,
    offset,
    hiddenColumns: [],
    missingSources: [],
    asOf: new Date().toISOString(),
  };
}

/** The row field a sort key reads (sortable maps key → column; rows carry the drizzle field name). */
function sortKeyField(spec: KeysetSpec, key: string): string {
  return SORT_FIELD_BY_KEY[key] ?? key;
}
const SORT_FIELD_BY_KEY: Record<string, string> = {
  name: "name",
  grade: "gradeLevel",
  level: "functioningLevel",
  enrollment: "createdAt",
  created: "createdAt",
  seats: "seatLimit",
  status: "status",
  type: "type",
};

function normalizeBillingStatus(value: string | null | undefined): string {
  switch ((value ?? "").toLowerCase()) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "past_due":
    case "past due":
    case "unpaid":
    case "incomplete":
    case "incomplete_expired":
      return "past_due";
    case "cancelled":
    case "canceled":
      return "canceled";
    default:
      return value?.toLowerCase() ?? "unknown";
  }
}

type AiBudgetSnapshot = {
  budgetAvailable: boolean;
  tenantId: string;
  day: string | null;
  spendCents: number | null;
  spendUsd: number | null;
  warnCents: number | null;
  warnUsd: number | null;
  capCents: number | null;
  capUsd: number | null;
  completionCount: number | null;
  blockedCount: number | null;
  warned: boolean;
  exceeded: boolean;
  error: string | null;
};

// ── Addendum C6: AI cost reads ───────────────────────────────────────────
const AI_COST_MAX_DAYS = 90;
const AI_COST_TOKEN_RE = /^[A-Za-z0-9_.:@\/-]{1,100}$/;
/** Model family = the lowercased model id without a trailing release date
 *  (`-20241022`, `-2024-07-18`, `@20240229`) or `-latest`. The same rule
 *  backs the `modelFamily` filter, the event field and the aggregate. */
export const AI_MODEL_FAMILY_RULE =
  "lowercase(model) with a trailing release date (-YYYYMMDD, -YYYY-MM-DD, @YYYYMMDD) or -latest removed";
const AI_MODEL_FAMILY_SQL = sql<string>`regexp_replace(lower(${aiUsageLog.model}), '([-@]([0-9]{8}|[0-9]{4}-[0-9]{2}-[0-9]{2})|-latest)$', '')`;

function isoOf(v: unknown): string {
  return v instanceof Date ? v.toISOString() : String(v);
}

type AiCostUsage = {
  requestCount: number;
  estimatedCostUsd: number;
  inputTokens: number;
  outputTokens: number;
  avgLatencyMs: number;
};

type AiCostRow = {
  tenantId: string | null;
  requestCount: number | string | null;
  estimatedCostUsd: number | string | null;
  inputTokens: number | string | null;
  outputTokens: number | string | null;
  avgLatencyMs: number | string | null;
};

type AiCostTenantRow = {
  id: string;
  name: string | null;
  type: string | null;
};

async function fetchAiBudgetSnapshot(tenantId: string): Promise<AiBudgetSnapshot> {
  if (!INTERNAL_SERVICE_TOKEN) {
    return {
      budgetAvailable: false,
      tenantId,
      day: null,
      spendCents: null,
      spendUsd: null,
      warnCents: null,
      warnUsd: null,
      capCents: null,
      capUsd: null,
      completionCount: null,
      blockedCount: null,
      warned: false,
      exceeded: false,
      error: "INTERNAL_SERVICE_TOKEN not configured",
    };
  }

  const url = new URL(`/api/ai/admin/budget/${encodeURIComponent(tenantId)}`, AI_URL);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        "x-internal-service-token": INTERNAL_SERVICE_TOKEN,
      },
      signal: AbortSignal.timeout(5000),
    });
  } catch (error: any) {
    return {
      budgetAvailable: false,
      tenantId,
      day: null,
      spendCents: null,
      spendUsd: null,
      warnCents: null,
      warnUsd: null,
      capCents: null,
      capUsd: null,
      completionCount: null,
      blockedCount: null,
      warned: false,
      exceeded: false,
      error: error?.message ?? "ai-svc unavailable",
    };
  }

  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errorMessage =
      typeof payload?.detail === "string"
        ? payload.detail
        : typeof payload?.error === "string"
          ? payload.error
          : `ai-svc budget request failed (${response.status})`;
    return {
      budgetAvailable: false,
      tenantId,
      day: null,
      spendCents: null,
      spendUsd: null,
      warnCents: null,
      warnUsd: null,
      capCents: null,
      capUsd: null,
      completionCount: null,
      blockedCount: null,
      warned: false,
      exceeded: false,
      error: errorMessage,
    };
  }

  return {
    budgetAvailable: true,
    tenantId: String(payload?.tenant_id ?? tenantId),
    day: payload?.day ? String(payload.day) : null,
    spendCents: Number(payload?.spend_cents ?? 0),
    spendUsd: Number(payload?.spend_usd ?? 0),
    warnCents: Number(payload?.warn_cents ?? 0),
    warnUsd: Number(payload?.warn_usd ?? 0),
    capCents: Number(payload?.cap_cents ?? 0),
    capUsd: Number(payload?.cap_usd ?? 0),
    completionCount: Number(payload?.completion_count ?? 0),
    blockedCount: Number(payload?.blocked_count ?? 0),
    warned: Boolean(payload?.warned),
    exceeded: Boolean(payload?.exceeded),
    error: null,
  };
}

type SystemHealthIssue = { source: string; error: string };

/**
 * Drizzle wraps query failures in DrizzleQueryError whose own message is the
 * full SQL text; the actionable part ("relation \"ai_usage_log\" does not
 * exist", "connect ECONNREFUSED ...") lives on `cause`.
 */
function describeDbError(error: unknown): string {
  if (error instanceof Error) {
    const cause = (error as Error & { cause?: unknown }).cause;
    if (cause instanceof Error && cause.message) return cause.message;
    return (error.message.split("\n")[0] || error.message).slice(0, 300);
  }
  return String(error).slice(0, 300);
}

export function registerPlatformRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/admin-svc/stats",
    {
      schema: getAdminSvcStatsSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.PlatformRead)],
    },
    async (req, reply) => proxyToIdentity(req, reply, "/api/admin/stats"),
  );

  app.get(
    "/api/admin-svc/platform/system-health",
    {
      schema: getAdminSvcPlatformSystemHealthSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.PlatformRead)],
    },
    async (req, reply) => {
      // e2e fault injection (ADMIN_TEST_MODE only): lets the dashboard spec
      // prove per-widget degradation without stubbing the UI.
      if (testFaultEnabled("system-health")) {
        return reply.status(503).send({ error: "injected_fault" });
      }
      // The dashboard aggregates five core domains plus prior AI usage. One broken read
      // (missing table after a partial migration, a dropped grant, …) must
      // degrade that signal — not 500 the whole landing page. Failures are
      // logged here and named per-source in the response so the console can
      // say exactly what is broken.
      const issues: SystemHealthIssue[] = [];
      const latencies = new Map<string, number>();
      const read = async <T>(source: string, fallback: T, run: () => Promise<T>): Promise<T> => {
        const startedAt = Date.now();
        try {
          const result = await run();
          latencies.set(source, Date.now() - startedAt);
          return result;
        } catch (error) {
          latencies.set(source, Date.now() - startedAt);
          const detail = describeDbError(error);
          logger.error("system-health read failed", {
            source,
            err: detail,
            request_id: (req as any).requestId,
          });
          issues.push({ source, error: detail });
          return fallback;
        }
      };

      const since = new Date(Date.now() - DAY_MS);
      const aiPreviousWindowEnd = since;
      const aiPreviousWindowStart = new Date(since.getTime() - DAY_MS);
      let aiPrevious24hState: "ok" | "unavailable" = "ok";
      const [
        tenantTypeRows,
        userTotal,
        learnerTotal,
        lessonStats,
        aiSummary,
        aiPreviousSummary,
      ] = await Promise.all([
        read<Array<{ type: string | null; count: number | string | null }>>("tenants", [], () =>
          db.select({ type: tenants.type, count: count() }).from(tenants).groupBy(tenants.type),
        ),
        read<number | null>("users", null, async () => {
          const [row] = await db.select({ count: count() }).from(users);
          return Number(row?.count ?? 0);
        }),
        read<number | null>("learners", null, async () => {
          const [row] = await db.select({ count: count() }).from(learners);
          return Number(row?.count ?? 0);
        }),
        read<{ total: number; completed: number } | null>("lesson_runs", null, async () => {
          const [total] = await db.select({ count: count() }).from(lessonRuns);
          const [completed] = await db
            .select({ count: count() })
            .from(lessonRuns)
            .where(eq(lessonRuns.status, "completed"));
          return { total: Number(total?.count ?? 0), completed: Number(completed?.count ?? 0) };
        }),
        read<Record<string, unknown> | null>("ai_usage", null, async () => {
          const [row] = await db
            .select({
              requestCount: count(),
              modelsActive: sql<number>`count(distinct ${aiUsageLog.model})`,
              avgLatencyMs: sql<number>`coalesce(round(avg(${aiUsageLog.latencyMs})), 0)`,
              estimatedCostUsd: sql<string>`coalesce(sum(${aiUsageLog.estimatedCostUsd}), 0)`,
          })
          .from(aiUsageLog)
          .where(gte(aiUsageLog.createdAt, since));
          return row ?? {};
        }),
        // Earlier 24h AI window runs inside the same parallel batch (Note a);
        // isolated catch so a failure degrades only aiPrevious24h without affecting coreSources 503.
        (async (): Promise<Record<string, unknown> | null> => {
          try {
            const [row] = await db
              .select({
                requestCount: count(),
                avgLatencyMs: sql<number>`coalesce(round(avg(${aiUsageLog.latencyMs})), 0)`,
                estimatedCostUsd: sql<string>`coalesce(sum(${aiUsageLog.estimatedCostUsd}), 0)`,
              })
              .from(aiUsageLog)
              .where(
                and(
                  gte(aiUsageLog.createdAt, aiPreviousWindowStart),
                  lt(aiUsageLog.createdAt, aiPreviousWindowEnd),
                ),
              );
            return row ?? {};
          } catch (error) {
            aiPrevious24hState = "unavailable";
            logger.warn("system-health previous AI read unavailable", {
              errorName: error instanceof Error ? error.name : "UnknownError",
              errorCode: (error as any)?.code ?? (error as any)?.cause?.code ?? null,
            });
            return null;
          }
        })(),
      ]);

      const failed = new Set(issues.map((i) => i.source));
      const coreSources = ["tenants", "users", "learners", "lesson_runs", "ai_usage"];
      if (coreSources.every((source) => failed.has(source))) {
        // Nothing readable — almost certainly the DB itself (bad
        // DATABASE_URL, connection refused). Stay a hard failure, but a
        // diagnosable one.
        return reply.status(503).send({
          error: "system_health_unavailable",
          detail: issues[0]?.error,
          issues,
        });
      }

      // A source is unavailable when its read failed (it appears in `issues`).
      // Unavailable numeric metrics are emitted as `null` — NEVER a fabricated
      // 0 — so the UI can render an explicit "unavailable" state instead of a
      // number that reads as a real measurement of zero.
      const avail = (source: string): "ok" | "unavailable" =>
        failed.has(source) ? "unavailable" : "ok";

      // tenantCounts is only meaningful when the tenants read succeeded; when
      // it failed we return null rather than an all-zero object.
      let tenantCounts: {
        district: number;
        school: number;
        family: number;
        nonprofit: number;
        foundation: number;
        sponsor: number;
        unknown: number;
      } | null = null;
      let tenantsTotal: number | null = null;
      if (!failed.has("tenants")) {
        tenantCounts = {
          district: 0,
          school: 0,
          family: 0,
          nonprofit: 0,
          foundation: 0,
          sponsor: 0,
          unknown: 0,
        };
        for (const row of tenantTypeRows) {
          const nextCount = Number(row.count ?? 0);
          if (row.type === "B2B_DISTRICT") tenantCounts.district += nextCount;
          else if (row.type === "B2B_SCHOOL") tenantCounts.school += nextCount;
          else if (row.type === "B2C_FAMILY") tenantCounts.family += nextCount;
          else if (row.type === "B2B_NONPROFIT") tenantCounts.nonprofit += nextCount;
          else if (row.type === "B2B_FOUNDATION") tenantCounts.foundation += nextCount;
          else tenantCounts.unknown += nextCount;
        }
        tenantCounts.sponsor = tenantCounts.nonprofit + tenantCounts.foundation;
        tenantsTotal =
          tenantCounts.district +
          tenantCounts.school +
          tenantCounts.family +
          tenantCounts.nonprofit +
          tenantCounts.foundation +
          tenantCounts.unknown;
      }

      // Per-source service-health rows so the dashboard's per-service widget
      // renders real availability (previously the backend emitted no
      // `services[]`, so the widget was permanently empty in production).
      const sources = {
        tenants: avail("tenants"),
        users: avail("users"),
        learners: avail("learners"),
        lesson_runs: avail("lesson_runs"),
        ai_usage: avail("ai_usage"),
      } as const;
      const issueBySource = new Map(issues.map((i) => [i.source, i.error]));
      const services = Object.entries(sources).map(([name, status]) => ({
        name,
        status: status === "ok" ? "Operational" : "Unavailable",
        tone: status === "ok" ? "ok" : "down",
        latencyMs: latencies.get(name) ?? null,
        detail: status === "ok" ? null : (issueBySource.get(name) ?? "read failed"),
      }));

      return {
        tenantCounts,
        tenantsTotal,
        usersTotal: userTotal, // number | null (null = source unavailable)
        learnersTotal: learnerTotal,
        lessonRunsTotal: lessonStats ? lessonStats.total : null,
        lessonRunsCompleted: lessonStats ? lessonStats.completed : null,
        aiRequests24h: aiSummary ? Number(aiSummary.requestCount ?? 0) : null,
        aiModelsActive24h: aiSummary ? Number(aiSummary.modelsActive ?? 0) : null,
        aiAvgLatencyMs24h: aiSummary ? Number(aiSummary.avgLatencyMs ?? 0) : null,
        aiEstimatedCostUsd24h: aiSummary ? Number(aiSummary.estimatedCostUsd ?? 0) : null,
        aiPrevious24h: {
          requestCount: aiPreviousSummary ? Number(aiPreviousSummary.requestCount ?? 0) : null,
          avgLatencyMs: aiPreviousSummary ? Number(aiPreviousSummary.avgLatencyMs ?? 0) : null,
          estimatedCostUsd: aiPreviousSummary
            ? Number(aiPreviousSummary.estimatedCostUsd ?? 0)
            : null,
          windowStart: aiPreviousWindowStart.toISOString(),
          windowEnd: aiPreviousWindowEnd.toISOString(),
        },
        aiPrevious24hState,
        sources,
        services,
        degraded: issues.length > 0,
        issues,
      };
    },
  );

  app.get(
    "/api/admin-svc/platform/usage-trends",
    {
      schema: getAdminSvcPlatformUsageTrendsSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.PlatformRead)],
    },
    async (req) => {
      const { days: daysStr } = req.query as { days?: string };
      const days = clampTrendDays(daysStr ?? USAGE_TRENDS_DEFAULT_DAYS);
      const now = new Date();
      const since = trendWindowStart(days, now);
      // Equal elapsed duration to [since, now) so early-in-UTC-day comparisons never bias low (Note b).
      const currentWindowMs = Math.max(1, now.getTime() - since.getTime());
      const previousSince = new Date(since.getTime() - currentWindowMs);

      const userDay = sql<string>`to_char(date_trunc('day', ${users.createdAt}), 'YYYY-MM-DD')`;
      const learnerDay = sql<string>`to_char(date_trunc('day', ${learners.createdAt}), 'YYYY-MM-DD')`;
      const readGrouped = (start: Date) =>
        Promise.all([
          db
            .select({ day: userDay, count: count() })
            .from(users)
            .where(and(gte(users.createdAt, start), lt(users.createdAt, now)))
            .groupBy(userDay),
          db
            .select({ day: learnerDay, count: count() })
            .from(learners)
            .where(and(gte(learners.createdAt, start), lt(learners.createdAt, now)))
            .groupBy(learnerDay),
        ]);
      let userRows: any[];
      let learnerRows: any[];
      let previousTotals: {
        newUsers: number;
        newLearners: number;
        windowStart: string;
        windowEnd: string;
      } | null = null;
      let previousTotalsState: "ok" | "unavailable" = "ok";
      try {
        const [allUserRows, allLearnerRows] = (await readGrouped(previousSince)) as [
          Array<{ day: string; count: number | string }>,
          Array<{ day: string; count: number | string }>,
        ];
        const currentStartKey = utcDayKey(since);
        const previousStartKey = utcDayKey(previousSince);
        userRows = allUserRows.filter((row) => row.day >= currentStartKey);
        learnerRows = allLearnerRows.filter((row) => row.day >= currentStartKey);
        const previousUserRows = allUserRows.filter(
          (row) => row.day >= previousStartKey && row.day < currentStartKey,
        );
        const previousLearnerRows = allLearnerRows.filter(
          (row) => row.day >= previousStartKey && row.day < currentStartKey,
        );
        previousTotals = {
          newUsers: previousUserRows.reduce((sum, row) => sum + Number(row.count), 0),
          newLearners: previousLearnerRows.reduce((sum, row) => sum + Number(row.count), 0),
          windowStart: previousSince.toISOString(),
          windowEnd: since.toISOString(),
        };
      } catch (error) {
        logger.warn("usage-trends previous window read unavailable", {
          errorName: error instanceof Error ? error.name : "UnknownError",
          errorCode: (error as any)?.code ?? (error as any)?.cause?.code ?? null,
        });
        previousTotalsState = "unavailable";
        [userRows, learnerRows] = await readGrouped(since);
      }

      // Counts are read from the owning tables, so a day with no created rows
      // is a measured zero, not missing data. The exact applied window,
      // bucket and timezone travel with the series (PD-03).
      return {
        days,
        generatedAt: now.toISOString(),
        sourceAsOf: now.toISOString(),
        ...usageTrendWindow(days, now),
        points: buildUsageTrendSeries({ days, now, users: userRows, learners: learnerRows }),
        previousTotals,
        previousTotalsState,
      };
    },
  );

  app.get(
    "/api/admin-svc/platform/ai-activity",
    {
      schema: getAdminSvcPlatformAiActivitySchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.AiRead)],
    },
    async (req) => {
      const { limit: limitStr } = req.query as { limit?: string };
      const limit = Math.max(1, Math.min(200, Number(limitStr ?? "8") || 8));
      const entries = await db
        .select({
          id: aiUsageLog.id,
          provider: aiUsageLog.provider,
          model: aiUsageLog.model,
          inputTokens: aiUsageLog.inputTokens,
          outputTokens: aiUsageLog.outputTokens,
          latencyMs: aiUsageLog.latencyMs,
          estimatedCostUsd: aiUsageLog.estimatedCostUsd,
          learnerId: aiUsageLog.learnerId,
          tenantId: learners.tenantId,
          tenantName: tenants.name,
          createdAt: aiUsageLog.createdAt,
        })
        .from(aiUsageLog)
        .leftJoin(learners, eq(aiUsageLog.learnerId, learners.id))
        .leftJoin(tenants, eq(learners.tenantId, tenants.id))
        .orderBy(desc(aiUsageLog.createdAt))
        .limit(limit);
      return { entries, limit };
    },
  );

  app.get(
    "/api/admin-svc/platform/ai-costs",
    {
      schema: getAdminSvcPlatformAiCostsSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.AiRead)],
    },
    async (req, reply) => {
      // Addendum C6 (additive): the event list takes a keyset `cursor`,
      // free-text `q` and type filters (`provider`, `modelFamily`,
      // `tutorKey`, `tenantId`) and returns `eventsNextCursor`;
      // `spendByModelFamily` aggregates the WHOLE window in SQL (never the
      // event sample); `days` (1–90, default 1) sets that window. The
      // tenant summaries keep their 24h contract. Store failure → 503.
      const q = req.query as Record<string, string | undefined>;
      const { limit: limitStr } = q;
      const limit = Math.max(1, Math.min(100, Number(limitStr ?? "50") || 50));
      const since = new Date(Date.now() - DAY_MS);
      const previousCostWindowEnd = since;
      const previousCostWindowStart = new Date(since.getTime() - DAY_MS);

      let windowDays = 1;
      if (q.days !== undefined && q.days !== "") {
        const n = Number(q.days);
        if (!Number.isInteger(n) || n < 1 || n > AI_COST_MAX_DAYS) {
          return sendInvalid(reply, "invalid_days", { min: 1, max: AI_COST_MAX_DAYS });
        }
        windowDays = n;
      }
      const search = parseSearch(q.q);
      if (!search.ok) return sendInvalid(reply, "invalid_q");
      for (const f of ["provider", "modelFamily", "tutorKey"] as const) {
        const v = q[f];
        if (v !== undefined && v !== "" && !AI_COST_TOKEN_RE.test(v)) return sendInvalid(reply, `invalid_${f}`);
      }
      if (q.tenantId && !CONSOLE_UUID_RE.test(q.tenantId)) return sendInvalid(reply, "invalid_tenant_id");
      const cursor = decodeKeyset(q.cursor, (v) =>
        typeof v.t === "string" && !Number.isNaN(Date.parse(v.t)) && typeof v.id === "string" && CONSOLE_UUID_RE.test(v.id)
          ? { t: v.t, id: v.id }
          : null,
      );
      if (cursor === null) return sendInvalid(reply, "invalid_cursor");

      const now = new Date();
      const windowStart = new Date(now.getTime() - windowDays * DAY_MS);
      const filterConds: any[] = [];
      if (q.provider) filterConds.push(eq(aiUsageLog.provider, q.provider));
      if (q.tutorKey) filterConds.push(eq(aiUsageLog.tutorKey, q.tutorKey));
      if (q.modelFamily) filterConds.push(sql`${AI_MODEL_FAMILY_SQL} = ${q.modelFamily.toLowerCase()}`);
      if (q.tenantId) filterConds.push(eq(learners.tenantId, q.tenantId));
      if (search.value) {
        const pat = likePattern(search.value);
        filterConds.push(
          or(
            ilike(aiUsageLog.provider, pat),
            ilike(aiUsageLog.model, pat),
            sql`coalesce(${aiUsageLog.tutorKey}, '') ILIKE ${pat}`,
            sql`coalesce(${tenants.name}, '') ILIKE ${pat}`,
          ),
        );
      }

      try {
      let previousCostState: "ok" | "unavailable" = "ok";
      // Run tenant list, current 24h AI costs, and earlier 24h AI costs in parallel (Note a).
      const [tenantRows, aiCostRows, previousCostByTenant] = await Promise.all([
        db
          .select({
            id: tenants.id,
            name: tenants.name,
            type: tenants.type,
          })
          .from(tenants)
          .orderBy(asc(tenants.name)),
        db
          .select({
            tenantId: learners.tenantId,
            requestCount: count(),
            estimatedCostUsd: sql<string>`coalesce(sum(${aiUsageLog.estimatedCostUsd}), 0)`,
            inputTokens: sql<string>`coalesce(sum(${aiUsageLog.inputTokens}), 0)`,
            outputTokens: sql<string>`coalesce(sum(${aiUsageLog.outputTokens}), 0)`,
            avgLatencyMs: sql<number>`coalesce(round(avg(${aiUsageLog.latencyMs})), 0)`,
          })
          .from(aiUsageLog)
          .leftJoin(learners, eq(aiUsageLog.learnerId, learners.id))
          .where(gte(aiUsageLog.createdAt, since))
          .groupBy(learners.tenantId),
        (async (): Promise<Map<string, number> | null> => {
          try {
            const previousCostRows = await db
              .select({
                tenantId: learners.tenantId,
                estimatedCostUsd: sql<string>`coalesce(sum(${aiUsageLog.estimatedCostUsd}), 0)`,
              })
              .from(aiUsageLog)
              .leftJoin(learners, eq(aiUsageLog.learnerId, learners.id))
              .where(
                and(
                  gte(aiUsageLog.createdAt, previousCostWindowStart),
                  lt(aiUsageLog.createdAt, previousCostWindowEnd),
                ),
              )
              .groupBy(learners.tenantId);
            return new Map(
              (previousCostRows as Array<{ tenantId: string | null; estimatedCostUsd: string | number | null }>)
                .map((row) => [
                  String(row.tenantId ?? "__unknown__"),
                  Number(row.estimatedCostUsd ?? 0),
                ]),
            );
          } catch (error) {
            previousCostState = "unavailable";
            adminRouteLog.logger.error(
              {
                errorName: error instanceof Error ? error.name : "UnknownError",
                errorCode: (error as any)?.code ?? (error as any)?.cause?.code ?? null,
              },
              "ai-costs previous-window read failed",
            );
            return null;
          }
        })(),
      ]);

      // Event list: keyset (created_at at ms precision, id) newest first.
      const createdMs = sql`date_trunc('milliseconds', ${aiUsageLog.createdAt})`;
      const eventConds = [...filterConds];
      if (cursor) {
        eventConds.push(sql`(${createdMs}, ${aiUsageLog.id}) < (${cursor.t}::timestamp, ${cursor.id}::uuid)`);
      }
      const fetchedEvents = await db
        .select({
          id: aiUsageLog.id,
          provider: aiUsageLog.provider,
          model: aiUsageLog.model,
          modelFamily: AI_MODEL_FAMILY_SQL,
          tutorKey: aiUsageLog.tutorKey,
          inputTokens: aiUsageLog.inputTokens,
          outputTokens: aiUsageLog.outputTokens,
          latencyMs: aiUsageLog.latencyMs,
          estimatedCostUsd: aiUsageLog.estimatedCostUsd,
          learnerId: aiUsageLog.learnerId,
          tenantId: learners.tenantId,
          tenantName: tenants.name,
          createdAt: aiUsageLog.createdAt,
        })
        .from(aiUsageLog)
        .leftJoin(learners, eq(aiUsageLog.learnerId, learners.id))
        .leftJoin(tenants, eq(learners.tenantId, tenants.id))
        .where(eventConds.length ? and(...eventConds) : undefined)
        .orderBy(sql`${createdMs} DESC`, sql`${aiUsageLog.id} DESC`)
        .limit(limit + 1);
      const recentEvents = fetchedEvents.slice(0, limit);
      const lastEvent = recentEvents[recentEvents.length - 1];
      const eventsNextCursor =
        fetchedEvents.length > limit && lastEvent
          ? encodeKeyset({ t: new Date(lastEvent.createdAt).toISOString(), id: lastEvent.id })
          : null;

      // Spend by model family over the FULL window, aggregated in SQL —
      // every event in [windowStart, now), the same filters as the list.
      const familyRows = await db
        .select({
          family: AI_MODEL_FAMILY_SQL,
          provider: aiUsageLog.provider,
          requestCount: count(),
          estimatedCostUsd: sql<string>`coalesce(sum(${aiUsageLog.estimatedCostUsd}), 0)`,
          unpricedRequests: sql<number>`count(*) filter (where ${aiUsageLog.estimatedCostUsd} is null)`,
          inputTokens: sql<string>`coalesce(sum(${aiUsageLog.inputTokens}), 0)`,
          outputTokens: sql<string>`coalesce(sum(${aiUsageLog.outputTokens}), 0)`,
          models: sql<string[]>`array_agg(distinct ${aiUsageLog.model} order by ${aiUsageLog.model})`,
          lastEventAt: sql<Date | string | null>`max(${aiUsageLog.createdAt})`,
        })
        .from(aiUsageLog)
        .leftJoin(learners, eq(aiUsageLog.learnerId, learners.id))
        .leftJoin(tenants, eq(learners.tenantId, tenants.id))
        .where(and(gte(aiUsageLog.createdAt, windowStart), lt(aiUsageLog.createdAt, now), ...filterConds))
        .groupBy(AI_MODEL_FAMILY_SQL, aiUsageLog.provider)
        .orderBy(sql`coalesce(sum(${aiUsageLog.estimatedCostUsd}), 0) DESC`, AI_MODEL_FAMILY_SQL, aiUsageLog.provider);
      const families = (familyRows as any[]).map((r) => ({
        family: String(r.family),
        provider: String(r.provider),
        requestCount: Number(r.requestCount ?? 0),
        estimatedCostUsd: Number(r.estimatedCostUsd ?? 0),
        unpricedRequests: Number(r.unpricedRequests ?? 0),
        inputTokens: Number(r.inputTokens ?? 0),
        outputTokens: Number(r.outputTokens ?? 0),
        models: Array.isArray(r.models) ? r.models.map(String) : [],
      }));
      const lastAt = (familyRows as any[])
        .map((r) => (r.lastEventAt ? Date.parse(isoOf(r.lastEventAt)) : NaN))
        .filter((t) => !Number.isNaN(t));
      const spendByModelFamily = {
        windowStart: windowStart.toISOString(),
        windowEnd: now.toISOString(),
        days: windowDays,
        basis: "all ai_usage_log events in [windowStart, windowEnd) matching the filters, aggregated in SQL",
        familyRule: AI_MODEL_FAMILY_RULE,
        totalEstimatedCostUsd: families.reduce((sum, f) => sum + f.estimatedCostUsd, 0),
        requestCount: families.reduce((sum, f) => sum + f.requestCount, 0),
        families,
        sourceAsOf: lastAt.length ? new Date(Math.max(...lastAt)).toISOString() : null,
      };

      const costByTenant = new Map<string, AiCostUsage>(
        (aiCostRows as AiCostRow[]).map((row): [string, AiCostUsage] => [
          String(row.tenantId ?? "__unknown__"),
          {
            requestCount: Number(row.requestCount ?? 0),
            estimatedCostUsd: Number(row.estimatedCostUsd ?? 0),
            inputTokens: Number(row.inputTokens ?? 0),
            outputTokens: Number(row.outputTokens ?? 0),
            avgLatencyMs: Number(row.avgLatencyMs ?? 0),
          },
        ]),
      );

      const tenantBudgets = await Promise.all(
        (tenantRows as AiCostTenantRow[]).map(async (tenant) => ({
          tenant,
          budget: await fetchAiBudgetSnapshot(String(tenant.id)),
        })),
      );

      const tenantSummaries = tenantBudgets.map(({ tenant, budget }) => {
        const usage = costByTenant.get(String(tenant.id)) ?? {
          requestCount: 0,
          estimatedCostUsd: 0,
          inputTokens: 0,
          outputTokens: 0,
          avgLatencyMs: 0,
        };
        return {
          tenantId: tenant.id,
          tenantName: tenant.name,
          tenantType: tenant.type,
          requestCount24h: usage.requestCount,
          estimatedCostUsd24h: usage.estimatedCostUsd,
          inputTokens24h: usage.inputTokens,
          outputTokens24h: usage.outputTokens,
          avgLatencyMs24h: usage.avgLatencyMs,
          ...(previousCostByTenant
            ? { previousCostUsd: previousCostByTenant.get(String(tenant.id)) ?? 0 }
            : {}),
          budget,
        };
      });

      const totalEstimatedCostUsd24h = tenantSummaries.reduce(
        (sum, tenant) => sum + tenant.estimatedCostUsd24h,
        0,
      );
      const requestCount24h = tenantSummaries.reduce(
        (sum, tenant) => sum + tenant.requestCount24h,
        0,
      );
      const activeTenants24h = tenantSummaries.filter(
        (tenant) => tenant.requestCount24h > 0,
      ).length;
      const warningTenants = tenantSummaries.filter((tenant) => tenant.budget.warned).length;
      const overCapTenants = tenantSummaries.filter((tenant) => tenant.budget.exceeded).length;
      const budgetsAvailable = tenantSummaries.filter(
        (tenant) => tenant.budget.budgetAvailable,
      ).length;

      return {
        summary: {
          totalEstimatedCostUsd24h,
          requestCount24h,
          activeTenants24h,
          warningTenants,
          overCapTenants,
          trackedTenants: tenantSummaries.length,
          budgetsAvailable,
        },
        tenants: tenantSummaries,
        events: recentEvents,
        eventsNextCursor,
        limit,
        filters: {
          q: search.value,
          provider: q.provider || null,
          modelFamily: q.modelFamily ? q.modelFamily.toLowerCase() : null,
          tutorKey: q.tutorKey || null,
          tenantId: q.tenantId || null,
        },
        spendByModelFamily,
        previousCostState,
        previousCostWindow: {
          windowStart: previousCostWindowStart.toISOString(),
          windowEnd: previousCostWindowEnd.toISOString(),
        },
        modelRegistry: {
          state: "not_owned_here",
          reason:
            "Model registry and version mutations are owned by model-serving-svc (model_program.* capabilities) " +
            "and responsible-ai-svc (rai_models); admin-svc exposes no registry write.",
        },
        readAt: now.toISOString(),
        sourceAsOf: spendByModelFamily.sourceAsOf,
      };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "ai-costs read failed");
        return sendUnavailable(reply);
      }
    },
  );

  app.get(
    "/api/admin-svc/users",
    {
      schema: getAdminSvcUsersSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.UserRead)],
    },
    async (req, reply) => proxyToIdentity(req, reply, "/api/admin/users"),
  );
  app.get(
    "/api/admin-svc/users/:id",
    {
      schema: getAdminSvcUsersByIdSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.UserRead)],
    },
    async (req: any, reply) =>
      proxyToIdentity(req, reply, `/api/admin/users/${encodeURIComponent(req.params.id)}`),
  );

  app.get(
    "/api/admin-svc/learners",
    {
      schema: getAdminSvcLearnersSchema,
      preHandler: retiredStaffAlias,
    },
    async (req: any) => {
      // Local drizzle read with a TRUE keyset cursor — the identity proxy's
      // page-number cursor is gone. Row shape keeps the wire fields the
      // console adapter reads (grade/tenantName aliases included).
      const env = await keysetEnvelope(
        db,
        learners,
        undefined,
        { sortable: { name: learners.name, grade: learners.gradeLevel, level: learners.functioningLevel, enrollment: learners.createdAt }, idColumn: learners.id, searchColumn: learners.name },
        (req.query ?? {}) as Record<string, string | undefined>,
      );
      const tenantNames = new Map<string, string>();
      const ids = [...new Set((env.rows as any[]).map((r) => r.tenantId).filter(Boolean))];
      if (ids.length) {
        const trows = await db.select({ id: tenants.id, name: tenants.name }).from(tenants)
          .where(sql`${tenants.id} in ${ids}`);
        for (const t of trows as any[]) tenantNames.set(t.id, t.name);
      }
      env.rows = (env.rows as any[]).map((r) => ({
        id: r.id,
        name: r.name,
        grade: r.gradeLevel,
        functioningLevel: r.functioningLevel,
        level: r.functioningLevel,
        tenantId: r.tenantId,
        tenantName: tenantNames.get(r.tenantId) ?? null,
        createdAt: r.createdAt,
      }));
      return env;
    },
  );
  app.get(
    "/api/admin-svc/learners/:id",
    {
      schema: getAdminSvcLearnersByIdSchema,
      preHandler: retiredStaffAlias,
    },
    async (req: any, reply) =>
      proxyToIdentity(req, reply, `/api/admin/learners/${encodeURIComponent(req.params.id)}`),
  );

  // Aggregated, field-scoped learning profile (FERPA/COPPA Tier-1). Composes the
  // learner record (name, grade, functioning level, tenant) into the profile
  // envelope the platform-admin learner drawer renders. Brain Clone / tutor /
  // IEP analytics default to empty until engagement-svc + iep-svc are joined in
  // — the envelope is stable so the UI degrades gracefully. The platform-admin
  // BFF route writes the PII-read audit event around this call.
  app.get(
    "/api/admin-svc/learners/:id/profile",
    { preHandler: retiredStaffAlias },
    async (req: any, reply) => {
      const id = String(req.params.id);
      const [row] = await db
        .select({
          id: learners.id,
          name: learners.name,
          gradeLevel: learners.gradeLevel,
          functioningLevel: learners.functioningLevel,
          tenantId: learners.tenantId,
          districtName: learners.districtName,
        })
        .from(learners)
        .where(eq(learners.id, id))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "learner_not_found" });

      let tenantName = row.districtName ?? "";
      if (!tenantName && row.tenantId) {
        const [t] = await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, row.tenantId)).limit(1);
        tenantName = t?.name ?? "";
      }

      const LEVEL: Record<string, number> = {
        STANDARD: 1, SUPPORTED: 2, MODIFIED: 3, FOUNDATIONAL: 4, PRE_SYMBOLIC: 5, PRESYMBOLIC: 5,
      };
      const functioningLevel = LEVEL[String(row.functioningLevel ?? "STANDARD").toUpperCase()] ?? 1;

      const pct = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
      const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

      // Sections whose LIVE read FAILED (DB down / table missing / SQL error).
      // These are reported as typed `unavailable` (null values) — never as a
      // real zero/empty. An EMPTY result (learner genuinely has no rows yet) is
      // NOT an error: Drizzle returns [] without throwing, so a real 0/[] only
      // comes from the success path, never from this list.
      const unavailable: string[] = [];

      // Mastery — mean p_mastery across the learner's tracked skills (0..1 → %).
      let mastery: number | null = 0;
      try {
        const skills = await db
          .select({ p: learnerSkillMastery.pMastery })
          .from(learnerSkillMastery)
          .where(eq(learnerSkillMastery.learnerId, id))
          .limit(500);
        mastery = pct(avg(skills.map((s: any) => Number(s.p) || 0)) * 100);
      } catch (err) {
        // Query FAILED — do not fabricate 0% mastery.
        adminRouteLog.logger.error({ err, learnerId: id, section: "mastery" }, "learner profile section unavailable");
        mastery = null;
        unavailable.push("mastery");
      }

      // Tutor sessions — engagement (mean completion quality) + per-tutor progress.
      const TUTOR_STYLE: { emoji: string; color: string }[] = [
        { emoji: "🔢", color: "#7C3AED" }, { emoji: "📖", color: "#0EA5E9" },
        { emoji: "🔬", color: "#10B981" }, { emoji: "🎨", color: "#F59E0B" },
        { emoji: "🌍", color: "#EC4899" }, { emoji: "✨", color: "#6366F1" },
      ];
      let engagement: number | null = 0;
      let tutors: { name: string; subject: string; emoji: string; color: string; progress: number }[] | null = [];
      try {
        const sessions = await db
          .select({
            tutorName: tutorSessions.tutorName,
            tutorSku: tutorSessions.tutorSku,
            quality: tutorSessions.completionQuality,
          })
          .from(tutorSessions)
          .where(eq(tutorSessions.learnerId, id))
          .orderBy(desc(tutorSessions.startedAt))
          .limit(500);
        engagement = pct(avg(sessions.map((s: any) => Number(s.quality) || 0)) * 100);
        const byTutor = new Map<string, { subject: string; qs: number[] }>();
        for (const s of sessions as any[]) {
          const name = String(s.tutorName || "Tutor");
          const subject = String(s.tutorSku || "").split(/[-_]/)[0] || "general";
          const e = byTutor.get(name) ?? { subject, qs: [] };
          if (typeof s.quality === "number") e.qs.push(Number(s.quality));
          byTutor.set(name, e);
        }
        tutors = [...byTutor.entries()].slice(0, 6).map(([name, e], i) => ({
          name,
          subject: e.subject,
          emoji: TUTOR_STYLE[i % TUTOR_STYLE.length].emoji,
          color: TUTOR_STYLE[i % TUTOR_STYLE.length].color,
          progress: pct(avg(e.qs) * 100),
        }));
      } catch (err) {
        // Query FAILED — do not fabricate 0% engagement or an empty tutor list.
        adminRouteLog.logger.error({ err, learnerId: id, section: "tutors" }, "learner profile section unavailable");
        engagement = null;
        tutors = null;
        unavailable.push("engagement", "tutors");
      }

      // Streak — current consecutive-day streak.
      let streak: number | null = 0;
      try {
        const [s] = await db
          .select({ streak: learnerStreaks.currentStreak })
          .from(learnerStreaks)
          .where(eq(learnerStreaks.learnerId, id))
          .limit(1);
        streak = Number(s?.streak ?? 0);
      } catch (err) {
        adminRouteLog.logger.error({ err, learnerId: id, section: "streak" }, "learner profile section unavailable");
        streak = null;
        unavailable.push("streak");
      }

      // Brain Clone summary — stage / approval from the learner's brain profile.
      // A learner with NO brain profile yet gets the "being assembled" default
      // (that's a real state); a READ FAILURE gets null + unavailable instead.
      let summary: string | null = "Brain Clone profile is being assembled for this learner.";
      try {
        const [bp] = await db
          .select({ stage: learnerBrainProfiles.cloneStage, status: learnerBrainProfiles.approvalStatus, rev: learnerBrainProfiles.revision })
          .from(learnerBrainProfiles)
          .where(eq(learnerBrainProfiles.learnerId, id))
          .limit(1);
        if (bp) {
          summary = `Living model of how ${row.name} learns best — clone stage ${bp.stage ?? "developing"}` +
            `${bp.status ? `, ${String(bp.status).toLowerCase()}` : ""} (revision ${bp.rev ?? 1}).`;
        }
      } catch (err) {
        adminRouteLog.logger.error({ err, learnerId: id, section: "brainCloneSummary" }, "learner profile section unavailable");
        summary = null;
        unavailable.push("brainCloneSummary");
      }

      // IEP goals. Empty list = learner has no goals on file (real); a READ
      // FAILURE = null + unavailable (never a fabricated empty list).
      let goals: { area: string; description: string; progress: number; status: string }[] | null = [];
      try {
        const rows = await db
          .select({
            domain: iepGoals.domain,
            goalText: iepGoals.goalText,
            progress: iepGoals.currentProgress,
            status: iepGoals.status,
          })
          .from(iepGoals)
          .where(eq(iepGoals.learnerId, id))
          .limit(50);
        goals = (rows as any[]).map((g) => {
          const p = pct(Number(g.progress ?? 0));
          const st = String(g.status ?? "active").toLowerCase();
          const status = st.includes("complete") || p >= 80 ? "on track" : p >= 40 ? "needs support" : "behind";
          return { area: String(g.domain || "Goal"), description: String(g.goalText || ""), progress: p, status };
        });
      } catch (err) {
        adminRouteLog.logger.error({ err, learnerId: id, section: "iepGoals" }, "learner profile section unavailable");
        goals = null;
        unavailable.push("iepGoals");
      }

      return {
        id: row.id,
        displayName: row.name,
        grade: row.gradeLevel ?? "Ungraded",
        functioningLevel,
        tenantName,
        brainClone: { mastery, engagement, streak, summary },
        tutors,
        iepGoals: goals,
        // Sections whose live read failed. The UI renders these as "unavailable"
        // rather than as real zero/empty engagement, mastery, streak, tutors or
        // IEP goals. Empty when every section loaded (a genuine 0/[] is real).
        unavailable,
      };
    },
  );

  // ── Platform notifications: computed feed + durable per-operator read state ──
  //
  // The feed is derived from live signals — open security incidents + recent
  // high-risk audit events — so notification ids are synthetic composites
  // ("inc_<uuid>" / "aud_<uuid>"). Read/dismiss state persists per operator in
  // platform_operator_notification_reads: readAt set = read, readAt null =
  // explicitly unread, dismissedAt set = hidden. Absent row → the item's
  // tone-based default (incidents + risky audit events unread; info read).
  const NOTIFICATION_ID_RE = /^(?:inc|aud)_[0-9a-fA-F-]{8,64}$/;
  const NOTIFICATION_PAGE_SIZE = 20;
  const RISKY_AUDIT_ACTION_RE = /suspend|delete|impersonat|reactivate|feature_flag|reset/i;

  type NotificationFeedItem = {
    id: string;
    tone: "danger" | "warn" | "info" | "ok";
    title: string;
    meta: string;
    ts: string;
    href: string;
    resourceType: string;
    resourceId: string;
    defaultRead: boolean;
  };

  async function computeNotificationFeed(): Promise<{ feed: NotificationFeedItem[]; degraded: string[] }> {
    const feed: NotificationFeedItem[] = [];
    const degraded: string[] = [];
    try {
      const incidents = await db
        .select({ id: securityIncidents.id, title: securityIncidents.title, severity: securityIncidents.severity, status: securityIncidents.status, detectedAt: securityIncidents.detectedAt })
        .from(securityIncidents)
        .orderBy(desc(securityIncidents.detectedAt))
        .limit(30);
      for (const i of incidents as any[]) {
        const st = String(i.status).toLowerCase();
        if (st.includes("resolv") || st.includes("post_mortem")) continue;
        const sev = String(i.severity).toLowerCase();
        feed.push({
          id: `inc_${i.id}`,
          tone: sev === "sev1" || sev === "sev2" || sev === "critical" || sev === "high" ? "danger" : "warn",
          title: `Security incident — ${i.title}`,
          meta: `${i.severity} · security`,
          ts: i.detectedAt instanceof Date ? i.detectedAt.toISOString() : String(i.detectedAt ?? ""),
          href: "/platform/security",
          resourceType: "security_incident",
          resourceId: String(i.id),
          defaultRead: false,
        });
      }
    } catch {
      degraded.push("incidents");
    }
    try {
      // Operator notification-state changes are personal UI state, not platform
      // events — excluding them here also breaks the mark-read → audit-event →
      // new-notification feedback loop.
      const events = await db
        .select({ id: adminAuditLog.id, action: adminAuditLog.action, actorEmail: adminAuditLog.actorEmail, resourceType: adminAuditLog.resourceType, createdAt: adminAuditLog.createdAt })
        .from(adminAuditLog)
        .where(sql`${adminAuditLog.action} not like 'operator.notification.%'`)
        .orderBy(desc(adminAuditLog.createdAt))
        .limit(60);
      for (const e of events as any[]) {
        const action = String(e.action);
        const risky = RISKY_AUDIT_ACTION_RE.test(action);
        feed.push({
          id: `aud_${e.id}`,
          tone: risky ? "warn" : "info",
          title: `${action} · ${e.resourceType ?? "platform"}`,
          meta: `${e.actorEmail ?? "system"} · audit`,
          ts: e.createdAt instanceof Date ? e.createdAt.toISOString() : String(e.createdAt ?? ""),
          href: "/platform/audit",
          resourceType: "audit_event",
          resourceId: String(e.id),
          defaultRead: !risky,
        });
      }
    } catch {
      degraded.push("audit");
    }
    feed.sort((a, b) => (a.ts === b.ts ? (a.id < b.id ? 1 : -1) : a.ts < b.ts ? 1 : -1));
    return { feed, degraded };
  }

  /** The operator's persisted rows for the given feed ids (absent table → {}). */
  async function readNotificationState(operatorId: string, ids: string[]): Promise<Map<string, { readAt: Date | null; dismissedAt: Date | null }>> {
    const map = new Map<string, { readAt: Date | null; dismissedAt: Date | null }>();
    if (!operatorId || ids.length === 0) return map;
    const rows = await db
      .select({
        notificationId: platformOperatorNotificationReads.notificationId,
        readAt: platformOperatorNotificationReads.readAt,
        dismissedAt: platformOperatorNotificationReads.dismissedAt,
      })
      .from(platformOperatorNotificationReads)
      .where(eq(platformOperatorNotificationReads.operatorId, operatorId));
    for (const r of rows as any[]) map.set(String(r.notificationId), { readAt: r.readAt ?? null, dismissedAt: r.dismissedAt ?? null });
    return map;
  }

  function isRead(item: NotificationFeedItem, state: Map<string, { readAt: Date | null; dismissedAt: Date | null }>): boolean {
    const row = state.get(item.id);
    if (!row) return item.defaultRead;
    return row.readAt != null;
  }

  const auditNotificationWrite = async (req: any, action: string, resourceId: string, details: Record<string, unknown>) =>
    appendAudit(db, "admin_audit_log", adminAuditLog, {
      action,
      actorId: req.user?.sub ?? "unknown",
      actorEmail: req.user?.email ?? null,
      actorRole: String(req.user?.role ?? "UNKNOWN"),
      onBehalfOfId: null,
      resourceType: "operator_notification_state",
      resourceId,
      tenantId: null,
      details,
      ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
      userAgent: (req.headers["user-agent"] as string) || null,
    });

  app.get<{ Querystring: { cursor?: string; limit?: string; filter?: string; tone?: string } }>(
    "/api/admin-svc/notifications",
    { preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (req: any, reply) => {
      const operatorId = String(req.user?.sub ?? "");
      const { feed, degraded } = await computeNotificationFeed();
      // Both sources down → the feed is unavailable, never "empty" (F5).
      if (degraded.length >= 2) {
        return reply.status(503).send({ error: "notifications_unavailable" });
      }

      let state = new Map<string, { readAt: Date | null; dismissedAt: Date | null }>();
      try {
        state = await readNotificationState(operatorId, feed.map((f) => f.id));
      } catch {
        // Read-state table not migrated yet: defaults apply; writes will fail
        // loudly rather than pretending persistence.
      }

      const visible = feed.filter((f) => !state.get(f.id)?.dismissedAt);
      const unreadCount = visible.reduce((n, f) => n + (isRead(f, state) ? 0 : 1), 0);

      let filtered = visible;
      const filter = String(req.query?.filter ?? "");
      if (filter === "unread") filtered = filtered.filter((f) => !isRead(f, state));
      const tone = String(req.query?.tone ?? "");
      if (tone && ["danger", "warn", "info", "ok"].includes(tone)) filtered = filtered.filter((f) => f.tone === tone);

      const limitRaw = Number.parseInt(String(req.query?.limit ?? ""), 10);
      const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 50) : NOTIFICATION_PAGE_SIZE;
      let start = 0;
      const cursor = String(req.query?.cursor ?? "");
      if (cursor) {
        try {
          const [ts, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
          const at = filtered.findIndex((f) => f.ts === ts && f.id === id);
          if (at >= 0) start = at + 1;
          else {
            // Cursor item churned out of the feed: resume at the first strictly
            // older position so pagination never repeats or skips wholesale.
            const older = filtered.findIndex((f) => f.ts < ts!);
            start = older >= 0 ? older : filtered.length;
          }
        } catch {
          return reply.status(400).send({ error: "invalid_cursor" });
        }
      }
      const page = filtered.slice(start, start + limit);
      const last = page[page.length - 1];
      const nextCursor =
        start + limit < filtered.length && last ? Buffer.from(`${last.ts}|${last.id}`).toString("base64url") : null;

      return {
        items: page.map((f) => {
          const { defaultRead: _d, ...rest } = f;
          return { ...rest, read: isRead(f, state) };
        }),
        nextCursor,
        unreadCount,
        degraded,
      };
    },
  );

  // Addendum C6 — exact unread count for the bell, independent of the
  // 50-item page cap. Exact over the SAME feed the list serves (the open
  // incidents among the 30 most recent + the 60 most recent audit events,
  // minus this operator's dismissals), with this operator's read state.
  // Any degraded source or an unreadable read-state table makes the count
  // inexact, so it answers 503 rather than a number that might be wrong.
  app.get(
    "/api/admin-svc/notifications/unread-count",
    { preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (req: any, reply) => {
      const operatorId = String(req.user?.sub ?? "");
      const { feed, degraded } = await computeNotificationFeed();
      if (degraded.length > 0) {
        return reply.status(503).send({
          error: "temporarily_unavailable",
          code: "temporarily_unavailable",
          retryable: true,
          degraded,
        });
      }
      let state: Map<string, { readAt: Date | null; dismissedAt: Date | null }>;
      try {
        state = await readNotificationState(operatorId, feed.map((f) => f.id));
      } catch {
        return reply.status(503).send({
          error: "temporarily_unavailable",
          code: "temporarily_unavailable",
          retryable: true,
          degraded: ["read_state"],
        });
      }
      const visible = feed.filter((f) => !state.get(f.id)?.dismissedAt);
      const unread = visible.filter((f) => !isRead(f, state));
      const bySource = {
        incidents: unread.filter((f) => f.resourceType === "security_incident").length,
        audit: unread.filter((f) => f.resourceType === "audit_event").length,
      };
      return {
        unreadCount: unread.length,
        bySource,
        exact: true,
        basis: {
          incidents: "open incidents among the 30 most recently detected",
          audit: "the 60 most recent audit events (operator notification-state events excluded)",
          excludes: "items this operator dismissed",
        },
        readAt: new Date().toISOString(),
        sourceAsOf: feed[0]?.ts ?? null,
      };
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/admin-svc/notifications/:id/read",
    { preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (req: any, reply) => {
      const operatorId = String(req.user?.sub ?? "");
      if (!operatorId) return reply.status(401).send({ error: "no_operator" });
      const id = String(req.params.id ?? "");
      if (!NOTIFICATION_ID_RE.test(id)) return reply.status(400).send({ error: "invalid_notification_id" });

      await db
        .insert(platformOperatorNotificationReads)
        .values({ operatorId, notificationId: id, readAt: new Date(), dismissedAt: null })
        .onConflictDoUpdate({
          target: [platformOperatorNotificationReads.operatorId, platformOperatorNotificationReads.notificationId],
          set: { readAt: new Date() },
        });
      await auditNotificationWrite(req, "operator.notification.read", id, { notificationId: id });
      return { id, read: true };
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/admin-svc/notifications/:id/unread",
    { preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (req: any, reply) => {
      const operatorId = String(req.user?.sub ?? "");
      if (!operatorId) return reply.status(401).send({ error: "no_operator" });
      const id = String(req.params.id ?? "");
      if (!NOTIFICATION_ID_RE.test(id)) return reply.status(400).send({ error: "invalid_notification_id" });

      // Explicit unread: readAt null. Also clears dismissal (unread implies visible).
      await db
        .insert(platformOperatorNotificationReads)
        .values({ operatorId, notificationId: id, readAt: null, dismissedAt: null })
        .onConflictDoUpdate({
          target: [platformOperatorNotificationReads.operatorId, platformOperatorNotificationReads.notificationId],
          set: { readAt: null, dismissedAt: null },
        });
      await auditNotificationWrite(req, "operator.notification.unread", id, { notificationId: id });
      return { id, read: false };
    },
  );

  app.post<{ Body: { beforeTs?: string } }>(
    "/api/admin-svc/notifications/read-all",
    { preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (req: any, reply) => {
      const operatorId = String(req.user?.sub ?? "");
      if (!operatorId) return reply.status(401).send({ error: "no_operator" });
      const beforeTsRaw = String(req.body?.beforeTs ?? "");
      const beforeTs = beforeTsRaw && !Number.isNaN(Date.parse(beforeTsRaw)) ? new Date(beforeTsRaw).toISOString() : null;
      if (beforeTsRaw && !beforeTs) return reply.status(400).send({ error: "invalid_before_ts" });

      const { feed, degraded } = await computeNotificationFeed();
      if (degraded.length >= 2) return reply.status(503).send({ error: "notifications_unavailable" });
      const state = await readNotificationState(operatorId, feed.map((f) => f.id));

      // Timestamp-bounded: items arriving after beforeTs stay unread.
      const targets = feed.filter(
        (f) => !state.get(f.id)?.dismissedAt && !isRead(f, state) && (!beforeTs || f.ts <= beforeTs),
      );
      if (targets.length > 0) {
        const now = new Date();
        await db
          .insert(platformOperatorNotificationReads)
          .values(targets.map((f) => ({ operatorId, notificationId: f.id, readAt: now, dismissedAt: null })))
          .onConflictDoUpdate({
            target: [platformOperatorNotificationReads.operatorId, platformOperatorNotificationReads.notificationId],
            set: { readAt: now },
          });
      }
      await auditNotificationWrite(req, "operator.notification.read_all", operatorId, {
        updated: targets.length,
        beforeTs,
      });
      return { updated: targets.length };
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/admin-svc/notifications/:id",
    { preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (req: any, reply) => {
      const operatorId = String(req.user?.sub ?? "");
      if (!operatorId) return reply.status(401).send({ error: "no_operator" });
      const id = String(req.params.id ?? "");
      if (!NOTIFICATION_ID_RE.test(id)) return reply.status(400).send({ error: "invalid_notification_id" });

      // Dismiss hides the row from this operator's feed; dismissing implies read.
      const now = new Date();
      await db
        .insert(platformOperatorNotificationReads)
        .values({ operatorId, notificationId: id, readAt: now, dismissedAt: now })
        .onConflictDoUpdate({
          target: [platformOperatorNotificationReads.operatorId, platformOperatorNotificationReads.notificationId],
          // Dismissing implies read; a raw Date can't bind inside a sql
          // fragment, so the timestamp rides as an ISO string cast.
          set: {
            readAt: sql`coalesce(${platformOperatorNotificationReads.readAt}, ${now.toISOString()}::timestamp)`,
            dismissedAt: now,
          },
        });
      await auditNotificationWrite(req, "operator.notification.dismiss", id, { notificationId: id });
      return { id, dismissed: true };
    },
  );

  // Per-operator notification preferences (channel matrix per category). The
  // catalog of categories is owned server-side; GET merges the operator's stored
  // choices over the defaults so the list is always complete. PUT upserts.
  const NOTIF_CATEGORIES: { key: string; label: string; email: boolean; inApp: boolean }[] = [
    { key: "security_alerts", label: "Security alerts", email: true, inApp: true },
    { key: "incident_updates", label: "Incident updates", email: true, inApp: true },
    { key: "job_failures", label: "Background job failures", email: true, inApp: true },
    { key: "billing_events", label: "Billing events", email: false, inApp: true },
    { key: "ai_budget", label: "AI budget warnings", email: false, inApp: true },
  ];

  app.get(
    "/api/admin-svc/me/notification-prefs",
    { preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (req: any, reply) => {
      const operatorId = String(req.user?.sub ?? "");
      let stored: Record<string, { email: boolean; inApp: boolean }> = {};
      let hasStoredRow = false;
      if (operatorId) {
        try {
          const [row] = await db
            .select({ prefs: platformOperatorNotificationPrefs.prefs })
            .from(platformOperatorNotificationPrefs)
            .where(eq(platformOperatorNotificationPrefs.operatorId, operatorId))
            .limit(1);
          if (row?.prefs && typeof row.prefs === "object") {
            stored = row.prefs as any;
            hasStoredRow = true;
          }
        } catch (err) {
          // Redesign addendum C4: a failed read must not render the
          // DEFAULTS as if they were this operator's saved choices.
          adminRouteLog.logger.error({ err: String(err) }, "notification-prefs read failed");
          return reply.code(503).send({
            error: "temporarily_unavailable",
            code: "temporarily_unavailable",
            retryable: true,
            source: "notification_prefs",
          });
        }
      }
      return {
        readAt: new Date().toISOString(),
        // Additive: false when nothing is saved yet and every value below is
        // the category default.
        customized: hasStoredRow,
        prefs: NOTIF_CATEGORIES.map((c) => ({
          key: c.key,
          label: c.label,
          email: typeof stored[c.key]?.email === "boolean" ? stored[c.key].email : c.email,
          inApp: typeof stored[c.key]?.inApp === "boolean" ? stored[c.key].inApp : c.inApp,
        })),
      };
    },
  );

  app.put<{ Body: { prefs?: unknown } }>(
    "/api/admin-svc/me/notification-prefs",
    { preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (req: any, reply) => {
      const operatorId = String(req.user?.sub ?? "");
      if (!operatorId) return reply.status(401).send({ error: "no_operator" });

      // Accept either { prefs: [{key,email,inApp}] } or { prefs: {key:{email,inApp}} }.
      const valid = new Set(NOTIF_CATEGORIES.map((c) => c.key));
      const incoming = (req.body ?? {}).prefs;
      const map: Record<string, { email: boolean; inApp: boolean }> = {};
      const rows: any[] = Array.isArray(incoming)
        ? incoming
        : incoming && typeof incoming === "object"
          ? Object.entries(incoming).map(([key, v]: any) => ({ key, ...(v as object) }))
          : [];
      for (const r of rows) {
        const key = String(r?.key ?? "");
        if (!valid.has(key)) continue;
        map[key] = { email: Boolean(r?.email), inApp: Boolean(r?.inApp) };
      }

      await db
        .insert(platformOperatorNotificationPrefs)
        .values({ operatorId, prefs: map, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: platformOperatorNotificationPrefs.operatorId,
          set: { prefs: map, updatedAt: new Date() },
        });

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "operator.notification_prefs.update",
        actorId: operatorId,
        actorEmail: req.user?.email ?? null,
        actorRole: String(req.user?.role ?? "UNKNOWN"),
        onBehalfOfId: null,
        resourceType: "operator_notification_prefs",
        resourceId: operatorId,
        tenantId: null,
        details: { keys: Object.keys(map) },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return {
        prefs: NOTIF_CATEGORIES.map((c) => ({
          key: c.key,
          label: c.label,
          email: typeof map[c.key]?.email === "boolean" ? map[c.key].email : c.email,
          inApp: typeof map[c.key]?.inApp === "boolean" ? map[c.key].inApp : c.inApp,
        })),
      };
    },
  );

  // Fleet integrations read model (CC-01, fixes R10) — the CANONICAL
  // connection tables (integration_connections for LMS, plus the
  // enterprise_sis_connections rostering/SIS rows), with EXACT status
  // mapping (no substring guessing), true per-provider counts, and the
  // last SUCCESSFUL sync from integration_sync_logs. A source that cannot
  // be read is a typed 503 — a service outage must never render as an
  // empty, healthy fleet. Content-free by contract: provider-level
  // aggregates only, no tenant/learner/course strings.
  app.get(
    "/api/admin-svc/integrations",
    { preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (_req, reply) => {
      const VENDOR_KIND: Record<string, "rostering" | "lms" | "sis" | "sso"> = {
        clever: "rostering", classlink: "rostering",
        google: "lms", "google_classroom": "lms", canvas: "lms", canvas_lms: "lms", schoology: "lms",
        powerschool: "sis", infinite_campus: "sis", skyward: "sis", aeries: "sis",
      };
      // integration_connections.status is the pg enum — mapped EXACTLY.
      const LMS_STATUS: Record<string, "connected" | "disconnected" | "error" | "unknown"> = {
        active: "connected",
        syncing: "connected",
        authorized: "disconnected", // granted but not yet live — never "connected"
        pending: "disconnected",
        disconnected: "disconnected",
        error: "error",
      };
      // enterprise_sis_connections.status known writer vocabulary.
      const SIS_STATUS: Record<string, "connected" | "disconnected" | "error" | "unknown"> = {
        active: "connected",
        inactive: "disconnected",
        error: "error",
      };
      const STALE_HOURS = 26;

      type Agg = {
        providerId: string;
        kind: "rostering" | "lms" | "sis" | "sso";
        connections: number;
        statusCounts: Record<string, number>;
        lastSuccessfulSync: Date | null;
        // B16: per-connection freshness BEFORE aggregation — one fresh peer
        // must never hide stale or never-synced peers.
        freshCount: number;
        staleCount: number;
        neverSyncedCount: number;
        notTrackedCount: number;
        instructional: {
          enabledConnections: number;
          freshCount: number;
          staleCount: number;
          neverSyncedCount: number;
        };
      };
      const byProvider = new Map<string, Agg>();
      const emptyAgg = (providerId: string, kind: Agg["kind"]): Agg => ({
        providerId,
        kind,
        connections: 0,
        statusCounts: {},
        lastSuccessfulSync: null,
        freshCount: 0,
        staleCount: 0,
        neverSyncedCount: 0,
        notTrackedCount: 0,
        instructional: { enabledConnections: 0, freshCount: 0, staleCount: 0, neverSyncedCount: 0 },
      });
      const now = Date.now();
      const isFresh = (d: Date | null) => d != null && now - d.getTime() <= STALE_HOURS * 3600_000;
      const bump = (
        providerId: string,
        kind: Agg["kind"],
        health: string,
        lastSuccess: Date | null,
        instructionalState?: { enabled: boolean; lastSuccess: Date | null },
        options?: { freshnessTracked?: boolean },
      ) => {
        const agg = byProvider.get(providerId) ?? emptyAgg(providerId, kind);
        agg.connections += 1;
        agg.statusCounts[health] = (agg.statusCounts[health] ?? 0) + 1;
        if (lastSuccess && (!agg.lastSuccessfulSync || lastSuccess > agg.lastSuccessfulSync)) {
          agg.lastSuccessfulSync = lastSuccess;
        }
        // Freshness is judged PER CONNECTION, and only for connections that
        // claim to be live — a disconnected/error row is already unhealthy.
        // SIS rows carry no sync-log linkage here, so they bump notTrackedCount
        // instead of neverSyncedCount (I06).
        if (health === "connected") {
          if (options?.freshnessTracked === false) {
            agg.notTrackedCount += 1;
          } else if (lastSuccess == null) agg.neverSyncedCount += 1;
          else if (isFresh(lastSuccess)) agg.freshCount += 1;
          else agg.staleCount += 1;
          if (instructionalState?.enabled) {
            agg.instructional.enabledConnections += 1;
            if (instructionalState.lastSuccess == null) agg.instructional.neverSyncedCount += 1;
            else if (isFresh(instructionalState.lastSuccess)) agg.instructional.freshCount += 1;
            else agg.instructional.staleCount += 1;
          }
        }
        byProvider.set(providerId, agg);
      };

      const ROW_CAP = 5000;
      let lmsTruncated = false;
      let sisTruncated = false;
      try {
        const lmsRows = await db
          .select({
            id: integrationConnections.id,
            connectorId: integrationConnections.connectorId,
            status: integrationConnections.status,
            config: integrationConnections.config,
          })
          .from(integrationConnections)
          .limit(ROW_CAP);
        lmsTruncated = lmsRows.length >= ROW_CAP;
        // Last FULLY successful sync per connection — completed only. A
        // `partial` run is real work but not proof of freshness, and a
        // running or failed attempt is not a success. Instructional
        // freshness comes ONLY from instructional job types — roster or
        // unrelated job success must not certify classwork readiness (B16).
        const successRows = lmsRows.length
          ? await db
              .select({
                connectionId: integrationSyncLogs.connectionId,
                lastSuccess: sql<Date | null>`max(${integrationSyncLogs.completedAt})`,
                lastInstructionalSuccess: sql<Date | null>`max(${integrationSyncLogs.completedAt}) filter (where ${integrationSyncLogs.syncType} like 'instructional%')`,
              })
              .from(integrationSyncLogs)
              .where(sql`${integrationSyncLogs.status} = 'completed'`)
              .groupBy(integrationSyncLogs.connectionId)
          : [];
        const asDate = (v: unknown) => (v ? new Date(v as string | number | Date) : null);
        const successByConnection = new Map<string, { any: Date | null; instructional: Date | null }>(
          successRows.map((r: any): [string, { any: Date | null; instructional: Date | null }] => [
            String(r.connectionId),
            { any: asDate(r.lastSuccess), instructional: asDate(r.lastInstructionalSuccess) },
          ]),
        );
        for (const row of lmsRows) {
          const providerId = String(row.connectorId).toLowerCase();
          const mapped = LMS_STATUS[String(row.status)] ?? "unknown";
          const success = successByConnection.get(String(row.id));
          const syncMode = (row.config as { syncMode?: string } | null)?.syncMode;
          bump(providerId, VENDOR_KIND[providerId] ?? "lms", mapped, success?.any ?? null, {
            enabled: syncMode === "classwork" || syncMode === "classwork_submissions",
            lastSuccess: success?.instructional ?? null,
          });
        }

        const sisRows = await db
          .select({
            vendor: enterpriseSisConnections.vendor,
            status: enterpriseSisConnections.status,
            updatedAt: enterpriseSisConnections.updatedAt,
          })
          .from(enterpriseSisConnections)
          .limit(ROW_CAP);
        sisTruncated = sisRows.length >= ROW_CAP;
        for (const row of sisRows) {
          const providerId = String(row.vendor).toLowerCase();
          const mapped = SIS_STATUS[String(row.status).toLowerCase()] ?? "unknown";
          bump(providerId, VENDOR_KIND[providerId] ?? "sis", mapped, null, undefined, { freshnessTracked: false });
        }
      } catch (err) {
        logger.error({ err: String(err) }, "fleet integrations read failed");
        return reply.code(503).send({ error: "fleet_unavailable" });
      }

      const providerConfiguration = [
        {
          providerId: "clever",
          provider: "Clever",
          configured: Boolean(process.env.CLEVER_CLIENT_ID?.trim() && process.env.CLEVER_CLIENT_SECRET?.trim()),
          credentialModel: "platform_oauth",
        },
        {
          providerId: "google_classroom",
          provider: "Google Classroom",
          configured: Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()),
          credentialModel: "platform_oauth",
        },
        {
          providerId: "classlink",
          provider: "ClassLink",
          configured: Boolean(process.env.CLASSLINK_CLIENT_ID?.trim() && process.env.CLASSLINK_CLIENT_SECRET?.trim()),
          credentialModel: "platform_oauth",
        },
        {
          providerId: "canvas",
          provider: "Canvas",
          configured: true,
          credentialModel: "per_district",
        },
        {
          providerId: "canva",
          provider: "Canva",
          configured: Boolean(process.env.CANVA_CLIENT_ID?.trim() && process.env.CANVA_CLIENT_SECRET?.trim()),
          credentialModel: "platform_oauth",
        },
      ];
      const configuredByProvider = new Map(providerConfiguration.map((p) => [p.providerId, p.configured]));

      const integrations = [...byProvider.values()]
        .map((agg) => {
          // Roll-up: any error > any unknown > any disconnected > any
          // never-synced/stale peer > connected. "Disconnected" NEVER rolls
          // up as connected, unreadable statuses are unknown (unhealthy),
          // and one fresh peer cannot make the provider read healthy while
          // a sibling connection has never synced or has gone stale (B16).
          // SIS rows carry no sync-log linkage here, so their freshness
          // counters stay zero and the status mapping decides alone.
          const health =
            (agg.statusCounts.error ?? 0) > 0
              ? "error"
              : (agg.statusCounts.unknown ?? 0) > 0
                ? "unknown"
                : (agg.statusCounts.disconnected ?? 0) > 0 && (agg.statusCounts.connected ?? 0) === 0
                  ? "disconnected"
                  : (agg.statusCounts.disconnected ?? 0) > 0
                    ? "degraded"
                    : agg.kind === "lms" && (agg.statusCounts.connected ?? 0) > 0 && agg.neverSyncedCount + agg.staleCount > 0
                      ? "stale"
                      : "connected";
          return {
            providerId: agg.providerId,
            provider: agg.providerId.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
            kind: agg.kind,
            configured: configuredByProvider.get(agg.providerId) ?? false,
            connections: agg.connections,
            statusCounts: agg.statusCounts,
            health,
            // Per-connection freshness truth the roll-up was computed FROM.
            freshCount: agg.freshCount,
            staleCount: agg.staleCount,
            neverSyncedCount: agg.neverSyncedCount,
            notTrackedCount: agg.notTrackedCount,
            instructional: agg.instructional,
            // Back-compat fields for older clients.
            status: health === "connected" || health === "stale" || health === "degraded" ? "connected" : health === "error" ? "error" : "disconnected",
            lastSync: agg.lastSuccessfulSync ? agg.lastSuccessfulSync.toISOString() : null,
            lastSuccessfulSync: agg.lastSuccessfulSync ? agg.lastSuccessfulSync.toISOString() : null,
          };
        })
        .sort((a, b) => a.providerId.localeCompare(b.providerId));
      return {
        integrations,
        providerConfiguration,
        // B16: an admin must know when the projection could not see the
        // whole fleet — a capped read is reported, never silently partial.
        truncated: lmsTruncated || sisTruncated,
        truncatedSources: { lms: lmsTruncated, sis: sisTruncated },
        generatedAt: new Date().toISOString(),
      };
    },
  );

  // ── Sprint B3 — audited CSV exports (users / learners) ────────────────
  // Streams the SAME identity-backed dataset the list endpoints serve
  // (search passthrough), capped at EXPORT_ROW_CAP, with the export event
  // appended to the admin audit log BEFORE streaming.
  async function exportIdentityCollection(
    req: any,
    reply: FastifyReply,
    opts: {
      identityPath: string;
      key: string;
      resourceType: string;
      filename: string;
      header: string[];
      mapRow: (row: Record<string, unknown>) => unknown[];
    },
  ) {
    const search = (req.query as any)?.search as string | undefined;
    // Canonical 11-key writer profile (all keys, nulls explicit) so the
    // chain verifier can recompute this row — see audit-chain-verify.ts.
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "admin.data.exported",
      actorId: req.user?.sub ?? "unknown",
      actorEmail: req.user?.email ?? null,
      actorRole: String(req.user?.role ?? "UNKNOWN"),
      onBehalfOfId: null,
      resourceType: opts.resourceType,
      resourceId: null,
      tenantId: null,
      details: { filters: { search: search ?? null } },
      ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
      userAgent: (req.headers["user-agent"] as string) || null,
    });
    const write = startCsv(reply, opts.filename, opts.header);
    const pageSize = 200;
    let written = 0;
    for (let page = 1; written < EXPORT_ROW_CAP; page += 1) {
      const url = new URL(opts.identityPath, IDENTITY_URL);
      url.searchParams.set("page", String(page));
      url.searchParams.set("pageSize", String(pageSize));
      if (search) url.searchParams.set("search", search);
      const res = await fetch(url, {
        headers: { authorization: req.headers.authorization as string },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) break;
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const rows = Array.isArray(json[opts.key]) ? (json[opts.key] as Record<string, unknown>[]) : [];
      for (const row of rows) {
        write(opts.mapRow(row));
        written += 1;
        if (written >= EXPORT_ROW_CAP) break;
      }
      if (rows.length < pageSize) break;
    }
    reply.raw.end();
    return reply;
  }

  app.get(
    "/api/admin-svc/users/export.csv",
    {
      schema: getAdminSvcUsersExportSchema,
      preHandler: retiredStaffAlias,
    },
    async (req: any, reply) =>
      exportIdentityCollection(req, reply, {
        identityPath: "/api/admin/users",
        key: "users",
        resourceType: "users",
        filename: "users.csv",
        header: ["id", "email", "name", "role", "tenantId", "lastLoginAt", "createdAt", "deactivatedAt"],
        mapRow: (row) => [
          row.id,
          row.email,
          row.name,
          row.role,
          row.tenantId,
          row.lastLoginAt,
          row.createdAt,
          row.deactivatedAt,
        ],
      }),
  );

  app.get(
    "/api/admin-svc/learners/export.csv",
    {
      schema: getAdminSvcLearnersExportSchema,
      preHandler: retiredStaffAlias,
    },
    async (req: any, reply) =>
      exportIdentityCollection(req, reply, {
        identityPath: "/api/admin/learners",
        key: "learners",
        resourceType: "learners",
        filename: "learners.csv",
        header: ["id", "name", "gradeLevel", "tenantId", "parentId", "createdAt"],
        mapRow: (row) => [row.id, row.name, row.gradeLevel, row.tenantId, row.parentId, row.createdAt],
      }),
  );

  app.get(
    "/api/admin-svc/tenants",
    {
      schema: getAdminSvcTenantsSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.TenantRead)],
    },
    async (req: any) => {
      const env = await keysetEnvelope(
        db,
        tenants,
        undefined,
        { sortable: { name: tenants.name, created: tenants.createdAt, seats: tenants.seatLimit, status: tenants.status, type: tenants.type }, idColumn: tenants.id, searchColumn: tenants.name },
        (req.query ?? {}) as Record<string, string | undefined>,
      );
      env.rows = (env.rows as any[]).map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type,
        plan: r.licensingTier,
        seats: r.seatLimit,
        status: r.status,
        createdAt: r.createdAt,
      }));
      return env;
    },
  );
  app.get(
    "/api/admin-svc/tenants/export.csv",
    {
      schema: getAdminSvcTenantsExportSchema,
      preHandler: retiredStaffAlias,
    },
    async (req: any, reply) =>
      exportIdentityCollection(req, reply, {
        identityPath: "/api/admin/tenants",
        key: "tenants",
        resourceType: "tenants",
        filename: "tenants.csv",
        header: ["id", "name", "type", "status", "createdAt", "updatedAt"],
        mapRow: (row) => [row.id, row.name, row.type, row.status, row.createdAt, row.updatedAt],
      }),
  );
  app.get(
    "/api/admin-svc/tenants/:id",
    {
      schema: getAdminSvcTenantsByIdSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.TenantRead)],
    },
    async (req: any, reply) =>
      proxyToIdentity(req, reply, `/api/admin/tenants/${encodeURIComponent(req.params.id)}`),
  );

  // High-risk: suspend a tenant. Platform-namespace (requirePlatformActor) +
  // tenant:write permission + a FRESH step-up token for scope `tenant:suspend`
  // + a before/after audit event. The frontend forwards `x-step-up-token`; this
  // verifies it independently — a missing/invalid/wrong-scope token is refused.
  app.post(
    "/api/admin-svc/tenants/:id/suspend",
    { preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.TenantWrite)] },
    async (req: any, reply) => {
      const stepUp = req.headers["x-step-up-token"];
      if (!(await verifyStepUpViaIdentity(req, "tenant:suspend"))) {
        return reply.status(401).send({ error: "step_up_required", scope: "tenant:suspend" });
      }
      const id = String(req.params.id);
      const reason = String((req.body as any)?.reason ?? "").slice(0, 500);
      const [before] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
      if (!before) return reply.status(404).send({ error: "tenant_not_found" });
      await db
        .update(tenants)
        .set({ status: "suspended", suspendedAt: new Date(), suspensionReason: reason })
        .where(eq(tenants.id, id));
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "tenant.suspend",
        actorId: req.user?.sub ?? "unknown",
        actorEmail: req.user?.email ?? null,
        actorRole: String(req.user?.role ?? "UNKNOWN"),
        onBehalfOfId: null,
        resourceType: "tenant",
        resourceId: id,
        tenantId: id,
        details: { reason, before: before.status, after: "suspended" },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      return { suspended: true, tenantId: id };
    },
  );

  // Reactivate a suspended tenant. Platform-namespace + tenant:write + a
  // before/after audit event. Restoring access is reversible/low-risk, so it is
  // NOT step-up gated (unlike suspend). Mirrors the suspend handler otherwise.
  app.post(
    "/api/admin-svc/tenants/:id/reactivate",
    { preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.TenantWrite)] },
    async (req: any, reply) => {
      const id = String(req.params.id);
      const reason = String((req.body as any)?.reason ?? "").slice(0, 500);
      const [before] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
      if (!before) return reply.status(404).send({ error: "tenant_not_found" });
      await db
        .update(tenants)
        .set({ status: "active", suspendedAt: null, suspensionReason: null })
        .where(eq(tenants.id, id));
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "tenant.reactivate",
        actorId: req.user?.sub ?? "unknown",
        actorEmail: req.user?.email ?? null,
        actorRole: String(req.user?.role ?? "UNKNOWN"),
        onBehalfOfId: null,
        resourceType: "tenant",
        resourceId: id,
        tenantId: id,
        details: { reason, before: before.status, after: "active" },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      return { reactivated: true, tenantId: id };
    },
  );

  // Edit organization profile (rename + settings). Platform-namespace +
  // tenant:write + a before/after audit event. Editing profile fields is
  // reversible/low-risk, so — like reactivate — it is NOT step-up gated
  // (suspend/delete remain step-up gated). Only an allow-list of fields is
  // writable; status changes go through the dedicated suspend/reactivate routes.
  app.patch(
    "/api/admin-svc/tenants/:id",
    { preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.TenantWrite)] },
    async (req: any, reply) => {
      const id = String(req.params.id);
      const body = (req.body ?? {}) as { name?: unknown; settings?: unknown };
      const [before] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
      if (!before) return reply.status(404).send({ error: "tenant_not_found" });

      const updates: Record<string, unknown> = {};
      if (typeof body.name === "string") {
        const name = body.name.trim();
        if (name.length < 2 || name.length > 256) {
          return reply.status(400).send({ error: "invalid_name" });
        }
        updates.name = name;
      }
      if (body.settings !== undefined && typeof body.settings === "object" && body.settings !== null) {
        updates.settings = body.settings;
      }
      if (Object.keys(updates).length === 0) {
        return reply.status(400).send({ error: "no_valid_fields" });
      }
      updates.updatedAt = new Date();

      const [updated] = await db.update(tenants).set(updates).where(eq(tenants.id, id)).returning();
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "tenant.updated",
        actorId: req.user?.sub ?? "unknown",
        actorEmail: req.user?.email ?? null,
        actorRole: String(req.user?.role ?? "UNKNOWN"),
        onBehalfOfId: null,
        resourceType: "tenant",
        resourceId: id,
        tenantId: id,
        details: {
          changed: Object.keys(updates).filter((k) => k !== "updatedAt"),
          previousName: before.name,
          newName: updates.name ?? before.name,
        },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      return { updated: true, tenant: updated };
    },
  );

  const SEATS_PAGE_LIMIT = 1000;
  const SEATS_PAGE_MAX = 1000;
  const SEAT_TAB_STATUS: Record<string, string> = {
    "Over capacity": "over",
    "Near capacity": "warn",
    Healthy: "ok",
  };

  // ── Seat enforcement console (§16) ──────────────────────────────────────────
  // Cross-tenant seat utilization for B2B (seat-licensed) tenants. `used` is the
  // LIVE learner count — the same metric learner-create enforcement uses
  // (identity-svc caps creation at tenants.seat_limit) — so the console and the
  // gate never disagree; a learner released from the district (round 2 / R,
  // learners.district_released_at) holds no seat in either. Pool figures (allocated/total) are surfaced when a
  // seat_pool exists. Platform-namespace + tenant:read.
  app.get(
    "/api/admin-svc/seats",
    { preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.TenantRead)] },
    async (req: any, reply) => {
      const q = (req.query ?? {}) as Record<string, string | undefined>;
      const rawSize = q.size ?? q.limit;
      const limit = rawSize === undefined ? SEATS_PAGE_LIMIT : Number(rawSize);
      if (!Number.isInteger(limit) || limit < 1 || limit > SEATS_PAGE_MAX) {
        return reply.status(422).send({ error: "invalid_size", min: 1, max: SEATS_PAGE_MAX });
      }
      const status = q.tab ? SEAT_TAB_STATUS[q.tab] : undefined;
      if (q.tab && !status) return reply.status(422).send({ error: "invalid_tab", allowed: Object.keys(SEAT_TAB_STATUS) });
      const search = (q.q ?? "").trim();
      if (search.length > 200) return reply.status(422).send({ error: "invalid_q" });
      const cursor = decodeKeyset(q.cursor, (v) =>
        typeof v.name === "string" && typeof v.id === "string" && /^[0-9a-f-]{36}$/i.test(v.id)
          ? { name: v.name, id: v.id, back: v.d === "prev" }
          : null,
      );
      if (cursor === null) return reply.status(422).send({ error: "invalid_cursor" });

      const filters = [sql`TRUE`];
      if (status) filters.push(sql`status = ${status}`);
      if (search) filters.push(sql`name ILIKE ${`%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`}`);
      const filterSql = sql.join(filters, sql` AND `);
      const back = cursor?.back === true;
      const keyset = cursor
        ? back
          ? sql`AND (name, id) < (${cursor.name}, ${cursor.id}::uuid)`
          : sql`AND (name, id) > (${cursor.name}, ${cursor.id}::uuid)`
        : sql``;
      // Same cap/status rules as the totals below; keyset (name, id) so every
      // tenant is reachable one bounded page at a time.
      const seatRowsCte = sql`
        WITH s AS (
          SELECT t.id, t.name, t.type, t.licensing_tier,
                 COALESCE(t.seat_limit, sp.total) AS cap,
                 sp.allocated AS pool_allocated,
                 (SELECT count(*)::int FROM learners l WHERE l.tenant_id = t.id AND l.district_released_at IS NULL) AS used
          FROM tenants t
          LEFT JOIN seat_pools sp ON sp.tenant_id = t.id
          WHERE t.type <> 'B2C_FAMILY'
        ), r AS (
          SELECT s.*,
                 CASE WHEN cap IS NULL THEN 'unlimited'
                      WHEN used > cap THEN 'over'
                      WHEN used >= ceil(cap * ${sql.raw(String(SEAT_NEAR_CAP_RATIO))}) THEN 'warn'
                      ELSE 'ok' END AS status
          FROM s
        )`;
      // ONE read-only REPEATABLE READ snapshot for the page, its position, the
      // matched count and the whole-population totals: run as separate
      // READ COMMITTED statements they could each see a different set of
      // tenants (a tenant created between them made page.total and
      // totals.tenants disagree in one response, and the cursors were cut
      // against a count the rows did not come from).
      const snap = await db.transaction(
        async (tx: any) => {
          const rows = await tx.execute(sql`
            ${seatRowsCte}
            SELECT * FROM r WHERE ${filterSql} ${keyset}
            ORDER BY ${back ? sql`name DESC, id DESC` : sql`name ASC, id ASC`}
            LIMIT ${limit}
          `);
          const matchedRows = await tx.execute(sql`${seatRowsCte} SELECT count(*)::int AS n FROM r WHERE ${filterSql}`);
          const fetched = (Array.isArray(rows) ? rows : (rows as any).rows) as any[];
          const list = back ? [...fetched].reverse() : fetched;
          const first = list[0];
          // 1-based position of this page's first row within the filtered list.
          const before = first
            ? await tx.execute(
                sql`${seatRowsCte} SELECT count(*)::int AS n FROM r WHERE ${filterSql} AND (name, id) < (${first.name}, ${first.id}::uuid)`,
              )
            : null;
          // Totals come from ONE whole-population aggregate, never from the
          // (bounded) row page: utilization is matched finite-cap usage over the
          // same finite caps, with uncapped and zero-cap tenants disclosed apart.
          const aggRows = await tx.execute(sql`
            WITH s AS (
              SELECT COALESCE(t.seat_limit, sp.total) AS cap,
                     (SELECT count(*)::int FROM learners l WHERE l.tenant_id = t.id AND l.district_released_at IS NULL) AS used
              FROM tenants t
              LEFT JOIN seat_pools sp ON sp.tenant_id = t.id
              WHERE t.type <> 'B2C_FAMILY'
            )
            SELECT count(*)::int AS tenants,
                   COALESCE(sum(used), 0)::bigint AS used_all,
                   count(*) FILTER (WHERE cap > 0)::int AS capped_tenants,
                   COALESCE(sum(used) FILTER (WHERE cap > 0), 0)::bigint AS capped_used,
                   COALESCE(sum(cap) FILTER (WHERE cap > 0), 0)::bigint AS capped_capacity,
                   count(*) FILTER (WHERE cap IS NULL)::int AS uncapped_tenants,
                   COALESCE(sum(used) FILTER (WHERE cap IS NULL), 0)::bigint AS uncapped_used,
                   count(*) FILTER (WHERE cap IS NOT NULL AND cap <= 0)::int AS zero_cap_tenants,
                   COALESCE(sum(used) FILTER (WHERE cap IS NOT NULL AND cap <= 0), 0)::bigint AS zero_cap_used,
                   count(*) FILTER (WHERE cap IS NOT NULL AND used > cap)::int AS over_cap,
                   count(*) FILTER (WHERE cap > 0 AND used <= cap AND used >= ceil(cap * ${sql.raw(String(SEAT_NEAR_CAP_RATIO))}))::int AS near_cap
            FROM s
          `);
          return { list, matchedRows, before, aggRows };
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      );
      const { matchedRows, before, aggRows } = snap;
      const list: any[] = snap.list;
      const first = list[0];
      const last = list[list.length - 1];
      const matched = Number(((Array.isArray(matchedRows) ? matchedRows : (matchedRows as any).rows) as any[])[0]?.n ?? 0);
      const offset = before ? Number(((Array.isArray(before) ? before : (before as any).rows) as any[])[0]?.n ?? 0) + 1 : 1;
      const nextCursor = last && offset - 1 + list.length < matched ? encodeKeyset({ name: last.name, id: String(last.id) }) : null;
      const prevCursor = first && offset > 1 ? encodeKeyset({ name: first.name, id: String(first.id), d: "prev" }) : null;
      const seats = list.map((r) => {
        const cap = r.cap == null ? null : Number(r.cap);
        const used = Number(r.used ?? 0);
        return {
          tenantId: r.id,
          name: r.name,
          type: r.type,
          licensingTier: r.licensing_tier ?? null,
          seatLimit: cap,
          used,
          allocated: r.pool_allocated == null ? null : Number(r.pool_allocated),
          utilizationPct: cap && cap > 0 ? Math.round((used / cap) * 100) : null,
          status: r.status,
        };
      });
      const agg = ((Array.isArray(aggRows) ? aggRows : (aggRows as any).rows) as any[])[0] ?? {};
      const cappedUsed = Number(agg.capped_used ?? 0);
      const cappedCapacity = Number(agg.capped_capacity ?? 0);
      const totals = {
        tenants: Number(agg.tenants ?? 0),
        usedAll: Number(agg.used_all ?? 0),
        capped: { tenants: Number(agg.capped_tenants ?? 0), used: cappedUsed, capacity: cappedCapacity },
        uncapped: { tenants: Number(agg.uncapped_tenants ?? 0), used: Number(agg.uncapped_used ?? 0) },
        zeroCap: { tenants: Number(agg.zero_cap_tenants ?? 0), used: Number(agg.zero_cap_used ?? 0) },
        utilizationPct: seatUtilizationPct(cappedUsed, cappedCapacity),
        overCap: Number(agg.over_cap ?? 0),
        nearCap: Number(agg.near_cap ?? 0),
      };
      const sourceAsOf = new Date().toISOString();
      return {
        rows: seats,
        seats,
        nextCursor,
        prevCursor,
        offset,
        total: matched,
        limit,
        totals,
        // `truncated`: more rows exist past this page (follow nextCursor).
        page: { limit, returned: seats.length, total: matched, truncated: nextCursor !== null },
        asOf: sourceAsOf,
        sourceAsOf,
      };
    },
  );

  // Adjust a tenant's seat cap (the override §16 calls for). tenant:write + a
  // fresh step-up (config:update) + before/after audit. Raising the cap lets
  // provisioning continue past the old limit; lowering it never deletes existing
  // learners (it just blocks new ones until usage drops below the new cap).
  app.patch(
    "/api/admin-svc/tenants/:id/seat-limit",
    { preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.TenantWrite)] },
    async (req: any, reply) => {
      const stepUp = req.headers["x-step-up-token"];
      if (!(await verifyStepUpViaIdentity(req, "config:update"))) {
        return reply.status(401).send({ error: "step_up_required", scope: "config:update" });
      }
      const id = String(req.params.id);
      const raw = (req.body as any)?.seatLimit;
      const seatLimit =
        raw === null ? null : Number.isInteger(raw) && raw >= 0 ? raw : undefined;
      if (seatLimit === undefined) {
        return reply.status(400).send({ error: "invalid_seat_limit" });
      }
      const [before] = await db
        .select({ seatLimit: tenants.seatLimit })
        .from(tenants)
        .where(eq(tenants.id, id))
        .limit(1);
      if (!before) return reply.status(404).send({ error: "tenant_not_found" });

      await db.update(tenants).set({ seatLimit, updatedAt: new Date() }).where(eq(tenants.id, id));
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "tenant.seat_limit_changed",
        actorId: req.user?.sub ?? "unknown",
        actorEmail: req.user?.email ?? null,
        actorRole: String(req.user?.role ?? "UNKNOWN"),
        onBehalfOfId: null,
        resourceType: "tenant",
        resourceId: id,
        tenantId: id,
        details: { before: before.seatLimit ?? null, after: seatLimit },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      return { ok: true, tenantId: id, seatLimit };
    },
  );

  app.get(
    "/api/admin-svc/billing/accounts",
    {
      schema: getAdminSvcBillingAccountsSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.BillingRead)],
    },
    async () => {
      const rows = await db
        .select({
          id: subscriptions.id,
          tenantId: subscriptions.tenantId,
          plan: subscriptions.plan,
          status: subscriptions.status,
          stripeStatus: subscriptions.stripeStatus,
          paymentStatus: subscriptions.paymentStatus,
          createdAt: subscriptions.createdAt,
          updatedAt: subscriptions.updatedAt,
          currentPeriodEnd: subscriptions.currentPeriodEnd,
          cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
          canceledAt: subscriptions.canceledAt,
          trialStartedAt: subscriptions.trialStartedAt,
          trialEndsAt: subscriptions.trialEndsAt,
          trialConsentedAt: subscriptions.trialConsentedAt,
          stripeCustomerId: subscriptions.stripeCustomerId,
          stripeSubscriptionId: subscriptions.stripeSubscriptionId,
          paymentMethodBrand: subscriptions.defaultPaymentMethodBrand,
          paymentMethodLast4: subscriptions.defaultPaymentMethodLast4,
          tenantName: tenants.name,
          tenantType: tenants.type,
        })
        .from(subscriptions)
        .leftJoin(tenants, eq(subscriptions.tenantId, tenants.id))
        .orderBy(desc(subscriptions.updatedAt), desc(subscriptions.createdAt));
      // MRR and licensed seats are billing-svc's; unknown (null) when it can't be read.
      const facts = await readBillingFacts().catch(() => null);

      const seen = new Set<string>();
      const accounts: Array<Record<string, unknown>> = [];
      for (const row of rows) {
        const tenantId = String(row.tenantId);
        if (seen.has(tenantId)) continue;
        seen.add(tenantId);
        const f = facts?.get(tenantId);
        accounts.push({
          id: row.id,
          tenantId,
          mrr: f?.mrrCents == null ? null : f.mrrCents / 100,
          mrrCents: f?.mrrCents ?? null,
          currency: f?.currency ?? null,
          interval: f ? f.interval : null,
          mrrBasis: f?.basis ?? null,
          seats: f?.seats ?? null,
          tenantName: row.tenantName,
          tenantType: row.tenantType,
          plan: row.plan,
          status: normalizeBillingStatus(row.stripeStatus ?? row.paymentStatus ?? row.status),
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          currentPeriodEnd: row.currentPeriodEnd,
          paymentStatus: row.paymentStatus,
          // Parent trial state: window, durable auto-conversion consent,
          // scheduled cancellation, provider ids, and card-on-file — so a
          // platform admin can answer "will this parent be charged, when,
          // and did they agree?" without opening Stripe.
          cancelAtPeriodEnd: Boolean(row.cancelAtPeriodEnd),
          canceledAt: row.canceledAt,
          trialStartedAt: row.trialStartedAt,
          trialEndsAt: row.trialEndsAt,
          trialConsentedAt: row.trialConsentedAt,
          stripeCustomerId: row.stripeCustomerId,
          stripeSubscriptionId: row.stripeSubscriptionId,
          paymentMethod: row.paymentMethodLast4
            ? { brand: row.paymentMethodBrand, last4: row.paymentMethodLast4 }
            : null,
        });
      }

      // Seat-pool tenants billed without a subscription row are still accounts.
      const poolOnly = facts ? [...facts.values()].filter((f) => !seen.has(f.tenantId)) : [];
      if (poolOnly.length) {
        const named = await db
          .select({ id: tenants.id, name: tenants.name, type: tenants.type })
          .from(tenants)
          .where(inArray(tenants.id, poolOnly.map((f) => f.tenantId)));
        const byId = new Map<string, any>(named.map((n: any) => [String(n.id), n]));
        for (const f of poolOnly) {
          accounts.push({
            id: `seat-pool:${f.tenantId}`,
            tenantId: f.tenantId,
            mrr: f.mrrCents == null ? null : f.mrrCents / 100,
            mrrCents: f.mrrCents,
            currency: f.currency,
            interval: f.interval,
            mrrBasis: f.basis,
            seats: f.seats,
            tenantName: byId.get(f.tenantId)?.name ?? null,
            tenantType: byId.get(f.tenantId)?.type ?? null,
            plan: null,
            status: null,
            paymentStatus: null,
            paymentMethod: null,
          });
        }
      }
      return {
        accounts,
        missingSources: facts ? [] : ["billing-svc"],
        sourceAsOf: new Date().toISOString(),
      };
    },
  );

  app.get(
    "/api/admin-svc/billing/trials/conversion",
    { preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.BillingRead)] },
    async () => {
      const rows = await db
        .select({
          status: subscriptions.status,
          trialEndsAt: subscriptions.trialEndsAt,
          createdAt: subscriptions.createdAt,
          metadata: subscriptions.metadata,
        })
        .from(subscriptions);
      return computeTrialConversion(
        (rows as any[]).map((r) => ({
          status: r.status as string | null,
          trialEndsAt: r.trialEndsAt as Date | null,
          createdAt: r.createdAt as Date,
          metadata: (r.metadata ?? null) as Record<string, unknown> | null,
        })),
      );
    },
  );

  app.post(
    "/api/admin-svc/ai/playground",
    { schema: adminSvcAiPlaygroundSchema, preHandler: [requirePlatformPermissionPolicy, requireAdmin] },
    async (req, reply) => {
      const url = new URL("/api/brain/playground", BRAIN_URL);
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: {
            authorization: req.headers.authorization as string,
            "content-type": "application/json",
          },
          body: JSON.stringify(req.body ?? {}),
          signal: AbortSignal.timeout(60_000),
        });
      } catch (e: any) {
        adminRouteLog.logger.error({ err: e?.message }, "brain-svc playground proxy failed");
        return reply.status(502).send({ error: "Upstream brain-svc unavailable" });
      }
      reply.status(res.status as 200);
      const ct = res.headers.get("content-type");
      if (ct) reply.header("content-type", ct);
      return reply.send(await res.text());
    },
  );

  // Opaque config blobs, their history and unreviewed replacement writes are closed.
  app.get("/api/admin-svc/config", { schema: getAdminSvcConfigSchema }, retiredStaffAlias);
  app.put("/api/admin-svc/config", { schema: updateAdminSvcConfigSchema }, retiredStaffAlias);
  app.get("/api/admin-svc/config/history", { schema: getAdminSvcConfigHistorySchema }, retiredStaffAlias);
}
