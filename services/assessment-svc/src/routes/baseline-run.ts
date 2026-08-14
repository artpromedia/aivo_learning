/**
 * Server-authoritative adaptive baseline run-loop (the wiring the audit's §6
 * requires). Unlike the legacy `/api/assessments/adaptive-baseline/*` handlers
 * — which accepted the item `bank` from the client and returned full items —
 * these endpoints:
 *
 *   - load the item pool from the SERVER (`@aivo/item-bank` via
 *     `buildBaselineSnapshot`); the client never sends a bank;
 *   - persist an immutable bank snapshot ref on the session and re-verify it
 *     on every request (`verifySnapshot`);
 *   - return ONLY render-safe items (no difficulty / discrimination / skill or
 *     subject tags / answer key);
 *   - score each response server-side against the held key — the client sends a
 *     raw choice, never a `correct` flag;
 *   - reject unknown / stale / unserved / duplicate responses and cross-learner
 *     access.
 *
 *   POST /api/baseline/:learnerId/start
 *   POST /api/baseline/:learnerId/respond
 *   POST /api/baseline/:learnerId/finalize
 */
import { FastifyInstance } from "fastify";
import {
  learners,
  learnerProfiles,
  adaptiveBaselineSessions,
  accessBarrierEvents,
  brainProfileChanges,
  brainCloneJobs,
  brainCloneJobEvents,
  learnerSkillMastery,
  enqueueAdaptiveEvent,
} from "@aivo/db";
import { ACCESS_BARRIER_KINDS } from "@aivo/aivo-intelligence-contracts";
import { EVENTS, type BaselineLifecyclePayload } from "@aivo/events";
import { randomUUID } from "node:crypto";
import {
  loadBaselineReadiness,
  persistReadinessSnapshot,
  BaselineFinalizeBlockedError,
  writeEvidenceLinks,
  BASELINE_PREREQ_ERROR,
  BRAIN_READINESS_RECHECK_PATH,
} from "../services/baseline-readiness.js";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { verifyJWT } from "@aivo/security";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { emitAssessmentAudit } from "../lib/audit.js";
import { canAccessLearner } from "../lib/learner-access.js";
import { applyBaselineDeliveryLevel } from "../services/curriculum-alignment.js";
import { buildBaselineDecisionRecord } from "../services/baseline-decision-provenance.js";
import { resolveBaselineSnapshot } from "../services/baseline-bank-provider.js";
import {
  makeSnapshot,
  resolveItem,
  type BankSnapshot,
  type RenderSafeItem,
  type ScoredBankItem,
} from "../services/baseline-bank.js";
import { baselineItemMode } from "../services/baseline-item-mode.js";
import {
  BASELINE_ITEM_UNAVAILABLE,
  BaselineItemGenerationUnavailableError,
  freezeAndServeInstance,
  hashPayload,
  prepareItemServing,
  type PreparedServing,
} from "../services/baseline-item-presenter.js";
import { baselineGeneratedItems } from "@aivo/db";
import {
  baselineReadinessBlockedTotal,
  assessmentGenerationFailureTotal,
} from "../lib/metrics.js";
import {
  personalizeBaselineSnapshot,
  type PersonalizationProvenance,
} from "../services/baseline-personalizer.js";
import {
  EMPTY_ACCESS_CONTEXT,
  loadBaselineAccessContext,
  type BaselineAccessContext,
} from "../services/baseline-access-context.js";
import { parseGrade } from "../services/baseline-bank-readiness.js";
import { adultCapabilityReport, isAdultGradeBand } from "../services/adult-capability.js";

/** Versioned identifier for the baseline placement rule, recorded in provenance. */
const BASELINE_RULE_VERSION = "adaptive-baseline-1.0.0";
import {
  startServerSession,
  submitServerResponse,
  finalizeServerSession,
  resumeServerSession,
  serializeServerSession,
  hydrateServerSession,
  type SerializedServerSession,
  type ServingEstimator,
} from "../services/baseline-session.js";
import {
  composeAdaptiveProfileRow,
  writeAdaptiveProfile,
  readLatestAdaptiveProfile,
} from "../services/adaptive-profile-writer.js";

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

async function loadLearner(db: any, learnerId: string) {
  let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!learner) {
    [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  }
  return learner ?? null;
}

/** Whether the baseline session has already been FINALIZED (downstream writes
 *  committed) — distinct from status="completed", which only means the
 *  adaptive run finished. */
async function isSessionFinalized(db: any, sessionId: string): Promise<boolean> {
  const [s] = await db
    .select({ finalizedAt: adaptiveBaselineSessions.finalizedAt })
    .from(adaptiveBaselineSessions)
    .where(eq(adaptiveBaselineSessions.id, sessionId))
    .limit(1);
  return s?.finalizedAt != null;
}

/** Read a previously-finalized learner's placement (for idempotent replay). */
async function readFinalizedPlacement(db: any, learnerId: string) {
  const [p] = await db
    .select()
    .from(learnerProfiles)
    .where(eq(learnerProfiles.learnerId, learnerId))
    .limit(1);
  return {
    learnerId,
    thetaPlacement: p?.thetaPlacement ?? null,
    subjectThetas: p?.subjectThetas ?? null,
    itemsAdministered: p?.itemsAdministered ?? null,
  };
}



/** Bank-build params persisted alongside the session so respond/finalize
 *  rebuild the IDENTICAL snapshot the session started on. */
interface BankParams {
  gradeBand: string | null;
  countPerSubject: number;
}
/**
 * The learner's own access/response choices from the pre-run access check.
 *
 * PRESENTATION ONLY. These steer how an item is offered (read-aloud, response
 * surface, partner/AAC support) and are recorded as run provenance. They must
 * never be scored, and must never move theta — ADR 0009 Rule A. `responseMode`
 * in particular records HOW the learner answered, not how well.
 */
export interface AccessPreferences {
  responseMode?: "touch" | "keyboard" | "speech" | "partner";
  readAloud?: "always" | "onRequest" | "off";
}

interface PersistedState extends SerializedServerSession {
  bankParams: BankParams;
  /**
   * The access choices the learner/parent made before the first item. The web
   * and mobile runners used to collect these (response mode, read-aloud) and
   * then throw them away — the start request carried no arguments at all, so
   * the server never learned that a learner needed read-aloud or answered via
   * a partner, could not honour them in item selection, and the finalized
   * profile recorded a hardcoded neutral default instead of the real choice.
   */
  accessPreferences?: AccessPreferences;
  /**
   * Adult/official access evidence loaded server-side at start (approved
   * profile revision + finalised IEP accommodations), with row-level
   * provenance. Presentation only — see baseline-access-context.ts.
   */
  accessContext?: BaselineAccessContext;
  /** Learner exit ticket (self-report) + break telemetry, set at finalize. */
  exitTicket?: { feeling?: string; workedBest?: string[]; breaksTaken?: number };
  /**
   * Estimator shadow record, set at finalize (GL-A5-3 remainder): the live
   * SGD θ and the posterior (EAP) estimate over the same evidence, with
   * versions/SEs/agreement, plus which estimator actually served. Persisted
   * per-session so the estimator-cutover decision is made on measured
   * agreement across real sessions.
   */
  estimatorShadow?: unknown;
  /**
   * LLM-personalized item pool (baselineLlmPersonalization). Generated pools
   * cannot be deterministically rebuilt from bankParams, so the session
   * carries its own pool; `resolveSessionSnapshot` rehydrates it and the
   * pinned `itemPoolSnapshotHash` still rejects any drift. Server-side only —
   * the state column never reaches a client.
   */
  generatedBank?: {
    bankId: string;
    bankVersion: string;
    contentLanguage: string;
    items: ScoredBankItem[];
  };
  /** Where the served pool came from, for provenance/audit. */
  personalization?: PersonalizationProvenance;
  /**
   * ADR 0014 Decision 5 — frozen-instance serving ledger. `servedCount` is
   * the number of baseline_generated_items instances this session has
   * created (the next serving's `sequence`); `servedInstance` pins the
   * CURRENTLY PENDING serving the learner must answer. Sessions whose state
   * predates this field ("legacy") keep the pre-instance answer path — the
   * server never demands a servedItemId their client was never given.
   */
  servedCount?: number;
  servedInstance?: {
    id: string;
    sequence: number;
    /** Blueprint item id (== the payload's servedActivityId). */
    itemId: string;
    payloadHash: string;
  } | null;
}

/**
 * The wire item for an instance-tracked serving: frozen payload + provenance.
 *
 * The provenance the client renders as the item's monospace chip (ADR 0014
 * Decision 5, design `Baseline Warm-up.dc.html`) is exactly these three
 * facts, and all three are SERVER truth — never a client guess:
 *   - `itemMode`   — the configured AIVO_BASELINE_ITEM_MODE for this serve;
 *   - `sourceMode` — what the serving ACTUALLY was (llm_generated /
 *                    reviewed_bank / reviewed_bank_fallback / observational),
 *                    so an llm_preferred run that fell back says so;
 *   - `servedSequence` — the frozen instance's 0-based index in the session
 *                    ("frozen item N" is `servedSequence + 1`).
 * They ride beside the frozen payload rather than inside it: the payload hash
 * pins the presentation, and the mode/sequence are serving facts, not content.
 */
function servedWireItem(
  payload: Record<string, unknown>,
  instanceId: string,
  sourceMode: string,
  itemMode: string,
  servedSequence: number,
): Record<string, unknown> {
  return { ...payload, servedItemId: instanceId, sourceMode, itemMode, servedSequence };
}

const ITEM_UNAVAILABLE_503 = {
  error: BASELINE_ITEM_UNAVAILABLE,
  code: BASELINE_ITEM_UNAVAILABLE,
  retryable: true,
  state: "preparing",
} as const;

/**
 * Host-side serving-estimator decision (GL-A5-3 remainder). The live SGD
 * walk stays the serving estimator until an operator EXPLICITLY sets
 * AIVO_BASELINE_ESTIMATOR=posterior after reviewing the per-session shadow
 * records; anything else (unset, "sgd", a typo) serves SGD — placement
 * thresholds never change silently. Read at call time so a rollback takes
 * effect without redeploying.
 */
export function configuredServingEstimator(): ServingEstimator {
  return process.env.AIVO_BASELINE_ESTIMATOR === "posterior" ? "posterior" : "sgd";
}

/**
 * The snapshot a persisted session must be verified against: its own
 * generated pool when the run is LLM-personalized, else the deterministic
 * bank rebuild from bankParams.
 */
async function resolveSessionSnapshot(
  db: any,
  learnerId: string,
  persisted: PersistedState,
): Promise<BankSnapshot> {
  if (persisted.generatedBank) return makeSnapshot(persisted.generatedBank);
  return resolveBaselineSnapshot(db, { learnerId, ...persisted.bankParams });
}

export async function registerBaselineRunRoutes(app: FastifyInstance) {
  // adaptiveBaselineV2 kill-switch. The k8s configmap sets the flag TRUE in
  // staging/production (this is the production onboarding baseline); turning
  // it off answers 503 feature_disabled here, and the web onboarding client
  // already routes 503/unconfigured to the legacy local baseline — so the
  // disabled workflow is the tested legacy path, not an outage.
  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/api/baseline/")) return;
    if (resolveEnterpriseFlags(process.env).adaptiveBaselineV2) return;
    return reply
      .code(503)
      .send({ error: "feature_disabled", feature: "adaptiveBaselineV2" });
  });

  // ===================================================================
  // POST /api/baseline/:learnerId/start
  // ===================================================================
  app.post(
    "/api/baseline/:learnerId/start",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          properties: {
            readingDifficulty: { type: "boolean" },
            gradeBand: { type: "string" },
            // The access check the learner/parent just completed. PRESENTATION
            // ONLY — see the accessPreferences note below. `priorTheta` is
            // deliberately NOT accepted here: see the seeding note below.
            accessPreferences: {
              type: "object",
              properties: {
                responseMode: { type: "string", enum: ["touch", "keyboard", "speech", "partner"] },
                readAloud: { type: "string", enum: ["always", "onRequest", "off"] },
              },
              additionalProperties: false,
            },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = (req.body ?? {}) as {
        readingDifficulty?: boolean;
        gradeBand?: string;
        accessPreferences?: AccessPreferences;
      };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });

      // RESUME (ADR 0009 §4): "Finish later" keeps every answer — when an
      // in-progress session exists, re-serve its pending item instead of
      // opening a fresh run. A drifted bank falls through to a new session.
      const [inProgress] = await db
        .select()
        .from(adaptiveBaselineSessions)
        .where(
          and(
            eq(adaptiveBaselineSessions.learnerId, learner.id),
            eq(adaptiveBaselineSessions.status, "in_progress"),
          ),
        )
        .orderBy(desc(adaptiveBaselineSessions.startedAt))
        .limit(1);
      if (inProgress) {
        try {
          const persisted = inProgress.state as PersistedState;
          const existing = hydrateServerSession(persisted);
          const existingSnapshot = await resolveSessionSnapshot(db, learner.id, persisted);
          const resumed = resumeServerSession({ session: existing, snapshot: existingSnapshot });
          if (!resumed.done && resumed.item) {
            // Instance-tracked sessions re-serve the FROZEN payload (an
            // already-served presentation is never regenerated); legacy
            // sessions keep the plain render-safe item.
            let wireItem: Record<string, unknown> = resumed.item as unknown as Record<
              string,
              unknown
            >;
            if (persisted.servedCount !== undefined && persisted.servedInstance) {
              const [instRow] = await db
                .select()
                .from(baselineGeneratedItems)
                .where(eq(baselineGeneratedItems.id, persisted.servedInstance.id))
                .limit(1);
              if (
                instRow &&
                instRow.sessionId === inProgress.id &&
                instRow.status === "served" &&
                instRow.blueprintItemKey === resumed.item.servedActivityId
              ) {
                wireItem = servedWireItem(
                  instRow.generatedPayload as Record<string, unknown>,
                  instRow.id,
                  instRow.sourceMode,
                  // Policy mode = the currently configured one; the per-serve
                  // truth is `instRow.sourceMode`, which is frozen on the row
                  // and is what the chip leads with.
                  baselineItemMode(process.env),
                  instRow.sequence ?? persisted.servedInstance.sequence,
                );
              } else {
                // The frozen row is gone/answered while the state still pins
                // it — fail closed exactly like snapshot drift below.
                throw new Error("served_instance_missing_on_resume");
              }
            }
            return reply.send({
              sessionId: inProgress.id,
              bank: { bankId: existingSnapshot.bankId, bankVersion: existingSnapshot.bankVersion },
              item: wireItem,
              done: false,
              resumed: true,
              itemsAnswered: resumed.itemsAnswered,
              phase: resumed.phase,
            });
          }
        } catch (err: any) {
          // Snapshot drift since the session started — the old run can't be
          // resumed honestly. Abandon it (answers stay persisted in the row)
          // and open a fresh session below.
          req.log?.warn?.({ err_message: err?.message, sessionId: inProgress.id }, "baseline_resume_failed");
          await db
            .update(adaptiveBaselineSessions)
            .set({ status: "abandoned", updatedAt: new Date() })
            .where(eq(adaptiveBaselineSessions.id, inProgress.id));
        }
      }

      // ─────────────────────────────────────────────────────────────────
      // CARE-TEAM READINESS GATE (ADR 0014 Decision 3). Evaluated AFTER the
      // resume short-circuit (a run that already started is governed by its
      // PINNED policy, so resuming stays allowed) and BEFORE any session row
      // exists. strict startGate + !canStart ⇒ typed 409 with the full
      // readiness projection, a persisted snapshot of the refusal, and NO
      // session row. advisory startGate lists blockers but never blocks.
      // ─────────────────────────────────────────────────────────────────
      const readinessCtx = await loadBaselineReadiness(db, { learnerId: learner.id });
      if (readinessCtx.set.startGate === "strict" && !readinessCtx.readiness.canStart) {
        for (const b of readinessCtx.readiness.blockers) {
          baselineReadinessBlockedTotal.increment(1, { reason: b.code });
        }
        const blockedSnap = await persistReadinessSnapshot(db, {
          learner,
          readiness: readinessCtx.readiness,
          trigger: "baseline_start",
        });
        await emitAssessmentAudit({
          db,
          request: req,
          eventType: "BASELINE_START_BLOCKED",
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          resourceId: blockedSnap.id,
          resourceType: "baseline_readiness_snapshot",
          details: {
            requirementSetId: readinessCtx.set.id,
            requirementSetVersion: readinessCtx.set.version,
            policyHash: readinessCtx.set.policyHash,
            blockerCodes: readinessCtx.readiness.blockers.map((b) => b.code),
          },
        });
        return reply.status(409).send({
          error: BASELINE_PREREQ_ERROR,
          code: BASELINE_PREREQ_ERROR,
          readiness: readinessCtx.readiness,
        });
      }

      // The ENROLLED grade (server record) wins over a client-supplied band:
      // with grade-window selection and grade-derived priors live, the band is
      // now a measurement-adjacent input, and a caller must not be able to
      // shift a learner's item window by sending a different grade. The body
      // field remains only as a fallback for genuinely ungraded learners.
      const bankParams: BankParams = {
        gradeBand: learner.gradeLevel ?? body.gradeBand ?? null,
        countPerSubject: 6,
      };
      // ADULT / POST-SECONDARY CAPABILITY GATE (GL-A5-4 remainder). An adult
      // grade band used to fall through parseGrade() as "unknown grade" and
      // take the WHOLE child K-12 bank — a child instrument silently served
      // as an adult measurement. Adult support is now an explicit capability
      // state derived from the live bank (adult-authored items in
      // frozen+approved versions, same floors as K-12); until qualified
      // adult instrument content exists the honest answer is a typed refusal
      // carrying the capability report, never a mis-labelled run.
      if (isAdultGradeBand(bankParams.gradeBand)) {
        const capability = await adultCapabilityReport(db);
        if (!capability.supported) {
          req.log?.warn?.(
            { reason: capability.reason, grade_band: bankParams.gradeBand },
            "baseline_adult_unsupported",
          );
          await emitAssessmentAudit({
            db,
            request: req,
            eventType: "BASELINE_START_BLOCKED",
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            resourceType: "adult_capability",
            details: { reason: capability.reason, stage: capability.stage },
          });
          return reply.status(409).send({
            error: "adult_baseline_unsupported",
            code: "adult_baseline_unsupported",
            capability,
          });
        }
      }
      // A bank that cannot measure this learner's grade band is an explicit,
      // operator-actionable UNAVAILABLE state — never a silently mis-levelled
      // run. 503 (not 500): the deployment is misconfigured, not broken, and
      // the condition clears by importing an adequate bank.
      let snapshot;
      try {
        snapshot = await resolveBaselineSnapshot(db, { learnerId: learner.id, ...bankParams });
      } catch (err: any) {
        if (err?.code === "bank_insufficient") {
          req.log?.error?.(
            { learner_grade_band: bankParams.gradeBand, coverage: err.report },
            "baseline_bank_insufficient",
          );
          // Typed like the other refusals (`code` beside `error`, and an
          // explicit retryable:false): this clears when an adequate bank is
          // imported/approved, never by the caller retrying — so clients can
          // render an honest "not available for this grade yet" state
          // instead of a retry card that can never succeed.
          return reply.status(503).send({
            error: "bank_insufficient",
            code: "bank_insufficient",
            retryable: false,
            gradeBand: bankParams.gradeBand,
            blockers: err.report?.blockers ?? [],
          });
        }
        throw err;
      }

      // LLM PERSONALIZATION (baselineLlmPersonalization, default ON).
      // The item pool is generated by ai-svc from the parent + care-team
      // assessments instead of defaulting to the static bank. The bank
      // snapshot resolved above stays the measurement blueprint (difficulty
      // anchoring + per-subject top-up + fallback): any missing precondition
      // or generation failure serves the bank exactly as before, so this can
      // upgrade a run but never block one.
      let personalization: PersonalizationProvenance | undefined;
      if (resolveEnterpriseFlags(process.env).baselineLlmPersonalization) {
        try {
          const personalized = await personalizeBaselineSnapshot(db, {
            learner: {
              id: learner.id,
              tenantId: learner.tenantId,
              gradeLevel: bankParams.gradeBand,
              functioningLevel: learner.functioningLevel,
            },
            bankSnapshot: snapshot,
            log: req.log,
          });
          if (personalized) {
            snapshot = personalized.snapshot;
            personalization = personalized.provenance;
          }
        } catch (err: any) {
          req.log?.warn?.({ err_message: err?.message }, "baseline_personalization_failed");
        }
      }

      // θ SEED — SERVER-SIDE ONLY.
      //
      // `priorTheta` used to be read straight off the request body and fed into
      // the run's starting theta. The runner walks theta from that seed
      // (packages/adaptive-baseline: `theta: opts.priorTheta ?? 0`, then a plain
      // SGD update per response with no shrinkage), so ANY caller holding a
      // learner or parent JWT could set the learner's starting ability estimate
      // and materially bias the committed placement — in a route whose own
      // header promises the client supplies no measurement input.
      //
      // The seed now comes only from the learner's own prior server-measured
      // placement, matching the re-baseline pattern in learner-profile.ts.
      // Absent a prior baseline it stays undefined and the run starts at 0.
      let priorTheta: number | undefined;
      const [profileRow] = await db
        .select({ thetaPlacement: learnerProfiles.thetaPlacement })
        .from(learnerProfiles)
        .where(eq(learnerProfiles.learnerId, learner.id))
        .limit(1);
      if (profileRow && Number.isFinite(profileRow.thetaPlacement)) {
        priorTheta = profileRow.thetaPlacement;
      } else {
        // No prior measurement → seed from the ENROLLED grade on the bank's
        // difficulty ladder (b ≈ (grade-4)·0.55), so a 10th grader's first
        // items are grade-appropriate instead of θ=0 (≈ grade 4). This is a
        // STARTING HYPOTHESIS from a server-held enrollment record — standard
        // CAT practice, not a measurement input: the estimate walks freely
        // from it and the learner's responses alone determine the placement.
        const grade = parseGrade(bankParams.gradeBand);
        if (grade !== null) {
          priorTheta = Math.max(-2.5, Math.min(3.5, (grade - 4) * 0.55));
        }
      }

      // ACCESS PREFERENCES — presentation only, never a measurement input.
      // A learner who asked for read-aloud is a light-reading learner for item
      // SELECTION purposes (the runner's lightReading tie-break), which is the
      // same lever the explicit readingDifficulty flag pulls. It changes which
      // equally-informative item is offered, never the theta update.
      const accessPreferences: AccessPreferences | undefined = body.accessPreferences;

      // ADULT/OFFICIAL ACCESS CONTEXT (AIVO-P1-08). Load the learner's
      // authorized access evidence — the approved profile revision's access
      // profile and finalised IEP accommodations — so a documented read-aloud
      // or AAC need shapes presentation even when nobody re-declares it in the
      // pre-run access check. Additive only: it can turn supports ON, never
      // override the learner's own choices off. A failed load degrades to
      // no-context with a warning (supports are additive; the run must not be
      // blocked by an unreadable side store), and provenance is persisted on
      // the session either way.
      let accessContext = EMPTY_ACCESS_CONTEXT;
      try {
        accessContext = await loadBaselineAccessContext(db, learner.id);
      } catch (err: any) {
        req.log?.warn?.({ err_message: err?.message }, "baseline_access_context_load_failed");
      }

      const readingDifficulty =
        body.readingDifficulty === true ||
        accessPreferences?.readAloud === "always" ||
        accessContext.requiresReadAloud;

      const { session, item, done } = startServerSession({
        snapshot,
        priorTheta,
        readingDifficulty,
        // GL-A5-2: one exposure seed per run, persisted with the session so
        // resume replays identically while runs spread item exposure.
        exposureSeed: randomUUID(),
      });

      // ─────────────────────────────────────────────────────────────────
      // ITEM PRESENTATION PIPELINE (ADR 0014 Decision 5). The runner's
      // blueprint selection is untouched (theta/IRT/stopping unchanged);
      // what varies by AIVO_BASELINE_ITEM_MODE is the PRESENTATION surface
      // and its frozen provenance instance. The ai-svc call happens BEFORE
      // the transaction; the instance write + source event ride INSIDE it.
      // llm_required failure ⇒ typed resumable 503, NO session row.
      // ─────────────────────────────────────────────────────────────────
      const itemMode = baselineItemMode(process.env);
      let firstServing: PreparedServing | null = null;
      let firstInstanceId: string | null = null;
      if (item) {
        const blueprint = resolveItem(snapshot, item.servedActivityId);
        if (!blueprint) {
          req.log?.error?.({ item_id: item.servedActivityId }, "baseline_start_blueprint_missing");
          return reply.status(409).send({ error: "bank_integrity_error" });
        }
        try {
          firstServing = await prepareItemServing(db, {
            mode: itemMode,
            learner: {
              id: learner.id,
              gradeLevel: bankParams.gradeBand,
              functioningLevel: learner.functioningLevel ?? null,
              communicationMode: learner.communicationMode ?? null,
            },
            snapshot,
            item: blueprint,
            renderItem: item,
            sessionId: null,
            readingSupport: readingDifficulty,
            log: req.log,
          });
        } catch (err: any) {
          if (err instanceof BaselineItemGenerationUnavailableError) {
            // llm_required: no bank substitution EVER. No session row was
            // created — the start is safely retryable ("preparing").
            return reply.status(503).send({ ...ITEM_UNAVAILABLE_503, reason: err.reason });
          }
          throw err;
        }
        firstInstanceId = randomUUID();
      }

      const state: PersistedState = {
        ...serializeServerSession(session),
        bankParams,
        ...(accessPreferences ? { accessPreferences } : {}),
        accessContext,
        ...(personalization
          ? {
              personalization,
              generatedBank: {
                bankId: snapshot.bankId,
                bankVersion: snapshot.bankVersion,
                contentLanguage: snapshot.contentLanguage,
                items: snapshot.items,
              },
            }
          : {}),
        servedCount: firstServing ? 1 : 0,
        servedInstance:
          firstServing && firstInstanceId && item
            ? {
                id: firstInstanceId,
                sequence: 0,
                itemId: item.servedActivityId,
                payloadHash: firstServing.payloadHash,
              }
            : null,
      };
      // Session creation is ATOMIC with its policy pin, the start snapshot,
      // and the baseline.started outbox event: the session pins the ACTIVE
      // requirement set (finalize re-evaluates the PIN, not whatever is
      // active by then), the snapshot records the gate decision this start
      // was actually made on, and the durable event exists iff the session
      // committed.
      const row = await db.transaction(async (tx: any) => {
        const [session] = await tx
          .insert(adaptiveBaselineSessions)
          .values({
            tenantId: learner.tenantId,
            learnerId: learner.id,
            status: done ? "completed" : "in_progress",
            state,
            requirementSetId: readinessCtx.set.id,
            requirementSetVersion: readinessCtx.set.version,
            policyHash: readinessCtx.set.policyHash,
          })
          .returning();
        // Frozen serving instance + mandatory source event, atomic with the
        // session row (a payload can never reach a learner without its
        // frozen provenance row — ADR 0014 Decision 5).
        if (firstServing && firstInstanceId) {
          await freezeAndServeInstance(tx, {
            learner: { id: learner.id, tenantId: learner.tenantId },
            sessionId: session.id,
            sequence: 0,
            bankRef: { bankId: snapshot.bankId, bankVersion: snapshot.bankVersion },
            serving: firstServing,
            instanceId: firstInstanceId,
          });
        }
        const startSnap = await persistReadinessSnapshot(tx, {
          learner,
          readiness: readinessCtx.readiness,
          trigger: "baseline_start",
          sessionId: session.id,
        });
        await tx
          .update(adaptiveBaselineSessions)
          .set({ readinessSnapshotId: startSnap.id })
          .where(eq(adaptiveBaselineSessions.id, session.id));
        const startedPayload: BaselineLifecyclePayload = {
          learnerId: learner.id,
          sessionId: session.id,
          requirementSetId: readinessCtx.set.id,
          requirementSetVersion: readinessCtx.set.version,
          policyHash: readinessCtx.set.policyHash,
          readinessSnapshotId: startSnap.id,
        };
        await enqueueAdaptiveEvent(tx, {
          tenantId: learner.tenantId,
          learnerId: learner.id,
          eventType: EVENTS.BASELINE_STARTED,
          aggregateType: "adaptive_baseline_session",
          aggregateId: session.id,
          payload: startedPayload as unknown as Record<string, unknown>,
          sourceService: "assessment-svc",
          audience: "brain-svc",
          targetPath: BRAIN_READINESS_RECHECK_PATH,
          idempotencyKey: `baseline_started:${session.id}`,
        });
        return { ...session, readinessSnapshotId: startSnap.id };
      });

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "BASELINE_ASSESSMENT_STARTED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        details: {
          bankId: snapshot.bankId,
          bankVersion: snapshot.bankVersion,
          itemPoolSnapshotHash: snapshot.itemPoolSnapshotHash,
          snapshotSource: personalization ? "llm_personalized" : "bank",
          itemMode,
          ...(firstServing
            ? {
                firstItemSourceMode: firstServing.sourceMode,
                ...(firstServing.fallbackReason
                  ? { firstItemFallbackReason: firstServing.fallbackReason }
                  : {}),
              }
            : {}),
          ...(personalization
            ? {
                model: personalization.model,
                aiItemCount: personalization.aiItemCount,
                bankTopUpCount: personalization.bankTopUpCount,
                blockedBySafetyGate: personalization.blockedBySafetyGate,
                safetyEvaluated: personalization.safetyEvaluated,
              }
            : {}),
        },
      });

      return reply.send({
        sessionId: row.id,
        bank: { bankId: snapshot.bankId, bankVersion: snapshot.bankVersion },
        // Render-safe only. Instance-tracked servings carry the frozen
        // payload plus servedItemId (the instance id /respond must echo)
        // and the honest sourceMode.
        item:
          firstServing && firstInstanceId
            ? servedWireItem(
                firstServing.payload,
                firstInstanceId,
                firstServing.sourceMode,
                itemMode,
                0,
              )
            : item,
        done,
      });
    },
  );

  // ===================================================================
  // POST /api/baseline/:learnerId/respond
  // ===================================================================
  app.post(
    "/api/baseline/:learnerId/respond",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["sessionId", "servedActivityId"],
          properties: {
            sessionId: { type: "string" },
            servedActivityId: { type: "string" },
            // Frozen-instance id (RenderItem.servedItemId) — REQUIRED whenever
            // the session state pinned a served instance (every session started
            // since ADR 0014 Decision 5 landed). Legacy in-flight sessions,
            // whose items never carried one, keep the pre-instance path.
            servedItemId: { type: "string" },
            // Raw learner response (choice token / object). NEVER a correctness
            // flag. Required unless `skipped` is true.
            response: {},
            responseTimeMs: { type: "number" },
            // Marker that this answers a supported-retest serving; must match
            // the session's phase (the server rejects a mismatch).
            supported: { type: "boolean" },
            // "Skip this one" (ADR 0009 §4): recorded served-but-skipped with
            // ZERO measurement effect — never scored, never a wrong answer.
            skipped: { type: "boolean" },
            // Access barrier (shared invariant 4): the serving was confounded
            // by a barrier to access (device failure, AAC latency, sensory
            // regulation, …). Consumed with ZERO measurement effect, recorded
            // as an AccessBarrierEvent — never scored, never a wrong answer,
            // never the learner's own skip signal.
            accessBarrier: {
              type: "object",
              required: ["kind"],
              properties: {
                kind: { type: "string" },
                responseMode: { type: "string" },
                note: { type: "string" },
              },
            },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        sessionId: string;
        servedActivityId: string;
        servedItemId?: string;
        response?: unknown;
        responseTimeMs?: number;
        supported?: boolean;
        skipped?: boolean;
        accessBarrier?: { kind: string; responseMode?: string; note?: string };
      };
      if (!body.skipped && !body.accessBarrier && body.response === undefined) {
        return reply
          .status(400)
          .send({ error: "response is required unless skipped or accessBarrier is set" });
      }
      if (
        body.accessBarrier &&
        !(ACCESS_BARRIER_KINDS as readonly string[]).includes(body.accessBarrier.kind)
      ) {
        return reply.status(400).send({
          error: "unknown_barrier_kind",
          allowed: ACCESS_BARRIER_KINDS,
        });
      }

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });

      const [row] = await db
        .select()
        .from(adaptiveBaselineSessions)
        .where(eq(adaptiveBaselineSessions.id, body.sessionId))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "Session not found" });
      // Cross-learner session access is denied.
      if (row.learnerId !== learner.id) {
        return reply.status(403).send({ error: "Session does not belong to learner" });
      }
      if (row.status === "completed") {
        return reply.status(409).send({ error: "Session already completed" });
      }

      const persisted = row.state as PersistedState;
      const session = hydrateServerSession(persisted);
      const snapshot = await resolveSessionSnapshot(db, learner.id, persisted);

      // ─────────────────────────────────────────────────────────────────
      // FROZEN-INSTANCE ENFORCEMENT (ADR 0014 Decision 5). When the state
      // pinned a served instance, /respond MUST echo its id; the answer spec
      // stays server-resolved from the bank snapshot (scoreResponse below —
      // measurement untouched). Legacy sessions (no servedCount in state)
      // keep the pre-instance answer path unchanged.
      // ─────────────────────────────────────────────────────────────────
      const instanceTracked = typeof persisted.servedCount === "number";
      const pinned = instanceTracked ? (persisted.servedInstance ?? null) : null;
      let pinnedRow: any = null;
      if (pinned) {
        if (!body.servedItemId) {
          return reply.status(400).send({
            error: "served_item_id_required",
            message: "This session serves frozen item instances; echo item.servedItemId.",
          });
        }
        const [inst] = await db
          .select()
          .from(baselineGeneratedItems)
          .where(eq(baselineGeneratedItems.id, body.servedItemId))
          .limit(1);
        if (!inst) {
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(404).send({ error: "served_item_not_found" });
        }
        if (inst.sessionId !== row.id || inst.learnerId !== learner.id) {
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(403).send({ error: "served_item_wrong_session" });
        }
        if (
          inst.id !== pinned.id ||
          inst.status !== "served" ||
          inst.sequence !== pinned.sequence ||
          inst.blueprintItemKey !== body.servedActivityId
        ) {
          // Stale / duplicate / already-answered serving.
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(409).send({ error: "stale_served_item" });
        }
        // The frozen payload is the tamper boundary: the stored hash must
        // still match the stored payload (and the pin taken at serve time).
        if (
          hashPayload(inst.generatedPayload) !== inst.payloadHash ||
          inst.payloadHash !== pinned.payloadHash
        ) {
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(409).send({ error: "served_item_integrity" });
        }
        pinnedRow = inst;
      }

      let outcome;
      try {
        outcome = submitServerResponse({
          session,
          snapshot,
          servedActivityId: body.servedActivityId,
          response: body.response,
          responseTimeMs: body.responseTimeMs,
          supported: body.supported,
          skipped: body.skipped,
          accessBarrier: body.accessBarrier ? { kind: body.accessBarrier.kind } : undefined,
        });
      } catch (err: any) {
        // Snapshot drift / render-safety violation — fail closed.
        req.log?.error?.({ err_message: err?.message }, "baseline_respond_failed");
        return reply.status(409).send({ error: "bank_integrity_error" });
      }
      if (!outcome.ok) {
        return reply.status(409).send({ error: "response_rejected", reason: outcome.reason });
      }

      // Rebuild the persisted state from the new run state, carrying forward
      // every start-time field. accessPreferences and accessContext MUST be
      // preserved here: this runs on every answer, so dropping them would
      // erase the learner's access choices (and the adult-evidence provenance)
      // on their first response and leave finalize composing the profile from
      // neutral defaults again.
      // Next serving through the presentation pipeline (instance-tracked
      // sessions only). The ai-svc call happens BEFORE the commit: under
      // llm_required a generation failure answers a typed resumable 503 and
      // NOTHING is committed — the learner's answer is not lost silently,
      // the client retries the identical /respond, and the reviewed bank is
      // never substituted.
      const itemMode = baselineItemMode(process.env);
      let nextServing: PreparedServing | null = null;
      let nextInstanceId: string | null = null;
      if (instanceTracked && outcome.item && !outcome.done) {
        const blueprint = resolveItem(snapshot, outcome.item.servedActivityId);
        if (!blueprint) {
          req.log?.error?.(
            { item_id: outcome.item.servedActivityId },
            "baseline_respond_blueprint_missing",
          );
          return reply.status(409).send({ error: "bank_integrity_error" });
        }
        try {
          nextServing = await prepareItemServing(db, {
            mode: itemMode,
            learner: {
              id: learner.id,
              gradeLevel: persisted.bankParams?.gradeBand ?? learner.gradeLevel ?? null,
              functioningLevel: learner.functioningLevel ?? null,
              communicationMode: learner.communicationMode ?? null,
            },
            snapshot,
            item: blueprint,
            renderItem: outcome.item as RenderSafeItem,
            sessionId: row.id,
            readingSupport: session.run.state.readingDifficulty === true,
            log: req.log,
          });
        } catch (err: any) {
          if (err instanceof BaselineItemGenerationUnavailableError) {
            return reply.status(503).send({ ...ITEM_UNAVAILABLE_503, reason: err.reason });
          }
          throw err;
        }
        nextInstanceId = randomUUID();
      }

      const nextState: PersistedState = {
        ...serializeServerSession(outcome.session),
        bankParams: persisted.bankParams,
        ...(persisted.accessPreferences ? { accessPreferences: persisted.accessPreferences } : {}),
        ...(persisted.accessContext ? { accessContext: persisted.accessContext } : {}),
        // The LLM-personalized pool must survive every state rewrite: it
        // cannot be rebuilt from bankParams, so dropping it here would flip
        // the session onto the static bank at the next request and fail the
        // pinned-snapshot verification (bank_snapshot_mismatch → abandoned).
        ...(persisted.generatedBank ? { generatedBank: persisted.generatedBank } : {}),
        ...(persisted.personalization ? { personalization: persisted.personalization } : {}),
        ...(instanceTracked
          ? {
              servedCount: (persisted.servedCount ?? 0) + (nextServing ? 1 : 0),
              servedInstance:
                nextServing && nextInstanceId && outcome.item
                  ? {
                      id: nextInstanceId,
                      sequence: persisted.servedCount ?? 0,
                      itemId: outcome.item.servedActivityId,
                      payloadHash: nextServing.payloadHash,
                    }
                  : null,
            }
          : {}),
      };

      // ONE transaction: the answered-instance terminal transition, the next
      // frozen serving (+ its mandatory source event), and the session state
      // all commit together with the server-side scoring result.
      try {
        await db.transaction(async (tx: any) => {
          if (pinnedRow) {
            const updated = await tx
              .update(baselineGeneratedItems)
              .set({ status: "answered", answeredAt: new Date() })
              .where(
                and(
                  eq(baselineGeneratedItems.id, pinnedRow.id),
                  eq(baselineGeneratedItems.status, "served"),
                ),
              )
              .returning({ id: baselineGeneratedItems.id });
            if (updated.length === 0) {
              // A concurrent respond won the race — answered is terminal.
              const staleErr: any = new Error("stale_served_item");
              staleErr.code = "stale_served_item";
              throw staleErr;
            }
          }
          if (nextServing && nextInstanceId) {
            await freezeAndServeInstance(tx, {
              learner: { id: learner.id, tenantId: learner.tenantId },
              sessionId: row.id,
              sequence: persisted.servedCount ?? 0,
              bankRef: { bankId: snapshot.bankId, bankVersion: snapshot.bankVersion },
              serving: nextServing,
              instanceId: nextInstanceId,
            });
          }
          await tx
            .update(adaptiveBaselineSessions)
            .set({
              state: nextState,
              status: outcome.done ? "completed" : "in_progress",
              completedAt: outcome.done ? new Date() : null,
              updatedAt: new Date(),
            })
            .where(eq(adaptiveBaselineSessions.id, row.id));
          // Invariant 4: the barrier's durable record commits WITH the
          // session state that excluded the serving — never separately.
          if (body.accessBarrier) {
            await tx.insert(accessBarrierEvents).values({
              tenantId: learner.tenantId ?? "unscoped",
              learnerId: learner.id,
              sessionId: row.id,
              sourceContext: "baseline_run",
              barrierKind: body.accessBarrier.kind,
              responseMode: body.accessBarrier.responseMode ?? null,
              excludedEvidenceIds: [body.servedActivityId],
              note: body.accessBarrier.note ?? null,
              occurredAt: new Date(),
            });
          }
        });
      } catch (err: any) {
        if (err?.code === "stale_served_item") {
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(409).send({ error: "stale_served_item" });
        }
        throw err;
      }

      // Audit the sensitive write (§18). Metadata only — no response content
      // or correctness is recorded in the trail.
      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "BASELINE_ASSESSMENT_PROGRESS",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        details: {
          itemsAnswered: outcome.itemsAnswered,
          done: outcome.done,
          skipped: outcome.skipped,
          earlyDone: outcome.earlyDone,
        },
      });

      return reply.send({
        // Render-safe only (null when done). Instance-tracked servings carry
        // the frozen payload + servedItemId + honest sourceMode.
        item:
          nextServing && nextInstanceId
            ? servedWireItem(
                nextServing.payload,
                nextInstanceId,
                nextServing.sourceMode,
                itemMode,
                persisted.servedCount ?? 0,
              )
            : outcome.item,
        done: outcome.done,
        itemsAnswered: outcome.itemsAnswered,
        skipped: outcome.skipped,
        // Dynamic-assessment phase AFTER this answer; when it flips to
        // "supported_retest" the item above carries its support prompt.
        phase: outcome.phase,
        // The run ended because the learner said "not sure yet" twice in a
        // row — "we have what we need at this level". The client owes that a
        // DISTINCT completion state ("That's plenty — thank you!"), never the
        // ordinary "all done" copy, which would read as if the skips had been
        // measured. False for every other ending, bank exhaustion included.
        earlyDone: outcome.earlyDone,
      });
    },
  );

  // ===================================================================
  // POST /api/baseline/:learnerId/finalize
  // ===================================================================
  app.post(
    "/api/baseline/:learnerId/finalize",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["sessionId"],
          properties: {
            sessionId: { type: "string" },
            // Learner voice + neutral session telemetry (ADR 0009 §2, design
            // `AivoBaselineStage` exit ticket). Self-report, never scored;
            // breaks are never a negative signal.
            exitTicket: {
              type: "object",
              properties: {
                feeling: { type: "string", enum: ["great", "okay", "tough"] },
                workedBest: { type: "array", items: { type: "string", maxLength: 60 }, maxItems: 6 },
                breaksTaken: { type: "integer", minimum: 0, maximum: 50 },
              },
            },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        sessionId: string;
        exitTicket?: { feeling?: string; workedBest?: string[]; breaksTaken?: number };
      };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });

      const [row] = await db
        .select()
        .from(adaptiveBaselineSessions)
        .where(eq(adaptiveBaselineSessions.id, body.sessionId))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "Session not found" });
      if (row.learnerId !== learner.id) {
        return reply.status(403).send({ error: "Session does not belong to learner" });
      }

      // Idempotent replay: an already-FINALIZED session (finalizedAt set)
      // returns its persisted placement instead of re-running (and duplicating
      // append-only rows). status="completed" alone is NOT sufficient — the
      // last /respond sets that before any downstream write has happened.
      if (row.finalizedAt != null) {
        const existing = await readFinalizedPlacement(db, learner.id);
        return reply.send({ ...existing, alreadyFinalized: true });
      }

      const persisted = row.state as PersistedState;
      const session = hydrateServerSession(persisted);
      const snapshot = await resolveSessionSnapshot(db, learner.id, persisted);

      let final;
      try {
        final = finalizeServerSession({
          session,
          snapshot,
          estimator: configuredServingEstimator(),
        });
      } catch (err: any) {
        req.log?.error?.({ err_message: err?.message }, "baseline_finalize_failed");
        return reply.status(409).send({ error: "bank_integrity_error" });
      }
      const {
        result,
        subjectThetas,
        retestSummaries,
        subjectItemCounts,
        supportedRetest,
        estimatorShadow,
        servingEstimator,
        servingEstimatorVersion,
        servingFallbackReason,
      } = final;
      if (servingFallbackReason) {
        // Posterior serving was requested but unusable (prior-only or
        // bound-pinned) — the finalize FELL BACK to SGD. Fail-closed, loud.
        req.log?.warn?.(
          { reason: servingFallbackReason, session_id: row.id },
          "baseline_estimator_posterior_fallback",
        );
      }
      const hasSubjectThetas = Object.keys(subjectThetas).length > 0;

      // ATOMIC FINALIZATION. Every required downstream write — learner profile,
      // canonical adaptive profile, curriculum delivery level, decision
      // provenance, per-subject mastery placement, session status, and the
      // audit event — runs inside ONE transaction. If ANY of them fails the
      // transaction rolls back, so the session is NEVER marked "completed" on a
      // partial write. The client can safely retry; a concurrent finalize
      // serializes on the FOR UPDATE row lock and then replays idempotently.
      let adaptiveProfileVersion: number | null = null;
      try {
        adaptiveProfileVersion = await db.transaction(async (tx: any) => {
          // Lock the session row so concurrent finalizes serialize.
          const [locked] = await tx
            .select({ finalizedAt: adaptiveBaselineSessions.finalizedAt })
            .from(adaptiveBaselineSessions)
            .where(eq(adaptiveBaselineSessions.id, row.id))
            .for("update")
            .limit(1);
          if (locked?.finalizedAt != null) {
            // A peer already finalized while we waited on the lock — replay.
            return null;
          }

          // 0) CARE-TEAM FINALIZE GATE (ADR 0014 Decision 3). Re-evaluate the
          // PINNED requirement set (the policy this run started under —
          // legacy null-pin sessions fall back to the ACTIVE set). Finalize
          // is ALWAYS strict: a mid-run revocation or policy edit that broke
          // a required input aborts the WHOLE transaction via a typed error
          // — no placement, no clone job, no session completion — and the
          // caller parks the run as a resumable pending_resolution 409 with
          // every learner response preserved.
          const finalizeCtx = await loadBaselineReadiness(tx, {
            learnerId: learner.id,
            requirementSetId: (row as any).requirementSetId ?? undefined,
          });
          if (!finalizeCtx.readiness.canFinalize) {
            throw new BaselineFinalizeBlockedError(finalizeCtx);
          }
          // Snapshot the ALLOW decision + write the attribution ledger rows
          // for every satisfied requirement, atomically WITH finalization.
          const finalSnap = await persistReadinessSnapshot(tx, {
            learner,
            readiness: finalizeCtx.readiness,
            trigger: "baseline_finalize",
            sessionId: row.id,
          });
          await writeEvidenceLinks(tx, finalizeCtx.satisfiedEvidence, new Date());

          // 1) Multidimensional learner profile (idempotent upsert by learner).
          await tx
            .insert(learnerProfiles)
            .values({
              tenantId: learner.tenantId,
              learnerId: learner.id,
              thetaPlacement: result.finalTheta,
              subjectThetas: hasSubjectThetas ? subjectThetas : null,
              modalityFit: result.profile.modalityFit,
              processingSpeedMs: result.profile.processingSpeedMs,
              frustrationRate: result.profile.frustrationRate,
              attentionRunLength: result.profile.attentionRunLength,
              frustrationTolerance: result.profile.frustrationTolerance,
              itemsAdministered: result.itemsAdministered,
              baselineCompletedAt: new Date(),
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: learnerProfiles.learnerId,
              set: {
                thetaPlacement: result.finalTheta,
                subjectThetas: hasSubjectThetas ? subjectThetas : null,
                modalityFit: result.profile.modalityFit,
                processingSpeedMs: result.profile.processingSpeedMs,
                frustrationRate: result.profile.frustrationRate,
                attentionRunLength: result.profile.attentionRunLength,
                frustrationTolerance: result.profile.frustrationTolerance,
                itemsAdministered: result.itemsAdministered,
                baselineCompletedAt: new Date(),
                rebaselineRequestedAt: null,
                updatedAt: new Date(),
              },
            });

          // 2) Canonical append-only adaptive-profile revision.
          let version: number | null = null;
          const composed = composeAdaptiveProfileRow({
            learnerId: learner.id,
            tenantId: learner.tenantId,
            enrolledGradeRaw: learner.gradeLevel ?? null,
            result,
            subjectThetas,
            retestSummaries,
            subjectItemCounts,
            readingDifficulty: session.run.state.readingDifficulty,
            // Carried from the pre-run access check through the session state,
            // so the finalized profile records what the learner actually chose
            // instead of a hardcoded neutral default.
            accessPreferences: persisted.accessPreferences,
            // Adult/official access evidence loaded at start (with row-level
            // provenance) — the legitimate source for requiresAAC etc.
            accessContext: persisted.accessContext,
            now: new Date().toISOString(),
          });
          if (composed) {
            const written = await writeAdaptiveProfile(tx, composed);
            version = written.profileVersion;
          } else {
            req.log?.warn?.(
              { learner_grade: learner.gradeLevel ?? null },
              "adaptive_profile_skipped_unresolvable_grade",
            );
          }

          // 3) Curriculum delivery level + 4) decision provenance.
          const applied = await applyBaselineDeliveryLevel(tx, req.log, {
            learnerId: learner.id,
            theta: result.finalTheta,
            subjectThetas: hasSubjectThetas ? subjectThetas : null,
          });
          const patch =
            (applied as { patch?: { deliveryLevel?: string; gradeBand?: string } } | null)?.patch ?? null;
          const decision = buildBaselineDecisionRecord({
            learnerId: learner.id,
            tenantId: learner.tenantId ?? null,
            theta: result.finalTheta,
            subjectThetas: hasSubjectThetas ? subjectThetas : null,
            itemsAdministered: result.itemsAdministered,
            frustrationRate: result.profile.frustrationRate,
            modalityFit: result.profile.modalityFit,
            deliveryLevel: patch?.deliveryLevel ?? null,
            gradeBand: patch?.gradeBand ?? null,
            ruleVersion: BASELINE_RULE_VERSION,
            effectiveAt: new Date().toISOString(),
          });
          await tx.insert(brainProfileChanges).values({
            id: `baseline-${row.id}`,
            tenantId: learner.tenantId ?? "",
            learnerId: learner.id,
            brainProfileId: "baseline-pending",
            revision: 1,
            kind: decision.kind,
            fields: decision.fields,
            summary: decision.summary,
            source: decision.source,
            requiresAck: decision.requiresAck,
            createdAt: decision.effectiveAt,
          });

          // 5) Per-subject mastery placement — seed learner_skill_mastery from
          // the baseline θ so mastery-svc's model starts from a real placement
          // (previously the baseline never wrote mastery).
          if (learner.tenantId) {
            for (const [subject, theta] of Object.entries(subjectThetas)) {
              const t = Number(theta);
              const pMastery = 1 / (1 + Math.exp(-t));
              const skillId = `baseline:${subject}`;
              await tx
                .insert(learnerSkillMastery)
                .values({
                  learnerId: learner.id,
                  tenantId: learner.tenantId,
                  skillId,
                  subject,
                  pMastery,
                  theta: t,
                  pInit: pMastery,
                  nObs: subjectItemCounts?.[subject] ?? 0,
                  modelVersion: "baseline-v2",
                  updatedAt: new Date(),
                })
                .onConflictDoUpdate({
                  target: [learnerSkillMastery.learnerId, learnerSkillMastery.skillId],
                  set: {
                    tenantId: learner.tenantId,
                    subject,
                    pMastery,
                    theta: t,
                    pInit: pMastery,
                    nObs: subjectItemCounts?.[subject] ?? 0,
                    modelVersion: "baseline-v2",
                    updatedAt: new Date(),
                  },
                });
            }
          }

          // 6) DURABLE BRAIN CLONE JOB — the transactional outbox
          // (AIVO-P1-09). A row in brain_clone_jobs commits ATOMICALLY with
          // the baseline result and profile revision above: if this insert
          // fails the whole finalize rolls back, and if finalize commits the
          // job is durably queued — no fire-and-forget HTTP call, no event
          // that can be lost between commit and publish. brain-svc's
          // clone-job worker claims it, re-checks consent, and builds the
          // clone (services/brain-svc clone_job_worker.py).
          //
          // Idempotency: one non-terminal job per (tenant, learner). A
          // crash-and-retry finalize re-enters this transaction (finalizedAt
          // still null) and finds its own previous job row only if the prior
          // attempt committed — in which case finalizedAt would be set and the
          // replay path above answers. A learner re-baselining after a
          // completed job gets a NEW job for the new revision.
          if (learner.tenantId && version != null) {
            // Status vocabulary is the canonical CLONE_STATUSES set
            // (docs/brain-clone-state-machine.md): a retry is "queued" again
            // (backoff rides on retry_count + updated_at), a consent-blocked
            // job is "awaiting_required_inputs".
            const [openJob] = await tx
              .select({ id: brainCloneJobs.id })
              .from(brainCloneJobs)
              .where(
                and(
                  eq(brainCloneJobs.tenantId, learner.tenantId),
                  eq(brainCloneJobs.learnerId, learner.id),
                  inArray(brainCloneJobs.status, [
                    "queued",
                    "awaiting_required_inputs",
                    "generating_profile",
                  ]),
                ),
              )
              .limit(1);
            if (openJob) {
              // A re-baseline while a job is still open: point the open job at
              // the NEW revision (and the NEW readiness pin) so the build
              // never consumes a stale one.
              await tx
                .update(brainCloneJobs)
                .set({
                  profileRevision: version,
                  policyVersion: finalizeCtx.set.policyHash,
                  sourceSnapshotHash: finalSnap.snapshotHash,
                  updatedAt: new Date().toISOString(),
                })
                .where(eq(brainCloneJobs.id, openJob.id));
            }
            if (!openJob) {
              const jobId = `bcj_${randomUUID()}`;
              const nowIso = new Date().toISOString();
              await tx.insert(brainCloneJobs).values({
                id: jobId,
                tenantId: learner.tenantId,
                learnerId: learner.id,
                profileRevision: version,
                status: "queued",
                assessmentVersions: { adaptiveProfileVersion: version, bankVersion: snapshot.bankVersion },
                // ADR 0014 Decision 7: the readiness pin rides on the job so
                // the clone worker can recheck the exact policy + evidence
                // snapshot this finalization consumed.
                policyVersion: finalizeCtx.set.policyHash,
                sourceSnapshotHash: finalSnap.snapshotHash,
                createdBy: "assessment-svc:baseline-finalize",
                createdAt: nowIso,
                updatedAt: nowIso,
              });
              await tx.insert(brainCloneJobEvents).values({
                id: `bcje_${randomUUID()}`,
                jobId,
                tenantId: learner.tenantId,
                learnerId: learner.id,
                status: "queued",
                source: "assessment-svc:baseline-finalize",
                explanation: `Queued by baseline finalization (profile revision v${version}).`,
                profileRevision: version,
                createdAt: nowIso,
              });
            }
          }

          // 7) Mark the session FINALIZED — ONLY reached if every write above
          // succeeded (otherwise the whole transaction rolls back, finalizedAt
          // stays null, and the finalize is safely retryable). The exit ticket
          // (learner voice + break telemetry) rides in the session state so
          // the evidence ledger can cite it as learner self-report.
          await tx
            .update(adaptiveBaselineSessions)
            .set({
              status: "completed",
              completedAt: new Date(),
              finalizedAt: new Date(),
              updatedAt: new Date(),
              state: {
                ...(row.state as PersistedState),
                ...(body.exitTicket ? { exitTicket: body.exitTicket } : {}),
                // Estimator shadow record (GL-A5-3 remainder): both
                // estimators over the same evidence + which one served.
                // The cutover decision reads these across real sessions.
                estimatorShadow: {
                  ...estimatorShadow,
                  servingEstimator,
                  servingEstimatorVersion,
                  ...(servingFallbackReason ? { servingFallbackReason } : {}),
                },
              },
            })
            .where(eq(adaptiveBaselineSessions.id, row.id));

          // 7b) Durable baseline.finalized event — atomic with finalization.
          const finalizedPayload: BaselineLifecyclePayload = {
            learnerId: learner.id,
            sessionId: row.id,
            requirementSetId: finalizeCtx.set.id,
            requirementSetVersion: finalizeCtx.set.version,
            policyHash: finalizeCtx.set.policyHash,
            readinessSnapshotId: finalSnap.id,
          };
          await enqueueAdaptiveEvent(tx, {
            tenantId: learner.tenantId,
            learnerId: learner.id,
            eventType: EVENTS.BASELINE_FINALIZED,
            aggregateType: "adaptive_baseline_session",
            aggregateId: row.id,
            payload: finalizedPayload as unknown as Record<string, unknown>,
            sourceService: "assessment-svc",
            audience: "brain-svc",
            targetPath: BRAIN_READINESS_RECHECK_PATH,
            idempotencyKey: `baseline_finalized:${row.id}`,
          });

          // 7c) Audit event (rides in the txn so it's atomic with completion).
          await emitAssessmentAudit({
            db: tx,
            request: req,
            eventType: "BASELINE_ASSESSMENT_COMPLETED",
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            resourceId: row.id,
            details: {
              thetaPlacement: result.finalTheta,
              itemsAdministered: result.itemsAdministered,
              subjects: Object.keys(subjectThetas),
              // Which estimator produced the placement, and how far the
              // shadow estimator sat from it — the audit trail for the
              // estimator-cutover decision (GL-A5-3 remainder).
              estimator: servingEstimator,
              estimatorVersion: servingEstimatorVersion,
              estimatorShadowAbsDifference: estimatorShadow.absDifference,
              ...(servingFallbackReason ? { estimatorFallbackReason: servingFallbackReason } : {}),
            },
          });

          return version;
        });
      } catch (err: any) {
        if (err instanceof BaselineFinalizeBlockedError) {
          for (const b of err.loaded.readiness.blockers) {
            baselineReadinessBlockedTotal.increment(1, { reason: b.code });
          }
          // The PINNED requirement set is no longer satisfied (mid-run
          // revocation / invalidated evidence). The transaction rolled back
          // — responses preserved, no placement, no clone job, session still
          // resumable. Persist the refusal snapshot OUTSIDE the failed tx so
          // the gate decision is durable, then park as pending_resolution.
          const blockedSnap = await persistReadinessSnapshot(db, {
            learner,
            readiness: err.loaded.readiness,
            trigger: "baseline_finalize",
            sessionId: row.id,
          });
          await emitAssessmentAudit({
            db,
            request: req,
            eventType: "BASELINE_FINALIZE_BLOCKED",
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            resourceId: row.id,
            resourceType: "adaptive_baseline_session",
            details: {
              readinessSnapshotId: blockedSnap.id,
              requirementSetId: err.loaded.set.id,
              requirementSetVersion: err.loaded.set.version,
              policyHash: err.loaded.set.policyHash,
              blockerCodes: err.loaded.readiness.blockers.map((b) => b.code),
            },
          });
          return reply.status(409).send({
            error: BASELINE_PREREQ_ERROR,
            code: BASELINE_PREREQ_ERROR,
            state: "pending_resolution",
            readiness: err.loaded.readiness,
          });
        }
        // The transaction rolled back — the session is NOT completed and no
        // partial downstream state was persisted. This is an OBSERVABLE
        // failure state: the caller (or a reconciliation retry) can safely
        // re-POST finalize.
        req.log?.error?.(
          { err_message: err?.message, session_id: row.id },
          "baseline_finalize_transaction_failed",
        );
        return reply.status(500).send({
          error: "finalize_failed",
          message: "Baseline finalization could not be committed; the session was not completed. Retry.",
          retryable: true,
        });
      }

      // If a concurrent finalize won the race, replay its persisted placement.
      if (adaptiveProfileVersion === null && (await isSessionFinalized(db, row.id))) {
        const existing = await readFinalizedPlacement(db, learner.id);
        return reply.send({ ...existing, alreadyFinalized: true });
      }

      return reply.send({
        learnerId: learner.id,
        thetaPlacement: result.finalTheta,
        subjectThetas: hasSubjectThetas ? subjectThetas : null,
        profile: result.profile,
        itemsAdministered: result.itemsAdministered,
        dynamicAssessment: {
          retestedItems: supportedRetest.length,
          bySubject: retestSummaries,
        },
        adaptiveProfileVersion,
      });
    },
  );

  // ===================================================================
  // GET /api/baseline/:learnerId/adaptive-profile
  // ===================================================================
  // Latest revision of the canonical multidimensional profile — the row
  // the finalize step appends and the adaptive planner reads.
  app.get(
    "/api/baseline/:learnerId/adaptive-profile",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });

      const row = await readLatestAdaptiveProfile(db, {
        learnerId: learner.id,
        tenantId: learner.tenantId,
      });
      if (!row) return reply.status(404).send({ error: "No adaptive profile yet" });
      return reply.send({ profile: row });
    },
  );

  // Adult / post-secondary capability state (GL-A5-4 remainder). The honest,
  // queryable answer to "can AIVO baseline an adult learner?" — derived from
  // the live bank (adult-authored items in frozen+approved versions, same
  // floors as K-12), never a hardcoded claim. Product surfaces render THIS
  // instead of implying support, and the report names exactly what a
  // qualified adult instrument must satisfy.
  app.get(
    "/api/baseline/capability/adult",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
      },
      preHandler: authenticate,
    },
    async (_req, reply) => {
      const db = (app as any).db;
      return reply.send(await adultCapabilityReport(db));
    },
  );
}
