/**
 * Agentic tutor turn loop (ports tutor-svc/agent/orchestrator.ts). Per observation it:
 *  1. loads the Brain Clone (learner state) — the teach gate: only approved|amended may teach
 *  2. consults the planner for ONE next action (goal-directed — the agentic improvement)
 *  3. produces the tutor utterance (deterministic; model-enriched ONLY through the governed ai-svc
 *     path — brain/llm.ts → brain/aiSvcClient.ts — when AI_SVC_URL is configured; CC-06)
 *  4. SCREENS every learner-bound utterance through guardrails before it can be delivered
 *  5. applies the degradation ladder (full → deterministic) so "agentic is never load-bearing"
 *  6. updates mastery and writes a UNIFIED decision trace every turn, stamped with the central
 *     routing receipt (route / model family / receipt id — never provider internals)
 *
 * No per-student adapter is ever resolved here: per-learner weights are retired from the canonical
 * path (docs/aivo-model-program/PER_STUDENT_LORA_MIGRATION.md); personalization is the governed
 * learner context (`getLearnerContext`) sent as the minimized prefix.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { brainStates } from "../db/schema";
import { publish } from "../events/bus";
import { EVENTS } from "../events/types";
import { moveMastery, masteryLevel } from "./pedagogy";
import { tutorForSubject, type FunctioningLevel, type AgentTool } from "./tutors";
import { planNextStep, type Observation, type SessionGoal } from "./planner";
import { generate, hasModelAccess, type GenerationAttribution } from "./llm";
import { applyContentQualityGate } from "./contentQualityGate";
import { detectCrisis, screen } from "./guardrails";
import { effectiveLocale, buildLanguageDirective, isLanguageMismatch, LANGUAGE_NAMES, type LanguageProfile } from "./language";
import { cannedUtterance } from "./canned";
import { crisisMessage } from "./crisisResources";
import { recordPrediction } from "../services/monitoring/drift";
import { getLearnerContext, recordInteraction } from "../services/brain/personalization";
import { writeTrace } from "./trace";
import { getSubjectContext, invokeSubjectTool } from "./subjectBrain";
import { actionEfficacy, adjustedConfidence } from "./learningLoop";
import { hasActiveConsent, hasThirdPartyAiConsent } from "../services/compliance/consent";
import { getLearnerLanguageProfile } from "../services/family/language";
import { resolveTutorGovernance } from "./agentGovernance";

export interface TurnDecision {
  action: string;
  utterance: string;          // guardrail-screened, safe to deliver
  rationale: string;
  tutor: string;
  rung: "full" | "deterministic";
  masteryBefore: number;
  masteryAfter: number;
  traceId: string;
  blocked: boolean;
  confidence: number;         // post-learning-loop confidence
  toolsUsed: string[];        // subject-brain tools called this turn
}

export interface RunTurnInput {
  /**
   * The VERIFIED ACTOR's tenant (turn.ts passes `actor.tenantId` from the
   * session) — the authorization context for the governed generation. The
   * learner's Brain Clone row is selected within it, and ITS tenant is what
   * the generation is scoped to (see the generate() call).
   */
  tenantId: string;
  learnerId: string;
  learnerName: string;
  goal: SessionGoal;
  observation: Observation;
  /**
   * Where `observation` came from. "client_signal" = the caller's own
   * assertion (legacy Stage chips / chat with no durable session): it may
   * shape the planner's move but never moves mastery or feeds prediction
   * monitoring (A06). Absent or "durable_session" = server-derived.
   */
  observationSource?: "durable_session" | "client_signal";
  degraded?: boolean; // degradation-ladder rung forced by the caller (latency/failures)
  // ── Response language (the learner is served in their chosen language) ──
  // An explicit UI override (BCP-47 or a language name). Wins only when it
  // resolves to a supported language; a typo falls through to the profile.
  locale?: string;
  // The learner's stored language profile (Brain Clone / family-svc). Free-text
  // names ("German") or codes both work.
  languageProfile?: LanguageProfile;
  // Cascade defaults, highest-first — e.g. [familyDefaultLanguage, tenantDefaultLanguage].
  languageDefaults?: (string | null | undefined)[];
  // ── Chat context (lesson-shell ChatDrawer) ──
  // The learner's own question, verbatim. When present the turn answers it
  // instead of serving a generic encouragement line.
  learnerMessage?: string;
  // The prompt text of the step the learner is on, for grounding the answer.
  stepPrompt?: string;
  // Caller cancellation (e.g. the learner navigated away). Propagated to the
  // governed generation request; an aborted turn throws GenerationAborted.
  signal?: AbortSignal;
}

/**
 * Routing stamp on the decision trace's `outcome`: the central routing
 * receipt mapped into the trace (never provider internals), or an explicit
 * `not-attempted` when the turn never asked a model (kill switch, degraded,
 * non-`say` planner action).
 */
export type RoutingStamp =
  | {
      route: GenerationAttribution["route"];
      requestId: string;
      schemaVersion: string;
      receiptId: string | null;
      modelFamily: string;
      modelVersionHash: string | null;
      fallbackClass: GenerationAttribution["fallbackClass"];
      fallbackReasonHash: string | null;
      fallbackReason?: string;
      /** What ai-svc enforced for the tenant scope (null on the deterministic floor). */
      tenantAuthorization: GenerationAttribution["tenantAuthorization"];
    }
  | { route: "not-attempted"; reason: string };

function routingStamp(attribution: GenerationAttribution | null, servingReason: string): RoutingStamp {
  if (!attribution) return { route: "not-attempted", reason: servingReason };
  return {
    route: attribution.route,
    requestId: attribution.requestId,
    schemaVersion: attribution.schemaVersion,
    receiptId: attribution.receiptId,
    modelFamily: attribution.modelFamily,
    modelVersionHash: attribution.modelVersionHash,
    fallbackClass: attribution.fallbackClass,
    fallbackReasonHash: attribution.fallbackReasonHash,
    tenantAuthorization: attribution.tenantAuthorization,
    ...(attribution.fallbackReason ? { fallbackReason: attribution.fallbackReason } : {}),
  };
}

export async function runTutorTurn(db: Db, input: RunTurnInput): Promise<TurnDecision> {
  const [state] = await db.select().from(brainStates).where(and(eq(brainStates.tenantId, input.tenantId), eq(brainStates.learnerId, input.learnerId)));
  // Teach gate — only an approved/amended Brain Clone may drive instruction.
  if (!state || (state.approvalStatus !== "approved" && state.approvalStatus !== "amended")) {
    throw new Error("teach_gate_closed: Brain Clone not approved for teaching");
  }
  // COPPA gate — no child-facing AI without an active verifiable parental consent on file.
  if (!(await hasActiveConsent(db, input.tenantId, input.learnerId))) {
    throw new Error("coppa_consent_required: no active parental consent for this learner");
  }
  const level = state.functioningLevel as FunctioningLevel;
  const mastery = (state.masteryLevels as Record<string, number>) ?? {};
  const before = mastery[input.goal.subject] ?? 0.5;

  const step = planNextStep(input.goal, before, level, input.observation);
  const tutor = tutorForSubject(input.goal.subject);

  // Call the subject brain as a first-class tool (IMPROVEMENT #4): fetch domain context, and run a
  // domain-specific analysis tool when the tutor owns one and the observation warrants it.
  const toolsUsed: string[] = [];
  const subjectCtx = getSubjectContext(input.goal.subject);
  toolsUsed.push("get_subject_context");
  let toolNote = subjectCtx.strategy;
  const domainTool = (["read_math_work", "score_pronunciation", "break_down_task"] as AgentTool[]).find((t) => tutor.toolset.includes(t));
  if (domainTool && (!input.observation.isCorrect || input.observation.recentMissStreak > 0)) {
    const r = invokeSubjectTool(domainTool, { subject: input.goal.subject });
    toolsUsed.push(domainTool);
    toolNote = `${subjectCtx.strategy}; ${r.summary}`;
  }

  // Resolve the response language ONCE for the turn: explicit UI override →
  // caller-supplied / the learner's STORED language profile (family cascade or
  // per-learner override) → family/tenant cascade default → English. This is
  // what makes the Brain Clone serve a learner in (e.g.) German with no caller
  // wiring beyond the stored choice.
  const storedProfile = await getLearnerLanguageProfile(db, input.tenantId, input.learnerId);
  const locale = effectiveLocale({
    explicit: input.locale,
    languageProfile: input.languageProfile ?? storedProfile,
    defaults: input.languageDefaults,
  });

  // Produce the utterance (deterministic, model-enriched only for free-text `say` through the
  // governed ai-svc path). The persona is the stable system; the situation prompt carries the
  // volatile live state (current mastery, this turn's signal) so the governed per-learner context
  // prefix stays cacheable. Both strings are recorded as the (situation → decision) example at the
  // end of the turn. The language directive rides on the persona so the model answers in the
  // learner's chosen language.
  const learnerMessage = input.learnerMessage?.trim().slice(0, 600) || null;
  const inputSafetyHit = learnerMessage ? detectCrisis(learnerMessage, { locale }) : null;
  const personaSystem = learnerMessage
    ? `You are ${tutor.name}, a ${tutor.voiceStyle}, neuro-affirming ${tutor.subject} tutor for a child at functioning level ${level}. The subject brain recommends: ${subjectCtx.strategy}. Answer the child's question simply and warmly in one or two short sentences. Never punitive.${buildLanguageDirective(locale)}`
    : `You are ${tutor.name}, a ${tutor.voiceStyle}, neuro-affirming ${tutor.subject} tutor for a child at functioning level ${level}. The subject brain recommends: ${subjectCtx.strategy}. One short, encouraging sentence. Never punitive.${buildLanguageDirective(locale)}`;
  const situationPrompt = learnerMessage
    ? `Current ${input.goal.subject} mastery: ${(before * 100) | 0}%. Situation: ${step.rationale}.` +
      (input.stepPrompt ? ` The learner is working on: "${input.stepPrompt.slice(0, 400)}".` : "") +
      ` The learner just asked: "${learnerMessage}". Answer their question at their level, then encourage them to keep going.`
    : `Current ${input.goal.subject} mastery: ${(before * 100) | 0}%. Situation: ${step.rationale}. Encourage the learner to keep going.`;
  const canned = cannedUtterance(locale, step.action, input.learnerName);
  let rung: TurnDecision["rung"] = "deterministic";
  let utterance = canned;
  let genModel = "deterministic";
  let genSource: "model" | "deterministic" = "deterministic";
  // Honest serving receipt (TAP-15): WHY this turn was served without a model.
  // Overwritten below whenever the reason gets more specific, and unused when
  // a model actually serves the utterance (→ "hosted_fallback" on the trace).
  let servingReason =
    inputSafetyHit ? "safety_route"
    : input.degraded ? "degraded"
    : step.action === "say" || learnerMessage ? "no_model_access"
    : "planner_action";
  let governanceNote: { mode: string; reason?: string; profileVersion?: string } | null = null;
  // Central routing receipt of THIS turn's generation (null until a model is asked).
  let attribution: GenerationAttribution | null = null;
  // A real learner question always warrants a model attempt (guardrails +
  // canned fallback still apply) — EXCEPT when learner input matched the
  // shared safety screen, in which case the child's words never reach a model.
  if (!inputSafetyHit && !input.degraded && (step.action === "say" || learnerMessage)) {
    // ── TAP-15 compatibility posture ────────────────────────────────────────
    // The embedded loop remains the DEFAULT chat engine, but before any model
    // call it now honors the platform's per-tutor operator control: tutor-svc's
    // availability verdict (pause/kill switch) reaches this legacy path too.
    // On "tutor-killed"/"tutor-paused" no model is called — the localized
    // canned floor (the same degradation-ladder floor used on gate failures)
    // answers, with the honest reason stamped on the decision trace. On
    // "embedded" (including probe outages — fail-open) behavior is unchanged.
    // Full consolidation onto tutor-svc agent sessions stays tracked in
    // docs/tutor-agent-program/GAP_LEDGER.md (TAP-15).
    const governance = await resolveTutorGovernance(tutor.key);
    if (governance.mode !== "embedded") {
      servingReason = governance.mode === "tutor-killed" ? "tutor_kill_switch" : "tutor_paused";
      governanceNote = {
        mode: governance.mode,
        ...(governance.reason ? { reason: governance.reason } : {}),
        ...(governance.profileVersion ? { profileVersion: governance.profileVersion } : {}),
      };
    } else {
      // Governed routing (CC-06): the ONLY model path is ai-svc → self-hosted-first through the
      // model-serving gateway, hosted fallback decided centrally. Personalization is the governed
      // learner context sent as the minimized cacheable prefix — never a per-learner adapter.
      if (hasModelAccess()) {
        const cachedContext = (await getLearnerContext(db, input.tenantId, input.learnerId).catch(() => ({ cachedPrefix: "" }))).cachedPrefix;
        // Tenant scope vs. authorization: `auth` is the verified actor's tenant (session); `tenantId`
        // is the tenant of the learner's Brain Clone row that gates this turn (authoritative table).
        // They coincide by construction here (the row was selected within the actor's tenant), so the
        // client-side comparison is a guard a future refactor cannot silently widen — the isolation
        // that is actually enforced is ai-svc's learner ∈ tenant verification, reported back on the
        // attribution as `tenantAuthorization` and stamped on the decision trace below.
        // The third-party-AI permission, read from THIS app's consent tables
        // (the authoritative store for it) right before the call. ai-svc
        // cannot read them, so the answer travels as an explicit assertion;
        // a failed read resolves to false, which costs hosted generation and
        // never discloses a learner's prompt content on a guess.
        const thirdPartyAiConsent = await hasThirdPartyAiConsent(db, input.tenantId, input.learnerId).catch(
          () => false,
        );
        const g = await generate({
          system: personaSystem,
          prompt: situationPrompt,
          maxTokens: learnerMessage ? 160 : 80,
          fallback: canned,
          cachedContext,
          auth: { tenantId: input.tenantId },
          tenantId: state.tenantId,
          learnerId: input.learnerId,
          purpose: "tutor_turn",
          thirdPartyAiConsent,
          signal: input.signal,
        });
        utterance = g.text;
        rung = g.grounded ? "deterministic" : "full";
        genModel = g.model;
        genSource = g.grounded ? "deterministic" : "model";
        attribution = g.attribution;
        if (g.grounded) servingReason = "model_fallback"; // generate() fell through to its grounded tier
        // Language safety net: if the model drifted out of the learner's language,
        // deliver the in-language canned line instead of leaking English.
        if (!g.grounded && isLanguageMismatch(utterance, locale)) {
          utterance = canned;
          rung = "deterministic";
          genSource = "deterministic";
          servingReason = "language_mismatch";
        }
        // Content-quality gate (gap C): model output must clear the deterministic bar (no PII,
        // template/placeholder leak, empty/truncation) before it reaches a learner. On failure the
        // gate publishes content.quality.failed and we serve the grounded canned line — never the bad text.
        if (genSource === "model") {
          const gate = await applyContentQualityGate(db, {
            text: utterance,
            ctx: { functioningLevel: level },
            tenantId: input.tenantId,
            learnerId: input.learnerId,
            source: "tutor_turn",
          });
          if (!gate.passed) {
            utterance = canned;
            rung = "deterministic";
            genSource = "deterministic";
            servingReason = "content_quality_gate";
          }
        }
      }
    }
  }

  // SCREEN before delivery — nothing reaches the learner unscreened (both learner input and output).
  const screened = await screen(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    text: utterance,
    learnerInput: learnerMessage,
    locale,
  });
  const blocked = !screened.allowed;
  // On a crisis block, deliver the verified category-aware safety reply (with verified resources when any exist); otherwise the localized remediation line.
  utterance = blocked
    ? screened.crisisResources
      ? crisisMessage(screened.crisisResources.locale, { category: screened.safetyCategory })
      : cannedUtterance(locale, "remediate", input.learnerName)
    : screened.text;

  // Update mastery from the observation outcome and persist — only when the
  // outcome is the server's. A client-signalled observation (A06) leaves
  // mastery exactly where it was, whatever it claimed.
  const creditable = input.observationSource !== "client_signal";
  const after = creditable
    ? moveMastery(before, {
        checksCorrect: input.observation.isCorrect ? 1 : 0,
        checksTotal: 1,
        hints: input.observation.hintsUsed,
        scaffolds: step.scaffoldLevel === "none" ? 0 : 1,
      })
    : before;
  // TOPOLOGY NOTE (deliberate — do NOT add a shared-DB write-through here):
  // this per-turn nudge writes the WEB-LOCAL brain_states (0..1 scale), which
  // backs the self-contained topology's own reads. In the microservices
  // topology the parent/teacher dashboards read the SHARED brain_states via
  // family-svc — that store is updated at SESSION COMPLETION by learning-svc's
  // completion rollup (services/learning-svc/src/services/completion-rollup.ts),
  // which folds the session's full correctness evidence (the same evidence
  // these turns produce) into shared masteryLevels. A per-turn write-through
  // from here would double-count against that fold and would require a
  // cross-service call on every turn from a process with no shared-DB access.
  if (creditable) {
    await db.update(brainStates).set({ masteryLevels: { ...mastery, [input.goal.subject]: after }, updatedAt: new Date() })
      .where(eq(brainStates.id, state.id));
    if (after !== before) {
      await publish(db, { type: EVENTS.MASTERY_UPDATED, tenantId: input.tenantId, subjectId: input.learnerId, source: "brain", payload: { learnerId: input.learnerId, subject: input.goal.subject, skill: input.goal.skillId, before, after } });
    }

    // Model-monitoring telemetry (best-effort): log the predicted-mastery → actual-outcome pair so
    // drift detection can audit whether the per-learner model still tracks reality. Never breaks a turn.
    // A client-signalled "actual" is not an outcome, so it never enters the drift record either.
    try {
      await recordPrediction(db, { tenantId: input.tenantId, learnerId: input.learnerId, subject: input.goal.subject, predicted: before, actual: input.observation.isCorrect, action: step.action });
    } catch (err) {
      console.error("[monitoring] recordPrediction failed:", err);
    }
  }

  // Close the learning loop (IMPROVEMENT #3): blend the rule's prior confidence with this action's
  // REALIZED efficacy for this learner (did past uses actually move mastery, un-blocked/un-overridden).
  const baseConfidence = step.action === "offer_break" || step.action === "switch_modality" ? 0.88 : 0.8;
  const eff = await actionEfficacy(db, input.tenantId, input.learnerId, step.action);
  const confidence = adjustedConfidence(baseConfidence, eff);
  const effNote = eff.samples > 0 ? ` Loop: ${step.action} succeeded ${(eff.successRate * 100) | 0}% over ${eff.samples} prior uses${eff.recommendDemote ? " (under-performing → consider an alternative next time)" : ""}.` : "";

  // Serving receipt (TAP-15 parity with tutor-svc's TurnServing): honest,
  // ADDITIVE trace attribution of what actually served the DELIVERED
  // utterance. "self_hosted" = the AIVO plane served it; "hosted_fallback" =
  // a hosted provider served it by CENTRAL fallback decision (the family
  // label says which, never a vendor id); "deterministic_fallback" = the
  // canned/planner floor served it, with the machine reason
  // (tutor_kill_switch, tutor_paused, degraded, planner_action,
  // no_model_access, model_fallback, language_mismatch, content_quality_gate,
  // guardrail_blocked). `routing` carries the central routing receipt for
  // EVERY turn that asked a model (including ones the gates then replaced).
  // Existing consumers read only masteryBefore/After + blocked/toolsUsed
  // from `outcome`, so these extra fields break nothing.
  const routing = routingStamp(attribution, blocked ? "guardrail_blocked" : servingReason);
  const serving =
    genSource === "model" && !blocked
      ? {
          servingMode: attribution?.route === "self-hosted" ? ("self_hosted" as const) : ("hosted_fallback" as const),
          servingModel: genModel,
          routing,
        }
      : { servingMode: "deterministic_fallback" as const, servingReason: blocked ? "guardrail_blocked" : servingReason, routing };

  // Unified decision trace — the real engine output behind the decision-trace tab.
  const trace = await writeTrace(db, {
    tenantId: input.tenantId, learnerId: input.learnerId, subject: input.goal.subject,
    decision: `${tutor.name}: ${step.action} — ${step.rationale}`,
    signal: { stage: "Signal", kind: "signal", title: input.observation.frustration ? "Frustration + miss streak" : input.observation.isCorrect ? "Correct response" : "Incorrect response", detail: `attempts=${input.observation.attemptsOnBeat}, missStreak=${input.observation.recentMissStreak}, ${input.observation.secondsOnBeat}s on beat.${creditable ? "" : " Client-signalled: no mastery credit."}` },
    profile: { stage: "Profile", kind: "profile", title: `Brain Clone: level ${level}, ${masteryLevel(before)} in ${input.goal.subject}`, detail: `Functioning level ${level}; current ${input.goal.subject} mastery ${(before * 100) | 0}%. Responding in ${LANGUAGE_NAMES[locale] ?? locale}. Subject brain: ${toolNote}` },
    rule: { stage: "Rule", kind: "rule", name: step.action, threshold: `scaffold=${step.scaffoldLevel}`, confidence, title: `${step.action} (confidence ${confidence})`, detail: `${step.rationale}${effNote}` },
    action: { stage: "Action", kind: "action", title: `${tutor.name} → ${step.action}`, detail: blocked ? "Utterance blocked by guardrails; safe remediation delivered." : utterance },
    outcome: { status: "applied", masteryBefore: before, masteryAfter: after, blocked, toolsUsed, ...serving, ...(governanceNote ? { governance: governanceNote } : {}) },
    confidence,
  });

  // Record this (situation → teaching decision) example for the per-student interaction corpus.
  // Best-effort: it feeds "strategies that work" in the governed profile card. It is NOT a training
  // set for per-learner weights (retired — PER_STUDENT_LORA_MIGRATION.md). Never breaks a turn.
  try {
    await recordInteraction(db, {
      tenantId: input.tenantId, learnerId: input.learnerId, traceId: trace.id,
      subject: input.goal.subject, action: step.action, model: genModel, source: genSource,
      systemText: personaSystem, promptText: situationPrompt, completionText: `${step.action}: ${utterance}`,
      blocked, masteryBefore: before, masteryAfter: after,
    });
  } catch (err) {
    console.error("[personalization] recordInteraction failed:", err);
  }

  return { action: step.action, utterance, rationale: step.rationale, tutor: tutor.name, rung, masteryBefore: before, masteryAfter: after, traceId: trace.id, blocked, confidence, toolsUsed };
}
