/**
 * LearnerPresentationResolution: the one pure decision of HOW a learner
 * surface presents itself when the profile read may not have landed.
 *
 * TWO NON NEGOTIABLE RULES (redesign slice D0). Read them before changing
 * anything in this file:
 *
 * 1. A FAILED PROFILE READ NEVER RESOLVES TO THE LEAST SUPPORTED
 *    PRESENTATION. There is no "standard by default" branch here, no numeric
 *    level in the output, and no path where missing evidence produces fewer
 *    supports than a learner would otherwise get. Missing evidence resolves
 *    to "safe_unknown": every support present, full representation, low
 *    density, motion budget 0, big targets. A profile is only ever narrowed
 *    by evidence that actually arrived.
 *
 * 2. THE CACHED ENVELOPE CARRIES NO CLINICAL DATA. No diagnoses, no IEP
 *    text, no assessment responses, no raw brain state, no care team notes,
 *    and not even the numeric functioning level. It holds four fields: a
 *    schema version, a presentation profile name, an age band, and the time
 *    it was written. Anything else added to LearnerPresentationEnvelope is a
 *    privacy regression, because callers persist this object on the device.
 *
 * The module is zero dependency on purpose: no React, no browser APIs, no
 * zod, no imports from other packages. It is bundled into the React Native
 * app through the babel alias "@aivo/learner-ui/presentation" as well as
 * into the web app through "@aivo/learner-ui", so anything platform specific
 * added here breaks one of the two runtimes.
 */

/* ------------------------------------------------------------------ */
/* Closed vocabularies                                                 */
/* ------------------------------------------------------------------ */

/**
 * The five presentation profiles, in the same order and with the same names
 * as SUPPORT_PROFILE_BY_LEVEL in apps/web/src/components/home/contract.ts.
 * They name a presentation, never a person.
 */
export const LEARNER_PRESENTATION_PROFILES = [
  "standard",
  "supported",
  "low_verbal",
  "non_verbal",
  "pre_symbolic",
] as const;

export type LearnerPresentationProfile = (typeof LEARNER_PRESENTATION_PROFILES)[number];

/**
 * Presentation modes = the five profiles plus "safe_unknown", the mode used
 * whenever the profile is not known. safe_unknown is the MOST supported
 * rendering, never a fallback to the least supported one.
 */
export const LEARNER_PRESENTATION_MODES = [
  ...LEARNER_PRESENTATION_PROFILES,
  "safe_unknown",
] as const;

export type LearnerPresentationMode = (typeof LEARNER_PRESENTATION_MODES)[number];

/** Age register bands, mirroring LearnerAgeBand in the web home contract. */
export const LEARNER_AGE_BANDS = ["prek2", "g35", "g68", "g912"] as const;

export type LearnerPresentationAgeBand = (typeof LEARNER_AGE_BANDS)[number];

/* ------------------------------------------------------------------ */
/* Canonical band / register model                                     */
/* ------------------------------------------------------------------ */

export type AgeBand = LearnerPresentationAgeBand;
export type ContentBand = "k5" | "6-8" | "9-12";
export type CatalogueBand = "K-2" | "3-5" | "6-8" | "9-12";
export type ScratchPadTier = "K_2" | "3_5" | "6_8" | "9_12";
export type SkillGrade =
  | "PRE_K"
  | "K"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "10"
  | "11"
  | "12"
  | "ADULT";

export function ageBandFromGrade(grade: string | number | null | undefined): AgeBand | null {
  const normalized = typeof grade === "number" ? String(grade) : (grade ?? "").toUpperCase();
  switch (normalized) {
    case "PRE_K":
    case "K":
    case "1":
    case "2":
      return "prek2";
    case "3":
    case "4":
    case "5":
      return "g35";
    case "6":
    case "7":
    case "8":
      return "g68";
    case "9":
    case "10":
    case "11":
    case "12":
    case "ADULT":
      return "g912";
    default:
      return null;
  }
}

export function ageBandFromCatalogue(band: string | null | undefined): AgeBand | null {
  switch (band) {
    case "K-2":
      return "prek2";
    case "3-5":
      return "g35";
    case "6-8":
      return "g68";
    case "9-12":
      return "g912";
    default:
      return null;
  }
}

export { ageBandFromCatalogue as learnerAgeBandFromGradeBand };

export function contentBandForAgeBand(ageBand: AgeBand): ContentBand {
  switch (ageBand) {
    case "prek2":
    case "g35":
      return "k5";
    case "g68":
      return "6-8";
    case "g912":
      return "9-12";
  }
}

export function contentBandFromGrade(grade: string | number | null | undefined): ContentBand | null {
  const ageBand = ageBandFromGrade(grade);
  return ageBand === null ? null : contentBandForAgeBand(ageBand);
}

export function catalogueBandForAgeBand(ageBand: AgeBand): CatalogueBand {
  switch (ageBand) {
    case "prek2":
      return "K-2";
    case "g35":
      return "3-5";
    case "g68":
      return "6-8";
    case "g912":
      return "9-12";
  }
}

export function scratchPadTierForAgeBand(ageBand: AgeBand): ScratchPadTier {
  switch (ageBand) {
    case "prek2":
      return "K_2";
    case "g35":
      return "3_5";
    case "g68":
      return "6_8";
    case "g912":
      return "9_12";
  }
}

export function scratchPadTierFromGrade(
  grade: string | number | null | undefined,
): ScratchPadTier {
  const ageBand = ageBandFromGrade(grade);
  return scratchPadTierForAgeBand(ageBand ?? "g35");
}

export function registerFallbackForContentBand(content: ContentBand): AgeBand {
  switch (content) {
    case "k5":
      return "g35";
    case "6-8":
      return "g68";
    case "9-12":
      return "g912";
  }
}

export interface RegisterResolution {
  register: AgeBand;
  content: ContentBand;
  source: "learner_age" | "content_fallback";
}

export function resolveRegister(input: {
  learnerAge: AgeBand | null;
  contentBand: ContentBand;
}): RegisterResolution {
  const register = input.learnerAge ?? registerFallbackForContentBand(input.contentBand);
  return {
    register,
    content: input.contentBand,
    source: input.learnerAge === null ? "content_fallback" : "learner_age",
  };
}

export interface RegisterProfile {
  register: "concrete" | "structured" | "studio";
  density: AgeBand;
  quietMotion: boolean;
  coachPx: 96 | 58;
  minTargetPx: 72 | 64 | 48 | 44;
  audioFirst: boolean;
  maxChoices: 4 | 6 | 8 | 10;
}

export const REGISTER_PROFILES: Readonly<Record<AgeBand, Readonly<RegisterProfile>>> =
  Object.freeze({
    prek2: Object.freeze({
      register: "concrete",
      density: "prek2",
      quietMotion: false,
      coachPx: 96,
      minTargetPx: 72,
      audioFirst: true,
      maxChoices: 4,
    }),
    g35: Object.freeze({
      register: "concrete",
      density: "g35",
      quietMotion: false,
      coachPx: 96,
      minTargetPx: 64,
      audioFirst: false,
      maxChoices: 6,
    }),
    g68: Object.freeze({
      register: "structured",
      density: "g68",
      quietMotion: false,
      coachPx: 96,
      minTargetPx: 48,
      audioFirst: false,
      maxChoices: 8,
    }),
    g912: Object.freeze({
      register: "studio",
      density: "g912",
      quietMotion: true,
      coachPx: 58,
      minTargetPx: 44,
      audioFirst: false,
      maxChoices: 10,
    }),
  });

/**
 * Resolution states:
 * - known: a successful read gave us a profile.
 * - cached_safe: the read is pending or failed, and a fresh envelope from a
 *   previous successful read is available.
 * - safe_unknown: no usable evidence. Everything on.
 * - unavailable: the server answered "you may not see this profile"
 *   (403) or "there is no such profile" (404). Renders like safe_unknown
 *   plus an adult help affordance, and deliberately ignores any cache.
 */
export const LEARNER_PRESENTATION_STATES = [
  "known",
  "cached_safe",
  "safe_unknown",
  "unavailable",
] as const;

export type LearnerPresentationState = (typeof LEARNER_PRESENTATION_STATES)[number];

/* ------------------------------------------------------------------ */
/* Support floor                                                       */
/* ------------------------------------------------------------------ */

/**
 * The support floor: the supports that are present on every learner surface,
 * in every mode, for every profile. This list is a floor, not a menu. Code
 * may change how an item is REPRESENTED, never whether it exists.
 */
export const SUPPORT_FLOOR = [
  "help",
  "break",
  "read_aloud",
  "repeat",
  "show_differently",
  "scratchpad",
  "aac_input",
  "save_exit",
  "emergency_help",
] as const;

export type SupportFloorId = (typeof SUPPORT_FLOOR)[number];

/**
 * How an item is drawn. "full" = icon, label and sub label · "compact" =
 * icon and label · "iconic" = large icon with the label still rendered
 * (icon first, never icon only: labels are never dropped).
 */
export type SupportRepresentation = "full" | "compact" | "iconic";

/**
 * The representation record covers the floor plus the two lesson supports
 * that live in the same tray, "hint" and "ask_tutor". Every id here is
 * present in every mode's record.
 */
export const SUPPORT_REPRESENTATION_IDS = [...SUPPORT_FLOOR, "hint", "ask_tutor"] as const;

export type SupportRepresentationId = (typeof SUPPORT_REPRESENTATION_IDS)[number];

export type SupportRepresentationRecord = Readonly<
  Record<SupportRepresentationId, SupportRepresentation>
>;

function everySupport(representation: SupportRepresentation): SupportRepresentationRecord {
  const record = {} as Record<SupportRepresentationId, SupportRepresentation>;
  for (const id of SUPPORT_REPRESENTATION_IDS) {
    record[id] = representation;
  }
  return Object.freeze(record);
}

/**
 * Single source of truth for the D1 tray, the web home contract and the
 * mobile support sheet. Built by filling EVERY id for EVERY mode, so there
 * is no shape in which an item can go missing: the only per mode difference
 * is the representation value.
 */
const SUPPORT_REPRESENTATION_BY_MODE: Readonly<
  Record<LearnerPresentationMode, SupportRepresentationRecord>
> = Object.freeze({
  standard: everySupport("full"),
  supported: everySupport("full"),
  low_verbal: everySupport("compact"),
  non_verbal: everySupport("iconic"),
  pre_symbolic: everySupport("iconic"),
  safe_unknown: everySupport("full"),
});

/**
 * Returns the COMPLETE representation record for a mode. Callers render the
 * record; they must never filter it. An unrecognized mode (an untyped caller,
 * stale persisted state) gets the safe_unknown record, which is the most
 * supported one, never the least.
 */
export function supportRepresentationForMode(
  mode: LearnerPresentationMode,
): SupportRepresentationRecord {
  const record = SUPPORT_REPRESENTATION_BY_MODE[mode] as SupportRepresentationRecord | undefined;
  return record ?? SUPPORT_REPRESENTATION_BY_MODE.safe_unknown;
}

/* ------------------------------------------------------------------ */
/* Density                                                             */
/* ------------------------------------------------------------------ */

/**
 * Structurally identical to LearnerHomeDensity in the web home contract, so
 * SAFE_UNKNOWN_DENSITY can be returned wherever that type is expected
 * without the contract importing anything web only into this package.
 */
export interface LearnerPresentationDensity {
  showSecondary: boolean;
  showTertiary: boolean;
  /** Minimum hit target in px. safe_unknown sits at the 72px floor. */
  hitTarget: number;
  /** Concurrent animation budget. safe_unknown runs at 0. */
  motionBudget: number;
  loopsAllowed: boolean;
}

/**
 * The density used whenever the mode is safe_unknown: nothing secondary or
 * tertiary competing for attention, 72px targets, no motion, no loops.
 */
export const SAFE_UNKNOWN_DENSITY: Readonly<LearnerPresentationDensity> = Object.freeze({
  hitTarget: 72,
  motionBudget: 0,
  showSecondary: false,
  showTertiary: false,
  loopsAllowed: false,
});

/* ------------------------------------------------------------------ */
/* Envelope                                                            */
/* ------------------------------------------------------------------ */

export const LEARNER_PRESENTATION_ENVELOPE_SCHEMA_VERSION: 1 = 1;

/**
 * Base key for the client side envelope cache. Callers namespace it per
 * learner with learnerPresentationCacheKey() so one device holding two
 * learners can never cross wires.
 */
export const LEARNER_PRESENTATION_CACHE_KEY = "aivo.learner-presentation.v1";

/** 30 days. Older than this and the envelope is not evidence any more. */
export const LEARNER_PRESENTATION_ENVELOPE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The ONLY learner presentation data that is cached on a device.
 *
 * Adding a field here is a privacy decision, not a convenience one. See rule
 * 2 at the top of this file: no diagnoses, no IEP text, no assessment
 * responses, no brain state, no care team notes, no numeric level.
 */
export interface LearnerPresentationEnvelope {
  schemaVersion: 1;
  profile: LearnerPresentationProfile;
  ageBand: LearnerPresentationAgeBand;
  /** ISO 8601 timestamp of the successful read this envelope came from. */
  cachedAt: string;
}

export interface LearnerPresentationResolution {
  state: LearnerPresentationState;
  mode: LearnerPresentationMode;
  /** null unless a profile is actually known (live read or fresh cache). */
  profile: LearnerPresentationProfile | null;
  /** null when no recognizable band was read. Callers apply their own default. */
  ageBand: LearnerPresentationAgeBand | null;
  /**
   * The envelope worth persisting (state "known") or the envelope that was
   * used (state "cached_safe"). null in every other state, including
   * "unavailable", where a cached profile must not paper over the answer.
   */
  envelope: LearnerPresentationEnvelope | null;
}

/** Per learner cache key. learnerId is an opaque row id, never a name. */
export function learnerPresentationCacheKey(learnerId: string): string {
  return `${LEARNER_PRESENTATION_CACHE_KEY}.${learnerId}`;
}

export interface EnvelopeFromProfileInput {
  profile: LearnerPresentationProfile;
  ageBand: LearnerPresentationAgeBand;
  /** ISO 8601 string, normally new Date().toISOString() at the call site. */
  nowIso: string;
}

/** Builds the cacheable envelope. Pure: the caller owns the clock and the store. */
export function envelopeFromProfile(input: EnvelopeFromProfileInput): LearnerPresentationEnvelope {
  return {
    schemaVersion: LEARNER_PRESENTATION_ENVELOPE_SCHEMA_VERSION,
    profile: input.profile,
    ageBand: input.ageBand,
    cachedAt: input.nowIso,
  };
}

/**
 * Shape guard for a value read back from device storage, which is untrusted:
 * it may be from an older schema, a different app version, or corrupt.
 */
export function isLearnerPresentationEnvelope(
  value: unknown,
): value is LearnerPresentationEnvelope {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion !== LEARNER_PRESENTATION_ENVELOPE_SCHEMA_VERSION) return false;
  if (!isLearnerPresentationProfile(candidate.profile)) return false;
  if (!isLearnerPresentationAgeBand(candidate.ageBand)) return false;
  if (typeof candidate.cachedAt !== "string") return false;
  return Number.isFinite(Date.parse(candidate.cachedAt));
}

/**
 * True when the envelope is well formed and written within maxAgeMs of
 * nowMs. A malformed envelope, an unparseable timestamp or a device clock
 * far enough out that the envelope reads as written in the future all count
 * as not fresh: the surface then falls to safe_unknown, which is the safe
 * direction to fail in.
 */
export function isEnvelopeFresh(
  envelope: LearnerPresentationEnvelope | null | undefined,
  nowMs: number,
  maxAgeMs: number = LEARNER_PRESENTATION_ENVELOPE_MAX_AGE_MS,
): boolean {
  if (!isLearnerPresentationEnvelope(envelope)) return false;
  if (!Number.isFinite(nowMs) || !Number.isFinite(maxAgeMs) || maxAgeMs < 0) return false;
  const cachedAtMs = Date.parse(envelope.cachedAt);
  if (!Number.isFinite(cachedAtMs)) return false;
  const ageMs = nowMs - cachedAtMs;
  return ageMs <= maxAgeMs && ageMs >= -maxAgeMs;
}

/* ------------------------------------------------------------------ */
/* Guards                                                              */
/* ------------------------------------------------------------------ */

export function isLearnerPresentationProfile(
  value: unknown,
): value is LearnerPresentationProfile {
  return (
    typeof value === "string" &&
    (LEARNER_PRESENTATION_PROFILES as readonly string[]).includes(value)
  );
}

export function isLearnerPresentationMode(value: unknown): value is LearnerPresentationMode {
  return (
    typeof value === "string" && (LEARNER_PRESENTATION_MODES as readonly string[]).includes(value)
  );
}

export function isLearnerPresentationAgeBand(
  value: unknown,
): value is LearnerPresentationAgeBand {
  return typeof value === "string" && (LEARNER_AGE_BANDS as readonly string[]).includes(value);
}

/* ------------------------------------------------------------------ */
/* Resolution                                                          */
/* ------------------------------------------------------------------ */

/**
 * Level to profile map, mirroring SUPPORT_PROFILE_BY_LEVEL in the web home
 * contract. Deliberately NOT exported: the number is an input detail of the
 * current learner DTO, and nothing downstream of this module should learn to
 * think in numbers again. An unrecognized value maps to null (unknown), and
 * unknown resolves to safe_unknown, never to the first entry.
 */
const PROFILE_BY_LEVEL: Readonly<Record<number, LearnerPresentationProfile>> = Object.freeze({
  1: "standard",
  2: "supported",
  3: "low_verbal",
  4: "non_verbal",
  5: "pre_symbolic",
});

function profileForLevel(level: number | null | undefined): LearnerPresentationProfile | null {
  if (typeof level !== "number") return null;
  const profile = PROFILE_BY_LEVEL[level] as LearnerPresentationProfile | undefined;
  return profile ?? null;
}

export interface ResolveLearnerPresentationInput {
  readState: "loading" | "error" | "success";
  /** From the learner DTO. Absent, null or unrecognized means "not known". */
  functioningLevel?: 1 | 2 | 3 | 4 | 5 | null;
  gradeBand?: string | null;
  /** Envelope read back from the device cache, unvalidated. */
  cached?: LearnerPresentationEnvelope | null;
  /** Set when the profile read returned 403 or 404 for a known learner. */
  unavailableReason?: "forbidden" | "not_found" | null;
  /** Injectable clock for freshness. Defaults to Date.now(). */
  nowMs?: number;
  /** Injectable freshness bound, defaults to 30 days. */
  maxAgeMs?: number;
}

/**
 * Resolve the presentation, in this order:
 *
 * 1. success + a recognized level, known. Live evidence always wins, so a
 *    successful read recovers from any earlier failure.
 * 2. 403 or 404, unavailable. Authoritative "not for this session", so the
 *    cache is ignored on purpose and the surface shows the adult help
 *    affordance instead of a profile it may no longer present.
 * 3. a fresh cached envelope, cached_safe. The learner keeps the
 *    presentation their last successful read earned.
 * 4. anything else, safe_unknown.
 *
 * A read that succeeds without a usable level is not evidence of a profile,
 * so it degrades exactly like a failed read: fresh cache if there is one,
 * otherwise safe_unknown. There is no branch that returns "standard" because
 * something was missing.
 */
export function resolveLearnerPresentation(
  input: ResolveLearnerPresentationInput,
): LearnerPresentationResolution {
  const nowMs = typeof input.nowMs === "number" ? input.nowMs : Date.now();
  const maxAgeMs =
    typeof input.maxAgeMs === "number" ? input.maxAgeMs : LEARNER_PRESENTATION_ENVELOPE_MAX_AGE_MS;
  const readAgeBand = ageBandFromCatalogue(input.gradeBand);
  const liveProfile = input.readState === "success" ? profileForLevel(input.functioningLevel) : null;

  if (liveProfile !== null) {
    return {
      state: "known",
      mode: liveProfile,
      profile: liveProfile,
      ageBand: readAgeBand,
      // Nothing to cache without an age band: an invented band would turn a
      // guess into stored evidence on the next cached_safe render.
      envelope:
        readAgeBand === null
          ? null
          : envelopeFromProfile({
              profile: liveProfile,
              ageBand: readAgeBand,
              nowIso: new Date(nowMs).toISOString(),
            }),
    };
  }

  if (input.unavailableReason === "forbidden" || input.unavailableReason === "not_found") {
    return {
      state: "unavailable",
      mode: "safe_unknown",
      profile: null,
      ageBand: readAgeBand,
      envelope: null,
    };
  }

  const cached = input.cached ?? null;
  if (isEnvelopeFresh(cached, nowMs, maxAgeMs) && cached !== null) {
    return {
      state: "cached_safe",
      mode: cached.profile,
      profile: cached.profile,
      ageBand: cached.ageBand,
      envelope: cached,
    };
  }

  // Stale or missing cache. The stale envelope is dropped whole: a profile
  // from more than maxAgeMs ago is not evidence, and safe_unknown is the
  // honest answer rather than a presentation the learner may have outgrown.
  return {
    state: "safe_unknown",
    mode: "safe_unknown",
    profile: null,
    ageBand: readAgeBand,
    envelope: null,
  };
}
