/**
 * Server-side interest loading for the lesson-context path (design handoff
 * D3, requirement 5).
 *
 * Until now `interestProfile` reached the planner only when a caller pushed
 * it in the request body, and nothing ever did, so every bit of interest
 * theming was dormant. This loader is the missing half: given a db handle and
 * a learner, it reads the learner's own interest state and hands the planner
 * everything the interest engine needs to pick a theme the learner still
 * wants.
 *
 * Three reads, one answer:
 *   1. `learner_interest_signals`: who observed which interest, how strongly.
 *      Scored by `@aivo/special-interest-engine`; an avoid signal (polarity
 *      -1) blocks a slug outright.
 *   2. `learner_interest_controls`: what the LEARNER asked us to do about it.
 *      Stopped and still-paused slugs become hard exclusions.
 *   3. `sensory_profiles`: the learner's per-channel sensitivities, mapped
 *      conservatively onto the theme cautions the engine understands.
 *
 * Interests are a nice-to-have. Every failure path here returns `null`, which
 * the routes read as "no theming this session": a lesson must never fail to
 * start because we could not read what a learner likes.
 */
import { and, desc, eq, gte } from "drizzle-orm";
import {
  learnerInterestControls,
  learnerInterestSignals,
  learnerThemeUses,
  sensoryProfiles,
} from "@aivo/db";
import { scoreInterests } from "@aivo/special-interest-engine";
import type {
  InterestTheme,
  LearnerInterestProfile,
  LearnerInterestSignal,
  PickThemeOptions,
  RecentThemeUse,
} from "@aivo/special-interest-engine";

/** The caution vocabulary the interest engine filters themes by. */
export type SensoryCaution = NonNullable<InterestTheme["sensoryCautions"]>[number];

/** Everything the planner needs to theme a session honestly. */
export interface LearnerInterestLoad {
  /** Scored inputs for the engine. May carry zero signals. */
  profile: LearnerInterestProfile;
  /**
   * Slugs the learner stopped, or paused and the pause has not lifted. A hard
   * exclusion in the engine: never picked, however it scores and however thin
   * the candidate list is.
   */
  excludeSlugs: string[];
  /** Theme cautions this learner's sensory profile rules out. */
  excludeCautions: SensoryCaution[];
}

/** Newest-first cap, mirroring assessment-svc's baseline interest read. */
const MAX_SIGNAL_ROWS = 200;

/** Signal sources the engine weights. Anything else is treated as `system`. */
const KNOWN_SOURCES: readonly LearnerInterestSignal["source"][] = [
  "caregiver_intake",
  "iep_signal",
  "self_report",
  "engagement",
  "system",
];

/**
 * Sensory channel -> theme cautions to exclude. Deliberately conservative and
 * deliberately short:
 *
 *   auditory hyper-reactive -> "loud_audio"
 *   visual   hyper-reactive -> "flashing", "fast_motion"
 *
 * A hyper-reactive channel means ordinary input already registers as too
 * much, so a theme that advertises the matching caution is not offered. Only
 * "hyper" maps to anything: "hypo" (seeks more input) and "typical" are not
 * evidence that anything should be withheld, and inventing an exclusion for
 * them would quietly shrink a learner's world. The tactile, vestibular and
 * proprioceptive channels have no counterpart in the engine's three-value
 * caution vocabulary, so they map to nothing rather than to a guess.
 *
 * Visual hyper-reactivity covers BOTH visual cautions: flashing and fast
 * motion are the two ways a theme declares it is visually loud, and a learner
 * who is over-responsive to visual input should not have to opt out of the
 * second one separately.
 */
const CAUTIONS_BY_HYPER_CHANNEL: Readonly<Record<"auditory" | "visual", readonly SensoryCaution[]>> =
  {
    auditory: ["loud_audio"],
    visual: ["flashing", "fast_motion"],
  };

/** Row shape read from `learner_interest_controls`. */
interface ControlRow {
  slug: string;
  state: string;
  pausedUntil: Date | string | null;
}

/**
 * A pause whose `paused_until` has passed is over, and a paused row with no
 * usable timestamp is treated the same way. This mirrors `effectiveState` in
 * family-svc's learner-interests route on purpose: the learner-facing list
 * and the theming path must agree on what "paused" means, or the surface
 * would show an interest as available while the planner refused to use it.
 */
function isExcluded(row: ControlRow, now: Date): boolean {
  if (row.state === "stopped") return true;
  if (row.state !== "paused") return false;
  const until = row.pausedUntil instanceof Date ? row.pausedUntil : new Date(String(row.pausedUntil ?? ""));
  return Number.isFinite(until.getTime()) && until.getTime() > now.getTime();
}

function toIso(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
  }
  return null;
}

/**
 * Normalize one stored signal row into the engine's shape.
 *
 * Storage is looser than the engine's types (varchar source, integer
 * polarity, real confidence), so each field is narrowed here rather than cast
 * through. An unrecognized source becomes `system`, the weakest weight, so a
 * row we do not fully understand can still block a slug when it carries an
 * avoid polarity but can never dominate a pick. A row with no usable
 * timestamp is dropped: the engine's decay is time-based and a made-up
 * `observedAt` would be a made-up score.
 */
function toSignal(row: Record<string, unknown>): LearnerInterestSignal | null {
  const slug = typeof row.slug === "string" ? row.slug : null;
  const observedAt = toIso(row.observedAt);
  if (!slug || !observedAt) return null;

  const rawSource = typeof row.source === "string" ? row.source : "";
  const source = (KNOWN_SOURCES as readonly string[]).includes(rawSource)
    ? (rawSource as LearnerInterestSignal["source"])
    : "system";

  const rawPolarity = typeof row.polarity === "number" ? row.polarity : 0;
  const polarity: 1 | 0 | -1 = rawPolarity > 0 ? 1 : rawPolarity < 0 ? -1 : 0;

  const rawConfidence = typeof row.confidence === "number" ? row.confidence : 1;
  const confidence = Number.isFinite(rawConfidence) ? Math.max(0, Math.min(1, rawConfidence)) : 1;

  return { slug, source, polarity, confidence, observedAt };
}

/**
 * Derive the theme cautions to exclude from the learner's stored sensory
 * profile. Absent profile -> no exclusions, because absence of a recorded
 * sensitivity is not evidence of one either way.
 */
export function excludeCautionsFromSensoryProfile(
  profile: { visual?: string | null; auditory?: string | null } | null | undefined,
): SensoryCaution[] {
  if (!profile) return [];
  const out = new Set<SensoryCaution>();
  for (const channel of ["auditory", "visual"] as const) {
    if (profile[channel] !== "hyper") continue;
    for (const caution of CAUTIONS_BY_HYPER_CHANNEL[channel]) out.add(caution);
  }
  return [...out];
}

/**
 * Load the learner's interest state for a planning call.
 *
 * Returns `null` when anything at all goes wrong, including a db handle that
 * cannot serve these tables. Callers treat `null` as "plan without a theme":
 * the lesson is the point, the theming is not.
 */
export async function loadLearnerInterests(
  db: any,
  learnerId: string,
  now: Date = new Date(),
): Promise<LearnerInterestLoad | null> {
  try {
    const signalRows = await db
      .select({
        slug: learnerInterestSignals.slug,
        source: learnerInterestSignals.source,
        polarity: learnerInterestSignals.polarity,
        confidence: learnerInterestSignals.confidence,
        observedAt: learnerInterestSignals.observedAt,
      })
      .from(learnerInterestSignals)
      .where(eq(learnerInterestSignals.learnerId, learnerId))
      .orderBy(desc(learnerInterestSignals.observedAt))
      .limit(MAX_SIGNAL_ROWS);

    const controlRows = await db
      .select({
        slug: learnerInterestControls.slug,
        state: learnerInterestControls.state,
        pausedUntil: learnerInterestControls.pausedUntil,
      })
      .from(learnerInterestControls)
      .where(eq(learnerInterestControls.learnerId, learnerId));

    // The sensory read is part of the same all-or-nothing block on purpose: a
    // caution we failed to read is a caution we cannot honor, and theming
    // around a learner's sensitivities using a profile we could not load is
    // worse than not theming at all.
    const sensoryRows = await db
      .select({ visual: sensoryProfiles.visual, auditory: sensoryProfiles.auditory })
      .from(sensoryProfiles)
      .where(eq(sensoryProfiles.learnerId, learnerId))
      .limit(1);

    const signals: LearnerInterestSignal[] = [];
    for (const row of (signalRows ?? []) as Record<string, unknown>[]) {
      const signal = toSignal(row);
      if (signal) signals.push(signal);
    }

    const excludeSlugs: string[] = [];
    for (const row of (controlRows ?? []) as ControlRow[]) {
      if (typeof row?.slug !== "string") continue;
      if (isExcluded(row, now) && !excludeSlugs.includes(row.slug)) excludeSlugs.push(row.slug);
    }

    return {
      profile: { learnerId, signals },
      excludeSlugs,
      excludeCautions: excludeCautionsFromSensoryProfile(
        ((sensoryRows ?? [])[0] ?? null) as { visual?: string | null; auditory?: string | null } | null,
      ),
    };
  } catch {
    return null;
  }
}

/**
 * BX07: the serialized interest profile the ai-svc tutor and homework chat
 * prompts read from `brain_context.interest_profile` — the SAME wire shape
 * baseline generation consumes (`{topInterests: [{slug, score, blocked}]}`).
 */
export interface InterestProfileWire {
  topInterests: Array<{ slug: string; score: number; blocked: boolean }>;
}

/** Non-blocked interests sent (ai-svc renders at most 3). */
const MAX_WIRE_INTERESTS = 5;
/** Blocked slugs sent alongside so ai-svc can honor them too. */
const MAX_WIRE_BLOCKED = 5;

/**
 * Score the learner's stored interest signals with the special-interest
 * engine and serialize the top of the list. A slug the learner stopped or
 * paused (learner_interest_controls) and a slug with an avoid signal both
 * ride as `blocked: true` — ai-svc never themes with a blocked slug.
 * Returns null when nothing could be read or there is nothing to send.
 */
export async function loadInterestProfileWire(
  db: any,
  learnerId: string,
  now: Date = new Date(),
): Promise<InterestProfileWire | null> {
  const loaded = await loadLearnerInterests(db, learnerId, now);
  if (!loaded || loaded.profile.signals.length === 0) return null;
  let scored: ReturnType<typeof scoreInterests>;
  try {
    scored = scoreInterests(loaded.profile, now);
  } catch {
    return null;
  }
  const excluded = new Set(loaded.excludeSlugs);
  const open: InterestProfileWire["topInterests"] = [];
  const blocked: InterestProfileWire["topInterests"] = [];
  for (const s of scored) {
    const isBlocked = s.blocked || excluded.has(s.slug);
    const entry = { slug: s.slug, score: Math.round(s.score * 1000) / 1000, blocked: isBlocked };
    if (isBlocked) {
      if (blocked.length < MAX_WIRE_BLOCKED) blocked.push({ ...entry, score: 0 });
    } else if (open.length < MAX_WIRE_INTERESTS && s.score > 0) {
      open.push(entry);
    }
  }
  const topInterests = [...open, ...blocked];
  return topInterests.length > 0 ? { topInterests } : null;
}

/** What a planning route needs to hand `planSession`. */
export interface ResolvedInterestContext {
  /** Profile for the planner, absent when there is nothing to theme with. */
  interestProfile?: LearnerInterestProfile;
  /** Engine options for the theme pick, absent when nothing was loaded. */
  themeOptions?: PickThemeOptions;
}

/** Engine age band for a platform grade band (enrolled grade is the
 *  platform's age-respect signal — B01). Unknown input maps to nothing:
 *  the engine then applies no age filter rather than a guessed one. */
export function engineAgeBandFromGrade(
  gradeBand: string | null | undefined,
): InterestTheme["ageBands"][number] | undefined {
  if (!gradeBand) return undefined;
  const g = gradeBand.trim().toUpperCase();
  if (g === "PRE_K" || g === "PK") return "PK";
  if (g === "K" || g === "1" || g === "2") return "K-2";
  if (g === "3" || g === "4" || g === "5") return "3-5";
  if (g === "6" || g === "7" || g === "8") return "6-8";
  if (g === "9" || g === "10" || g === "11" || g === "12") return "9-12";
  return undefined;
}

/** Fatigue-window days loaded back into the picker (engine default is 7;
 *  a wider read costs nothing and survives a tuned window). */
const THEME_USE_LOOKBACK_DAYS = 14;
const MAX_THEME_USE_ROWS = 100;

/** Recent theme DELIVERIES (learner_theme_uses) for the fatigue window.
 *  Fatigue is repetition relief, not safety: a failed read degrades to an
 *  empty window, never blocks the lesson. */
export async function loadRecentThemeUses(
  db: any,
  learnerId: string,
  now: Date = new Date(),
): Promise<RecentThemeUse[]> {
  try {
    const since = new Date(now.getTime() - THEME_USE_LOOKBACK_DAYS * 86_400_000);
    const rows = await db
      .select({ slug: learnerThemeUses.slug, usedAt: learnerThemeUses.usedAt })
      .from(learnerThemeUses)
      .where(and(eq(learnerThemeUses.learnerId, learnerId), gte(learnerThemeUses.usedAt, since)))
      .orderBy(desc(learnerThemeUses.usedAt))
      .limit(MAX_THEME_USE_ROWS);
    const out: RecentThemeUse[] = [];
    for (const row of (rows ?? []) as Array<{ slug?: unknown; usedAt?: unknown }>) {
      const usedAt = toIso(row.usedAt);
      if (typeof row.slug === "string" && usedAt) out.push({ slug: row.slug, usedAt });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Record the themes a served plan/surface actually DELIVERED (never a mere
 * selection). Best-effort: recording must never break the lesson, but a
 * skipped record means the fatigue window under-counts, which only risks a
 * repeat — never a safety constraint.
 */
export async function recordThemeDeliveries(
  db: any,
  args: {
    tenantId: string | null | undefined;
    learnerId: string;
    tutorKey: string | null;
    slugs: readonly string[];
  },
  now: Date = new Date(),
): Promise<void> {
  const slugs = [...new Set(args.slugs.filter((s) => typeof s === "string" && s.length > 0))];
  if (slugs.length === 0 || !args.tenantId) return;
  try {
    await db.insert(learnerThemeUses).values(
      slugs.map((slug) => ({
        tenantId: args.tenantId,
        learnerId: args.learnerId,
        tutorKey: args.tutorKey,
        slug,
        usedAt: now,
      })),
    );
  } catch {
    /* best-effort */
  }
}

/** Distinct theme slugs a plan's activities actually carry (`themed:` tags). */
export function themedSlugsOf(
  activities: ReadonlyArray<{ tags?: readonly string[] }> | undefined,
): string[] {
  const out = new Set<string>();
  for (const activity of activities ?? []) {
    for (const tag of activity.tags ?? []) {
      if (tag.startsWith("themed:") && tag.length > 7) out.add(tag.slice(7));
    }
  }
  return [...out];
}

export interface ResolveInterestOptions {
  /**
   * Whether the caller-supplied profile may be used at all. Only a trusted
   * SERVICE caller that resolved the learner's interests upstream qualifies;
   * a human caller's profile is ignored (B01/BR03 — a request body is not
   * permission to theme with something the learner stopped).
   */
  trustBodyProfile?: boolean;
  /**
   * The learner's resolved grade band (enrolled grade / age-respect). Maps
   * to the engine's age bands so an age-ineligible theme is never offered,
   * whatever it scores (B01.6).
   */
  gradeBand?: string | null;
  now?: Date;
}

/**
 * Resolve the interest inputs for one planning call. Shared by both planning
 * entrypoints (`/api/tutors/:tutorKey/plan` and
 * `/api/tutor/:tutorKey/surface-beats`) so the two cannot drift.
 *
 * The learner's STORED stop/pause controls and sensory cautions are mandatory
 * constraints on every path (B01/BR03). A trusted service caller may supply
 * the scoring profile, but the stored exclusions are reapplied on top of it;
 * when the stored constraints cannot be read, a supplied profile is NOT
 * served on trust — the session runs unthemed rather than on constraints
 * nobody verified. A non-service caller's profile is ignored entirely.
 */
export async function resolveInterestContext(
  db: any,
  learnerId: string,
  bodyProfile: LearnerInterestProfile | undefined,
  opts: ResolveInterestOptions = {},
): Promise<ResolvedInterestContext> {
  const now = opts.now ?? new Date();
  const loaded = await loadLearnerInterests(db, learnerId, now);
  if (!loaded) return {}; // constraints unreadable → no theming, on any path

  // Age band (hard filter) and the persisted fatigue window (soft filter)
  // ride every themed path, including a trusted upstream profile (B01.6/B10).
  const themeOptions: PickThemeOptions = {
    excludeSlugs: loaded.excludeSlugs,
    excludeCautions: loaded.excludeCautions,
    ageBand: engineAgeBandFromGrade(opts.gradeBand),
    recentlyUsed: await loadRecentThemeUses(db, learnerId, now),
  };

  if (bodyProfile && opts.trustBodyProfile) {
    return { interestProfile: bodyProfile, themeOptions };
  }
  return { interestProfile: loaded.profile, themeOptions };
}
