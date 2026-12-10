/**
 * Server-authoritative adaptive-baseline run-loop.
 *
 * The route layer (`routes/learner-profile.ts`) persists only the engine
 * session state; this module is the pure brain that advances it. Pulling
 * the logic out of the handlers makes the run-loop unit-testable (no DB,
 * no Fastify) and lets us enforce integrity the handlers previously
 * skipped:
 *
 *   - **Anti-spoof**: the responded item is resolved from the
 *     server-supplied `bank` by id, so a client cannot invent an
 *     easier/harder difficulty than the calibrated item carries.
 *   - **Sequence integrity**: a response must answer the item the server
 *     last served (`lastServedItemId`); stale/forged answers are rejected.
 *   - **No double-counting**: an item already administered cannot be
 *     recorded twice.
 *
 * The engine itself (`@aivo/adaptive-baseline`) stays the single source of
 * truth for θ updates, item selection, and stop decisions.
 */
import {
  initBaseline,
  pickNextItem,
  pickRetestItems,
  recordAccessBarrier,
  recordResponse,
  recordSkip,
  shouldStop,
  summarizeSupportedRetest,
  finalize,
  coreSubjectsCovered,
  SUBJECT_THETA_MIN_ITEMS,
  type BaselineItem,
  type BaselineState,
  type ItemResponse,
  type SubjectBalanceOptions,
  type SupportedRetestRecord,
  type SupportedRetestSummary,
  type SupportPromptType,
} from "@aivo/adaptive-baseline";
import { firstActivityPool, type FirstActivityPlan } from "./discovery-first-activity.js";
import { canonicalSubjectKey, DELIVERY_THETA_BOUNDARIES } from "@aivo/scoring";

/**
 * Canonical subject keys whose per-subject placement the product requires —
 * BX02 item 1: the FULL academic tutor-subject set, not only reading + math.
 * SEL (`social`) and Speech never carry an academic placement (contract
 * §1.2), so they are deliberately absent whatever the bank holds.
 */
export const ACADEMIC_PLACEMENT_KEYS: ReadonlySet<string> = new Set([
  "math",
  "reading",
  "writing",
  "science",
  "social-studies",
  "geography",
  "coding",
  "world-languages",
  "engineering",
  "executive-function",
  "life-skills",
  "art",
  "music",
  "physical-education",
]);

/**
 * Headroom the run keeps beyond the guaranteed subject floors, so the CAT
 * still has items to sharpen θ after every covered subject met its floor.
 */
const SUBJECT_FLOORS_HEADROOM = 8;
/** The learner's hard time budget, however many subjects the bank covers. */
export const PLACEMENT_RUN_ITEM_CAP_MAX = 36;

/**
 * SEL / Speech (canonical keys): never an academic placement (contract §1.2),
 * but their SERVING floor is still guaranteed — the four-area product needs
 * SEL observation evidence out of the same run, and without a floor the
 * expanded academic floors starve the SEL items out of the budget entirely.
 */
const OBSERVATION_SERVING_KEYS: ReadonlySet<string> = new Set(["social", "speech"]);

/**
 * Resolve the bank's own subject vocabulary to the subjects the run must
 * cover (BX02 item 1): the engine guarantees the per-subject item floor for
 * EVERY academic subject the bank can actually measure (≥ floor items), so
 * `estimateSubjectThetas` emits a per-subject split for everything the bank
 * covers instead of collapsing 5 subjects into one blended level — plus the
 * SEL/Speech observation sections (served, never academically scored).
 *
 * The run budget must fit the guarantee: floors for N subjects need N×floor
 * items, which outgrows the engine's default MAX_ITEMS (20) as the bank
 * grows — `maxItems` is therefore floors + headroom, capped at
 * PLACEMENT_RUN_ITEM_CAP_MAX (the learner's time budget; the engine's
 * ABSOLUTE_ITEM_CAP enforces the same bound). With today's v2 bank (math,
 * reading, writing, science, social studies + sel) that is 6×4 + 8 = 32.
 */
export function subjectBalanceForBank(bank: readonly BaselineItem[]): SubjectBalanceOptions {
  const countsByRaw = new Map<string, number>();
  for (const it of bank) {
    if (!it.subjectId) continue;
    const key = canonicalSubjectKey(it.subjectId);
    if (key && (ACADEMIC_PLACEMENT_KEYS.has(key) || OBSERVATION_SERVING_KEYS.has(key))) {
      countsByRaw.set(it.subjectId, (countsByRaw.get(it.subjectId) ?? 0) + 1);
    }
  }
  // Only a subject the bank can measure (≥ floor items) is guaranteed; a
  // 2-item subject would hold the run hostage for a floor it cannot reach
  // before exhaustion anyway.
  const core = [...countsByRaw.entries()]
    .filter(([, n]) => n >= SUBJECT_THETA_MIN_ITEMS)
    .map(([subjectId]) => subjectId);
  const floors = core.length * SUBJECT_THETA_MIN_ITEMS;
  return {
    minItems: SUBJECT_THETA_MIN_ITEMS,
    coreSubjects: core,
    maxItems: Math.min(Math.max(20, floors + SUBJECT_FLOORS_HEADROOM), PLACEMENT_RUN_ITEM_CAP_MAX),
  };
}

export type StopDecision = ReturnType<typeof shouldStop>;
export type BaselineResult = ReturnType<typeof finalize>;

/**
 * Run lifecycle (dynamic assessment):
 *   "independent"      — the classic adaptive run; every answer updates θ.
 *   "supported_retest" — after `shouldStop` fires, up to `SUPPORTED_RETEST_MAX`
 *                        missed items nearest θ are re-served WITH a support
 *                        prompt. Answers land in `supportedRetest`, never in θ.
 *   "done"             — nothing left to serve; finalize may run.
 */
export type RunPhase = "independent" | "supported_retest" | "done";

/** Session = engine state + the id of the item we last handed the client. */
export interface RunSession {
  firstActivities?: FirstActivityPlan;
  state: BaselineState;
  lastServedItemId: string | null;
  /** Dynamic-assessment phase. Legacy rows hydrate as "independent". */
  phase: RunPhase;
  /** Item ids still pending in the supported-retest pass (head = current). */
  retestQueue: string[];
  /**
   * Per-session exposure seed (GL-A5-2): minted at session start, persisted
   * so a resumed run replays the same randomesque picks. Absent on legacy
   * sessions — they keep pure argmin selection.
   */
  exposureSeed?: string;
  /** Supported answers — a SEPARATE ledger; θ never sees these. */
  supportedRetest: SupportedRetestRecord[];
  /**
   * The independent run ended on the engine's EARLY-DONE signal — two skips
   * in a row, "we have what we need at this level" (design `Baseline
   * Warm-up.dc.html`). Pinned on the session because the run may still have a
   * supported-retest tail (and a resume) between the stop decision and the
   * client's completion screen, and the distinct "That's plenty — thank you!"
   * copy must survive both. Absent/false on every other ending, including
   * bank exhaustion.
   */
  earlyDone?: boolean;
}

/** jsonb-friendly shape persisted in `adaptive_baseline_sessions.state`. */
export interface SerializedRunSession {
  firstActivities?: FirstActivityPlan;
  theta: number;
  infoSum: number;
  administered: ItemResponse[];
  coveredSkills: string[];
  readingDifficulty: boolean;
  /** Optional so legacy rows (pre-integrity) hydrate cleanly. */
  lastServedItemId?: string | null;
  /** Optional so legacy rows (pre-dynamic-assessment) hydrate cleanly. */
  phase?: RunPhase;
  retestQueue?: string[];
  supportedRetest?: SupportedRetestRecord[];
  /** Optional so legacy rows (pre-early-done) hydrate cleanly. */
  earlyDone?: boolean;
  /** Optional so legacy rows (pre-exposure-control) hydrate cleanly. */
  exposureSeed?: string;
}

export function serializeSession(s: RunSession): SerializedRunSession {
  return {
    theta: s.state.theta,
    infoSum: s.state.infoSum,
    administered: s.state.administered,
    coveredSkills: [...s.state.coveredSkills],
    readingDifficulty: s.state.readingDifficulty,
    lastServedItemId: s.lastServedItemId,
    phase: s.phase,
    retestQueue: s.retestQueue,
    supportedRetest: s.supportedRetest,
    earlyDone: s.earlyDone === true,
    ...(s.firstActivities ? { firstActivities: s.firstActivities } : {}),
    ...(s.exposureSeed ? { exposureSeed: s.exposureSeed } : {}),
  };
}

export function hydrateSession(s: SerializedRunSession): RunSession {
  return {
    state: {
      theta: s.theta,
      infoSum: s.infoSum,
      administered: s.administered ?? [],
      coveredSkills: new Set(s.coveredSkills ?? []),
      readingDifficulty: !!s.readingDifficulty,
    },
    lastServedItemId: s.lastServedItemId ?? null,
    phase: s.phase ?? "independent",
    retestQueue: s.retestQueue ?? [],
    supportedRetest: s.supportedRetest ?? [],
    earlyDone: s.earlyDone === true,
    ...(s.firstActivities ? { firstActivities: s.firstActivities } : {}),
    ...(s.exposureSeed ? { exposureSeed: s.exposureSeed } : {}),
  };
}

/**
 * Optional per-run item floor / cap (four-area Discovery sections). Omitted ⇒
 * the engine's whole-run MIN_ITEMS / MAX_ITEMS, so a legacy caller that passes
 * no `limits` is byte-identical. A section passes its own blueprint floor
 * (`SUBJECT_THETA_MIN_ITEMS`) and cap.
 */
export interface RunLimits {
  minItems?: number;
  maxItems?: number;
}

/**
 * Optional per-run overrides (four-area Discovery). A section run scopes the
 * subject balance to its own core subject and its own item floor/cap. Both are
 * omitted by every legacy caller (`learner-profile.ts`, the whole-bank
 * `baseline-session.ts` path), which therefore behaves exactly as before.
 */
export interface RunOverrides {
  limits?: RunLimits;
  /** Replace the bank-derived subject balance (e.g. one section's subject). */
  subjectBalance?: SubjectBalanceOptions;
}

export interface StartInput {
  firstActivities?: FirstActivityPlan;
  bank: BaselineItem[];
  priorTheta?: number;
  /** Per-session exposure seed (GL-A5-2); omit for pure argmin selection. */
  exposureSeed?: string;
  readingDifficulty?: boolean;
  /** Four-area Discovery section overrides; omit for whole-run behaviour. */
  overrides?: RunOverrides;
}

export interface StartResult {
  session: RunSession;
  nextItem: BaselineItem | null;
  stop: StopDecision;
}

/**
 * Shared stop/selection options for one bank, plus the candidate the selector
 * would serve next.
 *
 * The candidate is resolved BEFORE the stop decision because its absence is
 * itself a stop rule: an exhausted level has nothing left to ask, so the run
 * ends there instead of handing the client a `null` item while still claiming
 * to be in progress (design `Baseline Warm-up.dc.html`: "Stop rules: bank
 * exhausted, or two skips in a row"). `pickNextItem` is pure, so resolving it
 * first costs nothing but the arithmetic.
 */
function runOptions(
  state: BaselineState,
  bank: readonly BaselineItem[],
  exposureSeed?: string,
  overrides?: RunOverrides,
  firstActivities?: FirstActivityPlan,
) {
  const subjectBalance = overrides?.subjectBalance ?? subjectBalanceForBank(bank);
  const pick = {
    applyFrustrationCeiling: true,
    subjectBalance,
    // GL-A5-2: randomesque exposure control, seeded per session so a resumed
    // run replays identically while different sessions spread exposure.
    ...(exposureSeed ? { exposureControl: { seed: exposureSeed } } : {}),
  } as const;
  let candidate = pickNextItem(state, bank, pick);
  if (candidate && firstActivities && ACADEMIC_PLACEMENT_KEYS.has(canonicalSubjectKey(candidate.subjectId) ?? "")) {
    const pool = firstActivityPool(state, bank, candidate, firstActivities);
    if (pool) candidate = pickNextItem(state, pool, pick) ?? candidate;
  }
  return {
    pick,
    candidate,
    stop: {
      placementBoundaries: DELIVERY_THETA_BOUNDARIES,
      holdForSubjectCoverage: !coreSubjectsCovered(state, bank, subjectBalance),
      bankExhausted: candidate === null,
      // Section floor/cap; omitted ⇒ the engine's MIN_ITEMS / MAX_ITEMS —
      // except that a whole-bank run's cap must match the subject-balance
      // budget (BX02 item 1): the expanded floors do not fit inside the
      // engine default, so selection and the stop rule share one budget.
      ...(overrides?.limits?.minItems !== undefined ? { minItems: overrides.limits.minItems } : {}),
      ...(overrides?.limits?.maxItems !== undefined
        ? { maxItems: overrides.limits.maxItems }
        : subjectBalance.maxItems !== undefined
          ? { maxItems: subjectBalance.maxItems }
          : {}),
    } as const,
  };
}

/** Open a fresh session and select the first item from the bank. */
export function startRun(input: StartInput): StartResult {
  const state = initBaseline({
    priorTheta: input.priorTheta,
    readingDifficulty: input.readingDifficulty,
  });
  const opts = runOptions(state, input.bank, input.exposureSeed, input.overrides, input.firstActivities);
  const stop = shouldStop(state, opts.stop);
  const nextItem = !stop.stop ? opts.candidate : null;
  return {
    session: {
      state,
      lastServedItemId: nextItem?.id ?? null,
      phase: nextItem ? "independent" : "done",
      retestQueue: [],
      supportedRetest: [],
      ...(input.firstActivities ? { firstActivities: input.firstActivities } : {}),
      ...(input.exposureSeed ? { exposureSeed: input.exposureSeed } : {}),
      earlyDone: false,
    },
    nextItem,
    stop,
  };
}

export type RespondRejection =
  | "unexpected_item"
  | "unknown_item"
  | "duplicate_item"
  /** The answer's phase marker does not match the session's phase. */
  | "wrong_phase";

export type RespondResult =
  | {
      ok: true;
      session: RunSession;
      nextItem: BaselineItem | null;
      stop: StopDecision;
      theta: number;
    }
  | { ok: false; reason: RespondRejection };

export interface RespondInput {
  session: RunSession;
  itemId: string;
  correct: boolean;
  bank: BaselineItem[];
  responseTimeMs?: number;
  affect?: ItemResponse["affect"];
  consumedModality?: ItemResponse["consumedModality"];
  telemetry?: ItemResponse["telemetry"];
  /**
   * True when the learner explicitly skipped the served item (ADR 0009 §4).
   * The skip is recorded (item never re-served, MAX cap still applies) but
   * θ, subject θs, accuracy, and frustration are untouched — a skip is
   * self-regulation, never a wrong answer. `correct` is ignored.
   */
  skipped?: boolean;
  /**
   * Present when an ACCESS BARRIER confounded the serving (shared invariant
   * 4: device failure, AAC latency, sensory regulation, … are never
   * incorrect answers and never ability signals). The serving is consumed
   * and excluded from every scoring path, does NOT count toward the
   * learner's skip-streak stop, and the route persists it as an
   * AccessBarrierEvent. `correct` and `skipped` are ignored.
   */
  accessBarrier?: { kind: string };
  /**
   * Opt-in to the dynamic-assessment pass: when the stop rule fires and the
   * learner missed items near θ, the session enters "supported_retest"
   * instead of finishing. Off by default so legacy callers (the client-bank
   * routes in learner-profile.ts) keep their exact stop-means-done contract.
   */
  enableSupportedRetest?: boolean;
  /**
   * Four-area Discovery section overrides (item floor/cap + subject balance);
   * omit for whole-run behaviour. The section runner passes the SAME overrides
   * it started the section with, so the section's stop rule stays consistent
   * across every answer.
   */
  overrides?: RunOverrides;
}

/**
 * Record an answer and select the next item. Rejects (without mutating the
 * session) when the answer fails an integrity check.
 */
export function respondToItem(input: RespondInput): RespondResult {
  const { session, itemId, bank } = input;

  // An independent (θ-updating) answer is only valid in the independent
  // phase — a client cannot smuggle a retest answer into the estimate.
  // (`?? "independent"` tolerates hand-built / legacy sessions without a phase.)
  if ((session.phase ?? "independent") !== "independent") {
    return { ok: false, reason: "wrong_phase" };
  }

  // Sequence integrity: must answer the item we last served. Skipped when
  // the session predates integrity tracking (lastServedItemId === null).
  if (session.lastServedItemId !== null && itemId !== session.lastServedItemId) {
    return { ok: false, reason: "unexpected_item" };
  }

  // Anti-spoof: the authoritative item comes from the bank, not the client.
  const item = bank.find((b) => b.id === itemId);
  if (!item) return { ok: false, reason: "unknown_item" };

  // No double-counting.
  if (session.state.administered.some((r) => r.itemId === itemId)) {
    return { ok: false, reason: "duplicate_item" };
  }

  let state;
  if (input.accessBarrier) {
    // Barrier: consumed and excluded from everything, distinguishable from
    // the learner's own skip (no streak effect, separate tally).
    state = recordAccessBarrier({
      state: session.state,
      item,
      barrierKind: input.accessBarrier.kind,
      responseTimeMs: input.responseTimeMs,
    });
  } else if (input.skipped) {
    // Explicit skip: recorded so the item is never re-served, but θ /
    // info / coverage stay untouched (recordSkip's purity contract).
    state = recordSkip({ state: session.state, item, responseTimeMs: input.responseTimeMs });
  } else {
    const response: ItemResponse = {
      itemId,
      correct: input.correct,
      responseTimeMs: input.responseTimeMs ?? 0,
      ...(input.affect ? { affect: input.affect } : {}),
      ...(input.consumedModality ? { consumedModality: input.consumedModality } : {}),
      ...(input.telemetry ? { telemetry: input.telemetry } : {}),
    };
    state = recordResponse({ state: session.state, item, response });
  }
  const opts = runOptions(state, bank, session.exposureSeed, input.overrides, session.firstActivities);
  const stop = shouldStop(state, opts.stop);
  // "That's plenty — thank you!" — the run ended on the learner's own two
  // consecutive skips, not on a measurement or fatigue bound. Pinned on the
  // session so the retest tail and any resume carry it to the completion card.
  const earlyDone = stop.earlyDone === true;

  if (!stop.stop) {
    // `bankExhausted` is part of the stop decision, so a non-stop here always
    // has a candidate; the `?? null` stays as a defensive floor.
    const nextItem = opts.candidate;
    return {
      ok: true,
      session: {
        state,
        ...(session.firstActivities ? { firstActivities: session.firstActivities } : {}),
        ...(session.exposureSeed ? { exposureSeed: session.exposureSeed } : {}),
        lastServedItemId: nextItem?.id ?? null,
        phase: "independent",
        retestQueue: [],
        supportedRetest: [],
        earlyDone: false,
      },
      nextItem,
      stop,
      theta: state.theta,
    };
  }

  // Independent run is over. Dynamic-assessment pass: if the learner missed
  // items near θ, re-serve them with support instead of finishing — the
  // teach-prompt-retest signal that distinguishes "can't yet" from "can
  // with support". θ is frozen from here on.
  //
  // EXCEPT after an early-done stop. "We have what we need at this level" is
  // the learner's own two-skips-in-a-row signal; answering it by re-serving
  // items they already missed — with a teaching prompt attached — is exactly
  // the push the rule exists to prevent, and evidence gathered from a learner
  // who is disengaging is not evidence worth having. The supported-level
  // signal is simply absent for these runs, which is honest.
  const retest =
    input.enableSupportedRetest && !earlyDone ? pickRetestItems(state, bank) : [];
  if (retest.length === 0) {
    return {
      ok: true,
      session: {
        state,
        ...(session.firstActivities ? { firstActivities: session.firstActivities } : {}),
        ...(session.exposureSeed ? { exposureSeed: session.exposureSeed } : {}),
        lastServedItemId: null,
        phase: "done",
        retestQueue: [],
        supportedRetest: [],
        earlyDone,
      },
      nextItem: null,
      stop,
      theta: state.theta,
    };
  }
  return {
    ok: true,
    session: {
      state,
      ...(session.firstActivities ? { firstActivities: session.firstActivities } : {}),
      ...(session.exposureSeed ? { exposureSeed: session.exposureSeed } : {}),
      lastServedItemId: retest[0]!.id,
      phase: "supported_retest",
      retestQueue: retest.map((it) => it.id),
      supportedRetest: [],
      earlyDone,
    },
    nextItem: retest[0]!,
    stop,
    theta: state.theta,
  };
}

export interface RetestRespondInput {
  session: RunSession;
  itemId: string;
  /** Server-scored correctness of the SUPPORTED attempt. */
  correctWithSupport: boolean;
  /** The support the server actually served with the item. */
  promptType: SupportPromptType;
  /**
   * The learner skipped this supported serving. The item leaves the queue
   * but NO SupportedRetestRecord is written — a skipped retest is not an
   * attempt, so it can neither help nor hurt the support-boost signal.
   */
  skipped?: boolean;
  responseTimeMs?: number;
  supportRendered?: boolean;
  supportUsed?: boolean;
  actualResponseMode?: string;
  telemetry?: ItemResponse["telemetry"];
}

export type RetestRespondResult =
  | {
      ok: true;
      session: RunSession;
      /** Next retest item id to serve (null when the pass is complete). */
      nextItemId: string | null;
      done: boolean;
    }
  | { ok: false; reason: RespondRejection };

/**
 * Record a supported-retest answer. NEVER touches θ / infoSum / the
 * administered ledger — the independent estimate stays pure; the answer
 * lands in the session's separate `supportedRetest` ledger.
 */
export function respondToRetest(input: RetestRespondInput): RetestRespondResult {
  const { session, itemId } = input;
  if (session.phase !== "supported_retest") return { ok: false, reason: "wrong_phase" };
  if (itemId !== session.lastServedItemId) return { ok: false, reason: "unexpected_item" };
  if (!session.retestQueue.includes(itemId)) return { ok: false, reason: "unknown_item" };
  if (session.supportedRetest.some((r) => r.itemId === itemId)) {
    return { ok: false, reason: "duplicate_item" };
  }

  // T03: An unrendered support is a delivery barrier, not a valid supported attempt.
  const unrenderedSupport = input.supportRendered === false;
  const supportedRetest: SupportedRetestRecord[] =
    input.skipped || unrenderedSupport
      ? session.supportedRetest // skip or unrendered support = no attempt; boost signal untouched
      : [
          ...session.supportedRetest,
          {
            itemId,
            correctWithSupport: input.correctWithSupport,
            promptType: input.promptType,
            ...(input.responseTimeMs !== undefined ? { responseTimeMs: input.responseTimeMs } : {}),
            ...(input.supportRendered !== undefined ? { supportRendered: input.supportRendered } : {}),
            ...(input.supportUsed !== undefined ? { supportUsed: input.supportUsed } : {}),
            ...(input.actualResponseMode ? { actualResponseMode: input.actualResponseMode } : {}),
            ...(input.telemetry ? { telemetry: input.telemetry } : {}),
          },
        ];
  const retestQueue = session.retestQueue.filter((id) => id !== itemId);
  const nextItemId = retestQueue[0] ?? null;
  return {
    ok: true,
    session: {
      state: session.state, // untouched — supported answers never move θ
      lastServedItemId: nextItemId,
      phase: nextItemId ? "supported_retest" : "done",
      retestQueue,
      supportedRetest,
      // The independent run's ending is a property of THAT run — the retest
      // tail neither creates nor clears it, it just carries it forward.
      earlyDone: session.earlyDone === true,
      ...(session.firstActivities ? { firstActivities: session.firstActivities } : {}),
      ...(session.exposureSeed ? { exposureSeed: session.exposureSeed } : {}),
    },
    nextItemId,
    done: nextItemId === null,
  };
}

/**
 * Supported-retest summaries grouped by CANONICAL subject key — the per-
 * subject dynamic-assessment signal finalize turns into
 * `currentSupportedLevel`. Items without a resolvable subject are skipped
 * (they contribute to the overall θ only, mirroring `estimateSubjectThetas`).
 */
export function summarizeRetestBySubject(
  session: RunSession,
  bank: readonly BaselineItem[],
): Record<string, SupportedRetestSummary> {
  const itemById = new Map(bank.map((it) => [it.id, it]));
  const grouped = new Map<string, SupportedRetestRecord[]>();
  for (const rec of session.supportedRetest) {
    if (rec.supportRendered === false) continue;
    const subject = itemById.get(rec.itemId)?.subjectId;
    const key = canonicalSubjectKey(subject ?? null);
    if (!key) continue;
    const list = grouped.get(key) ?? [];
    list.push(rec);
    grouped.set(key, list);
  }
  const out: Record<string, SupportedRetestSummary> = {};
  for (const [key, records] of grouped) out[key] = summarizeSupportedRetest(records);
  return out;
}

/**
 * Supported-retest prompt type → the support-condition catalog key clients
 * render ("with a hint", …; copy lives in their i18n catalogs). Closed over
 * `SupportPromptType`: a new prompt type is a compile error here, never an
 * unlabelled condition.
 */
export const SUPPORT_PROMPT_CONDITION_KEYS: Readonly<Record<SupportPromptType, string>> = {
  hint: "hint_given",
  visual_model: "visual_model_shown",
  worked_example: "worked_example_shown",
};

/**
 * One subject's supported-retest evidence (contracts `SupportedEvidence`),
 * plus the difficulties of the items answered correctly WITH support — the
 * input of the supported-level rule, kept off the persisted record.
 */
export interface SubjectRetestEvidence {
  attempted: number;
  helped: number;
  /** Distinct prompt types served, in first-served order. */
  promptTypes: SupportPromptType[];
  /** `promptTypes` mapped through SUPPORT_PROMPT_CONDITION_KEYS, same order. */
  conditionKeys: string[];
  /** Authored difficulty (b) of every item answered correctly with support. */
  helpedDifficulties: number[];
}

/**
 * The supported-retest ledger grouped by CANONICAL subject key — what was
 * attempted with support, what the support unlocked, under which prompts.
 * Evidence only: nothing here touches θ, and a supported success is never
 * independent evidence (contract §1.5). Items that left the bank or carry no
 * subject are skipped, as in `summarizeRetestBySubject`.
 */
export function retestEvidenceBySubject(
  session: RunSession,
  bank: readonly BaselineItem[],
): Record<string, SubjectRetestEvidence> {
  const itemById = new Map(bank.map((it) => [it.id, it]));
  const out: Record<string, SubjectRetestEvidence> = {};
  for (const rec of session.supportedRetest) {
    if (rec.supportRendered === false) continue;
    const item = itemById.get(rec.itemId);
    const key = canonicalSubjectKey(item?.subjectId ?? null);
    if (!item || !key) continue;
    const evidence = (out[key] ??= {
      attempted: 0,
      helped: 0,
      promptTypes: [],
      conditionKeys: [],
      helpedDifficulties: [],
    });
    evidence.attempted += 1;
    if (rec.correctWithSupport) {
      evidence.helped += 1;
      evidence.helpedDifficulties.push(item.difficulty);
    }
    if (!evidence.promptTypes.includes(rec.promptType)) {
      evidence.promptTypes.push(rec.promptType);
      evidence.conditionKeys.push(SUPPORT_PROMPT_CONDITION_KEYS[rec.promptType]);
    }
  }
  return out;
}

/**
 * Independently-SCORED item counts per CANONICAL subject key — the evidence
 * volume behind each subject's placement confidence. Skips are excluded: a
 * skipped serving measured nothing and must not inflate confidence.
 */
export function administeredCountsBySubject(
  session: RunSession,
  bank: readonly BaselineItem[],
): Record<string, number> {
  const itemById = new Map(bank.map((it) => [it.id, it]));
  const out: Record<string, number> = {};
  for (const r of session.state.administered) {
    if (r.skipped) continue;
    const key = canonicalSubjectKey(itemById.get(r.itemId)?.subjectId ?? null);
    if (!key) continue;
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

/** Produce the final placement + learning profile. */
export function finalizeRun(session: RunSession, bank: BaselineItem[]): BaselineResult {
  return finalize(session.state, bank);
}
