/**
 * @aivo/adaptive-baseline
 *
 * A traditional 20-question fixed-form baseline disadvantages kids with
 * reading difficulties, slow processing speed, or test anxiety. This
 * package implements a real-time adaptive baseline that:
 *
 *   1. Adjusts item difficulty after every answer using a 1-PL Elo-style
 *      θ update (no MML, no JIT compilation — pure arithmetic).
 *   2. Stops early once the standard error of θ falls below a threshold,
 *      so a learner never sits through 20 items they cannot answer.
 *   3. Treats every item as multimodal: each item declares the modalities
 *      it is delivered through (visual / auditory / kinesthetic /
 *      reading), with a light-reading flag for items that are reading-
 *      free or near-reading-free.
 *   4. Emits a `LearningProfile` alongside the grade-level placement —
 *      modality fit, attention pattern, frustration tolerance, processing
 *      speed. The profile is the primary output; grade level is one
 *      derived signal, not the goal.
 *
 * The runtime is pure / synchronous / deterministic (when seeded) so the
 * host service can wrap it in any transport (HTTP/WS) and replay sessions
 * for QA.
 */

import { sgdStep } from "./kernel.js";

export type Modality = "visual" | "auditory" | "kinesthetic" | "reading";

export type AffectSignal = "frustration" | "disengagement" | "delight" | "calm";

export interface BaselineItem {
  id: string;
  /** Skill (or sub-skill) measured. */
  skillId: string;
  /**
   * Item difficulty on the same logit scale as learner θ. Items at θ=0
   * are 50/50 for an average learner; +1 ≈ 73% incorrect; -1 ≈ 73%
   * correct.
   */
  difficulty: number;
  /** Modalities this item is *delivered* through. */
  modalities: readonly Modality[];
  /**
   * True when the item carries little-to-no required reading load
   * (icon-only choice, audio prompt, etc.). Used to up-weight selection
   * for learners flagged with reading difficulty.
   */
  lightReading: boolean;
  /** Optional grade-band hint; the placement step uses this. */
  gradeBand?: string;
  /**
   * IRT 2-PL discrimination (`a`) — how sharply the item separates
   * learners around its difficulty. Higher `a` ⇒ a steeper response curve
   * and more Fisher information near θ=b. Optional: when omitted it
   * defaults to 1, which makes the 2-PL math collapse to the original
   * 1-PL behaviour, so 1-PL banks are unaffected.
   */
  discrimination?: number;
  /**
   * Subject this item assesses (Wave C, G1 — per-subject placement).
   * Free-form here; finalize groups responses by this value and callers
   * canonicalise the keys (`@aivo/scoring` `canonicalSubjectKey`).
   * Optional: items without a subject contribute to the overall θ only.
   */
  subjectId?: string;
  /**
   * IRT 3-PL pseudo-guessing (`c`) — the floor probability a learner far
   * below the item's difficulty still answers correctly by guessing
   * (≈0.25 for 4-option multiple choice). GL-A5-3: the item bank has
   * ALWAYS authored this (`IrtParams.c`) and the engine silently ignored
   * it, which systematically OVERESTIMATES θ for low-ability learners —
   * a guessed-right answer was credited as ability. Omitted ⇒ 0, which
   * collapses every formula back to the exact 2-PL behaviour, so
   * uncalibrated banks are unaffected.
   */
  guessing?: number;
}

/** Clamp a guessing parameter into [0, 0.5); anything outside is unusable. */
export function guessingOf(item: BaselineItem): number {
  const c = item.guessing;
  if (typeof c !== "number" || !Number.isFinite(c) || c <= 0) return 0;
  // A c at or above 0.5 would make the item uninformative at every θ; treat
  // an authoring error as "no guessing" rather than degrading measurement.
  return c < 0.5 ? c : 0;
}

/** 2-PL discrimination default — `a=1` reduces every formula to 1-PL. */
export const DEFAULT_DISCRIMINATION = 1;

/**
 * P(correct | θ, item) under the 3-PL model:
 *   c + (1 − c)·sigmoid(a·(θ − b))
 * With c = 0 (the default) this is exactly the previous 2-PL formula.
 */
export function itemProbability(theta: number, item: BaselineItem): number {
  const a = item.discrimination ?? DEFAULT_DISCRIMINATION;
  const c = guessingOf(item);
  const p2 = 1 / (1 + Math.exp(-a * (theta - item.difficulty)));
  return c + (1 - c) * p2;
}

/**
 * Fisher information the item carries about θ. Under 3-PL:
 *   I = a²·((p − c)/(1 − c))²·(1 − p)/p
 * which reduces to the 2-PL a²·p·(1−p) when c = 0. A guessable item
 * carries LESS information than its raw p(1−p) suggests — that is exactly
 * the correction the stored c-parameter existed to make.
 */
export function itemInformation(theta: number, item: BaselineItem): number {
  const a = item.discrimination ?? DEFAULT_DISCRIMINATION;
  const c = guessingOf(item);
  const p = itemProbability(theta, item);
  if (c === 0) return a * a * p * (1 - p);
  if (p <= 0 || p >= 1) return 0;
  const ratio = (p - c) / (1 - c);
  return a * a * ratio * ratio * ((1 - p) / p);
}

/**
 * The longest time a single answer can take and still be read as a timing.
 * A client sends the time between showing an item and the answer; a value
 * past a day is a clock fault (Date.now() minus a "shown at" that was never
 * set), not a slow answer. The bound also keeps every stored time, and the
 * median taken from them, inside the 32-bit integer column the profile's
 * processing speed is written to.
 */
export const MAX_RESPONSE_TIME_MS = 24 * 60 * 60 * 1000;

/**
 * A client-reported response time as a whole number of milliseconds, or null
 * when the value is not a usable timing: not a finite number, negative, or
 * beyond MAX_RESPONSE_TIME_MS. Null means "no timing was observed", the same
 * as an answer sent without one; it is never a reason to refuse the answer.
 */
export function normalizeResponseTimeMs(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  const whole = Math.round(value);
  return whole > MAX_RESPONSE_TIME_MS ? null : whole;
}

export interface ItemResponse {
  itemId: string;
  /** True if the response was scored correct. */
  correct: boolean;
  /** Time the learner spent before answering, ms. */
  responseTimeMs: number;
  /** Optional in-band affect signals captured by the client. */
  affect?: readonly AffectSignal[];
  /** Modality the learner actually consumed (chosen by client). */
  consumedModality?: Modality;
  /**
   * True when the learner explicitly SKIPPED the item ("Skip this one",
   * ADR 0009 §4). A skip is a self-regulation move, never a wrong answer:
   * it is excluded from θ, Fisher information, subject θs, accuracy,
   * frustration streaks, and the supported-retest "missed" pool. It stays
   * in `administered` only so the item is never re-served and the MAX_ITEMS
   * safety cap still bounds the session.
   */
  skipped?: boolean;
  /**
   * True when an ACCESS BARRIER confounded the serving (device failure,
   * AAC latency, sensory regulation, motor latency, …). Shared invariant 4:
   * a barrier is never an incorrect answer AND never an ability signal —
   * barrier records carry `skipped: true` so every scoring path (θ, Fisher
   * info, subject θs, accuracy, retest miss pool, calibration replay)
   * excludes them through the proven skip machinery, while this flag keeps
   * them distinguishable: they do NOT count toward the learner's own
   * skip-streak stop signal, and they are tallied separately in the result.
   */
  accessBarrier?: boolean;
  /** Barrier taxonomy value (ACCESS_BARRIER_KINDS in @aivo/aivo-intelligence-contracts). */
  barrierKind?: string;
  /** Actual response mode used on the attempt (T04). */
  actualResponseMode?: string;
  /** Optional bounded process telemetry envelope (T05). */
  telemetry?: ProcessTelemetryEnvelope;
}

export interface BaselineState {
  /** Learner ability estimate on the logit scale. Init at 0. */
  theta: number;
  /**
   * Posterior precision (Fisher info accumulator). Higher = more
   * confident. SE(θ) ≈ 1/sqrt(infoSum).
   */
  infoSum: number;
  /** Items already administered, in order. */
  administered: ItemResponse[];
  /** Skills already covered, lower-cased ids. */
  coveredSkills: Set<string>;
  /**
   * Reading-difficulty hint from intake. When true the selector prefers
   * `lightReading` items at the same difficulty.
   */
  readingDifficulty: boolean;
}

/**
 * SE(θ) target at which the assessment should stop.
 *
 * Honest math: a 1-PL item carries at most 0.25 Fisher information (at
 * p=0.5), so 20 perfectly-targeted a=1 items cap infoSum at 5.0 → SE floor
 * 1/√5 ≈ 0.447. The original 0.35 threshold was therefore UNREACHABLE and
 * every learner sat the full 20 items. 0.5 is attainable from ~16
 * well-targeted items (earlier with discriminating a>1 items); the
 * placement-stability rule below is the primary early-stop for learners
 * whose band is already decided.
 *
 * Exported because it is also the evidence-sufficiency SE ceiling
 * (@aivo/scoring `assessEvidenceSufficiency`, twin-tested there): an
 * estimate the stop rule would not accept is at most "provisional".
 */
export const SE_STOP = 0.5;

/** Hard caps so the assessment never runs forever and never ends too fast. */
const MIN_ITEMS = 6;
const MAX_ITEMS = 20;

/**
 * The absolute per-session serving bound an EXPLICIT `maxItems` may widen to
 * (BX02). The per-subject floors (`SubjectBalanceOptions`) stopped fitting
 * inside MAX_ITEMS once the bank grew past two academic subjects — five
 * academic floors alone are 20 items — so a caller that STATES a budget may
 * run past 20, up to this learner-time bound. An omitted `maxItems` still
 * means MAX_ITEMS: no legacy run gets longer by default, and nothing may
 * ever run past this bound.
 */
export const ABSOLUTE_ITEM_CAP = 36;

/**
 * Break cadence — a calm pause is offered after every `BASELINE_BREAK_EVERY`
 * answered items. The single source of truth shared by the web runner
 * (`apps/web-v2/app/learner/baseline/[baselineId]`) and the mobile runner
 * (`apps/mobile/app/(learner)/baseline/run.tsx`) so the two clients pace the
 * baseline identically. Before this constant existed the clients drifted
 * (web 5, mobile 3); change the cadence here and both move together.
 *
 * This is a pure UI-pacing constant, independent of the θ stop rule above —
 * it never ends the assessment, it only inserts a "take a breath" card.
 */
export const BASELINE_BREAK_EVERY = 5;

export interface InitBaselineOptions {
  readingDifficulty?: boolean;
  /** Optional initial θ from a prior baseline / parent intake. */
  priorTheta?: number;
}

export function initBaseline(opts: InitBaselineOptions = {}): BaselineState {
  return {
    theta: opts.priorTheta ?? 0,
    infoSum: 0,
    administered: [],
    coveredSkills: new Set(),
    readingDifficulty: opts.readingDifficulty ?? false,
  };
}

/**
 * Pick the next item. The selector minimises the difficulty gap to θ,
 * skips already-administered items, prefers uncovered skills, and (when
 * `state.readingDifficulty` is set) prefers `lightReading` candidates
 * within a 0.5-logit tie band.
 *
 * Returns `null` when the bank is exhausted.
 */
// --- Kindness guardrail (G5) --------------------------------------------
// Base ceiling: never serve an item harder than θ + this, tightening as
// recent struggle mounts. Overshooting a struggling learner is what
// triggers frustration / shutdown.
export const FRUSTRATION_CEILING = 1.0;
const CEILING_MILD = 0.5;
const CEILING_HIGH = 0.25;
const STREAK_MILD = 2;
const STREAK_HIGH = 3;

export type FrustrationLevel = "none" | "mild" | "high";

export interface FrustrationRead {
  level: FrustrationLevel;
  /** Logits above θ that selection should not exceed at this level. */
  ceiling: number;
  /** Trailing run of incorrect / affect-flagged answers. */
  struggleStreak: number;
}

/**
 * Read recent struggle from the administered responses: a trailing run of
 * incorrect answers and/or in-band frustration/disengagement affect
 * signals. Unlike the web client (which also sees skips + latency), the
 * engine works from what it records — correctness + affect.
 */
export function assessFrustration(state: BaselineState): FrustrationRead {
  let streak = 0;
  for (let i = state.administered.length - 1; i >= 0; i--) {
    const r = state.administered[i]!;
    // A skip is self-regulation, never a struggle signal (ADR 0009 §4) —
    // look past it without counting it toward or breaking the streak.
    if (r.skipped) continue;
    const affectStruggle =
      r.affect?.some((a) => a === "frustration" || a === "disengagement") ?? false;
    if (!r.correct || affectStruggle) streak += 1;
    else break;
  }
  const level: FrustrationLevel =
    streak >= STREAK_HIGH ? "high" : streak >= STREAK_MILD ? "mild" : "none";
  const ceiling =
    level === "high" ? CEILING_HIGH : level === "mild" ? CEILING_MILD : FRUSTRATION_CEILING;
  return { level, ceiling, struggleStreak: streak };
}

/**
 * Selection cost (lower = preferred): distance of the item difficulty from
 * θ, minus a discrimination preference (a more discriminating item carries
 * more Fisher information near θ), plus the covered-skill and
 * reading-difficulty nudges. The discrimination term is 0 when a=1, so
 * 1-PL banks select exactly as before.
 */
const DISCRIMINATION_PREF = 0.3;

/** Score bonus steering selection toward under-covered core subjects. */
const SUBJECT_NEED_PREF = 0.4;

/**
 * Item-exposure control (GL-A5-2): randomesque top-K selection. Pure
 * max-information selection serves the SAME items to every same-θ learner —
 * a handful of items absorb most exposure, which leaks content and skews
 * future calibration. With a seed, selection picks deterministically among
 * the near-best candidates instead of always the single best.
 *
 * The seed is the caller's (per session, persisted with it) — the engine
 * stays pure and a run replays identically. Sympson-Hetter-style exposure
 * probabilities are deliberately NOT implemented: they require simulation
 * against a real examinee population, and inventing those parameters would
 * be fabricated calibration.
 */
export interface ExposureControlOptions {
  /** Deterministic per-session seed; vary per learner/run, persist with the run. */
  seed: string;
  /** Randomesque pool size among near-best candidates. Default 3. */
  topK?: number;
  /** Max score distance from the best candidate to stay eligible. Default 0.35. */
  scoreWindow?: number;
}

const EXPOSURE_TOP_K = 3;
const EXPOSURE_SCORE_WINDOW = 0.35;

/** FNV-1a 32-bit — tiny deterministic hash for the randomesque pick. */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function bestByScore(
  state: BaselineState,
  candidates: BaselineItem[],
  preferSubjects: ReadonlySet<string> | null = null,
  exposure?: ExposureControlOptions,
): BaselineItem {
  const score = (it: BaselineItem) => {
    const gap = Math.abs(it.difficulty - state.theta);
    let s = gap;
    s -= DISCRIMINATION_PREF * ((it.discrimination ?? DEFAULT_DISCRIMINATION) - 1);
    if (state.coveredSkills.has(it.skillId.toLowerCase())) s += 0.25;
    if (state.readingDifficulty && !it.lightReading) s += 0.5;
    if (preferSubjects && it.subjectId && preferSubjects.has(it.subjectId)) s -= SUBJECT_NEED_PREF;
    return s;
  };
  if (!exposure) {
    let best = candidates[0]!;
    let bestScore = score(best);
    for (let i = 1; i < candidates.length; i++) {
      const s = score(candidates[i]!);
      if (s < bestScore) {
        best = candidates[i]!;
        bestScore = s;
      }
    }
    return best;
  }
  // Randomesque: rank, keep the near-best pool, pick deterministically by
  // (seed, position) so the same session replays the same sequence while
  // different sessions spread exposure across the pool.
  const ranked = candidates
    .map((it) => ({ it, s: score(it) }))
    .sort((a, b) => a.s - b.s || a.it.id.localeCompare(b.it.id));
  const window = exposure.scoreWindow ?? EXPOSURE_SCORE_WINDOW;
  const topK = Math.max(1, exposure.topK ?? EXPOSURE_TOP_K);
  const cutoff = ranked[0]!.s + window;
  const pool = ranked.filter((r) => r.s <= cutoff).slice(0, topK);
  const pick = fnv1a(`${exposure.seed}#${state.administered.length}`) % pool.length;
  return pool[pick]!.it;
}

export interface SubjectBalanceOptions {
  /**
   * Administered items each core subject must reach before selection is
   * free again (product floor: `SUBJECT_THETA_MIN_ITEMS`, below which
   * `estimateSubjectThetas` omits the subject entirely and the learner's
   * per-subject placement silently collapses to the blended level).
   */
  minItems: number;
  /**
   * Bank `subjectId`s whose per-subject θ the product requires (the
   * academic cores — reading and math). Callers resolve these against the
   * actual bank vocabulary; the engine treats them opaquely.
   */
  coreSubjects: readonly string[];
  /** Item budget the guarantee must fit inside. Defaults to MAX_ITEMS. */
  maxItems?: number;
}

export interface PickOptions {
  /**
   * When true, cap the hardest item at θ + the frustration ceiling. If the
   * whole remaining pool is above the cap, serve the *easiest* item
   * (undershoot) rather than the nearest. Opt-in so existing callers keep
   * the pure nearest-θ behaviour.
   */
  applyFrustrationCeiling?: boolean;
  /**
   * Guarantee the core subjects reach `minItems` within the item budget.
   * Without this, nothing stops a 20-item run from spending 17 items on
   * science — and the "reading = grade 2" signal never materialises.
   */
  subjectBalance?: SubjectBalanceOptions;
  /**
   * Randomesque item-exposure control (GL-A5-2). Opt-in: without it,
   * selection stays the pure deterministic argmin.
   */
  exposureControl?: ExposureControlOptions;
}

/**
 * SCORED-item counts per bank subjectId. Skips are excluded — a skipped
 * reading item measured nothing, so it cannot satisfy the subject's
 * coverage floor (the exhaustion check in `coreSubjectsCovered` still
 * releases the hold once a subject's unserved pool is empty).
 */
function subjectCounts(
  state: BaselineState,
  bank: readonly BaselineItem[],
): Map<string, number> {
  const itemById = new Map(bank.map((it) => [it.id, it]));
  const counts = new Map<string, number>();
  for (const r of state.administered) {
    if (r.skipped) continue;
    const subject = itemById.get(r.itemId)?.subjectId;
    if (!subject) continue;
    counts.set(subject, (counts.get(subject) ?? 0) + 1);
  }
  return counts;
}

export function pickNextItem(
  state: BaselineState,
  bank: readonly BaselineItem[],
  opts: PickOptions = {},
): BaselineItem | null {
  const seen = new Set(state.administered.map((r) => r.itemId));
  let candidates = bank.filter((it) => !seen.has(it.id));
  if (candidates.length === 0) return null;

  // ---- Subject balancing (Phase 1, G1) -----------------------------------
  // Two regimes: while the budget comfortably exceeds what the cores still
  // need, a soft score bonus steers selection toward under-covered cores;
  // once the remaining budget equals what the cores need, selection is HARD
  // restricted to them — otherwise the guarantee is arithmetically gone.
  let preferSubjects: Set<string> | null = null;
  const sb = opts.subjectBalance;
  if (sb && sb.coreSubjects.length > 0) {
    const counts = subjectCounts(state, bank);
    const needy = sb.coreSubjects.filter(
      (s) =>
        (counts.get(s) ?? 0) < sb.minItems &&
        candidates.some((it) => it.subjectId === s),
    );
    if (needy.length > 0) {
      const totalNeeded = needy.reduce(
        (sum, s) => sum + (sb.minItems - (counts.get(s) ?? 0)),
        0,
      );
      const remaining = (sb.maxItems ?? MAX_ITEMS) - state.administered.length;
      if (totalNeeded >= remaining) {
        const needySet = new Set(needy);
        const restricted = candidates.filter(
          (it) => it.subjectId && needySet.has(it.subjectId),
        );
        if (restricted.length > 0) candidates = restricted;
      } else {
        preferSubjects = new Set(needy);
      }
    }
  }

  if (opts.applyFrustrationCeiling) {
    const cap = state.theta + assessFrustration(state).ceiling;
    const within = candidates.filter((it) => it.difficulty <= cap);
    if (within.length === 0) {
      // Everything left is above the kindness ceiling — undershoot. (When
      // the subject gate is active this stays inside the needy cores:
      // kindness picks the easiest item, balance picks which subject.)
      return candidates.reduce((easiest, it) =>
        it.difficulty < easiest.difficulty ? it : easiest,
      );
    }
    return bestByScore(state, within, preferSubjects, opts.exposureControl);
  }

  return bestByScore(state, candidates, preferSubjects, opts.exposureControl);
}

export interface RecordResponseInput {
  state: BaselineState;
  item: BaselineItem;
  response: ItemResponse;
}

/**
 * Apply one SGD θ update (`sgdStep`, the estimation kernel's 3-PL step):
 *   p = c + (1 − c)·sigmoid(a·(θ − b))
 *   θ ← θ + K · ∂logL/∂θ
 *   info ← info + I(θ)
 *
 * Returns a *new* state — the input is not mutated.
 */
export function recordResponse(input: RecordResponseInput): BaselineState {
  const { state, item, response } = input;
  if (response.itemId !== item.id) {
    throw new Error(
      `recordResponse: itemId mismatch (response=${response.itemId} item=${item.id})`,
    );
  }
  const step = sgdStep(state.theta, item, response.correct);
  const nextCovered = new Set(state.coveredSkills);
  nextCovered.add(item.skillId.toLowerCase());
  return {
    theta: step.theta,
    infoSum: state.infoSum + step.information,
    administered: [...state.administered, response],
    coveredSkills: nextCovered,
    readingDifficulty: state.readingDifficulty,
  };
}

export interface RecordSkipInput {
  state: BaselineState;
  item: BaselineItem;
  /** Time the learner spent before choosing to skip, ms. */
  responseTimeMs?: number;
}

/**
 * Record an explicit SKIP (ADR 0009 §4). θ, Fisher information, and skill
 * coverage are all untouched — a skip carries zero ability information and
 * must never read as an incorrect answer. The item lands in `administered`
 * flagged `skipped:true` purely so the selector never re-serves it and the
 * MAX_ITEMS cap still bounds a skip-everything session.
 *
 * Returns a *new* state — the input is not mutated.
 */
export function recordSkip(input: RecordSkipInput): BaselineState {
  const { state, item } = input;
  return {
    theta: state.theta,
    infoSum: state.infoSum,
    administered: [
      ...state.administered,
      { itemId: item.id, correct: false, skipped: true, responseTimeMs: input.responseTimeMs ?? 0 },
    ],
    // Skill NOT marked covered: the skill was never measured, so the
    // selector may still serve a different item for it.
    coveredSkills: state.coveredSkills,
    readingDifficulty: state.readingDifficulty,
  };
}

export interface RecordAccessBarrierInput {
  state: BaselineState;
  item: BaselineItem;
  /** Barrier taxonomy value (ACCESS_BARRIER_KINDS in the contracts package). */
  barrierKind: string;
  /** Time elapsed before the barrier was reported, ms. */
  responseTimeMs?: number;
}

/**
 * Record an ACCESS BARRIER on the served item (shared invariant 4: barriers
 * are not incorrect answers and never ability-estimation features). θ,
 * Fisher information, and skill coverage are untouched; the record carries
 * `skipped: true` so every existing scoring exclusion applies, plus
 * `accessBarrier: true` + `barrierKind` so it is distinguishable from the
 * learner's own skip everywhere it matters: it does not extend or reset the
 * skip-streak stop signal, is tallied as `itemsBarrier` (not
 * `itemsSkipped`), and the host persists it as an AccessBarrierEvent.
 *
 * Returns a *new* state — the input is not mutated.
 */
export function recordAccessBarrier(input: RecordAccessBarrierInput): BaselineState {
  const { state, item } = input;
  return {
    theta: state.theta,
    infoSum: state.infoSum,
    administered: [
      ...state.administered,
      {
        itemId: item.id,
        correct: false,
        skipped: true,
        accessBarrier: true,
        barrierKind: input.barrierKind,
        responseTimeMs: input.responseTimeMs ?? 0,
      },
    ],
    // Skill NOT marked covered: the skill was never measured; once the
    // barrier resolves, a different item for it may still be served.
    coveredSkills: state.coveredSkills,
    readingDifficulty: state.readingDifficulty,
  };
}

/**
 * Consecutive skips that end the run at the current level: two "not sure yet"s
 * in a row is the learner telling us we are past their edge, and ADR 0009 §4
 * forbids reading a skip as a wrong answer — so the honest response is to STOP
 * asking, not to keep serving until MIN_ITEMS. Design: `Baseline Warm-up.dc.html`
 * ("Stop rules: bank exhausted, or two skips in a row = we have what we need at
 * this level").
 */
export const SKIP_STREAK_STOP = 2;

/**
 * Trailing run of consecutive SKIPPED servings (0 when the last serving was
 * answered). Unlike `assessFrustration`'s struggle streak — which looks
 * *past* skips because a skip is never a struggle signal — this counts the
 * skips themselves: they are the learner's own "this level is not for me
 * right now" signal.
 */
export function trailingSkipStreak(state: BaselineState): number {
  let streak = 0;
  for (let i = state.administered.length - 1; i >= 0; i--) {
    const record = state.administered[i]!;
    // Barrier records are TRANSPARENT to the streak: a device failure is
    // not the learner saying "this level is not for me", so it neither
    // extends nor resets their own two-skips signal.
    if (record.accessBarrier) continue;
    if (!record.skipped) break;
    streak += 1;
  }
  return streak;
}

export interface StopDecision {
  stop: boolean;
  reason:
    | "max_items"
    | "bank_exhausted"
    | "skip_streak"
    | "se_below_threshold"
    | "placement_stable"
    | "min_items_pending"
    | "in_progress";
  se: number;
  /** Trailing run of consecutive skips behind this decision. */
  skipStreak: number;
  /**
   * True when the run ended on a "we have what we need at this level" signal
   * — the learner's own consecutive skips — rather than on a measurement
   * bound (SE / placement) or a fatigue bound (MAX_ITEMS). Hosts render a
   * DISTINCT completion state for it ("That's plenty — thank you!") so the
   * learner is thanked rather than told the warm-up "finished" as if their
   * skips had been measured. Bank exhaustion is NOT early-done: the level had
   * nothing left to ask, which is the ordinary end of the run.
   */
  earlyDone: boolean;
}

export interface StopOptions {
  /**
   * θ thresholds separating the delivery-level placement bands, sorted
   * DESCENDING (the platform policy lives in `@aivo/scoring`
   * `DELIVERY_THETA_BOUNDARIES`: [0.4, -0.3, -1.0]). When provided, the
   * assessment stops as soon as θ ± SE lands entirely inside ONE band —
   * more precision cannot change the placement, so more items are pure
   * fatigue. This is the primary early-stop: a learner who is clearly
   * three bands below pins their band long before the SE threshold.
   */
  placementBoundaries?: readonly number[];
  /**
   * When true, the early-stop rules (placement stability, SE threshold)
   * are suppressed until the core subjects reach their per-subject item
   * floor — stopping early with an unmeasured reading θ would silently
   * collapse the learner back to one blended level, defeating the whole
   * per-subject placement. The MAX_ITEMS hard cap always wins.
   * Compute with `coreSubjectsCovered(state, bank, sb)`.
   */
  holdForSubjectCoverage?: boolean;
  /**
   * The bank has no unserved item left for this learner at this level —
   * `pickNextItem` would return `null`. Nothing is left to ask, so the run
   * ends whatever the θ precision says (and *before* the MIN_ITEMS floor,
   * which otherwise reports "in progress" for a run that can never continue).
   * The host computes it; the engine stays free of bank bookkeeping here.
   */
  bankExhausted?: boolean;
  /**
   * Item floor override (default `MIN_ITEMS`). Four-area Discovery runs one
   * SHORTER run per section, so the section's own floor (`SUBJECT_THETA_MIN_ITEMS`)
   * replaces the whole-run MIN_ITEMS. Omitted ⇒ MIN_ITEMS, so every legacy
   * caller (`shouldStop(state)` / `shouldStop(state, {…without minItems})`)
   * behaves byte-identically. A non-finite / negative value is ignored.
   */
  minItems?: number;
  /**
   * Item cap override (default `MAX_ITEMS`, the fatigue bound). A section
   * caps its serving well below the whole-run MAX_ITEMS; a whole-bank run
   * whose subject floors outgrow MAX_ITEMS states a bigger budget (BX02).
   * Omitted ⇒ MAX_ITEMS, so legacy callers are unchanged. A cap above
   * `ABSOLUTE_ITEM_CAP` never widens past that bound, and a non-finite /
   * negative value is ignored.
   */
  maxItems?: number;
}

/** True once every core subject has received at least `sb.minItems` items. */
export function coreSubjectsCovered(
  state: BaselineState,
  bank: readonly BaselineItem[],
  sb: SubjectBalanceOptions,
): boolean {
  if (sb.coreSubjects.length === 0) return true;
  const counts = subjectCounts(state, bank);
  return sb.coreSubjects.every((s) => {
    if ((counts.get(s) ?? 0) >= sb.minItems) return true;
    // A core whose unserved items are exhausted can never be covered —
    // holding the stop rules for it would just burn the learner's budget.
    const seen = new Set(state.administered.map((r) => r.itemId));
    return !bank.some((it) => it.subjectId === s && !seen.has(it.id));
  });
}

/** Placement offset for a θ against descending band boundaries. */
export function placementOffset(theta: number, boundaries: readonly number[]): number {
  let offset = 0;
  for (const b of boundaries) if (theta < b) offset += 1;
  return offset;
}

/**
 * Stop when any of:
 *   - MAX_ITEMS administered (hard cap);
 *   - `SKIP_STREAK_STOP` skips IN A ROW — "we have what we need at this
 *     level". This is checked BEFORE the MIN_ITEMS floor on purpose: a
 *     learner who has just said "not sure yet" twice must not be walked
 *     through four more items to satisfy a measurement quota;
 *   - the bank at this level is exhausted (`opts.bankExhausted`) — also
 *     before MIN_ITEMS, since a run with nothing left to serve cannot go on;
 *   - ≥ MIN_ITEMS AND the θ ± SE interval sits inside one placement band
 *     (the decision is made — asking more is fatigue, not information);
 *   - ≥ MIN_ITEMS AND SE(θ) ≤ SE_STOP.
 */
export function shouldStop(state: BaselineState, opts: StopOptions = {}): StopDecision {
  // `n` counts every SERVED item including skips: the MAX_ITEMS hard cap is
  // a fatigue bound (a skip still cost the learner a serving), and a
  // skip-everything session must still end. Skips contribute no Fisher
  // information, so the SE/placement early-stops naturally cannot fire off
  // skipped items alone.
  const n = state.administered.length;
  const se = state.infoSum > 0 ? 1 / Math.sqrt(state.infoSum) : Infinity;
  const skipStreak = trailingSkipStreak(state);
  // Overrides default to the whole-run constants, so a caller that passes
  // neither (every legacy caller) is byte-identical. A section run passes its
  // own floor/cap; a whole-bank run whose subject floors outgrow MAX_ITEMS
  // states a bigger budget (BX02), clamped to the ABSOLUTE_ITEM_CAP learner-
  // time bound. A minItems is clamped to [0, effective cap] so a floor can
  // never sit above the cap. Non-finite / negative values fall back to the
  // constant.
  const cap =
    Number.isFinite(opts.maxItems) && (opts.maxItems as number) >= 0
      ? Math.min(opts.maxItems as number, ABSOLUTE_ITEM_CAP)
      : MAX_ITEMS;
  const floor =
    Number.isFinite(opts.minItems) && (opts.minItems as number) >= 0
      ? Math.min(opts.minItems as number, cap)
      : MIN_ITEMS;
  const decide = (
    stop: boolean,
    reason: StopDecision["reason"],
    earlyDone = false,
  ): StopDecision => ({ stop, reason, se, skipStreak, earlyDone });

  if (n >= cap) return decide(true, "max_items");
  // The learner's own signal wins over the item quota. A skip carries no
  // ability information, so this can never be a measurement claim — it is a
  // "that's plenty, thank you" end, and `earlyDone` marks it as one.
  if (skipStreak >= SKIP_STREAK_STOP) return decide(true, "skip_streak", true);
  if (opts.bankExhausted) return decide(true, "bank_exhausted");
  if (n < floor) return decide(false, "min_items_pending");
  if (!opts.holdForSubjectCoverage) {
    if (opts.placementBoundaries && opts.placementBoundaries.length > 0 && Number.isFinite(se)) {
      const lo = placementOffset(state.theta - se, opts.placementBoundaries);
      const hi = placementOffset(state.theta + se, opts.placementBoundaries);
      if (lo === hi) return decide(true, "placement_stable");
    }
    if (se <= SE_STOP) return decide(true, "se_below_threshold");
  }
  return decide(false, "in_progress");
}

export interface ModalityFit {
  modality: Modality;
  /** Accuracy when the learner consumed the item via this modality. */
  accuracy: number;
  /** Number of items observed for this modality (≥1 for the entry to appear). */
  n: number;
}

export interface ProcessTelemetryEnvelope {
  wallElapsedMs: number;
  foregroundExposureMs: number;
  firstMeaningfulActionMs: number | null;
  responseCommitMs: number;
  explicitPauseMs: number;
  backgroundMs: number;
  technicalWaitMs: number;
  narrationAccessMs: number;
  selectionRevisionCount: number;
  supportExposure: {
    supportType: SupportPromptType | null;
    hintOpenedCount: number;
    workedExampleOpened: boolean;
    readAloudReplayCount: number;
  };
  actualResponseMode: string;
  telemetryQuality: "complete" | "partial_pause_adjusted" | "degraded_clock" | "not_collected";
}

export interface LearningProfile {
  /**
   * Modality fit ordered best→worst by accuracy (ties broken by larger
   * n, then by canonical modality order). Empty when no `consumedModality`
   * telemetry was observed.
   */
  modalityFit: ModalityFit[];
  /**
   * Median time-to-respond on correct items with valid positive timing, ms.
   * 0 when no valid timing samples were observed (`processingSpeedStatus === "not_observed"`).
   */
  processingSpeedMs: number;
  /** Number of valid positive timing samples included in `processingSpeedMs`. */
  processingSpeedSampleCount?: number;
  /** Whether `processingSpeedMs` reflects observed valid timing or missingness. */
  processingSpeedStatus?: "measured" | "not_observed";
  /**
   * 0…1 fraction of items where any frustration / disengagement signal
   * fired. Lower is better. Useful threshold for "needs break".
   */
  frustrationRate: number;
  /**
   * Streak length before the first frustration / disengagement signal
   * appeared when affect was observed; 0 when affect was never assessed.
   */
  attentionRunLength: number;
  /**
   * Final θ → grade-level placement (rough — host can override). Rounded
   * to 1 decimal so downstream UI is stable across small score jitters.
   */
  thetaPlacement: number;
  /**
   * One of "low" / "moderate" / "high" when affect signals were observed,
   * or "not_assessed" when no affect telemetry was captured (T02).
   */
  frustrationTolerance: "low" | "moderate" | "high" | "not_assessed";
  /** Whether affect / frustration was actually observed during the run. */
  affectStatus?: "measured" | "not_observed";
  /** Whether consumed modality was actually observed during the run. */
  modalityFitStatus?: "measured" | "not_observed";
}

/** Canonical modality order for stable tie-breaking. */
const MODALITY_ORDER: Modality[] = ["visual", "auditory", "kinesthetic", "reading"];

/** Build the learning profile from the administered responses. */
export function buildLearningProfile(
  state: BaselineState,
  bank: readonly BaselineItem[],
): LearningProfile {
  const itemById = new Map(bank.map((it) => [it.id, it]));
  // Skips carry no measurement — every profile statistic reads scored
  // responses only (ADR 0009 §4: a skip is never a negative signal).
  const scored = state.administered.filter((r) => !r.skipped);

  // ---- modality fit (T01/T02: never fan out unconsumed multi-modal/audio/kinesthetic items)
  const buckets = new Map<Modality, { correct: number; n: number }>();
  for (const r of scored) {
    const it = itemById.get(r.itemId);
    if (!it) continue;
    const singleScreenModality =
      it.modalities.length === 1 && (it.modalities[0] === "visual" || it.modalities[0] === "reading")
        ? it.modalities[0]
        : undefined;
    const effectiveModality = r.consumedModality ?? singleScreenModality;
    if (!effectiveModality) continue;
    const cur = buckets.get(effectiveModality) ?? { correct: 0, n: 0 };
    cur.n += 1;
    if (r.correct) cur.correct += 1;
    buckets.set(effectiveModality, cur);
  }
  const modalityFit: ModalityFit[] = [...buckets.entries()].map(([modality, b]) => ({
    modality,
    accuracy: b.n === 0 ? 0 : b.correct / b.n,
    n: b.n,
  }));
  modalityFit.sort((a, b) => {
    if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
    if (b.n !== a.n) return b.n - a.n;
    return MODALITY_ORDER.indexOf(a.modality) - MODALITY_ORDER.indexOf(b.modality);
  });

  // ---- processing speed (median over correct items with valid >0 timing) --
  // Each stored time goes through the same rule an incoming answer does. A
  // run answered before that rule existed can hold a fractional time or one
  // far beyond a 32-bit integer; taken as is, the median reached an integer
  // column unchanged and that run's finalize failed on every attempt.
  const correctTimes = scored
    .filter((r) => r.correct)
    .map((r) => normalizeResponseTimeMs(r.responseTimeMs))
    .filter((ms): ms is number => ms !== null && ms > 0)
    .sort((a, b) => a - b);
  const processingSpeedMs =
    correctTimes.length === 0
      ? 0
      : correctTimes.length % 2 === 1
        ? correctTimes[(correctTimes.length - 1) / 2]
        : Math.round(
            (correctTimes[correctTimes.length / 2 - 1] + correctTimes[correctTimes.length / 2]) / 2,
          );

  // ---- frustration rate + run-length (T02: never fabricate when absent) ---
  const hasObservedAffect = scored.some((r) => Array.isArray(r.affect));
  let frustrationCount = 0;
  let attentionRunLength = hasObservedAffect ? scored.length : 0;
  if (hasObservedAffect) {
    for (let i = 0; i < scored.length; i++) {
      const r = scored[i];
      const fired = r.affect?.some((a) => a === "frustration" || a === "disengagement");
      if (fired) {
        frustrationCount += 1;
        if (attentionRunLength === scored.length) {
          attentionRunLength = i;
        }
      }
    }
  }
  const frustrationRate =
    !hasObservedAffect || scored.length === 0 ? 0 : frustrationCount / scored.length;

  const frustrationTolerance: LearningProfile["frustrationTolerance"] = !hasObservedAffect
    ? "not_assessed"
    : frustrationRate >= 0.4
      ? "low"
      : frustrationRate >= 0.15
        ? "moderate"
        : "high";

  return {
    modalityFit,
    processingSpeedMs,
    processingSpeedSampleCount: correctTimes.length,
    processingSpeedStatus: correctTimes.length > 0 ? "measured" : "not_observed",
    frustrationRate,
    attentionRunLength,
    thetaPlacement: Math.round(state.theta * 10) / 10,
    frustrationTolerance,
    affectStatus: hasObservedAffect ? "measured" : "not_observed",
    modalityFitStatus: modalityFit.length > 0 ? "measured" : "not_observed",
  };
}

/** Final result returned to the host — placement + profile. */
export interface BaselineResult {
  finalTheta: number;
  /** SCORED responses only — the actual measurement volume behind θ. */
  itemsAdministered: number;
  /** Items the learner explicitly skipped (served, never scored). */
  itemsSkipped: number;
  /** Servings confounded by an access barrier (excluded from everything;
   *  distinct from the learner's own skips). */
  itemsBarrier: number;
  profile: LearningProfile;
}

/** Convenience: end the assessment and produce the final result. */
export function finalize(state: BaselineState, bank: readonly BaselineItem[]): BaselineResult {
  const barrier = state.administered.filter((r) => r.accessBarrier).length;
  const skipped = state.administered.filter((r) => r.skipped && !r.accessBarrier).length;
  return {
    finalTheta: state.theta,
    itemsAdministered: state.administered.length - skipped - barrier,
    itemsSkipped: skipped,
    itemsBarrier: barrier,
    profile: buildLearningProfile(state, bank),
  };
}

// ---------------------------------------------------------------------------
// Dynamic assessment — supported retest pass (teach-prompt-retest)
// ---------------------------------------------------------------------------
//
// A static baseline only measures what a learner does ALONE. Dynamic
// assessment adds a second signal: after the independent run stops, a small
// set of items the learner MISSED is re-served with a support prompt (a
// hint, a visual model, or a worked example). If the learner now succeeds,
// the skill is not absent — it is within reach WITH support (Vygotsky's
// zone of proximal development). That distinction is what separates
// `currentIndependentLevel` from `currentSupportedLevel` downstream.
//
// Purity contract: nothing in this section ever touches θ. The independent
// ability estimate stays uncontaminated by supported answers — the retest
// responses are recorded in a SEPARATE ledger by the host.

/** How the support was delivered on a retested item. */
export type SupportPromptType = "hint" | "visual_model" | "worked_example";

/** One supported-retest answer. Never fed into `recordResponse`. */
export interface SupportedRetestRecord {
  itemId: string;
  /** Whether the learner answered correctly once support was given. */
  correctWithSupport: boolean;
  promptType: SupportPromptType;
  /** Time spent on the supported attempt, ms (T03). */
  responseTimeMs?: number;
  /** Whether the client confirmed the support scaffold was actually rendered (T03). */
  supportRendered?: boolean;
  /** Whether the learner interacted with / opened the support scaffold (T03). */
  supportUsed?: boolean;
  /** Actual response mode used on the attempt (T04). */
  actualResponseMode?: string;
  /** Optional bounded process telemetry envelope (T05). */
  telemetry?: ProcessTelemetryEnvelope;
}

/** Default cap on how many missed items are re-served with support. */
export const SUPPORTED_RETEST_MAX = 4;

/**
 * Fraction of retested items that must succeed WITH support for the pass to
 * count as a positive dynamic-assessment signal ("the prompt helped").
 */
export const SUPPORT_BOOST_THRESHOLD = 0.6;

/**
 * Pick up to `max` (default 4) teach-prompt-retest candidates: items the
 * learner answered INCORRECTLY during the independent run, ordered nearest
 * to the final θ first. Items near θ are the ZPD frontier — a miss two
 * logits above θ is expected and uninformative, a miss AT θ is exactly the
 * skill a support prompt might unlock. Ties break on bank order (stable /
 * deterministic). Pure: does not mutate state.
 */
export function pickRetestItems(
  state: BaselineState,
  bank: readonly BaselineItem[],
  max: number = SUPPORTED_RETEST_MAX,
): BaselineItem[] {
  if (max <= 0) return [];
  const itemById = new Map(bank.map((it) => [it.id, it]));
  const missed: BaselineItem[] = [];
  const seen = new Set<string>();
  for (const r of state.administered) {
    // Skipped ≠ missed: the learner never attempted it, so there is no
    // "can't yet" signal to retest with support.
    if (r.correct || r.skipped || seen.has(r.itemId)) continue;
    seen.add(r.itemId);
    const item = itemById.get(r.itemId);
    if (item) missed.push(item); // bank drifted → skip, never guess
  }
  const gap = (it: BaselineItem) => Math.abs(it.difficulty - state.theta);
  const bankOrder = new Map(bank.map((it, i) => [it.id, i]));
  missed.sort((a, b) => {
    const d = gap(a) - gap(b);
    if (d !== 0) return d;
    return (bankOrder.get(a.id) ?? 0) - (bankOrder.get(b.id) ?? 0);
  });
  return missed.slice(0, max);
}

export interface SupportedRetestSummary {
  /** Items re-served with support. */
  attempted: number;
  /** Items answered correctly WITH support. */
  helped: number;
  /**
   * True when ≥ `SUPPORT_BOOST_THRESHOLD` (60%) of the retested items were
   * answered correctly with support — the dynamic-assessment signal that
   * the skill band is within reach when scaffolded.
   */
  supportBoost: boolean;
}

/** Summarize a supported-retest pass. Empty input ⇒ no boost. */
export function summarizeSupportedRetest(
  retests: readonly SupportedRetestRecord[],
): SupportedRetestSummary {
  const attempted = retests.length;
  const helped = retests.reduce((n, r) => n + (r.correctWithSupport ? 1 : 0), 0);
  return {
    attempted,
    helped,
    supportBoost: attempted > 0 && helped / attempted >= SUPPORT_BOOST_THRESHOLD,
  };
}

/**
 * Minimum responses a subject needs before its own θ is trustworthy. Below
 * it the kernel (`estimateSubjects`) reports the subject as
 * `basis: "insufficient"` with no θ; @aivo/scoring's evidence-sufficiency
 * floor mirrors it (twin-tested).
 */
export const SUBJECT_THETA_MIN_ITEMS = 4;

// Differential Item Functioning + field-test promotion (GL-A5-6).
export * from "./dif.js";

// Posterior ability estimation — EAP/MAP/bounded-ML with shadow comparison
// against the live SGD θ (GL-A5-3 remainder). Serving cutover is a host-side
// decision; nothing here changes the live engine's behavior.
export * from "./estimation.js";

// The one versioned estimation kernel: the SGD step every path shares,
// per-subject estimation (SGD or posterior), the legacy subject-θ compat
// shape and the calibration replay (implementation contract §5.1).
export * from "./kernel.js";
