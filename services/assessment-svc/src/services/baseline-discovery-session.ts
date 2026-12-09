/**
 * Four-area Discovery SECTIONS orchestrator (implementation contract §4/§6,
 * maps/P01.md step 5). ONE Discovery bundle is ONE
 * `adaptive_baseline_sessions` row; inside it each administrable blueprint
 * section (`DISCOVERY_COVERAGE_BLUEPRINT_V1`) runs its OWN serialized engine run
 * over the snapshot FILTERED to that section, with the section's own floor/cap.
 * A section closes on its own StopDecision, runs its own supported retest
 * (academic only), and the bundle then advances to the next available section.
 *
 * Invariants this module owns:
 *   - The top-level `run` mirrors the CURRENT section's run and `itemsAnswered`
 *     is the BUNDLE total, so `onboarding-projection.ts` and the existing web /
 *     mobile clients keep working unchanged.
 *   - Section runs are SCOPED to their section's bank (`discoverySectionItems`),
 *     so a section answer can only ever move that section's run — an SEL task
 *     can never touch a math θ (contract §1.2, §9 Q5). SEL answers are recorded
 *     as UNSCORED learner-response evidence (per-skill counts) and its run θ is
 *     discarded; only the academic sections' records build the combined bundle
 *     state the legacy global outputs are finalized from.
 *   - Coverage is evaluated with the REAL @aivo/scoring sufficiency rule
 *     (`assessEvidenceSufficiency`) through the shared pure evaluator, so a
 *     section's coverage state never disagrees with its placement's.
 *
 * Pure: no DB, no Fastify. The route serializes/hydrates, persists, and loads
 * the governed external Speech evidence + adult SEL observations it passes in.
 */
import { randomUUID } from "node:crypto";
import { planFirstActivities, type FirstActivityByDomain, type FirstActivityPlan } from "./discovery-first-activity.js";
import {
  startRun,
  respondToItem,
  respondToRetest,
  serializeSession,
  hydrateSession,
  subjectBalanceForBank,
  type RunSession,
  type RunPhase,
  type SerializedRunSession,
  type RespondRejection,
  type RunOverrides,
} from "./adaptive-baseline-runner.js";
import {
  estimateSubjects,
  initBaseline,
  recordAccessBarrier,
  recordResponse,
  recordSkip,
  type BaselineItem,
  type ItemResponse,
} from "@aivo/adaptive-baseline";
import {
  academicDiscoveryItems,
  discoverySectionItems,
  resolveItem,
  scoreResponse,
  snapshotRef,
  supportForItem,
  toRenderSafeItem,
  verifySnapshot,
  type BankSnapshot,
  type BankSnapshotRef,
  type RenderSafeItem,
} from "./baseline-bank.js";
import {
  blueprintSection,
  coverageBlueprintHash,
  DISCOVERY_COVERAGE_BLUEPRINT_VERSION,
  type CoverageBlueprintSection,
  type DiscoveryCoverageBlueprint,
} from "./discovery-coverage-blueprint.js";
import {
  evaluateDiscoveryCoverage,
  type AcademicSectionMeasurement,
  type AdultSelObservation,
  type DiscoveryBarrierRecord,
  type DiscoverySectionCloseReason,
  type DiscoverySectionEvidence,
  type DiscoverySectionServing,
  type DiscoverySectionStatus,
  type ExternalSpeechEvidence,
} from "./discovery-coverage-evaluator.js";
import { assessEvidenceSufficiency, canonicalSubjectKey } from "@aivo/scoring";
import { MAX_ABS_DIFFICULTY } from "./baseline-difficulty.js";
import { SUBJECT_ESTIMATE_SEED } from "./subject-measurement.js";
import type { StopDecision } from "./adaptive-baseline-runner.js";
import type { DiscoveryBundleCoverage, DiscoverySectionKey } from "@aivo/aivo-intelligence-contracts";

/** Pause reasons the learner/adult can take (contract §4). */
export type DiscoveryPauseReason = "break" | "finish_later";

/** Per-section persisted state inside `state.discovery`. */
export interface DiscoverySectionRunState {
  status: DiscoverySectionStatus;
  /** The section's own engine run (serialized). Absent while pending. */
  run?: SerializedRunSession;
  /** Independent (scored, non-skip, non-barrier) items this section gathered. */
  itemsAnswered: number;
  /** Why the section closed (its StopDecision reason, or `finalized_early`). */
  closedReason?: DiscoverySectionCloseReason;
  /**
   * The reason the INDEPENDENT run stopped, captured when it ended (before the
   * supported-retest tail), so the section's close reason reflects the
   * measurement decision and not the retest completion.
   */
  independentStopReason?: DiscoverySectionCloseReason;
  startedAt?: string;
  closedAt?: string;
  /** SEL only: per-skill UNSCORED response counts (never a score). */
  selBySkill?: Record<string, number>;
}

/** The seed a later section open reuses (stored so pause/defer can advance). */
export interface DiscoveryRunSeed {
  firstActivities?: FirstActivityPlan;
  priorTheta?: number;
  readingDifficulty?: boolean;
  exposureSeed?: string;
}

/** The bundle's section state, persisted in `adaptive_baseline_sessions.state.discovery`. */
export interface DiscoveryBundleState {
  coverageBlueprint: { version: string; hash: string };
  /** Administrable sections (learnerTasks), in blueprint order. */
  sectionOrder: DiscoverySectionKey[];
  /** The active section, or null once every section has closed. */
  current: DiscoverySectionKey | null;
  sections: Partial<Record<DiscoverySectionKey, DiscoverySectionRunState>>;
  pauses: Array<{ afterSection?: number; at: string; reason: DiscoveryPauseReason }>;
  breaksTaken: number;
  pausedAfterSection?: number;
  paused: boolean;
  runSeed: DiscoveryRunSeed;
}

/** The persistable top-level session fields a wrapper returns for the route. */
export interface DiscoveryPersistFields {
  run: SerializedRunSession;
  bankRef: BankSnapshotRef;
  itemsAnswered: number;
  discovery: DiscoveryBundleState;
}

/* ----------------------------- Section helpers --------------------------- */

/** The section floor/cap the engine's `shouldStop` reads for this section. */
function sectionOverrides(section: CoverageBlueprintSection): RunOverrides {
  const limits: { minItems: number; maxItems?: number } = { minItems: section.minItems };
  if (section.maxItems !== null) limits.maxItems = section.maxItems;
  return { limits };
}

/** A per-section exposure seed derived from the bundle seed (resume-stable). */
function sectionExposureSeed(seed: DiscoveryRunSeed, key: DiscoverySectionKey): string | undefined {
  return seed.exposureSeed ? `${seed.exposureSeed}#${key}` : undefined;
}

/** The canonical subject key of a section (`ela.reading` → `reading`). */
function sectionSubjectKey(section: CoverageBlueprintSection): string | null {
  return canonicalSubjectKey(section.subjects[0] ?? null);
}

function renderSafe(snapshot: BankSnapshot, id: string | null | undefined, withSupport = false): RenderSafeItem | null {
  if (!id) return null;
  const item = resolveItem(snapshot, id);
  if (!item) return null;
  const safe = toRenderSafeItem(item);
  if (withSupport) safe.support = supportForItem(item);
  return safe;
}

/**
 * Open sections in blueprint order starting at `fromIndex`, closing any that
 * serve nothing (an empty section — no in-window items for this learner), until
 * one serves an item or every remaining section is exhausted. Mutates `bundle`
 * (section states + `current`). Returns the live run to point the top level at.
 */
function advanceToOpenSection(
  bundle: DiscoveryBundleState,
  snapshot: BankSnapshot,
  bp: DiscoveryCoverageBlueprint,
  fromIndex: number,
  nowIso: string,
): { run: RunSession; item: RenderSafeItem | null; done: boolean } {
  let lastRun: RunSession | null = null;
  for (let i = fromIndex; i < bundle.sectionOrder.length; i += 1) {
    const key = bundle.sectionOrder[i];
    const section = blueprintSection(bp, key);
    const st = (bundle.sections[key] ??= { status: "pending", itemsAnswered: 0 });
    if (st.status === "deferred" || st.status === "closed") continue;
    const bank = discoverySectionItems(snapshot, key);
    const { session, nextItem, stop } = startRun({
      bank,
      firstActivities: bundle.runSeed.firstActivities,
      priorTheta: bundle.runSeed.priorTheta,
      readingDifficulty: bundle.runSeed.readingDifficulty,
      exposureSeed: sectionExposureSeed(bundle.runSeed, key),
      overrides: sectionOverrides(section),
    });
    st.startedAt = nowIso;
    st.run = serializeSession(session);
    lastRun = session;
    if (!stop.stop && nextItem) {
      st.status = "active";
      bundle.current = key;
      return { run: session, item: renderSafe(snapshot, nextItem.id), done: false };
    }
    // Empty / immediately-exhausted section: close it and carry on.
    st.status = "closed";
    st.closedReason = stop.reason as DiscoverySectionCloseReason;
    st.closedAt = nowIso;
  }
  bundle.current = null;
  // No live section left: the bundle is done. Keep the top run pointing at the
  // last section that ran so onboarding-projection reads a "done" phase.
  if (!lastRun) {
    lastRun = hydrateSession(
      bundle.sections[bundle.sectionOrder[bundle.sectionOrder.length - 1]!]?.run ?? {
        theta: 0,
        infoSum: 0,
        administered: [],
        coveredSkills: [],
        readingDifficulty: false,
        phase: "done",
      },
    );
  }
  return { run: lastRun, item: null, done: true };
}

/* -------------------------------- Start ---------------------------------- */

export interface StartDiscoveryInput {
  firstActivityByDomain?: FirstActivityByDomain;
  snapshot: BankSnapshot;
  bp: DiscoveryCoverageBlueprint;
  priorTheta?: number;
  readingDifficulty?: boolean;
  exposureSeed?: string;
  now?: Date;
}

export interface StartDiscoveryResult extends DiscoveryPersistFields {
  item: RenderSafeItem | null;
  done: boolean;
}

/** Open a Discovery bundle: initialize every administrable section pending, then
 *  advance to the first section that serves an item. */
export function startDiscoveryBundle(input: StartDiscoveryInput): StartDiscoveryResult {
  const { snapshot, bp } = input;
  const nowIso = (input.now ?? new Date()).toISOString();
  const sectionOrder = bp.sections.filter((s) => s.learnerTasks).map((s) => s.key);
  const firstActivities = planFirstActivities(input.firstActivityByDomain);
  const bundle: DiscoveryBundleState = {
    coverageBlueprint: { version: bp.version, hash: coverageBlueprintHash(bp) },
    sectionOrder,
    current: null,
    sections: {},
    pauses: [],
    breaksTaken: 0,
    paused: false,
    runSeed: {
      ...(firstActivities ? { firstActivities } : {}),
      ...(input.priorTheta !== undefined ? { priorTheta: input.priorTheta } : {}),
      ...(input.readingDifficulty !== undefined ? { readingDifficulty: input.readingDifficulty } : {}),
      ...(input.exposureSeed ? { exposureSeed: input.exposureSeed } : {}),
    },
  };
  for (const key of sectionOrder) bundle.sections[key] = { status: "pending", itemsAnswered: 0 };
  const advanced = advanceToOpenSection(bundle, snapshot, bp, 0, nowIso);
  return {
    run: serializeSession(advanced.run),
    bankRef: snapshotRef(snapshot),
    itemsAnswered: 0,
    discovery: bundle,
    item: advanced.item,
    done: advanced.done,
  };
}

/* -------------------------------- Submit --------------------------------- */

export interface SubmitDiscoveryInput {
  discovery: DiscoveryBundleState;
  bankRef: BankSnapshotRef;
  itemsAnswered: number;
  snapshot: BankSnapshot;
  bp: DiscoveryCoverageBlueprint;
  servedActivityId: string;
  response?: unknown;
  supported?: boolean;
  skipped?: boolean;
  accessBarrier?: { kind: string };
  responseTimeMs?: number;
  affect?: ItemResponse["affect"];
  consumedModality?: ItemResponse["consumedModality"];
  telemetry?: ItemResponse["telemetry"];
  supportRendered?: boolean;
  supportUsed?: boolean;
  actualResponseMode?: string;
  now?: Date;
}

export type SubmitDiscoveryResult =
  | ({
      ok: true;
      item: RenderSafeItem | null;
      done: boolean;
      correct: boolean;
      skipped: boolean;
      theta: number;
      phase: RunPhase;
      earlyDone: boolean;
      /** A section closed on THIS answer. */
      sectionCompleted: boolean;
      /** Offer a calm break (a section boundary; the client keeps its every-5). */
      offerBreak: boolean;
    } & DiscoveryPersistFields)
  | { ok: false; reason: RespondRejection };

/** SEL is served UNSCORED: its run θ is discarded and never merged into the
 *  academic combined state. Academic sections run the dynamic-assessment retest. */
function sectionEnablesRetest(section: CoverageBlueprintSection): boolean {
  return section.measure === "academic_irt";
}

export function submitDiscoveryResponse(input: SubmitDiscoveryInput): SubmitDiscoveryResult {
  verifySnapshot(input.snapshot, input.bankRef);
  const bundle = input.discovery;
  const nowIso = (input.now ?? new Date()).toISOString();
  const currentKey = bundle.current;
  if (currentKey === null) {
    // The bundle already closed every section — nothing left to answer.
    return { ok: false, reason: "wrong_phase" };
  }
  const section = blueprintSection(input.bp, currentKey);
  const st = bundle.sections[currentKey];
  if (!st || !st.run) return { ok: false, reason: "wrong_phase" };
  const run = hydrateSession(st.run);
  const inRetest = run.phase === "supported_retest";
  if (Boolean(input.supported) !== inRetest) return { ok: false, reason: "wrong_phase" };
  if (run.lastServedItemId !== input.servedActivityId) return { ok: false, reason: "unexpected_item" };
  const item = resolveItem(input.snapshot, input.servedActivityId);
  if (!item) return { ok: false, reason: "unknown_item" };
  // The served item must belong to the current section (defense in depth: the
  // section run's bank is already scoped, so a cross-section id is unknown to it).
  if (item.section !== currentKey) return { ok: false, reason: "unexpected_item" };

  const barrier = input.accessBarrier ?? null;
  const skipped = Boolean(input.skipped);
  const correct = skipped || barrier ? false : scoreResponse(item, input.response);
  const sectionBank = discoverySectionItems(input.snapshot, currentKey);

  let nextRun: RunSession;
  let theta = run.state.theta;
  let earlyDone = run.earlyDone === true;
  let independentAdded = false;
  if (inRetest) {
    const outcome = respondToRetest({
      session: run,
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
    nextRun = outcome.session;
    earlyDone = outcome.session.earlyDone === true;
  } else {
    const outcome = respondToItem({
      session: run,
      itemId: input.servedActivityId,
      correct,
      bank: sectionBank,
      responseTimeMs: input.responseTimeMs,
      affect: input.affect,
      consumedModality: input.consumedModality,
      telemetry: input.telemetry,
      skipped,
      accessBarrier: barrier ?? undefined,
      enableSupportedRetest: sectionEnablesRetest(section),
      overrides: sectionOverrides(section),
    });
    if (!outcome.ok) return { ok: false, reason: outcome.reason };
    nextRun = outcome.session;
    theta = outcome.theta;
    earlyDone = outcome.session.earlyDone === true;
    independentAdded = !(skipped || barrier);
    // Capture the INDEPENDENT stop reason the moment the run leaves the
    // independent phase, so the close reason reflects the measurement decision.
    if (outcome.stop.stop && st.independentStopReason === undefined) {
      st.independentStopReason = outcome.stop.reason as DiscoverySectionCloseReason;
    }
    if (independentAdded && section.measure === "sel_task") {
      // Record the SEL task by skill — a COUNT only, never a score.
      const skill = item.baseline.skillId || "unknown";
      st.selBySkill = { ...(st.selBySkill ?? {}), [skill]: (st.selBySkill?.[skill] ?? 0) + 1 };
    }
  }

  // Persist the section's advanced run + counts.
  st.run = serializeSession(nextRun);
  if (independentAdded) st.itemsAnswered += 1;
  const bundleItemsAnswered = input.itemsAnswered + (independentAdded ? 1 : 0);

  let sectionCompleted = false;
  let topRun = nextRun;
  let item0: RenderSafeItem | null;
  let done = false;
  if (nextRun.phase === "done") {
    // The section (independent run + any retest tail) is complete.
    st.status = "closed";
    st.closedReason = st.independentStopReason ?? "bank_exhausted";
    st.closedAt = nowIso;
    sectionCompleted = true;
    const idx = bundle.sectionOrder.indexOf(currentKey);
    const advanced = advanceToOpenSection(bundle, input.snapshot, input.bp, idx + 1, nowIso);
    topRun = advanced.run;
    item0 = advanced.item;
    done = advanced.done;
  } else {
    // Section still active: serve its next item (retest items carry support).
    item0 = renderSafe(input.snapshot, nextRun.lastServedItemId, nextRun.phase === "supported_retest");
  }

  return {
    ok: true,
    run: serializeSession(topRun),
    bankRef: input.bankRef,
    itemsAnswered: bundleItemsAnswered,
    discovery: bundle,
    item: item0,
    done,
    correct,
    skipped,
    theta,
    phase: topRun.phase,
    earlyDone,
    sectionCompleted,
    // A section boundary is a natural pause point; the client keeps its own
    // every-5 cadence on top of this.
    offerBreak: sectionCompleted && !done,
  };
}

/* -------------------------------- Resume --------------------------------- */

export interface ResumeDiscoveryResult extends DiscoveryPersistFields {
  item: RenderSafeItem | null;
  done: boolean;
  phase: RunPhase;
  earlyDone: boolean;
}

/** Re-serve the current section's pending item. Pure read — no state mutation. */
export function resumeDiscoveryBundle(input: {
  discovery: DiscoveryBundleState;
  bankRef: BankSnapshotRef;
  itemsAnswered: number;
  snapshot: BankSnapshot;
}): ResumeDiscoveryResult {
  verifySnapshot(input.snapshot, input.bankRef);
  const bundle = input.discovery;
  const currentKey = bundle.current;
  const persist: DiscoveryPersistFields = {
    run:
      currentKey && bundle.sections[currentKey]?.run
        ? bundle.sections[currentKey]!.run!
        : lastRunOf(bundle),
    bankRef: input.bankRef,
    itemsAnswered: input.itemsAnswered,
    discovery: bundle,
  };
  if (currentKey === null) {
    return { ...persist, item: null, done: true, phase: "done", earlyDone: false };
  }
  const st = bundle.sections[currentKey];
  if (!st || !st.run) {
    return { ...persist, item: null, done: true, phase: "done", earlyDone: false };
  }
  const run = hydrateSession(st.run);
  const item = renderSafe(input.snapshot, run.lastServedItemId, run.phase === "supported_retest");
  return {
    ...persist,
    item,
    done: run.phase === "done" || item === null,
    phase: run.phase,
    earlyDone: run.earlyDone === true,
  };
}

function lastRunOf(bundle: DiscoveryBundleState): SerializedRunSession {
  for (let i = bundle.sectionOrder.length - 1; i >= 0; i -= 1) {
    const r = bundle.sections[bundle.sectionOrder[i]]?.run;
    if (r) return r;
  }
  return { theta: 0, infoSum: 0, administered: [], coveredSkills: [], readingDifficulty: false, phase: "done" };
}

/* -------------------------------- Pause ---------------------------------- */

export interface PauseDiscoveryResult extends DiscoveryPersistFields {
  /** True when this call actually paused (false = idempotent no-op). */
  paused: boolean;
}

/**
 * Pause the bundle (break / finish later). Idempotent: a pause on an
 * already-paused bundle is a no-op (never a second counted break). Never scores.
 * `deferSection` (the current section key) marks that section deferred and
 * advances past it, so the learner can continue with the rest.
 */
export function pauseDiscoveryBundle(input: {
  discovery: DiscoveryBundleState;
  bankRef: BankSnapshotRef;
  itemsAnswered: number;
  snapshot: BankSnapshot;
  bp: DiscoveryCoverageBlueprint;
  reason: DiscoveryPauseReason;
  deferSection?: DiscoverySectionKey;
  now?: Date;
}): PauseDiscoveryResult {
  verifySnapshot(input.snapshot, input.bankRef);
  const bundle = input.discovery;
  const nowIso = (input.now ?? new Date()).toISOString();
  const currentIdx = bundle.current ? bundle.sectionOrder.indexOf(bundle.current) : undefined;

  let topRun = bundle.current && bundle.sections[bundle.current]?.run
    ? bundle.sections[bundle.current]!.run!
    : lastRunOf(bundle);

  // Defer the named current section (advance past it) even on an idempotent
  // pause, so a repeated "finish later, skip this" is honoured once.
  if (input.deferSection && bundle.current === input.deferSection) {
    const st = bundle.sections[input.deferSection];
    if (st && st.status !== "closed") {
      st.status = "deferred";
      st.closedAt = nowIso;
      const idx = bundle.sectionOrder.indexOf(input.deferSection);
      const advanced = advanceToOpenSection(bundle, input.snapshot, input.bp, idx + 1, nowIso);
      topRun = serializeSession(advanced.run);
    }
  }

  const persist: DiscoveryPersistFields = {
    run: topRun,
    bankRef: input.bankRef,
    itemsAnswered: input.itemsAnswered,
    discovery: bundle,
  };
  if (bundle.paused) return { ...persist, paused: false }; // idempotent

  bundle.paused = true;
  bundle.breaksTaken += 1;
  if (currentIdx !== undefined && currentIdx >= 0) bundle.pausedAfterSection = currentIdx;
  bundle.pauses.push({
    ...(currentIdx !== undefined && currentIdx >= 0 ? { afterSection: currentIdx } : {}),
    at: nowIso,
    reason: input.reason,
  });
  return { ...persist, paused: true };
}

/* --------------------------- Combined finalize --------------------------- */

/**
 * The combined ACADEMIC BaselineState for the bundle's legacy global outputs
 * (`learner_profiles.theta_placement`, profile modality fit, `subjectThetas`),
 * built from the academic sections' administered records IN BUNDLE ORDER and
 * replayed through the engine over the academic-only bank. SEL / Speech never
 * enter it (contract §1.2), and the supported-retest ledger is concatenated so
 * the supported-level signal survives. Returns a synthetic serialized run the
 * existing `finalizeServerSession` finalizes exactly as a single run.
 */
export function combinedAcademicRun(
  bundle: DiscoveryBundleState,
  snapshot: BankSnapshot,
): SerializedRunSession {
  const academic = academicDiscoveryItems(snapshot);
  const itemById = new Map(academic.map((it) => [it.id, it]));
  const administered: ItemResponse[] = [];
  const coveredSkills = new Set<string>();
  const supportedRetest: RunSession["supportedRetest"] = [];
  const ACADEMIC: ReadonlySet<DiscoverySectionKey> = new Set(["math", "ela.reading", "ela.writing"]);
  for (const key of bundle.sectionOrder) {
    if (!ACADEMIC.has(key)) continue;
    const st = bundle.sections[key];
    if (!st?.run) continue;
    for (const r of st.run.administered ?? []) {
      if (!itemById.has(r.itemId)) continue; // never merge a non-academic record
      administered.push(r);
      const item = itemById.get(r.itemId)!;
      if (item.skillId) coveredSkills.add(item.skillId.toLowerCase());
    }
    for (const rec of st.run.supportedRetest ?? []) {
      if (itemById.has(rec.itemId)) supportedRetest.push(rec);
    }
  }
  // The combined θ is a fresh SGD walk over the academic records; the existing
  // finalize re-derives everything else (posterior shadow, per-subject
  // estimates) from `administered`, so only θ / infoSum need reconstructing.
  let theta = SUBJECT_ESTIMATE_SEED;
  // The engine replays the walk deterministically from the recorded correctness
  // (never re-scoring the raw response) — the same guarantee the finalizer's
  // FOR UPDATE re-read relies on.
  const walk = replayAcademicWalk(administered, academic);
  theta = walk.theta;
  return {
    theta,
    infoSum: walk.infoSum,
    administered,
    coveredSkills: [...coveredSkills],
    readingDifficulty: bundle.runSeed.readingDifficulty === true,
    lastServedItemId: null,
    phase: "done",
    retestQueue: [],
    supportedRetest,
    earlyDone: false,
  };
}

/** Replay the combined academic responses through the engine to reconstruct a
 *  single consistent θ / infoSum (the record's stored correctness is reused —
 *  nothing is re-scored). */
function replayAcademicWalk(
  administered: readonly ItemResponse[],
  bank: readonly BaselineItem[],
): { theta: number; infoSum: number } {
  const itemById = new Map(bank.map((it) => [it.id, it]));
  let state = initBaseline({ priorTheta: SUBJECT_ESTIMATE_SEED });
  for (const r of administered) {
    const item = itemById.get(r.itemId);
    if (!item) continue;
    if (r.accessBarrier) {
      state = recordAccessBarrier({
        state,
        item,
        barrierKind: r.barrierKind ?? "unknown",
        responseTimeMs: r.responseTimeMs,
      });
    } else if (r.skipped) {
      state = recordSkip({ state, item, responseTimeMs: r.responseTimeMs });
    } else {
      state = recordResponse({ state, item, response: r });
    }
  }
  return { theta: state.theta, infoSum: state.infoSum };
}

/* --------------------------- Coverage evaluation ------------------------- */

/**
 * Build the four-area `DiscoveryBundleCoverage` for a bundle: derive each
 * section's evidence from its persisted run, compute the CLOSED academic
 * sections' measurements from the kernel, and run the shared pure evaluator with
 * the REAL @aivo/scoring sufficiency rule. The governed external Speech evidence
 * and adult SEL observations are loaded by the caller (DB) and passed in.
 */
export function buildDiscoveryCoverage(input: {
  discovery: DiscoveryBundleState;
  bundleId: string;
  snapshot: BankSnapshot;
  bp: DiscoveryCoverageBlueprint;
  snapshotReport: import("./baseline-bank-readiness.js").SnapshotCoverageReport;
  barriers: readonly DiscoveryBarrierRecord[];
  externalEvidence: readonly ExternalSpeechEvidence[];
  adultObservations: readonly AdultSelObservation[];
  finalized: boolean;
  evaluatedAt: string;
  estimator: "sgd" | "posterior";
}): DiscoveryBundleCoverage {
  const bundle = input.discovery;
  const evidence: DiscoverySectionEvidence[] = [];
  for (const key of bundle.sectionOrder) {
    const st = bundle.sections[key];
    if (!st) continue;
    const section = blueprintSection(input.bp, key);
    const servings: DiscoverySectionServing[] = (st.run?.administered ?? []).map((r) => ({
      ...(r.skipped ? { skipped: true } : {}),
      ...(r.accessBarrier ? { accessBarrier: true } : {}),
    }));
    const ev: DiscoverySectionEvidence = {
      key,
      status: st.status,
      servings,
      ...(st.status === "closed" ? { closedReason: st.closedReason ?? "finalized_early" } : {}),
    };
    if (section.measure === "academic_irt" && st.status === "closed" && st.run) {
      const m = academicMeasurement(st.run, input.snapshot, section, input.estimator);
      if (m) ev.measurement = m;
    }
    evidence.push(ev);
  }
  return evaluateDiscoveryCoverage({
    bp: input.bp,
    bundle: {
      bundleId: input.bundleId,
      breaksTaken: bundle.breaksTaken,
      paused: bundle.paused,
      ...(bundle.pausedAfterSection !== undefined ? { pausedAfterSection: bundle.pausedAfterSection } : {}),
      evaluatedAt: input.evaluatedAt,
    },
    snapshotReport: input.snapshotReport,
    sections: evidence,
    barriers: input.barriers,
    externalEvidence: input.externalEvidence,
    adultObservations: input.adultObservations,
    finalized: input.finalized,
    assessSufficiency: assessEvidenceSufficiency,
  });
}

/** The academic section's kernel estimate → the evaluator's measurement facts. */
function academicMeasurement(
  run: SerializedRunSession,
  snapshot: BankSnapshot,
  section: CoverageBlueprintSection,
  estimator: "sgd" | "posterior",
): AcademicSectionMeasurement | undefined {
  const bank = discoverySectionItems(snapshot, section.key);
  const estimates = estimateSubjects({ administered: run.administered ?? [] }, bank, {
    mode: estimator,
    priorTheta: SUBJECT_ESTIMATE_SEED,
    servingDifficultyClamp: MAX_ABS_DIFFICULTY,
    keyOf: canonicalSubjectKey,
  });
  const key = sectionSubjectKey(section);
  const est = key ? estimates[key] : undefined;
  if (!est) return undefined;
  return {
    basis: est.basis,
    standardError: est.standardError,
    converged: est.converged,
    floorBound: est.floorBound,
    ceilingBound: est.ceilingBound,
    distinctSkills: est.distinctSkills,
  };
}

/** True when a session's persisted state is a four-area Discovery bundle. */
export function isDiscoveryBundle(state: unknown): state is { discovery: DiscoveryBundleState } {
  return (
    !!state &&
    typeof state === "object" &&
    "discovery" in state &&
    !!(state as { discovery?: unknown }).discovery &&
    typeof (state as { discovery?: unknown }).discovery === "object" &&
    Array.isArray((state as { discovery: { sectionOrder?: unknown } }).discovery.sectionOrder)
  );
}

/** The blueprint version a Discovery bundle was evaluated against. */
export function bundleBlueprintVersion(bundle: DiscoveryBundleState): string {
  return bundle.coverageBlueprint?.version ?? DISCOVERY_COVERAGE_BLUEPRINT_VERSION;
}
