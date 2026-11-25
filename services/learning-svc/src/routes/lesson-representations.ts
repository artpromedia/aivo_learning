/**
 * P4 (D01 handoff) — `representation.v1`:
 *
 *   GET  /api/learning/lesson-shell/:sessionId/representations          offers
 *   POST /api/learning/lesson-shell/:sessionId/representations         request
 *   GET  /api/learning/lesson-shell/:sessionId/representations/:requestId
 *   POST /api/learning/lesson-shell/:sessionId/representations/:requestId/apply
 *
 * Ownership per the binding rulings
 * (docs/release/2026-10-30-representation-scoring-contract-decisions.md):
 * learning-svc owns the lesson — position, offers, durable receipts,
 * versions and the ATOMIC apply through the canonical shell state under the
 * same row lock every shell writer uses. tutor-svc owns the constraints:
 * generation is delegated to it as a named internal service call
 * (`x-internal-service`), where the SAME `resolveInterestContext`
 * stop/pause/caution/fatigue engine the planner uses decides theming — this
 * service never re-reads interest/sensory stores and re-decides.
 *
 * Content sources are AUTHORED, reviewed step material only (prompt,
 * simplePrompt, `anotherWay` via `effectiveScaffolds`, the step's visual,
 * readAloud) — the same sources `composeAdaptation` reads. No model composes
 * learner copy on this path. A delivered revision becomes live only on
 * atomic apply; `planVersion` is the lesson-shell adaptive ledger's version
 * and `contentVersion` is exactly the served value the quarantine probe
 * consumes, so a quarantined revision can never be delivered or re-applied.
 *
 * Idempotency: `requestId` follows the lesson-shell attempt-key rules
 * (1–128 chars, no whitespace/colon). Same key + same body replays the
 * durable receipt; same key + different body is 409 `idempotency_conflict`.
 * The receipt row is also the restart-recovery source: the offers read
 * exposes the newest non-terminal request (id + original body) for the
 * scope, so a recovering client resumes instead of minting a twin.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { createHash, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, desc, eq, lt } from "drizzle-orm";
import { lessonRepresentationRequests, lessonSessions } from "@aivo/db";
import {
  adaptiveLedgerOf,
  effectiveScaffolds,
  projectStepForClient,
  type Step,
} from "@aivo/lesson-shell";
import { emitLessonAudit } from "../lib/audit.js";
import { requireLearnerAccess } from "../lib/tenant.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";
import { lookupGoverningProfile } from "../services/governing-profile-lookup.js";
import { activeQuarantinesFor } from "../services/corrections/quarantine.js";
import { servedContentVersion } from "../services/mastery-observation-contract.js";
import { shellOf, withLockedShell } from "./lesson-shell.js";

export const REPRESENTATION_CONTRACT = "representation.v1" as const;

const KINDS = [
  "nature_example",
  "plain_example",
  "another_example",
  "show_me",
  "read_aloud",
  "break",
] as const;
const GENERATABLE = new Set(["nature_example", "plain_example", "another_example"]);
const RESPONSE_METHODS = ["tap", "voice", "type", "move", "aac", "switch", "partner", "look"] as const;
const REQUEST_ID_RE = /^[^\s:]{1,128}$/;
const LOOSE = { type: "object", additionalProperties: true } as const;
/** A pending row older than this is a crashed generation — the exact-body
 *  replay may re-run it (a fresh pending is returned as-is, so a concurrent
 *  duplicate never generates twice). */
const PENDING_RETRY_AFTER_MS = 30_000;
export const GENERATE_TIMEOUT_MS = 6_000;

interface Binding {
  stepId: string;
  stepIndex: number;
  objectiveRole: "target" | "prerequisite_bridge" | null;
  objectiveDigest: string;
}

type GenerateOutcome =
  | { ok: true; presentation: { prompt: string; visual: unknown; narration: { text: string }; themeSlug: string | null } }
  | { ok: false; code: string; retryable: boolean; alternatives: string[]; offersReason?: string | null }
  | { ok: false; unreachable: true };

type ProbeOutcome =
  | { ok: true; offers: Array<{ kind: string; available: boolean; unavailableReason: string | null }> }
  | { ok: false };

export interface RepresentationDeps {
  /** Injectable tutor-svc egress (tests); default: HTTP via TUTOR_SVC_URL. */
  generate?: (input: Record<string, unknown>) => Promise<GenerateOutcome>;
  probe?: (input: Record<string, unknown>) => Promise<ProbeOutcome>;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function canonicalBodyDigest(body: {
  requestId: string;
  stepId: string;
  planVersion: number;
  contentVersion: string;
  kind: string;
}): string {
  return sha256(
    JSON.stringify([body.requestId, body.stepId, body.planVersion, body.contentVersion, body.kind]),
  );
}

/** tutor-svc egress, same honest-failure contract as agentic-discovery. */
async function callTutorGenerate(payload: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const base = (process.env.TUTOR_SVC_URL ?? "").trim().replace(/\/+$/, "") || null;
  const token =
    internalSenderSecret("INTERNAL_SERVICE_TOKEN");
  if (!base || !token) return null;
  try {
    const res = await fetch(`${base}/api/internal/tutor/representations/generate`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-token": token,
        "x-internal-service": "learning-svc",
        accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

function defaultGenerate(): NonNullable<RepresentationDeps["generate"]> {
  return async (input) => {
    const body = await callTutorGenerate({ ...input, mode: "generate" });
    if (!body) return { ok: false, unreachable: true };
    if (body.ok === true && body.presentation && typeof body.presentation === "object") {
      return { ok: true, presentation: body.presentation as never };
    }
    return {
      ok: false,
      code: typeof body.code === "string" ? body.code : "content_unavailable",
      retryable: body.retryable === true,
      alternatives: Array.isArray(body.alternatives) ? body.alternatives.filter((a) => typeof a === "string") : [],
      offersReason: typeof body.offersReason === "string" ? body.offersReason : null,
    };
  };
}

function defaultProbe(): NonNullable<RepresentationDeps["probe"]> {
  return async (input) => {
    const body = await callTutorGenerate({ ...input, mode: "probe" });
    if (!body || !Array.isArray(body.offers)) return { ok: false };
    return { ok: true, offers: body.offers as never };
  };
}

function bindingFor(lesson: { skillCode?: string; objective?: string; steps: Step[] }, step: Step, stepIndex: number): Binding {
  const objectiveRole =
    step.objectiveRole === "bridge" ? "prerequisite_bridge" : step.objectiveRole === "target" ? "target" : null;
  return {
    stepId: step.id,
    stepIndex,
    objectiveRole,
    objectiveDigest: sha256(
      `${lesson.skillCode ?? ""}|${lesson.objective ?? ""}|${step.id}|${stepIndex}`,
    ).slice(0, 24),
  };
}

function profileStatusOf(lookup: { status: string }): { status: "current" | "stale" | "withdrawn" | "missing"; asOf: string | null } {
  switch (lookup.status) {
    case "approved":
      return { status: "current", asOf: new Date().toISOString() };
    case "authority_withdrawn":
      return { status: "withdrawn", asOf: null };
    case "temporarily_unavailable":
      return { status: "stale", asOf: null };
    default:
      return { status: "missing", asOf: null };
  }
}

/** The wire receipt for one durable request row. */
function receiptOf(row: Record<string, any>): Record<string, unknown> {
  const base: Record<string, unknown> = {
    contractVersion: REPRESENTATION_CONTRACT,
    requestId: row.requestId,
    sessionId: row.lessonSessionId,
    stepId: row.stepId,
    kind: row.kind,
    basePlanVersion: row.basePlanVersion,
    contentVersion: row.contentVersion,
    status: row.status,
  };
  if (row.status === "pending") base.pollAfterMs = 1000;
  if ((row.status === "failed" || row.status === "refused") && row.failure) base.failure = row.failure;
  if ((row.status === "delivered" || row.status === "applied") && row.delivery) base.delivery = row.delivery;
  return base;
}

/** Media for a delivery: every part bound to this one revision. */
function mediaFor(serverStep: Step, narrationText: string): Record<string, unknown> {
  const visual = serverStep.visual as { type?: string; caption?: string } | undefined;
  const altFromPrompt = (serverStep.prompt ?? "").slice(0, 160) || "The step, shown another way";
  const mediaVisual =
    visual?.type === "scene"
      ? { kind: "scene", altDescription: visual.caption || altFromPrompt }
      : visual
        ? { kind: "diagram", altDescription: altFromPrompt }
        : { kind: "scene", altDescription: altFromPrompt };
  return {
    visual: mediaVisual,
    narration: { text: narrationText },
    responseActivity: { stepKind: serverStep.kind, responseMethods: ["tap"] },
  };
}

export function registerLessonRepresentationRoutes(
  app: FastifyInstance,
  db: any,
  deps: RepresentationDeps = {},
): void {
  const generate = deps.generate ?? defaultGenerate();
  const probe = deps.probe ?? defaultProbe();

  /** Session + shell + step scope shared by every route. Replies on denial. */
  async function loadScope(
    request: any,
    reply: any,
    sessionId: string,
    action: "read" | "write",
  ): Promise<null | {
    row: any;
    shell: NonNullable<ReturnType<typeof shellOf>>;
    tenantId: string;
    learnerId: string;
  }> {
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) {
      reply.code(404).send({ error: "Session not found", code: "session_not_found" });
      return null;
    }
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, action);
    if (!access) return null;
    // Discovery release: no representation offered, generated or applied
    // before discovery is complete.
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, row.learnerId)) return null;
    const shell = shellOf(row);
    if (!shell) {
      reply.code(409).send({ error: "not_a_lesson_shell_session", code: "not_a_lesson_shell_session" });
      return null;
    }
    return { row, shell, tenantId: access.tenantId, learnerId: row.learnerId };
  }

  /** Step + version checks shared by offers and request. Replies on denial. */
  function resolveStep(
    reply: any,
    shell: NonNullable<ReturnType<typeof shellOf>>,
    stepId: string,
    planVersion: number,
  ): null | { step: Step; stepIndex: number; binding: Binding; contentVersion: string } {
    const ledger = adaptiveLedgerOf(shell.state as any);
    if (planVersion !== ledger.planVersion) {
      reply.code(409).send({
        error: "the plan moved since this scope was read",
        code: "plan_version_conflict",
        currentPlanVersion: ledger.planVersion,
      });
      return null;
    }
    const steps = (shell.lesson?.steps ?? []) as Step[];
    const stepIndex = steps.findIndex((s) => s.id === stepId);
    if (stepIndex < 0) {
      reply.code(409).send({ error: "this step is not in the current plan", code: "stale_step" });
      return null;
    }
    const step = steps[stepIndex]!;
    return {
      step,
      stepIndex,
      binding: bindingFor(shell.lesson as any, step, stepIndex),
      contentVersion: servedContentVersion(steps as unknown[]),
    };
  }

  function sourcesOf(step: Step): Record<string, unknown> {
    const scaffolds = effectiveScaffolds(step as any);
    return {
      prompt: step.prompt ?? "",
      simplePrompt: step.simplePrompt ?? null,
      anotherWay: scaffolds.anotherWay ?? null,
      readAloud: step.readAloud ?? null,
      stepKind: step.kind,
      visual: step.visual ?? null,
    };
  }

  // ── Offers. ────────────────────────────────────────────────────────────────
  app.get(
    "/api/learning/lesson-shell/:sessionId/representations",
    {
      schema: {
        tags: ["LessonShell"],
        operationId: "getRepresentationOffers",
        summary: "Representation offers for one step (representation.v1)",
        response: { 200: LOOSE, 401: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE },
      },
    },
    async (request, reply) => {
      const { sessionId } = request.params as { sessionId: string };
      const query = (request.query ?? {}) as Record<string, string | undefined>;
      const stepId = typeof query.stepId === "string" ? query.stepId : "";
      const planVersion = Number.parseInt(String(query.planVersion ?? ""), 10);
      if (!stepId || !Number.isInteger(planVersion) || planVersion < 0) {
        return reply.code(422).send({ error: "stepId and planVersion are required", code: "validation" });
      }
      const scope = await loadScope(request, reply, sessionId, "read");
      if (!scope) return;
      const resolved = resolveStep(reply, scope.shell, stepId, planVersion);
      if (!resolved) return;

      const profileLookup = await lookupGoverningProfile(db, {
        tenantId: scope.tenantId,
        learnerId: scope.learnerId,
      });
      const profile = profileStatusOf(profileLookup);
      const sources = sourcesOf(resolved.step);

      // The constraint engine's availability (stop/pause/caution/fatigue) —
      // from tutor-svc, never re-decided here. Unreachable → unavailable.
      let offers: Array<{ kind: string; available: boolean; unavailableReason: string | null }>;
      if (profile.status === "withdrawn") {
        offers = [...GENERATABLE].map((kind) => ({ kind, available: false, unavailableReason: "profile_withdrawn" }));
      } else {
        const probed = await probe({
          tenantId: scope.tenantId,
          learnerId: scope.learnerId,
          tutorSlug: scope.shell.tutorSlug,
          sources,
        });
        offers = probed.ok
          ? probed.offers.filter((o) => GENERATABLE.has(o.kind))
          : [...GENERATABLE].map((kind) => ({ kind, available: false, unavailableReason: "content_unavailable" }));
      }
      // Access supports ride existing shell affordances; `break` is always a
      // real option. They are OFFERS here — their delivery stays on the
      // existing support paths, never a generated revision.
      const scaffolds = effectiveScaffolds(resolved.step as any);
      offers.push(
        { kind: "show_me", available: Boolean(scaffolds.anotherWay || scaffolds.hints.length), unavailableReason: scaffolds.anotherWay || scaffolds.hints.length ? null : "not_supported_for_step" },
        { kind: "read_aloud", available: true, unavailableReason: null },
        { kind: "break", available: true, unavailableReason: null },
      );

      // Restart recovery: the newest non-terminal request in this scope, with
      // its ORIGINAL body, so a recovering client resumes the same receipt.
      const [open] = await db
        .select()
        .from(lessonRepresentationRequests)
        .where(and(eq(lessonRepresentationRequests.lessonSessionId, sessionId), eq(lessonRepresentationRequests.stepId, stepId)))
        .orderBy(desc(lessonRepresentationRequests.createdAt))
        .limit(1);
      const openRow = open && (open.status === "pending" || open.status === "delivered") ? open : null;
      const [applied] = await db
        .select()
        .from(lessonRepresentationRequests)
        .where(
          and(
            eq(lessonRepresentationRequests.lessonSessionId, sessionId),
            eq(lessonRepresentationRequests.stepId, stepId),
            eq(lessonRepresentationRequests.status, "applied"),
          ),
        )
        .orderBy(desc(lessonRepresentationRequests.appliedAt))
        .limit(1);
      const appliedDelivery = (applied?.delivery ?? null) as { representationId?: string; revisionId?: string } | null;

      return {
        contractVersion: REPRESENTATION_CONTRACT,
        sessionId,
        stepId,
        planVersion,
        contentVersion: resolved.contentVersion,
        stepBinding: resolved.binding,
        profile,
        offers,
        responseMethods: RESPONSE_METHODS.map((method) => ({ method, compatible: true })),
        current: {
          representationId: appliedDelivery?.representationId ?? null,
          revisionId: appliedDelivery?.revisionId ?? null,
          kind: applied?.kind ?? null,
        },
        pending: openRow
          ? {
              requestId: openRow.requestId,
              status: openRow.status,
              body: {
                requestId: openRow.requestId,
                stepId: openRow.stepId,
                planVersion: openRow.basePlanVersion,
                contentVersion: openRow.contentVersion,
                kind: openRow.kind,
              },
            }
          : null,
      };
    },
  );

  // ── Request. ───────────────────────────────────────────────────────────────
  app.post(
    "/api/learning/lesson-shell/:sessionId/representations",
    {
      schema: {
        tags: ["LessonShell"],
        operationId: "requestRepresentation",
        summary: "Request a representation for one step (representation.v1)",
        body: LOOSE,
        response: { 200: LOOSE, 401: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE, 503: LOOSE },
      },
    },
    async (request, reply) => {
      const { sessionId } = request.params as { sessionId: string };
      const body = (request.body ?? {}) as Record<string, unknown>;
      const requestId = typeof body.requestId === "string" ? body.requestId : "";
      const stepId = typeof body.stepId === "string" ? body.stepId : "";
      const planVersion = typeof body.planVersion === "number" ? body.planVersion : NaN;
      const contentVersion = typeof body.contentVersion === "string" ? body.contentVersion : "";
      const kind = typeof body.kind === "string" ? body.kind : "";
      if (!REQUEST_ID_RE.test(requestId)) {
        return reply.code(422).send({ error: "requestId must be 1-128 chars with no whitespace or colon", code: "validation" });
      }
      if (!stepId || !Number.isInteger(planVersion) || planVersion < 0 || !contentVersion) {
        return reply.code(422).send({ error: "stepId, planVersion and contentVersion are required", code: "validation" });
      }
      if (!(KINDS as readonly string[]).includes(kind)) {
        return reply.code(422).send({ error: "unknown representation kind", code: "validation" });
      }
      const scope = await loadScope(request, reply, sessionId, "write");
      if (!scope) return;
      // Attribution: who asked (D01 requestedBy vocabulary). The learner's
      // own token is "learner"; any authorized adult in the circle is
      // "adult" — recorded on the durable receipt and the adult explanation.
      const caller = (request as { auth?: { sub?: string; role?: string } }).auth ?? {};
      const requestedBy = String(caller.role ?? "").toUpperCase() === "LEARNER" ? "learner" : "adult";

      const digest = canonicalBodyDigest({ requestId, stepId, planVersion, contentVersion, kind });
      const replayOrConflict = (row: any) => {
        if (row.bodySha256 !== digest) {
          return reply.code(409).send({
            error: "this requestId was already used with a different body",
            code: "idempotency_conflict",
          });
        }
        return reply.send(receiptOf(row));
      };
      const [existing] = await db
        .select()
        .from(lessonRepresentationRequests)
        .where(
          and(
            eq(lessonRepresentationRequests.lessonSessionId, sessionId),
            eq(lessonRepresentationRequests.requestId, requestId),
          ),
        )
        .limit(1);
      // Review R2: canonical identity is compared for EVERY existing row,
      // whatever its age or status — only an EXACT-body retry may recover
      // crashed pending work. A different body under a known key is always
      // the typed conflict, never a regeneration under the old identity.
      if (existing) {
        if (existing.bodySha256 !== digest) {
          return reply.code(409).send({
            error: "this requestId was already used with a different body",
            code: "idempotency_conflict",
          });
        }
        const agedPending =
          existing.status === "pending" &&
          Date.now() - new Date(existing.createdAt).getTime() > PENDING_RETRY_AFTER_MS;
        if (!agedPending) return reply.send(receiptOf(existing));
      }

      const resolved = resolveStep(reply, scope.shell, stepId, planVersion);
      if (!resolved) return;
      if (contentVersion !== resolved.contentVersion) {
        return reply.code(409).send({
          error: "contentVersion does not match the served lesson",
          code: "plan_version_conflict",
          currentContentVersion: resolved.contentVersion,
        });
      }

      // Governed-profile gates — the REAL typed payloads, work preserved.
      const profileLookup = await lookupGoverningProfile(db, {
        tenantId: scope.tenantId,
        learnerId: scope.learnerId,
      });
      if (profileLookup.status === "temporarily_unavailable") {
        return reply.code(503).send({
          error: "profile_temporarily_unavailable",
          code: "profile_temporarily_unavailable",
          retryable: true,
          workPreserved: true,
        });
      }
      if (profileLookup.status === "authority_withdrawn") {
        return reply.code(409).send({
          error: "profile_authority_withdrawn",
          code: "profile_authority_withdrawn",
          retryable: false,
          workPreserved: true,
          reason: (profileLookup as { reason?: string }).reason ?? null,
        });
      }

      // Claim the key — or reclaim the crashed pending row under a CAS
      // lease (review R2): the UPDATE only matches while the row is still
      // pending AND still aged, so of two concurrent reclaimers exactly one
      // wins; the loser reads the row back and returns its receipt.
      let row: any = null;
      if (existing) {
        const [claimed] = await db
          .update(lessonRepresentationRequests)
          .set({ updatedAt: new Date() })
          .where(
            and(
              eq(lessonRepresentationRequests.id, existing.id),
              eq(lessonRepresentationRequests.status, "pending"),
              lt(
                lessonRepresentationRequests.updatedAt,
                new Date(Date.now() - PENDING_RETRY_AFTER_MS),
              ),
            ),
          )
          .returning();
        if (!claimed) {
          const [current] = await db
            .select()
            .from(lessonRepresentationRequests)
            .where(eq(lessonRepresentationRequests.id, existing.id))
            .limit(1);
          if (current) return replayOrConflict(current);
          return reply.code(409).send({ error: "concurrent duplicate request", code: "idempotency_conflict" });
        }
        row = claimed;
      }
      if (!row) {
        const inserted = await db
          .insert(lessonRepresentationRequests)
          .values({
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            lessonSessionId: sessionId,
            requestId,
            stepId,
            kind,
            basePlanVersion: planVersion,
            contentVersion,
            bodySha256: digest,
            requestedBy,
            status: "pending",
          })
          .onConflictDoNothing()
          .returning();
        if (inserted.length === 0) {
          // A concurrent twin claimed the key: its receipt stands — the
          // generation runs once.
          const [twin] = await db
            .select()
            .from(lessonRepresentationRequests)
            .where(
              and(
                eq(lessonRepresentationRequests.lessonSessionId, sessionId),
                eq(lessonRepresentationRequests.requestId, requestId),
              ),
            )
            .limit(1);
          if (twin) return replayOrConflict(twin);
          return reply.code(409).send({ error: "concurrent duplicate request", code: "idempotency_conflict" });
        }
        row = inserted[0];
      }

      // Terminal transitions only land on a row that is STILL pending
      // (review R2): a stale worker racing a reclaimer can never overwrite
      // the winner's revision or receipt — it reads the winner's receipt
      // back instead.
      const finish = async (patch: Record<string, unknown>) => {
        const [updated] = await db
          .update(lessonRepresentationRequests)
          .set({ ...patch, updatedAt: new Date() })
          .where(
            and(
              eq(lessonRepresentationRequests.id, row.id),
              eq(lessonRepresentationRequests.status, "pending"),
            ),
          )
          .returning();
        if (updated) return updated;
        const [current] = await db
          .select()
          .from(lessonRepresentationRequests)
          .where(eq(lessonRepresentationRequests.id, row.id))
          .limit(1);
        return current ?? row;
      };
      const failWith = async (
        status: "failed" | "refused",
        code: string,
        retryable: boolean,
        alternatives: string[],
      ) => {
        const updated = await finish({ status, failure: { code, retryable, alternatives } });
        return reply.send(receiptOf(updated));
      };

      // Non-generatable kinds are durable, honest refusals: their delivery
      // stays on the existing support paths (read-aloud, show-me, break).
      if (!GENERATABLE.has(kind)) {
        return failWith("refused", "content_unavailable", false, [...GENERATABLE]);
      }

      // Quarantined content never generates a revision.
      const quarantined = (await activeQuarantinesFor(db, { contentVersion: resolved.contentVersion }))[0] ?? null;
      if (quarantined) {
        return failWith("failed", "content_unavailable", false, []);
      }

      const outcome = await generate({
        tenantId: scope.tenantId,
        learnerId: scope.learnerId,
        tutorSlug: scope.shell.tutorSlug,
        kind,
        seed: `${sessionId}:${requestId}`,
        sources: sourcesOf(resolved.step),
      });
      if (!outcome.ok) {
        if ("unreachable" in outcome) {
          return failWith("failed", "generation_timeout", true, []);
        }
        const terminal = outcome.retryable ? "failed" : "refused";
        return failWith(terminal, outcome.code, outcome.retryable, outcome.alternatives);
      }

      // The server-held replacement step: SAME identity, choices, scoring and
      // tail — only the presentation changes. Never answer-bearing on the
      // wire: the delivery carries the client projection.
      const serverStep: Step = {
        ...(resolved.step as Step),
        prompt: outcome.presentation.prompt,
        ...(outcome.presentation.visual ? { visual: outcome.presentation.visual as Step["visual"] } : {}),
        readAloud: outcome.presentation.narration.text,
      };
      const delivery = {
        revisionId: randomUUID(),
        representationId: randomUUID(),
        planVersion: planVersion + 1,
        objectiveId: (scope.shell.lesson as { skillCode?: string }).skillCode ?? resolved.binding.objectiveDigest,
        stepIndex: resolved.stepIndex,
        stepBinding: resolved.binding,
        replacementStep: projectStepForClient(serverStep),
        media: mediaFor(serverStep, outcome.presentation.narration.text),
      };
      const updated = await finish({
        status: "delivered",
        delivery,
        serverStep,
        revisionId: delivery.revisionId,
      });
      await emitLessonAudit({
        db,
        request,
        eventType: "LESSON_REPRESENTATION_REQUESTED",
        tenantId: scope.tenantId,
        learnerId: scope.learnerId,
        sessionId,
        details: {
          requestId,
          stepId,
          kind,
          revisionId: delivery.revisionId,
          themeSlug: outcome.presentation.themeSlug,
          actorId: caller.sub ?? null,
          requestedBy,
        },
      });
      return reply.send(receiptOf(updated));
    },
  );

  // ── Receipt reread. ────────────────────────────────────────────────────────
  app.get(
    "/api/learning/lesson-shell/:sessionId/representations/:requestId",
    {
      schema: {
        tags: ["LessonShell"],
        operationId: "getRepresentationReceipt",
        summary: "Durable representation receipt (representation.v1)",
        response: { 200: LOOSE, 401: LOOSE, 404: LOOSE, 409: LOOSE },
      },
    },
    async (request, reply) => {
      const { sessionId, requestId } = request.params as { sessionId: string; requestId: string };
      const scope = await loadScope(request, reply, sessionId, "read");
      if (!scope) return;
      const [row] = await db
        .select()
        .from(lessonRepresentationRequests)
        .where(
          and(
            eq(lessonRepresentationRequests.lessonSessionId, sessionId),
            eq(lessonRepresentationRequests.requestId, requestId),
          ),
        )
        .limit(1);
      if (!row) return reply.code(404).send({ error: "no such representation request", code: "request_not_found" });
      return receiptOf(row);
    },
  );

  // ── Atomic apply. ──────────────────────────────────────────────────────────
  app.post(
    "/api/learning/lesson-shell/:sessionId/representations/:requestId/apply",
    {
      schema: {
        tags: ["LessonShell"],
        operationId: "applyRepresentation",
        summary: "Atomically apply a delivered representation revision (representation.v1)",
        body: LOOSE,
        response: { 200: LOOSE, 401: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE, 503: LOOSE },
      },
    },
    async (request, reply) => {
      const { sessionId, requestId } = request.params as { sessionId: string; requestId: string };
      const body = (request.body ?? {}) as Record<string, unknown>;
      const revisionId = typeof body.revisionId === "string" ? body.revisionId : "";
      const planVersion = typeof body.planVersion === "number" ? body.planVersion : NaN;
      if (!revisionId || !Number.isInteger(planVersion)) {
        return reply.code(422).send({ error: "revisionId and planVersion are required", code: "validation" });
      }
      const scope = await loadScope(request, reply, sessionId, "write");
      if (!scope) return;

      const [row] = await db
        .select()
        .from(lessonRepresentationRequests)
        .where(
          and(
            eq(lessonRepresentationRequests.lessonSessionId, sessionId),
            eq(lessonRepresentationRequests.requestId, requestId),
          ),
        )
        .limit(1);
      if (!row) return reply.code(404).send({ error: "no such representation request", code: "request_not_found" });
      const delivery = (row.delivery ?? null) as { revisionId?: string; planVersion?: number; stepIndex?: number } | null;
      if (!delivery || row.revisionId !== revisionId || delivery.planVersion !== planVersion) {
        return reply.code(409).send({ error: "this revision is not the delivered one", code: "stale_step" });
      }
      const ack = { status: "applied", requestId, revisionId, planVersion };
      if (row.status === "applied") return reply.send(ack); // idempotent replay
      if (row.status !== "delivered") {
        return reply.code(409).send({ error: "only a delivered revision can apply", code: "stale_step" });
      }

      // The atomic apply: under the SAME row lock every shell writer uses —
      // state and receipt move together or not at all.
      const result = await withLockedShell(db, sessionId, async (tx, locked, shell) => {
        if (!locked || !shell) return { status: 409, body: { error: "session gone", code: "stale_step" } } as const;
        const ledger = adaptiveLedgerOf(shell.state as any);
        if (ledger.planVersion !== row.basePlanVersion) {
          return {
            status: 409,
            body: { error: "the plan moved since this revision was generated", code: "plan_version_conflict", currentPlanVersion: ledger.planVersion },
          } as const;
        }
        // Review R1: serving eligibility is re-validated at the APPLY
        // boundary, inside the canonical apply transaction — a quarantine
        // that landed after delivery refuses the splice (nothing mutates:
        // shell, plan version and receipt all stay as they were), and an
        // unreadable register fails closed instead of waving the revision
        // through on a generation-time read.
        let quarantine: unknown;
        try {
          quarantine = (await activeQuarantinesFor(tx, { contentVersion: row.contentVersion }))[0] ?? null;
        } catch {
          return {
            status: 503,
            body: { error: "the serving authority is temporarily unreadable", code: "quarantine_authority_unavailable", retryable: true },
          } as const;
        }
        if (quarantine) {
          return {
            status: 409,
            body: { error: "the source content was quarantined after this revision was delivered", code: "content_unavailable" },
          } as const;
        }
        const steps = (shell.lesson?.steps ?? []) as Step[];
        const stepIndex = steps.findIndex((s) => s.id === row.stepId);
        if (stepIndex < 0) return { status: 409, body: { error: "step left the plan", code: "stale_step" } } as const;
        const original = steps[stepIndex]!;
        const serverStep = row.serverStep as Step;
        // Identity, role and position are PRESERVED by construction; only
        // the presentation moves (the generated serverStep already carries
        // the original's choices/scoring).
        const replacement: Step = { ...serverStep, id: original.id, objectiveRole: original.objectiveRole };
        const nextSteps = [...steps];
        nextSteps[stepIndex] = replacement;
        const nextShell = {
          ...shell,
          lesson: { ...shell.lesson, steps: nextSteps },
          state: {
            ...shell.state,
            adaptive: { ...ledger, planVersion: planVersion },
          },
        };
        await tx
          .update(lessonSessions)
          .set({ sessionData: { ...((locked.sessionData as Record<string, unknown>) ?? {}), lessonShell: nextShell } })
          .where(eq(lessonSessions.id, sessionId));
        await tx
          .update(lessonRepresentationRequests)
          .set({ status: "applied", appliedPlanVersion: planVersion, appliedAt: new Date(), updatedAt: new Date() })
          .where(eq(lessonRepresentationRequests.id, row.id));
        return { status: 200, body: ack } as const;
      });
      if (result.status === 200) {
        const applier = (request as { auth?: { sub?: string; role?: string } }).auth ?? {};
        await emitLessonAudit({
          db,
          request,
          eventType: "LESSON_REPRESENTATION_APPLIED",
          tenantId: scope.tenantId,
          learnerId: scope.learnerId,
          sessionId,
          details: {
            requestId,
            revisionId,
            planVersion,
            stepId: row.stepId,
            kind: row.kind,
            actorId: applier.sub ?? null,
            actorRole: applier.role ?? null,
          },
        });
      }
      return reply.code(result.status).send(result.body);
    },
  );
}

/**
 * The additive adult-read `representations` section for the existing
 * adaptation-explanation route (representation-explanation.v1). History from
 * the durable request rows — nothing invented on absence.
 */
export async function representationExplanationFor(
  db: any,
  args: { sessionId: string; profileStatus: "current" | "stale" | "withdrawn" | "missing"; profileAsOf: string | null },
): Promise<Record<string, unknown> | null> {
  const rows = await db
    .select()
    .from(lessonRepresentationRequests)
    .where(eq(lessonRepresentationRequests.lessonSessionId, args.sessionId))
    .orderBy(desc(lessonRepresentationRequests.createdAt))
    .limit(50);
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const labelFor = (kind: string): string =>
    ({
      nature_example: "Asked for an example using their interest",
      plain_example: "Asked for the plain wording",
      another_example: "Asked to see it another way",
      show_me: "Asked to be shown",
      read_aloud: "Asked for read-aloud",
      break: "Asked for a break",
    })[kind] ?? kind;
  return {
    contractVersion: "representation-explanation.v1",
    asOf: new Date().toISOString(),
    profileFreshness: { status: args.profileStatus, asOf: args.profileAsOf },
    deliveries: rows.map((row: any) => ({
      requestId: row.requestId,
      stepId: row.stepId,
      objectiveLabel: labelFor(row.kind),
      kind: row.kind,
      status: row.status === "pending" || row.status === "delivered" ? "pending" : row.status,
      requestedBy: row.requestedBy ?? "learner",
      reasons: [{ code: row.kind, label: labelFor(row.kind) }],
      failureCode: (row.failure as { code?: string } | null)?.code ?? null,
      deliveredAt: row.appliedAt ? new Date(row.appliedAt).toISOString() : null,
    })),
    missingEvidence: [],
  };
}
