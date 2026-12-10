/**
 * Server-authoritative adaptive-baseline SESSION orchestrator.
 *
 * Wraps the pure run-loop (`adaptive-baseline-runner.ts`) and the
 * server-authoritative bank (`baseline-bank.ts`) so the route layer only
 * loads a bank snapshot, persists the serialized session, and ships
 * render-safe items. The security properties the brief (§6) requires are
 * enforced here, not in the handlers:
 *
 *   - The client sends ONLY `{ servedActivityId, response, responseTimeMs,
 *     telemetry }`. It never sends the bank, item parameters, or `correct`.
 *   - The authoritative item + answer key are resolved from the pinned
 *     server snapshot; scoring happens server-side (`scoreResponse`).
 *   - A response is rejected unless it answers the exact item last served
 *     (`unexpected_item`), the item exists (`unknown_item`), and was not
 *     already answered (`duplicate_item`).
 *   - The pinned snapshot is re-verified on every request — a drifted or
 *     swapped bank throws rather than silently re-scoring the learner.
 *   - Outbound items pass `assertRenderSafe`, so no key/param can leak.
 *
 * Pure: no DB, no Fastify. The route serializes/hydrates and persists.
 */
import { planFirstActivities, type FirstActivityByDomain } from "./discovery-first-activity.js";
import {
  startRun,
  respondToItem,
  respondToRetest,
  finalizeRun,
  serializeSession,
  hydrateSession,
  summarizeRetestBySubject,
  administeredCountsBySubject,
  retestEvidenceBySubject,
  type SubjectRetestEvidence,
  type RunSession,
  type RunPhase,
  type SerializedRunSession,
  type RespondRejection,
} from "./adaptive-baseline-runner.js";
import {
  ESTIMATION_KERNEL_VERSION,
  estimateSubjectThetas,
  estimateSubjects,
  legacySubjectThetas2pl,
  shadowCompare,
  type ItemResponse,
  type SubjectEstimate,
  type BaselineResult,
  type ShadowComparison,
  type SupportedRetestRecord,
  type SupportedRetestSummary,
} from "@aivo/adaptive-baseline";
import {
  type BankSnapshot,
  type BankSnapshotRef,
  type RenderSafeItem,
  assertRenderSafe,
  bankBaselineItems,
  resolveItem,
  scoreResponse,
  snapshotRef,
  supportForItem,
  toRenderSafeItem,
  verifySnapshot,
} from "./baseline-bank.js";
import { canonicalSubjectKey, type GradeBand, type ValidatedScaleArtifact } from "@aivo/scoring";
import { MAX_ABS_DIFFICULTY } from "./baseline-difficulty.js";
import { measuredInLanguageBySubject } from "./placement-language.js";
import {
  SUBJECT_ESTIMATE_SEED,
  buildSubjectMeasurements,
  isAcademicPlacementSubject,
  type MeasuredSubject,
} from "./subject-measurement.js";

export interface ServerSession {
  run: RunSession;
  bankRef: BankSnapshotRef;
  itemsAnswered: number;
}

export interface SerializedServerSession {
  run: SerializedRunSession;
  bankRef: BankSnapshotRef;
  itemsAnswered: number;
}

export function serializeServerSession(s: ServerSession): SerializedServerSession {
  return { run: serializeSession(s.run), bankRef: s.bankRef, itemsAnswered: s.itemsAnswered };
}

export function hydrateServerSession(s: SerializedServerSession): ServerSession {
  return { run: hydrateSession(s.run), bankRef: s.bankRef, itemsAnswered: s.itemsAnswered ?? 0 };
}

function renderSafe(
  snapshot: BankSnapshot,
  id: string | null | undefined,
  opts: { withSupport?: boolean } = {},
): RenderSafeItem | null {
  if (!id) return null;
  const item = resolveItem(snapshot, id);
  if (!item) return null;
  const safe = toRenderSafeItem(item);
  if (opts.withSupport) safe.support = supportForItem(item);
  assertRenderSafe(safe); // defense in depth
  return safe;
}

export interface StartServerInput {
  firstActivityByDomain?: FirstActivityByDomain;
  snapshot: BankSnapshot;
  priorTheta?: number;
  readingDifficulty?: boolean;
  /** Per-session exposure seed (GL-A5-2); the route mints one per run. */
  exposureSeed?: string;
}

export interface StartServerResult {
  session: ServerSession;
  item: RenderSafeItem | null;
  done: boolean;
}

export function startServerSession(input: StartServerInput): StartServerResult {
  const bank = bankBaselineItems(input.snapshot, !!input.firstActivityByDomain);
  const { session, nextItem, stop } = startRun({
    bank,
    firstActivities: planFirstActivities(input.firstActivityByDomain),
    priorTheta: input.priorTheta,
    readingDifficulty: input.readingDifficulty,
    exposureSeed: input.exposureSeed,
  });
  return {
    session: { run: session, bankRef: snapshotRef(input.snapshot), itemsAnswered: 0 },
    item: renderSafe(input.snapshot, nextItem?.id ?? null),
    done: stop.stop,
  };
}

export interface SubmitServerInput {
  session: ServerSession;
  snapshot: BankSnapshot;
  servedActivityId: string;
  /**
   * Raw learner response (choice token / object). NEVER a correctness flag.
   * May be omitted when `skipped` is true.
   */
  response?: unknown;
  /**
   * Marker that this answers a supported-retest serving. Must MATCH the
   * session's phase — a client cannot replay a retest answer into the θ
   * estimate, nor sneak an independent answer once θ is frozen.
   */
  supported?: boolean;
  /**
   * "Skip this one" (ADR 0009 §4): the item is recorded served-but-skipped
   * (never re-served, MAX cap still applies) with ZERO measurement effect —
   * no θ update, no accuracy, no frustration, no retest-miss, no confidence.
   */
  skipped?: boolean;
  /**
   * An ACCESS BARRIER confounded this serving (shared invariant 4). The
   * serving is consumed with ZERO measurement effect — like a skip — but is
   * recorded distinctly: it never counts toward the learner's skip-streak
   * stop signal and is tallied as a barrier, not a skip. The response is
   * never scored (`response` may be omitted).
   */
  accessBarrier?: { kind: string };
  responseTimeMs?: number;
  affect?: ItemResponse["affect"];
  consumedModality?: ItemResponse["consumedModality"];
  telemetry?: ItemResponse["telemetry"];
  supportRendered?: boolean;
  supportUsed?: boolean;
  actualResponseMode?: string;
}

export type SubmitServerResult =
  | {
      ok: true;
      session: ServerSession;
      item: RenderSafeItem | null;
      done: boolean;
      /** Server-scored outcome — surfaced for telemetry, not trusted from input. */
      correct: boolean;
      /** True when this serving was recorded as an explicit skip. */
      skipped: boolean;
      theta: number;
      itemsAnswered: number;
      /** Dynamic-assessment phase AFTER this answer. */
      phase: RunPhase;
      /**
       * The run ended on the engine's EARLY-DONE signal (two skips in a row —
       * "we have what we need at this level"). The client renders a DISTINCT
       * completion state for it; every other ending, bank exhaustion
       * included, reports false.
       */
      earlyDone: boolean;
    }
  | { ok: false; reason: RespondRejection };

export function submitServerResponse(input: SubmitServerInput): SubmitServerResult {
  // Re-pin the bank; throws on drift/swap.
  verifySnapshot(input.snapshot, input.session.bankRef);

  // Phase integrity: the client's marker must agree with the session.
  const inRetest = input.session.run.phase === "supported_retest";
  if (Boolean(input.supported) !== inRetest) {
    return { ok: false, reason: "wrong_phase" };
  }

  // Must answer the exact item last served (stale / unserved / forged).
  if (input.session.run.lastServedItemId !== input.servedActivityId) {
    return { ok: false, reason: "unexpected_item" };
  }

  const item = resolveItem(input.snapshot, input.servedActivityId);
  if (!item) return { ok: false, reason: "unknown_item" };

  const barrier = input.accessBarrier ?? null;
  const skipped = Boolean(input.skipped);
  // Server scores against the held key. The client cannot mark itself
  // correct. A skip is never scored — there is nothing to score. A
  // barrier-confounded serving is never scored either (invariant 4).
  const correct = skipped || barrier ? false : scoreResponse(item, input.response);

  if (inRetest) {
    // Supported retest: record in the separate ledger with the support the
    // server actually served. θ is NEVER updated here. A skipped retest
    // serving leaves the queue without becoming an attempt — and a
    // barrier-confounded one leaves the same way (the barrier event row is
    // the route's record of WHY).
    const outcome = respondToRetest({
      session: input.session.run,
      itemId: input.servedActivityId,
      correctWithSupport: correct,
      promptType: supportForItem(item).promptType,
      skipped: skipped || barrier !== null,
      responseTimeMs: input.responseTimeMs,
      supportRendered: input.supportRendered,
      supportUsed: input.supportUsed,
      actualResponseMode: input.actualResponseMode,
      telemetry: input.telemetry,
    });
    if (!outcome.ok) return { ok: false, reason: outcome.reason };
    return {
      ok: true,
      session: {
        run: outcome.session,
        bankRef: input.session.bankRef,
        // itemsAnswered counts INDEPENDENT items only (θ evidence volume).
        itemsAnswered: input.session.itemsAnswered,
      },
      item: renderSafe(input.snapshot, outcome.nextItemId, { withSupport: true }),
      done: outcome.done,
      correct,
      skipped,
      theta: input.session.run.state.theta, // frozen
      itemsAnswered: input.session.itemsAnswered,
      phase: outcome.session.phase,
      earlyDone: outcome.session.earlyDone === true,
    };
  }

  const outcome = respondToItem({
    session: input.session.run,
    itemId: input.servedActivityId,
    correct,
    bank: bankBaselineItems(input.snapshot, !!input.session.run.firstActivities),
    responseTimeMs: input.responseTimeMs,
    affect: input.affect,
    consumedModality: input.consumedModality,
    telemetry: input.telemetry,
    skipped,
    accessBarrier: barrier ?? undefined,
    enableSupportedRetest: true,
  });
  if (!outcome.ok) return { ok: false, reason: outcome.reason };

  const phase = outcome.session.phase;
  // itemsAnswered = SCORED θ-evidence volume; skips and barriers don't add.
  const itemsAnswered = input.session.itemsAnswered + (skipped || barrier ? 0 : 1);
  return {
    ok: true,
    session: {
      run: outcome.session,
      bankRef: input.session.bankRef,
      itemsAnswered,
    },
    // When the independent run just ended into the retest pass, the next
    // serving IS a retest item — decorate it with its support prompt.
    item: renderSafe(input.snapshot, outcome.nextItem?.id ?? null, {
      withSupport: phase === "supported_retest",
    }),
    done: phase === "done",
    correct,
    skipped,
    theta: outcome.theta,
    itemsAnswered,
    phase,
    earlyDone: outcome.session.earlyDone === true,
  };
}

export interface ResumeServerResult {
  session: ServerSession;
  item: RenderSafeItem | null;
  done: boolean;
  itemsAnswered: number;
  phase: RunPhase;
  /** Carried from the persisted run so a resumed-then-finished run keeps its
   *  distinct "That's plenty — thank you!" completion state. */
  earlyDone: boolean;
}

/**
 * Resume an in-progress session (ADR 0009 §4: early stop keeps data — a
 * learner who chose "Finish later" picks up exactly where they left off).
 * Re-verifies the pinned snapshot and re-serves the item last handed out
 * (with its support prompt when the session is mid-retest). No state
 * mutation — resuming is a pure read.
 */
export function resumeServerSession(input: {
  session: ServerSession;
  snapshot: BankSnapshot;
}): ResumeServerResult {
  verifySnapshot(input.snapshot, input.session.bankRef);
  const run = input.session.run;
  const item = renderSafe(input.snapshot, run.lastServedItemId, {
    withSupport: run.phase === "supported_retest",
  });
  return {
    session: input.session,
    item,
    done: run.phase === "done" || item === null,
    itemsAnswered: input.session.itemsAnswered,
    phase: run.phase,
    earlyDone: run.earlyDone === true,
  };
}

/**
 * Which estimator's θ lands in `result.finalTheta` (GL-A5-3 remainder).
 * "sgd" is the live Elo-walk value — the default, unchanged serving path.
 * "posterior" swaps in the EAP posterior mean, an explicit host cutover
 * (assessment-svc reads `AIVO_BASELINE_ESTIMATOR`), never a package default.
 */
export type ServingEstimator = "sgd" | "posterior";

export interface FinalizeServerResult {
  result: BaselineResult;
  /**
   * Compat per-subject θ (learner_profiles.subject_thetas, lesson-shell,
   * brain-svc): the SAME kernel run as `subjectEstimates` — configured mode,
   * seed 0 — keyed by the RAW bank subject, 0.1-rounded, estimated subjects
   * only. SEL / Speech never appear (no academic θ exists for them).
   */
  subjectThetas: Record<string, number>;
  /**
   * The kernel's per-CANONICAL-subject estimates (`estimateSubjects`,
   * guessing-aware, configured mode, seed 0, serving clamp), every subject
   * administered — SEL / Speech included here, as raw kernel output; they
   * are dropped from every placement path (`subjectMeasurements`).
   */
  subjectEstimates: Record<string, SubjectEstimate>;
  /**
   * The contract `SubjectMeasurement` per academic subject (SEL / Speech
   * never), with its 1.0 precision projection and supported-level inputs.
   * Null when no enrolled band was supplied (nothing can be projected).
   */
  subjectMeasurements: Record<string, MeasuredSubject> | null;
  /** Supported-retest evidence per canonical subject (condition keys mapped). */
  retestEvidence: Record<string, SubjectRetestEvidence>;
  /** `aivo-irt-kernel/…` — the kernel behind every subject value above. */
  kernelVersion: string;
  /** The per-subject estimator mode actually requested (`AIVO_BASELINE_ESTIMATOR`). */
  subjectEstimatorMode: ServingEstimator;
  /** Raw supported-retest ledger (θ-free). */
  supportedRetest: SupportedRetestRecord[];
  /** Per-canonical-subject dynamic-assessment summaries. */
  retestSummaries: Record<string, SupportedRetestSummary>;
  /** Independently-administered item counts per canonical subject. */
  subjectItemCounts: Record<string, number>;
  /**
   * ALWAYS computed: the live SGD θ and the posterior (EAP) estimate over
   * the same evidence, with versions, SEs, and the agreement verdict. The
   * host persists this so the replace-the-estimator decision is made on
   * measured agreement across real sessions, not assumption.
   *
   * `legacySubjectThetas2pl` is the pre-kernel per-subject value (2-PL,
   * guessing ignored) next to the guessing-aware `subjectThetas` that now
   * serves — the comparison contract §5.1 keeps for the placement move.
   */
  estimatorShadow: ShadowComparison & { legacySubjectThetas2pl: Record<string, number> };
  /** The estimator whose θ is actually in `result.finalTheta`. */
  servingEstimator: ServingEstimator;
  servingEstimatorVersion: string;
  /**
   * Set when "posterior" was requested but the posterior was unusable
   * (prior-only or non-converged) — the finalize FELL BACK to SGD rather
   * than serving a fabricated or bound-pinned ability. Fail-closed.
   */
  servingFallbackReason?: "posterior_prior_only" | "posterior_not_converged";
}

export function finalizeServerSession(input: {
  session: ServerSession;
  snapshot: BankSnapshot;
  /** Host serving decision (AIVO_BASELINE_ESTIMATOR). Defaults to "sgd". */
  estimator?: ServingEstimator;
  /**
   * What the per-subject measurement records need beyond the evidence: the
   * learner's enrolled band (operational projection, claim anchor), the
   * PINNED validated calibration artifacts by canonical subject (none ⇒
   * every claim is a policy band) and the clock artifacts are checked
   * against. Absent ⇒ `subjectMeasurements: null`.
   */
  measurement?: {
    enrolledBand: GradeBand | null;
    artifacts?: ReadonlyMap<string, ValidatedScaleArtifact>;
    now?: Date;
  };
}): FinalizeServerResult {
  verifySnapshot(input.snapshot, input.session.bankRef);
  const bank = bankBaselineItems(input.snapshot);
  const run = input.session.run;
  const result = finalizeRun(run, bank);
  // Shadow record over the SAME independent evidence the SGD θ saw. The
  // supported-retest ledger structurally cannot leak in: shadowCompare
  // reads only `state.administered`. The legacy 2-PL subject values ride
  // along (shadow only) so the guessing-aware subject move stays auditable.
  const estimatorShadow = {
    ...shadowCompare(run.state, bank),
    legacySubjectThetas2pl: legacySubjectThetas2pl(run.state, bank),
  };

  let servingEstimator: ServingEstimator = "sgd";
  let servingEstimatorVersion = estimatorShadow.sgd.version;
  let servingFallbackReason: FinalizeServerResult["servingFallbackReason"];
  if (input.estimator === "posterior") {
    const posterior = estimatorShadow.posterior;
    if (posterior.basis !== "estimated") {
      servingFallbackReason = "posterior_prior_only";
    } else if (!posterior.converged) {
      servingFallbackReason = "posterior_not_converged";
    } else {
      // Same representations `finalize` uses — finalTheta is the raw
      // logit, profile.thetaPlacement its 0.1-rounded display twin — so
      // every downstream consumer sees a like-for-like value.
      result.finalTheta = posterior.theta;
      result.profile.thetaPlacement = Math.round(posterior.theta * 10) / 10;
      servingEstimator = "posterior";
      servingEstimatorVersion = posterior.version;
    }
  }

  // THE per-subject kernel run (contract §5.1): authored a/b/c honoured,
  // the configured mode applied to each canonical subject's own evidence,
  // seed unchanged (0 — §5.2), the serving |b| clamp marking bound estimates
  // (§5.5). The supported ledger is only COUNTED.
  const mode: ServingEstimator = input.estimator === "posterior" ? "posterior" : "sgd";
  const subjectEstimates = estimateSubjects(run.state, bank, {
    mode,
    priorTheta: SUBJECT_ESTIMATE_SEED,
    servingDifficultyClamp: MAX_ABS_DIFFICULTY,
    keyOf: canonicalSubjectKey,
    supported: run.supportedRetest,
  });
  // The compat shape from the SAME kernel, mode and seed — raw keys, 0.1
  // rounding — minus SEL / Speech, which carry no academic θ anywhere.
  const subjectThetas: Record<string, number> = {};
  for (const [rawSubject, theta] of Object.entries(
    estimateSubjectThetas(run.state, bank, { mode, priorTheta: SUBJECT_ESTIMATE_SEED }),
  )) {
    if (isAcademicPlacementSubject(rawSubject)) subjectThetas[rawSubject] = theta;
  }
  const retestEvidence = retestEvidenceBySubject(run, bank);
  const enrolledBand = input.measurement?.enrolledBand ?? null;
  const subjectMeasurements = enrolledBand
    ? buildSubjectMeasurements({
        estimates: subjectEstimates,
        retestEvidence,
        enrolledBand,
        artifacts: input.measurement?.artifacts ?? new Map(),
        bank: {
          bankId: input.snapshot.bankId,
          bankVersion: input.snapshot.bankVersion,
          bankContentHash: input.snapshot.bankContentHash ?? null,
          contentLanguage: input.snapshot.contentLanguage ?? null,
          // K-T4: each subject records the language its items were served in.
          measuredInLanguageBySubject: measuredInLanguageBySubject(input.snapshot),
        },
        mode,
        now: input.measurement?.now ?? new Date(),
      })
    : null;

  return {
    result,
    subjectThetas,
    subjectEstimates,
    subjectMeasurements,
    retestEvidence,
    kernelVersion: ESTIMATION_KERNEL_VERSION,
    subjectEstimatorMode: mode,
    supportedRetest: run.supportedRetest,
    retestSummaries: summarizeRetestBySubject(run, bank),
    subjectItemCounts: administeredCountsBySubject(run, bank),
    estimatorShadow,
    servingEstimator,
    servingEstimatorVersion,
    ...(servingFallbackReason ? { servingFallbackReason } : {}),
  };
}

/* ------------------------- Four-area Discovery ---------------------------- */
//
// The section-aware bundle wrappers live in `baseline-discovery-session.ts`
// (one bundle = one session row; each blueprint section runs its own scoped run)
// and are re-exported here so callers find the whole baseline-session surface in
// one place. Legacy callers of the single-run wrappers above are unaffected.
export {
  startDiscoveryBundle,
  submitDiscoveryResponse,
  resumeDiscoveryBundle,
  pauseDiscoveryBundle,
  isDiscoveryBundle,
  combinedAcademicRun,
  buildDiscoveryCoverage,
  bundleBlueprintVersion,
  type DiscoveryBundleState,
  type DiscoverySectionRunState,
  type DiscoveryPauseReason,
} from "./baseline-discovery-session.js";
