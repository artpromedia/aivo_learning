/**
 * WS6 (Lookahead Reserve) + WS4.8 (Learner Context Digest Invalidation) tests.
 *
 * Verifies:
 *   1. Migration 0458 enforces `FORCE ROW LEVEL SECURITY`, adds
 *      `learner_context_digest`, indexes `(tenant_id, learner_id, state)`,
 *      and permits `learner_context_digest_changed` in the invalidation check.
 *   2. Decision D5: reserve depth is counted in LESSONS (`RESERVE_TARGET_LESSONS = 5`,
 *      `RESERVE_MIN_LESSONS = 3`) with backward-compat aliases, and refills
 *      whenever depth drops below 5 on every trigger (claim, fresh_serve, etc.).
 *   3. Fill works in `authored_only` mode (WS6.1) up to target depth 5 lessons
 *      using certified variants / authored planner outputs with
 *      `learnerContextDigest` attached, and `sweepReserveOnce` does NOT
 *      invalidate `authored_only` rows on `serving_mode_changed`.
 *   4. Model stubbed down + network cut: persona still receives 5 personalized
 *      lessons from the reserve (each served at most once).
 *   5. WS4.8: `sweepReserveOnce` invalidates ready rows with reason
 *      `learner_context_digest_changed` when the learner's IEP/profile context
 *      digest changes.
 *   6. RLS enforcement (`app_runtime` semantics): every fill, claim, sweep,
 *      and depth-metric read runs inside `withTenantContext` setting
 *      `SET LOCAL app.tenant_id = '<uuid>'`; querying `lesson_reserve_items`
 *      without tenant context returns 0 rows, and tenants cannot see each
 *      other's reserve rows.
 *   7. WS6.6: `emitReserveDepthMetrics` emits per-learner/subject depth and
 *      fires `reserve_depth_below_minimum` alert whenever any active learner
 *      drops below `RESERVE_MIN_LESSONS` (3).
 *   8. WS6.5: Web service worker (`/sw-lesson-reserve.js` + `reserveServiceWorker.ts`)
 *      caches unexpired gate-certified envelopes with TTL, rejects expired or
 *      uncertified ones, and handles `PURGE_LEARNER_RESERVE` on sign-out.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { getTemplatesForTutor, type LessonTemplate } from "@aivo/lesson-shell";
import { exportMetrics } from "@aivo/observability";
import {
  RESERVE_INVALIDATION_REASONS,
  RESERVE_MIN_DAYS,
  RESERVE_MIN_LESSONS,
  RESERVE_TARGET_DAYS,
  RESERVE_TARGET_LESSONS,
  bindReserveSession,
  boundReserveSession,
  claimReserveItem,
  claimShellReserve,
  emitReserveDepthMetrics,
  fillShellReserve,
  releaseReserveClaim,
  sweepReserveOnce,
  type ReserveLowDepthAlert,
} from "../src/services/lesson-reserve.js";
import { fillStudioReserve, studioReserveMatch } from "../src/services/lesson-studio-reserve.js";
import type { LeveledCell } from "../src/services/lesson-script-generator.js";
import type { LessonServingDecision } from "../src/services/lesson-script-mode.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const LEARNER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LEARNER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const AUTHORED_DECISION: LessonServingDecision = {
  state: "authored_only",
  configuredMode: "authored_only",
  configuredSource: "env",
  generationMode: "authored_only",
  killSwitch: null,
  decidedBy: "configured_mode",
  targetMode: "llm_required",
  pendingCertification: true,
};

function makeCell(overrides: Partial<LeveledCell> = {}): LeveledCell {
  const sampleTemplate = getTemplatesForTutor("nova")[0]!;
  return {
    tutorSlug: "nova",
    subject: "Mathematics",
    skillCode: sampleTemplate.skillCode,
    topic: sampleTemplate.lesson.title,
    gradeTarget: "7",
    deliveryLevel: "4",
    functioningLevel: "GUIDED",
    difficultyBand: sampleTemplate.difficultyBand,
    locale: "en",
    accessPlanClass: "reduced_choices",
    readingDemand: "4",
    brainContext: { tenant_id: TENANT_A, learner_id: LEARNER_A },
    ...overrides,
  };
}

/**
 * Faithful in-memory RLS-enforcing fake Drizzle DB simulating Postgres
 * `app_runtime` + `FORCE ROW LEVEL SECURITY` on `lesson_reserve_items`:
 *   - `transaction(fn)` opens a transaction with `currentTenantId = null` and
 *     resets it on exit (matching `SET LOCAL app.tenant_id`).
 *   - `SET LOCAL app.tenant_id = '<uuid>'` sets the transaction's RLS context.
 *   - Any query against `lesson_reserve_items` sees ONLY rows whose
 *     `tenant_id === currentTenantId` (0 rows when `currentTenantId === null`!).
 *   - Any INSERT into `lesson_reserve_items` without matching `currentTenantId`
 *     throws Postgres error `42501` (`new row violates row-level security policy`).
 */
interface StoredReserveRow {
  id: string;
  tenant_id: string;
  learner_id: string;
  tutor_slug: string;
  subject: string;
  format: string;
  skill_code: string;
  objective_id: string;
  grade_target: string;
  rubric_version: string;
  profile_revision: string;
  learner_context_digest: string | null;
  plan_day: string;
  generation_id: string;
  content_hash: string;
  prompt_version: string;
  model_policy_version: string;
  safety_policy_version: string;
  grounding_key: string;
  quality_gate_result: Record<string, unknown> | null;
  safety_gate_result: Record<string, unknown> | null;
  grounding_receipt: Record<string, unknown> | null;
  activity_plan: Record<string, unknown> | null;
  script: unknown;
  model: string | null;
  metering: Record<string, unknown>;
  state: string;
  claimed_session_id: string | null;
  claimed_at: Date | null;
  claim_request_key: string | null;
  invalidated_reason: string | null;
  invalidated_at: Date | null;
  created_at: Date;
  expires_at: Date;
}

function flattenSql(query: unknown): { text: string; params: unknown[] } {
  const params: unknown[] = [];
  const parts: string[] = [];
  const walk = (node: unknown) => {
    if (node === undefined) return;
    if (node === null || typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
      params.push(node);
      parts.push(`$${params.length}`);
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      if ("value" in obj && Array.isArray(obj.value)) {
        // StringChunk from drizzle-orm sql.raw / template
        parts.push((obj.value as string[]).join(""));
        return;
      }
      if ("queryChunks" in obj && Array.isArray(obj.queryChunks)) {
        for (const chunk of obj.queryChunks) walk(chunk);
        return;
      }
      if ("value" in obj) {
        params.push(obj.value);
        parts.push(`$${params.length}`);
        return;
      }
      params.push(node);
      parts.push(`$${params.length}`);
    }
  };
  walk(query);
  return { text: parts.join(""), params };
}

/**
 * The scenarios below fill with `now: 2026-11-30T12:00Z` (one uses 12-01), so
 * their rows are prepared for school days from 2026-11-30 and expire
 * RESERVE_EXPIRY_DAYS later at 23:59:59Z. The fake's stand-in for Postgres
 * now() used the wall clock, so from 2026-12-08T00:00Z the first rows read as
 * expired and six tests failed on every run. The database clock now starts at
 * the scenario time and ticks with real elapsed time, so the scenarios mean
 * the same thing on any date.
 */
const RESERVE_TEST_DB_NOW = new Date("2026-11-30T12:00:00Z");

function createRlsEnforcingFakeDb(opts: {
  tenants?: string[];
  studioAssignments?: Array<{ assignment: any; civilDay: string | null }>;
  profileRevisions?: Record<string, string>;
  /** The database clock at creation (Postgres now()); defaults to RESERVE_TEST_DB_NOW. */
  now?: Date;
} = {}) {
  const clockStartedAt = Date.now();
  const dbNow = (): number => (opts.now ?? RESERVE_TEST_DB_NOW).getTime() + (Date.now() - clockStartedAt);
  const rows: StoredReserveRow[] = [];
  const activeTenants = opts.tenants ?? [TENANT_A, TENANT_B];
  const setTenantCalls: string[] = [];
  const profileRevisions = opts.profileRevisions ?? {};

  function visibleRows(currentTenant: string | null): StoredReserveRow[] {
    if (!currentTenant) return []; // FORCE RLS: zero rows without app.tenant_id!
    return rows.filter((r) => r.tenant_id === currentTenant);
  }

  function makeHandle(currentTenantRef: { id: string | null }, inTx: boolean) {
    const handle: any = {
      async transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
        const childRef = { id: currentTenantRef.id };
        const tx = makeHandle(childRef, true);
        try {
          return await fn(tx);
        } finally {
          // SET LOCAL resets when transaction finishes
          childRef.id = null;
        }
      },

      insert(table: any) {
        return {
          async values(val: Record<string, any>) {
            const tableName = table?.[Symbol.for("drizzle:Name")] ?? "";
            if (tableName === "lesson_reserve_items" || "planDay" in val) {
              const tenantId = String(val.tenantId);
              if (!currentTenantRef.id || currentTenantRef.id !== tenantId) {
                const err = new Error(
                  `new row violates row-level security policy for table "lesson_reserve_items" (app.tenant_id=${currentTenantRef.id ?? "unset"})`,
                ) as Error & { code: string };
                err.code = "42501";
                throw err;
              }
              rows.push({
                id: randomUUID(),
                tenant_id: tenantId,
                learner_id: String(val.learnerId),
                tutor_slug: String(val.tutorSlug),
                subject: String(val.subject),
                format: String(val.format ?? "lesson_shell"),
                skill_code: String(val.skillCode),
                objective_id: String(val.objectiveId),
                grade_target: String(val.gradeTarget),
                rubric_version: String(val.rubricVersion),
                profile_revision: String(val.profileRevision),
                learner_context_digest: val.learnerContextDigest ?? null,
                plan_day: String(val.planDay),
                generation_id: String(val.generationId),
                content_hash: String(val.contentHash),
                prompt_version: String(val.promptVersion),
                model_policy_version: String(val.modelPolicyVersion),
                safety_policy_version: String(val.safetyPolicyVersion),
                grounding_key: String(val.groundingKey),
                quality_gate_result: val.qualityGateResult ?? null,
                safety_gate_result: val.safetyGateResult ?? null,
                grounding_receipt: val.groundingReceipt ?? null,
                activity_plan: val.activityPlan ?? null,
                script: val.script,
                model: val.model ?? null,
                metering: val.metering ?? {},
                state: String(val.state ?? "ready"),
                claimed_session_id: null,
                claimed_at: null,
                claim_request_key: null,
                invalidated_reason: null,
                invalidated_at: null,
                created_at: new Date(dbNow()),
                expires_at: val.expiresAt instanceof Date ? val.expiresAt : new Date(String(val.expiresAt)),
              });
            }
            return [];
          },
        };
      },

      select(_fields?: any) {
        let fromTableName = "";
        let whereExpr: unknown = null;
        const chain: any = {
          from(table: any) {
            fromTableName = String(table?.[Symbol.for("drizzle:Name")] ?? "");
            return chain;
          },
          leftJoin() {
            return chain;
          },
          where(expr: unknown) {
            whereExpr = expr;
            return chain;
          },
          orderBy() {
            return chain;
          },
          limit() {
            return chain;
          },
          then(resolve: (v: any) => void, reject: (e: any) => void) {
            Promise.resolve().then(() => {
              if (fromTableName === "tenants") {
                return activeTenants.map((id) => ({ id }));
              }
              if (fromTableName === "lesson_studio_assignments") {
                return opts.studioAssignments ?? [];
              }
              if (fromTableName === "lesson_reserve_items") {
                // Only visible under RLS!
                let vis = visibleRows(currentTenantRef.id);
                if (whereExpr) {
                  const flat = flattenSql(whereExpr);
                  // Filter by grounding_key / state when present in eq() predicates
                  const strParams = flat.params.filter((p): p is string => typeof p === "string");
                  if (strParams.includes("ready")) {
                    vis = vis.filter((r) => r.state === "ready");
                  }
                  const scopeParam = strParams.find((p) => p !== "ready" && p !== TENANT_A && p !== TENANT_B && p !== LEARNER_A && p !== LEARNER_B);
                  if (scopeParam) {
                    vis = vis.filter((r) => r.grounding_key === scopeParam || r.id === scopeParam || r.tutor_slug === scopeParam);
                  }
                }
                return vis.map((r) => ({ id: r.id, s: r.claimed_session_id }));
              }
              if (fromTableName === "brain_states") {
                // Return profile revision if configured
                const rev = currentTenantRef.id ? profileRevisions[currentTenantRef.id] : undefined;
                if (rev && rev.startsWith("rev:")) {
                  return [{ id: "b1", version: 1, learningProfileRevisionId: rev.slice(4), activeAccommodations: [] }];
                }
                return [];
              }
              return [];
            }).then(resolve, reject);
          },
        };
        return chain;
      },

      async execute(query: unknown) {
        const { text, params } = flattenSql(query);
        const normalized = text.replace(/\s+/g, " ").trim();

        // 1. SET LOCAL app.tenant_id = '<uuid>'
        const setTenantMatch = /SET LOCAL app\.tenant_id = '([0-9a-f-]+)'/i.exec(normalized);
        if (setTenantMatch) {
          assert.equal(inTx, true, "SET LOCAL app.tenant_id must execute inside a transaction");
          currentTenantRef.id = setTenantMatch[1]!;
          setTenantCalls.push(setTenantMatch[1]!);
          return { rows: [] };
        }

        // 1b. discovery_brain_gate(tenant_id, learner_id) -> released learner
        if (/discovery_brain_gate\(/i.test(normalized)) {
          return {
            rows: [
              {
                managed: false,
                active_revision_id: null,
                active_profile_version: null,
                brain_id: null,
              },
            ],
          };
        }

        // 2. Unscoped query test helper: SELECT * FROM lesson_reserve_items
        if (/^SELECT \* FROM lesson_reserve_items/i.test(normalized)) {
          const vis = visibleRows(currentTenantRef.id);
          // Filter ready rows for readyRows(tx, m)
          if (/r\.state = 'ready'/i.test(normalized)) {
            const tenantId = String(params[0] ?? "");
            const learnerId = String(params[1] ?? "");
            const tutorSlug = String(params[2] ?? "");
            const format = String(params[3] ?? "");
            const objectiveId = String(params[4] ?? "");
            const gradeTarget = String(params[5] ?? "");
            const rubricVersion = String(params[6] ?? "");
            const profileRevision = String(params[7] ?? "");
            const promptVersion = String(params[8] ?? "");
            const modelPolicyVersion = String(params[9] ?? "");
            const safetyPolicyVersion = String(params[10] ?? "");
            const groundingKey = String(params[11] ?? "");
            const hasDigestEq = /r\.learner_context_digest = \$13/i.test(normalized);
            const hasDigestNull = /r\.learner_context_digest IS NULL/i.test(normalized);
            const digestParam = hasDigestEq ? String(params[12]) : null;
            const now = dbNow();
            return {
              rows: vis
                .filter(
                  (r) =>
                    r.state === "ready" &&
                    r.tenant_id === tenantId &&
                    r.learner_id === learnerId &&
                    r.tutor_slug === tutorSlug &&
                    r.format === format &&
                    r.objective_id === objectiveId &&
                    r.grade_target === gradeTarget &&
                    r.rubric_version === rubricVersion &&
                    r.profile_revision === profileRevision &&
                    r.prompt_version === promptVersion &&
                    r.model_policy_version === modelPolicyVersion &&
                    r.safety_policy_version === safetyPolicyVersion &&
                    r.grounding_key === groundingKey &&
                    r.expires_at.getTime() > now &&
                    (!hasDigestEq || r.learner_context_digest === digestParam) &&
                    (!hasDigestNull || r.learner_context_digest === null),
                )
                .sort((a, b) => a.plan_day.localeCompare(b.plan_day) || a.created_at.getTime() - b.created_at.getTime()),
            };
          }
          // claimedForRequest
          if (/claim_request_key =/i.test(normalized)) {
            const tenantId = String(params[0] ?? "");
            const learnerId = String(params[1] ?? "");
            const tutorSlug = String(params[2] ?? "");
            const format = String(params[3] ?? "");
            const reqKey = String(params[4] ?? "");
            const found = vis.find(
              (r) =>
                r.state === "claimed" &&
                r.tenant_id === tenantId &&
                r.learner_id === learnerId &&
                r.tutor_slug === tutorSlug &&
                r.format === format &&
                r.claim_request_key === reqKey,
            );
            return { rows: found ? [found] : [] };
          }
          return { rows: vis };
        }

        // 2b. The fill's whole-store read (every objective): days taken and total depth.
        if (/^SELECT r\.plan_day, r\.objective_id FROM lesson_reserve_items r/i.test(normalized)) {
          const [tenantId, learnerId, tutorSlug, format] = params.map(String);
          const now = dbNow();
          return {
            rows: visibleRows(currentTenantRef.id).filter(
              (r) =>
                r.state === "ready" &&
                r.expires_at.getTime() > now &&
                r.tenant_id === tenantId &&
                r.learner_id === learnerId &&
                r.tutor_slug === tutorSlug &&
                r.format === format,
            ),
          };
        }

        // 3. SELECT DISTINCT tenant_id, learner_id FROM lesson_reserve_items (sweep)
        if (/SELECT DISTINCT r\.tenant_id, r\.learner_id FROM lesson_reserve_items/i.test(normalized)) {
          const vis = visibleRows(currentTenantRef.id).filter((r) => r.state === "ready");
          const seen = new Set<string>();
          const out: Array<{ tenant_id: string; learner_id: string }> = [];
          for (const r of vis) {
            const k = `${r.tenant_id}:${r.learner_id}`;
            if (!seen.has(k)) {
              seen.add(k);
              out.push({ tenant_id: r.tenant_id, learner_id: r.learner_id });
            }
          }
          return { rows: out };
        }

        // 4. Depth metrics query: SELECT tenant_id, learner_id, tutor_slug, subject, count(*) FILTER ...
        if (/FROM lesson_reserve_items/i.test(normalized) && /ready_lessons/i.test(normalized)) {
          const vis = visibleRows(currentTenantRef.id);
          const now = dbNow();
          const groups = new Map<string, { tenant_id: string; learner_id: string; tutor_slug: string; subject: string; ready_lessons: number }>();
          for (const r of vis) {
            const k = `${r.tenant_id}::${r.learner_id}::${r.tutor_slug}::${r.subject}`;
            const g = groups.get(k) ?? {
              tenant_id: r.tenant_id,
              learner_id: r.learner_id,
              tutor_slug: r.tutor_slug,
              subject: r.subject,
              ready_lessons: 0,
            };
            if (r.state === "ready" && r.expires_at.getTime() > now) g.ready_lessons += 1;
            groups.set(k, g);
          }
          return { rows: [...groups.values()] };
        }

        // 5. UPDATE expire
        if (/UPDATE lesson_reserve_items r SET state = 'expired'/i.test(normalized)) {
          const vis = visibleRows(currentTenantRef.id);
          const now = dbNow();
          const expired: Array<{ id: string }> = [];
          for (const r of vis) {
            if (r.state === "ready" && r.expires_at.getTime() <= now) {
              r.state = "expired";
              expired.push({ id: r.id });
            }
          }
          return { rows: expired };
        }

        // 6. UPDATE claim
        if (/UPDATE lesson_reserve_items SET state = 'claimed'/i.test(normalized)) {
          const vis = visibleRows(currentTenantRef.id);
          const requestKey = (params[0] ?? null) as string | null;
          const tenantId = String(params[1] ?? "");
          const learnerId = String(params[2] ?? "");
          const tutorSlug = String(params[3] ?? "");
          const format = String(params[4] ?? "");
          const objectiveId = String(params[5] ?? "");
          const gradeTarget = String(params[6] ?? "");
          const rubricVersion = String(params[7] ?? "");
          const profileRevision = String(params[8] ?? "");
          const promptVersion = String(params[9] ?? "");
          const modelPolicyVersion = String(params[10] ?? "");
          const safetyPolicyVersion = String(params[11] ?? "");
          const groundingKey = String(params[12] ?? "");
          const hasDigestEq = /r\.learner_context_digest = \$14/i.test(normalized);
          const hasDigestNull = /r\.learner_context_digest IS NULL/i.test(normalized);
          const digestParam = hasDigestEq ? String(params[13]) : null;
          const now = dbNow();

          const candidate = vis
            .filter(
              (r) =>
                r.state === "ready" &&
                r.tenant_id === tenantId &&
                r.learner_id === learnerId &&
                r.tutor_slug === tutorSlug &&
                r.format === format &&
                r.objective_id === objectiveId &&
                r.grade_target === gradeTarget &&
                r.rubric_version === rubricVersion &&
                r.profile_revision === profileRevision &&
                r.prompt_version === promptVersion &&
                r.model_policy_version === modelPolicyVersion &&
                r.safety_policy_version === safetyPolicyVersion &&
                r.grounding_key === groundingKey &&
                r.expires_at.getTime() > now &&
                (!hasDigestEq || r.learner_context_digest === digestParam) &&
                (!hasDigestNull || r.learner_context_digest === null),
            )
            .sort((a, b) => a.plan_day.localeCompare(b.plan_day) || a.created_at.getTime() - b.created_at.getTime())[0];

          if (!candidate) return { rows: [] };
          candidate.state = "claimed";
          candidate.claimed_at = new Date(dbNow());
          candidate.claim_request_key = requestKey;
          return { rows: [candidate] };
        }

        // 7. UPDATE invalidate (sweep per-reason)
        if (/UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now\(\), invalidated_reason = \$1/i.test(normalized)) {
          const vis = visibleRows(currentTenantRef.id);
          const reason = String(params[0]);
          const out: Array<{ reason: string }> = [];

          if (reason === "learner_context_digest_changed") {
            const learnerId = String(params[3] ?? "");
            const isDistinct = /r\.learner_context_digest IS DISTINCT FROM/i.test(normalized);
            const expectedDigest = isDistinct ? String(params[4]) : null;
            for (const r of vis) {
              if (r.state !== "ready" || r.learner_id !== learnerId) continue;
              const mismatch = isDistinct
                ? r.learner_context_digest !== expectedDigest
                : r.learner_context_digest !== null;
              if (mismatch) {
                r.state = "invalidated";
                r.invalidated_reason = reason;
                r.invalidated_at = new Date(dbNow());
                out.push({ reason });
              }
            }
            return { rows: out };
          }
          if (reason === "serving_mode_changed") {
            const studioOnly = /r\.format = 'lesson_studio_v1'/i.test(normalized);
            for (const r of vis) {
              if (r.state === "ready" && (!studioOnly || r.format === "lesson_studio_v1")) {
                r.state = "invalidated";
                r.invalidated_reason = reason;
                r.invalidated_at = new Date(dbNow());
                out.push({ reason });
              }
            }
            return { rows: out };
          }
          if (reason === "profile_revision_changed") {
            const learnerId = String(params[3] ?? "");
            const currentRev = String(params[4] ?? "");
            for (const r of vis) {
              if (r.state === "ready" && r.learner_id === learnerId && r.profile_revision !== currentRev) {
                r.state = "invalidated";
                r.invalidated_reason = reason;
                r.invalidated_at = new Date(dbNow());
                out.push({ reason });
              }
            }
            return { rows: out };
          }
          return { rows: out };
        }

        // 8. UPDATE invalidateMismatched (CASE ...)
        if (/UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now\(\), invalidated_reason = CASE/i.test(normalized)) {
          return { rows: [] };
        }

        // 8b. UPDATE bind the claimed session (bindReserveSession)
        if (/UPDATE lesson_reserve_items SET claimed_session_id = \$1::uuid/i.test(normalized)) {
          const sessionId = String(params[0]);
          const itemId = String(params[1]);
          const row = visibleRows(currentTenantRef.id).find(
            (r) => r.id === itemId && r.state === "claimed" && r.claimed_session_id === null,
          );
          if (!row) return { rows: [] };
          row.claimed_session_id = sessionId;
          return { rows: [{ id: row.id }] };
        }

        // 8c. UPDATE put one sessionless claim back (releaseReserveClaim)
        if (/UPDATE lesson_reserve_items SET state = 'ready', claimed_at = NULL, claim_request_key = NULL/i.test(normalized)) {
          const itemId = String(params[0]);
          const row = visibleRows(currentTenantRef.id).find(
            (r) => r.id === itemId && r.state === "claimed" && r.claimed_session_id === null,
          );
          if (!row) return { rows: [] };
          row.state = "ready";
          row.claimed_at = null;
          row.claim_request_key = null;
          return { rows: [] };
        }

        // 9. UPDATE release abandoned claims
        if (/UPDATE lesson_reserve_items r SET state = 'ready', claimed_at = NULL/i.test(normalized)) {
          return { rows: [] };
        }

        return { rows: [] };
      },
    };
    return handle;
  }

  return {
    db: makeHandle({ id: null }, false),
    rows,
    setTenantCalls,
  };
}

test("WS6 migration 0458 and constants satisfy D5, FORCE RLS, and WS4.8 constraints", () => {
  // Decision D5 lesson counts + backward-compatible aliases
  assert.equal(RESERVE_TARGET_LESSONS, 5);
  assert.equal(RESERVE_MIN_LESSONS, 3);
  assert.equal(RESERVE_TARGET_DAYS, 5);
  assert.equal(RESERVE_MIN_DAYS, 3);
  assert.ok(
    (RESERVE_INVALIDATION_REASONS as readonly string[]).includes("learner_context_digest_changed"),
    "RESERVE_INVALIDATION_REASONS must include learner_context_digest_changed",
  );

  // Migration 0458 SQL checks
  const migrationPath = path.join(REPO_ROOT, "packages/db/drizzle/0458_lesson_reserve_rls_force_and_context.sql");
  const migrationSql = readFileSync(migrationPath, "utf8");
  assert.match(migrationSql, /ALTER TABLE\s+"?lesson_reserve_items"?\s+FORCE ROW LEVEL SECURITY/i);
  assert.match(migrationSql, /ADD COLUMN IF NOT EXISTS\s+"?learner_context_digest"?\s+text/i);
  assert.match(migrationSql, /ON\s+"?lesson_reserve_items"?\s*\("?tenant_id"?,\s*"?learner_id"?,\s*"?state"?\)/i);
  assert.match(migrationSql, /learner_context_digest_changed/);

  // Drizzle journal registers 0458
  const journalPath = path.join(REPO_ROOT, "packages/db/drizzle/meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: Array<{ tag: string }> };
  assert.ok(
    journal.entries.some((e) => e.tag === "0458_lesson_reserve_rls_force_and_context"),
    "_journal.json must include 0458_lesson_reserve_rls_force_and_context",
  );
});

test("WS6.1 + D5: fill works in authored_only mode to target depth 5 lessons without calling model, and refills below target on claim trigger", async () => {
  const fake = createRlsEnforcingFakeDb({ tenants: [TENANT_A] });
  const cell = makeCell();
  const iepDigest = "sha256:maya-iep-accommodations-v1";
  let modelCalled = false;

  const fill1 = await fillShellReserve(
    fake.db,
    {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      subject: "Mathematics",
      profileRevision: "rev:prof-1",
      learnerContextDigest: iepDigest,
      cell,
      trigger: "enrollment",
      now: new Date("2026-11-30T12:00:00Z"),
    },
    {
      decision: AUTHORED_DECISION,
      generate: async () => {
        modelCalled = true;
        throw new Error("model must never be called in authored_only mode");
      },
    },
  );

  assert.equal(modelCalled, false);
  assert.equal(fill1.skipped, undefined);
  assert.equal(fill1.filled, 5);
  assert.equal(fill1.depth, 5);
  assert.equal(fake.rows.length, 5);
  assert.ok(fake.rows.every((r) => r.learner_context_digest === iepDigest));
  assert.ok(fake.rows.every((r) => r.state === "ready"));
  assert.ok(fake.setTenantCalls.includes(TENANT_A), "fillShellReserve must set app.tenant_id via withTenantContext");

  // Claim 1 lesson -> depth drops to 4 (still >= min 3, but < target 5).
  const claimed1 = await claimShellReserve(fake.db, {
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "nova",
    profileRevision: "rev:prof-1",
    learnerContextDigest: iepDigest,
    cell,
  });
  assert.ok(claimed1);
  assert.equal(fake.rows.filter((r) => r.state === "ready").length, 4);

  // Refill on "claim" trigger MUST top back up to 5 (not skip with above_floor!).
  const refill = await fillShellReserve(
    fake.db,
    {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      subject: "Mathematics",
      profileRevision: "rev:prof-1",
      learnerContextDigest: iepDigest,
      cell,
      trigger: "claim",
      now: new Date("2026-11-30T12:00:00Z"),
    },
    { decision: AUTHORED_DECISION },
  );
  assert.equal(refill.skipped, undefined);
  assert.equal(refill.filled, 1);
  assert.equal(refill.depth, 5);
  assert.equal(refill.totalDepth, 5);
  assert.equal(fake.rows.filter((r) => r.state === "ready").length, 5);
  assert.equal(new Set(fake.rows.filter((r) => r.state === "ready").map((r) => r.plan_day)).size, 5, "the refill takes a school day no ready row holds");
});

test("WS6 end-to-end: with model stubbed down and network cut, persona receives 5 personalized lessons from reserve", async () => {
  const fake = createRlsEnforcingFakeDb({ tenants: [TENANT_A] });
  const cell = makeCell();
  const iepDigest = "sha256:persona-maya-iep-v1";
  const templates = getTemplatesForTutor("nova");
  assert.ok(templates.length > 0);

  // Pre-fill 5 personalized reserve lessons in authored_only mode.
  const filled = await fillShellReserve(
    fake.db,
    {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      subject: "Mathematics",
      profileRevision: "rev:maya-1",
      learnerContextDigest: iepDigest,
      cell,
      trigger: "enrollment",
      now: new Date("2026-11-30T12:00:00Z"),
    },
    {
      decision: AUTHORED_DECISION,
      materializeAuthored: async ({ planDay, index }) => {
        const base: LessonTemplate = templates[index % templates.length]!;
        return {
          template: {
            ...base,
            lesson: {
              ...base.lesson,
              title: `Personalized Reserve Lesson ${index + 1} (${planDay})`,
            },
          },
          generationId: `certified:maya-ws2-v${index + 1}:${planDay}`,
          source: "certified_variant",
          qualityGateResult: {
            gateReceipts: {
              readability: { passed: true },
              grounding: { passed: true },
              safety: { passed: true },
              accommodations: { passed: true },
              allPassed: true,
              learnerContextDigest: iepDigest,
            },
          },
        };
      },
    },
  );
  assert.equal(filled.filled, 5);

  // Stub model down AND cut outbound network completely.
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("ENETUNREACH: network cut for WS6 offline reserve test");
  }) as typeof fetch;

  try {
    const servedTitles: string[] = [];
    const servedIds = new Set<string>();
    for (let i = 0; i < 5; i += 1) {
      const claimed = await claimShellReserve(fake.db, {
        tenantId: TENANT_A,
        learnerId: LEARNER_A,
        tutorSlug: "nova",
        profileRevision: "rev:maya-1",
        learnerContextDigest: iepDigest,
        cell,
      });
      assert.ok(claimed, `persona must receive reserve lesson #${i + 1} while model/network are down`);
      assert.equal(claimed.servingReceipt.origin, "reserve_generation");
      assert.equal(claimed.item.learnerContextDigest, iepDigest);
      assert.equal(servedIds.has(claimed.item.id), false, "each reserve lesson is served at most once");
      servedIds.add(claimed.item.id);
      servedTitles.push(claimed.template.lesson.title);
    }
    assert.equal(servedTitles.length, 5);
    assert.match(servedTitles[0]!, /Personalized Reserve Lesson 1/);
    assert.match(servedTitles[1]!, /Personalized Reserve Lesson 2/);
    assert.match(servedTitles[2]!, /Personalized Reserve Lesson 3/);
    assert.match(servedTitles[3]!, /Personalized Reserve Lesson 4/);
    assert.match(servedTitles[4]!, /Personalized Reserve Lesson 5/);

    // 6th claim returns null once all 5 lessons are consumed.
    const sixth = await claimShellReserve(fake.db, {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      profileRevision: "rev:maya-1",
      learnerContextDigest: iepDigest,
      cell,
    });
    assert.equal(sixth, null);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("WS4.8 + WS6.1: sweep keeps authored_only rows intact and invalidates rows when learnerContextDigest changes (IEP amendment)", async () => {
  const fake = createRlsEnforcingFakeDb({
    tenants: [TENANT_A],
    profileRevisions: { [TENANT_A]: "rev:prof-1" },
  });
  const cell = makeCell();
  let activeDigest = "sha256:iep-v1-before-amendment";

  await fillShellReserve(
    fake.db,
    {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      subject: "Mathematics",
      profileRevision: "rev:prof-1",
      learnerContextDigest: activeDigest,
      cell,
      trigger: "enrollment",
      now: new Date("2026-11-30T12:00:00Z"),
    },
    { decision: AUTHORED_DECISION },
  );
  assert.equal(fake.rows.filter((r) => r.state === "ready").length, 5);

  // Sweep in authored_only mode with unchanged digest -> ZERO invalidations (never serving_mode_changed!).
  const sweep1 = await sweepReserveOnce(fake.db, {
    tenantId: TENANT_A,
    decision: AUTHORED_DECISION,
    resolveLearnerContextDigest: async () => activeDigest,
  });
  assert.equal(sweep1.invalidated.serving_mode_changed ?? 0, 0, "authored_only must NOT invalidate on serving_mode_changed");
  assert.equal(sweep1.invalidated.learner_context_digest_changed ?? 0, 0);
  assert.equal(fake.rows.filter((r) => r.state === "ready").length, 5);

  // IEP is amended -> digest changes! Sweep MUST invalidate all 5 rows with learner_context_digest_changed.
  activeDigest = "sha256:iep-v2-after-amendment";
  const alerts: ReserveLowDepthAlert[] = [];
  const sweep2 = await sweepReserveOnce(fake.db, {
    tenantId: TENANT_A,
    decision: AUTHORED_DECISION,
    resolveLearnerContextDigest: async () => activeDigest,
    onLowDepthAlert: (alert) => alerts.push(alert),
  });
  assert.equal(sweep2.invalidated.learner_context_digest_changed, 5);
  assert.equal(fake.rows.filter((r) => r.state === "invalidated" && r.invalidated_reason === "learner_context_digest_changed").length, 5);
  assert.equal(fake.rows.filter((r) => r.state === "ready").length, 0);
  // Since ready depth dropped to 0 (< 3), low-depth alert must have fired!
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0]!.event, "reserve_depth_below_minimum");
  assert.equal(alerts[0]!.readyLessons, 0);
  assert.equal(alerts[0]!.minLessons, 3);
});

test("WS6.3 RLS enforcement (app_runtime semantics): unscoped query sees 0 rows while tenant-scoped fill, claim, and multi-tenant sweep succeed", async () => {
  const fake = createRlsEnforcingFakeDb({
    tenants: [TENANT_A, TENANT_B],
    profileRevisions: { [TENANT_A]: "rev:a1", [TENANT_B]: "rev:b1" },
  });
  const cellA = makeCell({ brainContext: { tenant_id: TENANT_A, learner_id: LEARNER_A } });
  const cellB = makeCell({ brainContext: { tenant_id: TENANT_B, learner_id: LEARNER_B } });

  // Fill for Tenant A and Tenant B (both via withTenantContext).
  const fillA = await fillShellReserve(
    fake.db,
    {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      subject: "Mathematics",
      profileRevision: "rev:a1",
      learnerContextDigest: "sha256:a-v1",
      cell: cellA,
      trigger: "enrollment",
      now: new Date("2026-11-30T12:00:00Z"),
    },
    { decision: AUTHORED_DECISION },
  );
  const fillB = await fillShellReserve(
    fake.db,
    {
      tenantId: TENANT_B,
      learnerId: LEARNER_B,
      tutorSlug: "nova",
      subject: "Mathematics",
      profileRevision: "rev:b1",
      learnerContextDigest: "sha256:b-v1",
      cell: cellB,
      trigger: "enrollment",
      now: new Date("2026-11-30T12:00:00Z"),
    },
    { decision: AUTHORED_DECISION },
  );
  assert.equal(fillA.filled, 5);
  assert.equal(fillB.filled, 5);
  assert.equal(fake.rows.length, 10);

  // Querying WITHOUT tenant context (simulating app_runtime with FORCE RLS) MUST return 0 rows!
  const unscoped = await fake.db.execute({ queryChunks: [{ value: ["SELECT * FROM lesson_reserve_items"] }] });
  assert.equal(unscoped.rows.length, 0, "unscoped query without app.tenant_id must return 0 rows under FORCE RLS");

  // Direct unscoped insert MUST fail with RLS violation 42501.
  await assert.rejects(
    () =>
      fake.db.insert({ [Symbol.for("drizzle:Name")]: "lesson_reserve_items" }).values({
        tenantId: TENANT_A,
        learnerId: LEARNER_A,
        tutorSlug: "nova",
        subject: "Mathematics",
        planDay: "2026-12-01",
      }),
    (err: any) => err?.code === "42501",
  );

  // Tenant-scoped claim works and never touches Tenant B's rows.
  const claimedA = await claimShellReserve(fake.db, {
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "nova",
    profileRevision: "rev:a1",
    learnerContextDigest: "sha256:a-v1",
    cell: cellA,
  });
  assert.ok(claimedA);
  assert.equal(claimedA.item.tenantId, TENANT_A);
  assert.equal(fake.rows.filter((r) => r.tenant_id === TENANT_B && r.state === "ready").length, 5);

  // Multi-tenant sweep iterates BOTH tenants and runs each inside withTenantContext!
  fake.setTenantCalls.length = 0;
  const sweep = await sweepReserveOnce(fake.db, {
    decision: AUTHORED_DECISION,
    resolveLearnerContextDigest: async (_tx, tId) => (tId === TENANT_A ? "sha256:a-v1" : "sha256:b-v2-changed"),
  });
  assert.equal(sweep.tenantsSwept, 2);
  assert.ok(fake.setTenantCalls.includes(TENANT_A), "sweep must set app.tenant_id for Tenant A");
  assert.ok(fake.setTenantCalls.includes(TENANT_B), "sweep must set app.tenant_id for Tenant B");
  // Tenant A's remaining 4 rows stay ready; Tenant B's 5 rows are invalidated because Tenant B's digest changed.
  assert.equal(fake.rows.filter((r) => r.tenant_id === TENANT_A && r.state === "ready").length, 4);
  assert.equal(fake.rows.filter((r) => r.tenant_id === TENANT_B && r.state === "invalidated").length, 5);
  assert.equal(sweep.invalidated.learner_context_digest_changed, 5);
});

test("Staging 1270: a claimed reserve lesson binds its session and releases under FORCE RLS from an unscoped session transaction", async () => {
  const fake = createRlsEnforcingFakeDb({ tenants: [TENANT_A], profileRevisions: { [TENANT_A]: "rev:a1" } });
  const cellA = makeCell({ brainContext: { tenant_id: TENANT_A, learner_id: LEARNER_A } });
  await fillShellReserve(
    fake.db,
    {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      subject: "Mathematics",
      profileRevision: "rev:a1",
      learnerContextDigest: "sha256:a-v1",
      cell: cellA,
      trigger: "enrollment",
      now: new Date("2026-11-30T12:00:00Z"),
    },
    { decision: AUTHORED_DECISION },
  );
  const match = {
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "nova",
    profileRevision: "rev:a1",
    learnerContextDigest: "sha256:a-v1",
    cell: cellA,
  };

  const served = await claimShellReserve(fake.db, match);
  assert.ok(served);
  const sessionId = randomUUID();
  // The session-create transaction carries no app.tenant_id of its own: an
  // unscoped bind (what prepare did before tenantId became required) sees no row.
  const unscoped = await fake.db.transaction((tx: any) => bindReserveSession(tx, served.item.id, sessionId, undefined as any));
  assert.equal(unscoped, false);
  const bound = await fake.db.transaction((tx: any) => bindReserveSession(tx, served.item.id, sessionId, TENANT_A));
  assert.equal(bound, true, "the bind must see the claimed row, or prepare throws RESERVE_JOINED");
  assert.equal(await boundReserveSession(fake.db, served.item.id, TENANT_A), sessionId);

  const abandoned = await claimShellReserve(fake.db, match);
  assert.ok(abandoned);
  await releaseReserveClaim(fake.db, abandoned.item.id, TENANT_A);
  const released = fake.rows.find((r) => r.id === abandoned.item.id);
  assert.equal(released?.state, "ready", "an abandoned claim must go back to ready, not stay claimed forever");
  assert.equal(released?.claim_request_key, null);
});

test("STU-01: authored_only fills no studio reserve rows and creates no studio assignments", async () => {
  const fake = createRlsEnforcingFakeDb({ tenants: [TENANT_A], studioAssignments: [] });
  let resolved = 0;
  const res = await fillStudioReserve(
    fake.db,
    { tenantId: TENANT_A, learnerId: LEARNER_A, trigger: "enrollment", learnerContextDigest: "sha256:studio-iep-v1", now: new Date("2026-12-01T12:00:00Z") },
    { decision: AUTHORED_DECISION, resolve: async () => { resolved += 1; return { ok: false } as any; } },
  );
  assert.equal(res.skipped, "not_llm_required");
  assert.equal(res.filled, 0);
  assert.equal(resolved, 0, "no plan is resolved for a studio that cannot serve");
  assert.equal(fake.rows.length, 0);
});

test("STU-03: an authored_only sweep invalidates hollow studio rows and keeps lesson-shell rows", async () => {
  const fake = createRlsEnforcingFakeDb({ tenants: [TENANT_A], profileRevisions: { [TENANT_A]: "rev:prof-1" } });
  const digest = "sha256:iep-v1";
  await fillShellReserve(
    fake.db,
    { tenantId: TENANT_A, learnerId: LEARNER_A, tutorSlug: "nova", subject: "Mathematics", profileRevision: "rev:prof-1", learnerContextDigest: digest, cell: makeCell(), trigger: "enrollment", now: new Date("2026-11-30T12:00:00Z") },
    { decision: AUTHORED_DECISION },
  );
  assert.equal(fake.rows.length, 5);
  fake.rows.push({ ...fake.rows[0]!, id: "studio-hollow-1", format: "lesson_studio_v1", state: "ready" });
  const sweep = await sweepReserveOnce(fake.db, { tenantId: TENANT_A, decision: AUTHORED_DECISION, resolveLearnerContextDigest: async () => digest });
  assert.equal(sweep.invalidated.serving_mode_changed, 1);
  assert.equal(fake.rows.find((r) => r.id === "studio-hollow-1")!.state, "invalidated");
  assert.equal(fake.rows.filter((r) => r.format === "lesson_shell" && r.state === "ready").length, 5);
});

test("WS6.6 emitReserveDepthMetrics alerts when active learner drops below RESERVE_MIN_LESSONS (3)", async () => {
  const fake = createRlsEnforcingFakeDb({ tenants: [TENANT_A] });
  const cell = makeCell();

  await fillShellReserve(
    fake.db,
    {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      subject: "Mathematics",
      profileRevision: "rev:1",
      learnerContextDigest: "sha256:d1",
      cell,
      trigger: "enrollment",
      now: new Date("2026-11-30T12:00:00Z"),
    },
    { decision: AUTHORED_DECISION },
  );

  // At depth 5 (the target) -> healthy, zero alerts.
  const alertsHealthy: ReserveLowDepthAlert[] = [];
  const m1 = await emitReserveDepthMetrics(fake.db, {
    tenantId: TENANT_A,
    onLowDepthAlert: (a) => alertsHealthy.push(a),
  });
  assert.equal(alertsHealthy.length, 0);
  assert.equal(m1.observed[0]!.readyLessons, 5);
  assert.equal(m1.observed[0]!.belowMinimum, false);

  // Claim 2 lessons -> depth 3, exactly RESERVE_MIN_LESSONS: below target, not below the floor, no alert.
  await claimShellReserve(fake.db, {
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "nova",
    profileRevision: "rev:1",
    learnerContextDigest: "sha256:d1",
    cell,
  });
  await claimShellReserve(fake.db, {
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "nova",
    profileRevision: "rev:1",
    learnerContextDigest: "sha256:d1",
    cell,
  });

  const alertsAtFloor: ReserveLowDepthAlert[] = [];
  const mFloor = await emitReserveDepthMetrics(fake.db, {
    tenantId: TENANT_A,
    onLowDepthAlert: (a) => alertsAtFloor.push(a),
  });
  assert.equal(mFloor.observed[0]!.readyLessons, 3);
  assert.equal(mFloor.observed[0]!.belowMinimum, false);
  assert.equal(alertsAtFloor.length, 0);

  // Claim 1 more -> depth drops to 2 (< RESERVE_MIN_LESSONS = 3) -> alert fires!
  await claimShellReserve(fake.db, {
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "nova",
    profileRevision: "rev:1",
    learnerContextDigest: "sha256:d1",
    cell,
  });

  const alertsLow: ReserveLowDepthAlert[] = [];
  const m2 = await emitReserveDepthMetrics(fake.db, {
    tenantId: TENANT_A,
    onLowDepthAlert: (a) => alertsLow.push(a),
  });
  assert.equal(m2.observed[0]!.readyLessons, 2);
  assert.equal(m2.observed[0]!.belowMinimum, true);
  assert.equal(alertsLow.length, 1);
  assert.equal(alertsLow[0]!.event, "reserve_depth_below_minimum");
  assert.equal(alertsLow[0]!.readyLessons, 2);
  assert.equal(alertsLow[0]!.minLessons, 3);
  assert.equal(alertsLow[0]!.targetLessons, 5);

  // The gauge the LessonReserveDepthLow alert and the Phase A evidence query
  // read: exported WITHOUT a service prefix, labelled by subject and measure
  // only (no tenant or learner id), with the lowest single-pair depth.
  assert.deepEqual(m2.subjects, [{ subject: "Mathematics", readyItems: 2, pairs: 1, pairsBelowFloor: 1, minReadyLessons: 2 }]);
  const exposition = exportMetrics();
  assert.match(exposition, /^lesson_reserve_depth\{measure="pairs_below_floor",subject="Mathematics"\} 1$/m);
  assert.match(exposition, /^lesson_reserve_depth\{measure="min_ready_lessons",subject="Mathematics"\} 2$/m);
  assert.doesNotMatch(exposition, /learning_svc_lesson_reserve_depth/);
  assert.doesNotMatch(exposition, new RegExp(LEARNER_A));
  // The repo's alert rule reads the series this service exports.
  const rules = readFileSync(path.join(REPO_ROOT, "infra/prometheus/staging-platform-works-alerts.yaml"), "utf8");
  const rule = /- alert: LessonReserveDepthLow\n\s+expr: \|\n\s+(.+)\n/.exec(rules);
  assert.ok(rule, "LessonReserveDepthLow rule present");
  assert.match(rule[1]!, /\blesson_reserve_depth\{measure="pairs_below_floor"\}/);
  assert.doesNotMatch(rule[1]!, /learning_svc_lesson_reserve_depth|tenant_id/);

  // A second learner at depth 5 in the same subject: the sum rises, the minimum does not.
  await fillShellReserve(
    fake.db,
    {
      tenantId: TENANT_A,
      learnerId: LEARNER_B,
      tutorSlug: "nova",
      subject: "Mathematics",
      profileRevision: "rev:1",
      learnerContextDigest: "sha256:d2",
      cell,
      trigger: "enrollment",
      now: new Date("2026-11-30T12:00:00Z"),
    },
    { decision: AUTHORED_DECISION },
  );
  const m3 = await emitReserveDepthMetrics(fake.db, { tenantId: TENANT_A });
  assert.deepEqual(m3.subjects, [{ subject: "Mathematics", readyItems: 7, pairs: 2, pairsBelowFloor: 1, minReadyLessons: 2 }]);
});

test("WS6.5 web service worker reserve script and client wrapper enforce TTL expiry, gate receipts, and PURGE_LEARNER_RESERVE", async () => {
  const swScript = readFileSync(path.join(REPO_ROOT, "apps/web/public/sw-lesson-reserve.js"), "utf8");
  assert.match(swScript, /PURGE_LEARNER_RESERVE/);
  assert.match(swScript, /X-Aivo-Reserve-Expires-At/);
  assert.match(swScript, /CACHE_RESERVE_ENVELOPES/);
  assert.match(swScript, /service-worker-cache/);

  const webSw = await import(path.join(REPO_ROOT, "apps/web/src/lib/offline/reserveServiceWorker.ts"));
  const nowMs = Date.parse("2026-11-27T12:00:00Z");

  const validEnv = {
    envelopeId: "web-env-1",
    reserveItemId: "rsv-web-1",
    tenantId: TENANT_A,
    learnerId: LEARNER_A,
    tutorSlug: "nova",
    subject: "Mathematics",
    objectiveId: "MATH.7.RP.A.1",
    deliveryLevel: "4",
    gradeTarget: "7",
    learnerContextDigest: "sha256:web-iep-1",
    title: "Offline Web Lesson",
    steps: [{ id: "s1", kind: "welcome" }],
    accommodationsApplied: ["read_aloud"],
    gateReceipts: { allPassed: true, readability: { passed: true } },
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + webSw.DEFAULT_WEB_RESERVE_TTL_MS).toISOString(),
  };

  assert.equal(webSw.isWebReserveEnvelopeValid(validEnv, { nowMs }), true);
  assert.equal(
    webSw.isWebReserveEnvelopeValid({ ...validEnv, gateReceipts: null }, { nowMs }),
    false,
    "envelope without passing gateReceipts must be rejected",
  );
  assert.equal(
    webSw.isWebReserveEnvelopeValid(validEnv, { nowMs: nowMs + webSw.DEFAULT_WEB_RESERVE_TTL_MS + 1000 }),
    false,
    "expired envelope must be rejected",
  );

  // Mock worker controller exercising CACHE_RESERVE_ENVELOPES -> GET -> PURGE_LEARNER_RESERVE
  const cachedByLearner = new Map<string, any[]>();
  const mockWorker = {
    postMessage(msg: any, transfer?: Transferable[]) {
      const port = transfer?.[0] as unknown as MessagePort | undefined;
      if (msg.type === "CACHE_RESERVE_ENVELOPES") {
        cachedByLearner.set(msg.learnerId, msg.envelopes);
        port?.postMessage({ ok: true, cachedCount: msg.envelopes.length });
      } else if (msg.type === "GET_CACHED_RESERVE_ENVELOPE") {
        const list = cachedByLearner.get(msg.learnerId) ?? [];
        port?.postMessage({ ok: list.length > 0, envelope: list[0] ?? null });
      } else if (msg.type === "PURGE_LEARNER_RESERVE") {
        const count = msg.learnerId ? (cachedByLearner.get(msg.learnerId)?.length ?? 0) : cachedByLearner.size;
        if (msg.learnerId) cachedByLearner.delete(msg.learnerId);
        else cachedByLearner.clear();
        port?.postMessage({ ok: true, purgedCount: count });
      }
    },
  };

  const cached = await webSw.cacheReserveEnvelopesInWorker(
    { learnerId: LEARNER_A, envelopes: [validEnv], nowMs },
    mockWorker,
  );
  assert.equal(cached.ok, true);
  assert.equal(cached.cachedCount, 1);

  const loaded = await webSw.getCachedReserveEnvelopeFromWorker(
    { learnerId: LEARNER_A, expectedContextDigest: "sha256:web-iep-1", nowMs },
    mockWorker,
  );
  assert.equal(loaded?.envelopeId, "web-env-1");

  const purged = await webSw.purgeLearnerReserveInWorker(LEARNER_A, mockWorker);
  assert.equal(purged.ok, true);
  assert.equal(purged.purgedCount, 1);

  const afterPurge = await webSw.getCachedReserveEnvelopeFromWorker(
    { learnerId: LEARNER_A, nowMs },
    mockWorker,
  );
  assert.equal(afterPurge, null);
});

test("WS6.3 + postgres.js savepoint: claimReserveItem isolates 23505 in tx.transaction() so outer scope commits joined claim", async () => {
  const winnerRow = {
    id: randomUUID(),
    tenant_id: TENANT_A,
    learner_id: LEARNER_A,
    tutor_slug: "nova",
    subject: "Mathematics",
    format: "lesson_shell",
    skill_code: "MATH.7.RP.A.1",
    objective_id: "MATH.7.RP.A.1",
    grade_target: "7",
    delivery_level: "4",
    rubric_version: "r1",
    prompt_version: "p1",
    model_policy_version: "mp1",
    safety_policy_version: "sp1",
    profile_revision: "rev-1",
    learner_context_digest: "sha256:ctx",
    grounding_key: "g1",
    plan_day: "2026-11-27",
    state: "claimed",
    generation_id: randomUUID(),
    script: {},
    quality_gate_result: {},
    content_hash: "h1",
    metering: {},
    claim_request_key: "idem-race-1",
    claimed_session_id: null,
    claimed_at: new Date().toISOString(),
    invalidated_reason: null,
    invalidated_at: null,
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  };

  let nestedSavepointCalls = 0;
  let outerQueryCount = 0;
  let selectClaimedCalls = 0;

  // Mimics postgres.js `scope()`: any error rejected directly by the outer `tx`
  // latches `outerUncaughtError` and re-throws on commit even if caught in JS,
  // whereas `tx.transaction()` opens an isolated sub-scope (client.savepoint).
  const db = {
    async transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      let outerUncaughtError: unknown;
      const makeTx = (isSubScope: boolean): any => ({
        async execute(query: any) {
          const chunks = query?.queryChunks ?? [];
          const text = chunks
            .map((c: any) => (Array.isArray(c?.value) ? c.value.join("") : ""))
            .join(" ");
          if (!isSubScope) outerQueryCount += 1;
          if (/UPDATE lesson_reserve_items SET state = 'claimed'/i.test(text)) {
            const err = Object.assign(new Error("duplicate key value violates unique constraint"), {
              code: "23505",
              constraint: "uq_lesson_reserve_claim_request",
            });
            if (!isSubScope && !outerUncaughtError) outerUncaughtError = err;
            throw err;
          }
          if (/SELECT \* FROM lesson_reserve_items/i.test(text)) {
            selectClaimedCalls += 1;
            // First check before UPDATE sees nothing (concurrent winner not yet committed);
            // post-23505 check sees the winner's committed claim.
            return selectClaimedCalls >= 2 ? [winnerRow] : [];
          }
          return [];
        },
        async transaction<U>(subFn: (subTx: any) => Promise<U>): Promise<U> {
          nestedSavepointCalls += 1;
          return subFn(makeTx(true));
        },
      });
      const res = await fn(makeTx(false));
      if (outerUncaughtError) throw outerUncaughtError;
      return res;
    },
  };

  const claimed = await claimReserveItem(
    db,
    {
      tenantId: TENANT_A,
      learnerId: LEARNER_A,
      tutorSlug: "nova",
      format: "lesson_shell",
      profileRevision: "rev-1",
      learnerContextDigest: "sha256:ctx",
      gradeTarget: "7",
      deliveryLevel: "4",
      objectiveId: "MATH.7.RP.A.1",
      groundingKey: "g1",
      rubricVersion: "r1",
      promptVersion: "p1",
      modelPolicyVersion: "mp1",
      safetyPolicyVersion: "sp1",
    },
    { requestKey: "idem-race-1" },
  );

  assert.equal(nestedSavepointCalls, 1, "claim UPDATE must execute inside tx.transaction() savepoint");
  assert.ok(outerQueryCount >= 3, "outer transaction runs SET LOCAL, pre-check, invalidation, and post-23505 join");
  assert.equal(claimed?.joined, true);
  assert.equal(claimed?.item.id, winnerRow.id);
});

