import type {
  InterestReasonCode,
  InterestSlug,
  InterestTheme,
  LearnerInterestProfile,
  LearnerInterestSignal,
} from "./types.js";
import { SEED_THEMES } from "./seeds/themes.js";

export type {
  InterestReasonCode,
  InterestSlug,
  InterestTheme,
  LearnerInterestProfile,
  LearnerInterestSignal,
} from "./types.js";
export { SEED_THEMES } from "./seeds/themes.js";

/** Source-of-evidence weight applied when scoring an interest. Caregiver
 * intake is the most authoritative; passive engagement signal is weakest. */
const SOURCE_WEIGHT: Record<LearnerInterestSignal["source"], number> = {
  caregiver_intake: 1.0,
  iep_signal: 0.9,
  self_report: 0.8,
  engagement: 0.5,
  system: 0.3,
};

/**
 * Half-life for an interest signal in days. Older signals decay so the
 * engine prefers recently-confirmed interests. Set to 180d so a one-year-
 * old caregiver intake is worth ~25% of a fresh one.
 */
const HALFLIFE_DAYS = 180;

const MS_PER_DAY = 86_400_000;

/** Reason code named by each signal source. Closed mapping, no defaults. */
const REASON_CODE_BY_SOURCE: Record<LearnerInterestSignal["source"], InterestReasonCode> = {
  caregiver_intake: "caregiver_pick",
  self_report: "self_pick",
  iep_signal: "iep_signal",
  engagement: "engagement",
  system: "system_default",
};

/** Window, in days, over which repeated use of a theme counts as fatigue. */
export const DEFAULT_FATIGUE_WINDOW_DAYS = 7;

/** Uses inside the fatigue window that make a theme feel worn out. */
export const DEFAULT_MAX_REPEATS_IN_WINDOW = 3;

export interface ScoredInterest {
  slug: InterestSlug;
  /** 0 to 1 composite score after weighting and decay. */
  score: number;
  /** True if any signal had polarity = -1 (avoid). */
  blocked: boolean;
  signalCount: number;
  /**
   * Honest attribution: which signal source contributed most to this
   * interest. Derived, never invented. Blocked interests still carry the
   * code of their dominant source so a caller can say who recorded it.
   */
  reasonCode: InterestReasonCode;
}

/**
 * Decay multiplier for one signal. Kept as a helper so scoring and reason
 * code derivation weigh the same signal identically.
 */
function decayFactor(observedAt: string, now: Date): number {
  const ageDays = Math.max(0, (now.getTime() - new Date(observedAt).getTime()) / MS_PER_DAY);
  return Math.pow(0.5, ageDays / HALFLIFE_DAYS);
}

/**
 * Pick the reason code of the highest-weighted contributing signal for one
 * slug. Contribution magnitude ignores polarity direction so an avoid
 * signal can be attributed too. Signals that contribute nothing (neutral
 * polarity, zero confidence) fall back to a fraction of their source
 * weight, so they only win when nothing real contributed. Ties keep the
 * first signal in input order, which keeps the function deterministic.
 */
function dominantReasonCode(
  signals: readonly LearnerInterestSignal[],
  now: Date,
): InterestReasonCode {
  let dominant: LearnerInterestSignal | null = null;
  let dominantWeight = -1;
  for (const s of signals) {
    const sourceWeight = SOURCE_WEIGHT[s.source] ?? 0.5;
    const decay = decayFactor(s.observedAt, now);
    const magnitude = Math.abs(s.polarity) * s.confidence * sourceWeight * decay;
    const weight = Number.isFinite(magnitude) && magnitude > 0 ? magnitude : sourceWeight * 1e-6;
    if (weight > dominantWeight) {
      dominant = s;
      dominantWeight = weight;
    }
  }
  return dominant ? (REASON_CODE_BY_SOURCE[dominant.source] ?? "system_default") : "system_default";
}

/**
 * Score every interest the learner has any signal for. Blocked interests
 * are returned with `blocked: true` and a score of 0; the runtime should
 * never theme content with a blocked interest even if score > 0.
 */
export function scoreInterests(
  profile: LearnerInterestProfile,
  now: Date = new Date(),
): ScoredInterest[] {
  const bySlug = new Map<InterestSlug, LearnerInterestSignal[]>();
  for (const sig of profile.signals) {
    if (!bySlug.has(sig.slug)) bySlug.set(sig.slug, []);
    bySlug.get(sig.slug)!.push(sig);
  }

  const out: ScoredInterest[] = [];
  for (const [slug, signals] of bySlug) {
    const reasonCode = dominantReasonCode(signals, now);
    const blocked = signals.some((s) => s.polarity === -1);
    if (blocked) {
      out.push({ slug, score: 0, blocked: true, signalCount: signals.length, reasonCode });
      continue;
    }
    let score = 0;
    for (const s of signals) {
      const decay = decayFactor(s.observedAt, now);
      score += s.polarity * s.confidence * (SOURCE_WEIGHT[s.source] ?? 0.5) * decay;
    }
    // Normalize: a learner with two strong (polarity=1, confidence=1, source=intake)
    // signals scores ~2.0 before clamp, which clamps to 1.0.
    score = Math.max(0, Math.min(1, score));
    out.push({ slug, score, blocked: false, signalCount: signals.length, reasonCode });
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

/** One recorded use of a theme. Callers own the storage; the engine reads. */
export interface RecentThemeUse {
  slug: InterestSlug;
  /** ISO-8601 timestamp of the use. */
  usedAt: string;
}

export interface PickThemeOptions {
  /** Limit themes to those appropriate for this age band. */
  ageBand?: InterestTheme["ageBands"][number];
  /** Pool of themes to consider. Defaults to `SEED_THEMES`. */
  themes?: readonly InterestTheme[];
  /** Drop themes that carry these sensory cautions. */
  excludeCautions?: readonly NonNullable<InterestTheme["sensoryCautions"]>[number][];
  /** Minimum score to consider a theme; below this, return null. */
  minScore?: number;
  /**
   * Hard exclusion. Slugs the learner stopped or paused are never picked,
   * whatever they score and however thin the candidate list gets. There is
   * no escape hatch out of this list.
   */
  excludeSlugs?: readonly string[];
  /**
   * Recent uses of each theme, newest or oldest order does not matter.
   * Callers persist this; the engine stays pure.
   */
  recentlyUsed?: readonly RecentThemeUse[];
  /** Days a use stays inside the fatigue window. Defaults to 7. */
  fatigueWindowDays?: number;
  /** Uses inside the window that make a theme feel worn out. Defaults to 3. */
  maxRepeatsInWindow?: number;
}

/**
 * Why a theme was or was not chosen, so a surface can show an honest
 * reason without re-deriving anything the engine already knows.
 */
export interface ThemeChoiceExplanation {
  /** The chosen theme, or null when nothing qualified. */
  theme: InterestTheme | null;
  /** Reason code of the chosen theme, null when nothing was chosen. */
  reasonCode: InterestReasonCode | null;
  /**
   * Slugs passed over on the way to the pick because they hit the
   * repetition limit inside the fatigue window. A theme ranked below the
   * pick is not listed (it lost on rank, not on fatigue), and a theme
   * picked through the last-candidate escape hatch is not listed either,
   * because it was not actually skipped.
   */
  fatigueSkipped: readonly string[];
  /**
   * Every slug rejected for safety or on learner request, wherever it
   * ranked: an avoid signal (polarity -1), membership in `excludeSlugs`,
   * or a sensory caution the caller excluded.
   */
  blockedSkipped: readonly string[];
}

/** Positive numeric option, or the given default when absent or unusable. */
function numericOption(value: number | undefined, fallback: number, min: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= min ? value : fallback;
}

/** Count uses of each slug that land inside the fatigue window. */
function countUsesInWindow(
  recentlyUsed: readonly RecentThemeUse[] | undefined,
  windowMs: number,
  now: Date,
): Map<InterestSlug, number> {
  const counts = new Map<InterestSlug, number>();
  if (!recentlyUsed) return counts;
  for (const use of recentlyUsed) {
    const usedAt = new Date(use.usedAt).getTime();
    if (!Number.isFinite(usedAt)) continue;
    if (now.getTime() - usedAt > windowMs) continue;
    counts.set(use.slug, (counts.get(use.slug) ?? 0) + 1);
  }
  return counts;
}

/**
 * Explain the theme choice: the walk `pickTheme` does, with the skipped
 * slugs and the reason code kept, so a surface can show an honest reason
 * without re-deriving it. Pure and deterministic; the candidate order is
 * the score order from `scoreInterests`.
 *
 * Filter order per candidate: avoid signal or `excludeSlugs` (reported as
 * blocked), then `minScore`, then a registered theme entry, then age band,
 * then sensory caution (reported as blocked), then repetition fatigue.
 * Fatigue is the only soft filter: if every remaining candidate is
 * fatigued, the best of them is picked anyway, because leaving the learner
 * with nothing is worse than a repeated theme.
 */
export function explainThemeChoice(
  profile: LearnerInterestProfile,
  opts: PickThemeOptions = {},
  now: Date = new Date(),
): ThemeChoiceExplanation {
  const themes = opts.themes ?? SEED_THEMES;
  const minScore = opts.minScore ?? 0.1;
  const excludeCautions = new Set(opts.excludeCautions ?? []);
  const excludedSlugs = new Set<InterestSlug>(opts.excludeSlugs ?? []);
  const blocked = new Set<InterestSlug>();
  for (const s of profile.signals) {
    if (s.polarity === -1) blocked.add(s.slug);
  }

  const windowDays = numericOption(opts.fatigueWindowDays, DEFAULT_FATIGUE_WINDOW_DAYS, 0);
  const windowMs = windowDays * MS_PER_DAY;
  const maxRepeats = Math.floor(
    numericOption(opts.maxRepeatsInWindow, DEFAULT_MAX_REPEATS_IN_WINDOW, 1),
  );
  const uses = countUsesInWindow(opts.recentlyUsed, windowMs, now);

  const fatigueSkipped: InterestSlug[] = [];
  const blockedSkipped: InterestSlug[] = [];
  let picked: { theme: InterestTheme; reasonCode: InterestReasonCode } | null = null;
  let lastResort: { theme: InterestTheme; reasonCode: InterestReasonCode } | null = null;

  // Full walk, not an early return: a slug the learner stopped is worth
  // reporting wherever it ranks, so a surface can say why it is missing.
  for (const sc of scoreInterests(profile, now)) {
    if (sc.blocked || blocked.has(sc.slug) || excludedSlugs.has(sc.slug)) {
      blockedSkipped.push(sc.slug);
      continue;
    }
    if (sc.score < minScore) continue;
    const theme = themes.find((t) => t.slug === sc.slug);
    if (!theme) continue;
    if (opts.ageBand && !theme.ageBands.includes(opts.ageBand)) continue;
    if (theme.sensoryCautions?.some((c) => excludeCautions.has(c))) {
      blockedSkipped.push(sc.slug);
      continue;
    }
    // Once something is picked, a lower-ranked theme loses on rank, not on
    // fatigue, so it is not reported as fatigue-skipped.
    if (picked) continue;
    if ((uses.get(sc.slug) ?? 0) >= maxRepeats) {
      fatigueSkipped.push(sc.slug);
      if (!lastResort) lastResort = { theme, reasonCode: sc.reasonCode };
      continue;
    }
    picked = { theme, reasonCode: sc.reasonCode };
  }

  const chosen = picked ?? lastResort;
  if (!chosen) return { theme: null, reasonCode: null, fatigueSkipped, blockedSkipped };
  return {
    theme: chosen.theme,
    reasonCode: chosen.reasonCode,
    // A theme picked through the escape hatch was not actually skipped.
    fatigueSkipped: fatigueSkipped.filter((slug) => slug !== chosen.theme.slug),
    blockedSkipped,
  };
}

/**
 * Pick the highest-scoring theme that is (a) safe (not blocked, not
 * excluded, no disallowed sensory caution), (b) age-appropriate, (c)
 * actually has a registered theme entry, and (d) is not worn out by
 * repetition. Returns `null` when nothing qualifies, and the runtime
 * should fall back to neutral content.
 */
export function pickTheme(
  profile: LearnerInterestProfile,
  opts: PickThemeOptions = {},
  now: Date = new Date(),
): InterestTheme | null {
  return explainThemeChoice(profile, opts, now).theme;
}

/**
 * Apply a theme to a prompt template. The template uses `{{noun}}` and
 * `{{verb}}` placeholders. With multiple `{{noun}}` placeholders the
 * engine fills each with a *different* noun (sampled deterministically by
 * the supplied `rng` so tests are reproducible).
 */
export function applyTheme(
  template: string,
  theme: InterestTheme,
  rng: () => number = Math.random,
): string {
  if (!theme.nouns.length) return template;
  const usedNouns = new Set<string>();
  let result = template;

  result = result.replace(/\{\{noun\}\}/g, () => {
    const candidates = theme.nouns.filter((n) => !usedNouns.has(n));
    const pool = candidates.length > 0 ? candidates : theme.nouns;
    const pick = pool[Math.floor(rng() * pool.length)];
    usedNouns.add(pick);
    return pick;
  });
  result = result.replace(/\{\{verb\}\}/g, () => {
    if (!theme.verbs.length) return "";
    return theme.verbs[Math.floor(rng() * theme.verbs.length)];
  });
  return result;
}

/**
 * Resolve a generic asset role (e.g. `"character-1"`) into a themed asset
 * id (e.g. `"dinos/character-1"`). The caller resolves the returned id
 * against the content pack's `assets[]`.
 */
export function resolveThemedAssetId(role: string, theme: InterestTheme): string | null {
  if (theme.assetNamespaces.length === 0) return null;
  return `${theme.assetNamespaces[0]}/${role}`;
}
