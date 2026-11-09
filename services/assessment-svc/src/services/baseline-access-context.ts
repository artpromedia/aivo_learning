/**
 * Server-side access context for the adaptive baseline (P1 — AIVO-P1-08;
 * widened for BD-2 "carry adult answers into discovery", 2026-11-06).
 *
 * Before this module the start path loaded exactly three things: the learners
 * row, an in-progress session, and the item-bank snapshot. A learner whose
 * finalised IEP says "read aloud" or whose approved adaptive profile records
 * partner-assisted response was served the identical run as everyone else —
 * the authorized adult evidence existed in the stores and shaped nothing.
 *
 * This loader reads the authoritative ACCESS sources available at start, in
 * PRECEDENCE order (BD-2 item 2 — the source of every field is recorded):
 *
 *   1. the official-record plane (finalised iep_profiles accommodations plus
 *      human-reviewed official assessment_evidence rows);
 *   2. the GOVERNING learner_adaptive_profiles revision (newest approved,
 *      tenant-scoped) — or, when none exists, the newest revision whose
 *      PRESENTATION fields the primary parent approved (owner decision H-3:
 *      homeschool families without a school reviewer still get presentation
 *      accommodations; placement fields keep the reviewer roles);
 *   3. the PRIMARY PARENT's latest canonical parent_assessments row (owner
 *      decision H-2: presentation-only accommodations apply at start straight
 *      from the canonical rows, without waiting for staff approval);
 *   4. the latest teacher / therapist canonical rows (accommodation lists);
 *   5. the latest caregiver canonical row.
 *
 * ADR 0009 Rule A boundary, stated precisely: everything returned here is
 * PRESENTATION context — read-aloud, response mode, AAC, pacing (extended
 * time / breaks), sensory settings, interest themes — and is consumed by item
 * selection (the lightReading tie-break) and run provenance only. Nothing
 * here touches theta, item difficulty or scoring, and this module
 * deliberately exposes no score-shaped value (pinned by
 * test/baseline-access-presentation-only.test.ts). Missing evidence stays
 * absent; it is never guessed — and an explicit "unknown" answer is NO
 * SIGNAL, never a support.
 */
import { and, desc, eq, isNotNull } from "drizzle-orm";
import {
  learnerAdaptiveProfiles,
  parentAssessments,
  teacherAssessments,
  therapistAssessments,
  selectGoverningRevision,
} from "@aivo/db";
import { loadOfficialEvidenceBundle } from "./evidence-bundle-loader.js";

/** Where a context field's value came from (highest-precedence declarer). */
export type AccessFieldSource =
  | "iep_official"
  | "approved_revision"
  | "presentation_approved_revision"
  | "primary_parent"
  | "teacher"
  | "therapist"
  | "caregiver";

export interface BaselineAccessContext {
  /** Adult/official evidence says items should be hearable, not read. */
  requiresReadAloud: boolean;
  /** Adult/official evidence indicates AAC / partner-assisted response. */
  requiresAAC: boolean;
  /** Response mode recorded on the highest-precedence source, if any. */
  responseMode: string | null;
  /** Pacing supports — presentation/pacing only, never a scoring input. */
  extendedTime: boolean;
  breaksPreferred: boolean;
  /** Sensory presentation settings derived from reported sensitivities. */
  sensory: {
    reducedMotion: boolean;
    reducedAudio: boolean;
  };
  /**
   * Interest themes, for item THEMING only where the reviewed bank already
   * has themed variants (it has none today) — never selection, difficulty or
   * scoring.
   */
  interests: string[];
  /** Which source declared each set field (absent = nothing declared it). */
  fieldSources: Partial<Record<
    | "requiresReadAloud"
    | "requiresAAC"
    | "responseMode"
    | "extendedTime"
    | "breaksPreferred"
    | "sensory"
    | "interests",
    AccessFieldSource
  >>;
  /** Exactly which rows informed this context (provenance, persisted on the session). */
  sources: {
    profileRevisionId: string | null;
    profileVersion: number | null;
    /** True when tier 2 was a presentation-approved (not fully approved) revision. */
    presentationApprovedOnly?: boolean;
    iepProfileIds: string[];
    /** Reviewed official assessment_evidence rows that fed accommodations. */
    officialEvidenceIds: string[];
    /** Canonical adult-assessment rows that fed presentation fields. */
    canonicalAssessmentIds: string[];
  };
}

export const EMPTY_ACCESS_CONTEXT: BaselineAccessContext = {
  requiresReadAloud: false,
  requiresAAC: false,
  responseMode: null,
  extendedTime: false,
  breaksPreferred: false,
  sensory: { reducedMotion: false, reducedAudio: false },
  interests: [],
  fieldSources: {},
  sources: {
    profileRevisionId: null,
    profileVersion: null,
    iepProfileIds: [],
    officialEvidenceIds: [],
    canonicalAssessmentIds: [],
  },
};

/** Coerce an IEP accommodation entry (string or object) to matchable text. */
function accommodationText(entry: unknown): string {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object") {
    const o = entry as Record<string, unknown>;
    return String(o.accommodation ?? o.name ?? o.title ?? o.description ?? "");
  }
  return "";
}

const READ_ALOUD_RE = /read[\s-]?aloud|text[\s-]?to[\s-]?speech|\btts\b|oral (?:presentation|administration|reading)|audio (?:support|presentation)|human reader/i;
const AAC_RE = /\baac\b|augmentative|communication (?:device|board)|partner[\s-]?assisted|speech[\s-]?generating/i;
const EXTENDED_TIME_RE = /extended time|extra time|additional time|untimed|time and a half|double time/i;
const BREAKS_RE = /\bbreaks?\b|movement break|sensory break|rest period/i;
const SENSORY_AUDIO_RE = /loud|noise|noisy|sound|auditory|volume/i;
const SENSORY_MOTION_RE = /motion|movement on screen|animation|flashing|busy screens?|visual(?:ly)? (?:busy|overwhelm)/i;

/**
 * Pure derivation from IEP accommodation entries — exported for tests.
 * String-matching official accommodation phrasings is deliberately
 * conservative: it can only ADD supports, never remove or downgrade one.
 */
export function deriveAccessFromIepAccommodations(
  entries: readonly unknown[],
): { requiresReadAloud: boolean; requiresAAC: boolean; extendedTime: boolean; breaksPreferred: boolean } {
  let requiresReadAloud = false;
  let requiresAAC = false;
  let extendedTime = false;
  let breaksPreferred = false;
  for (const entry of entries) {
    const text = accommodationText(entry);
    if (READ_ALOUD_RE.test(text)) requiresReadAloud = true;
    if (AAC_RE.test(text)) requiresAAC = true;
    if (EXTENDED_TIME_RE.test(text)) extendedTime = true;
    if (BREAKS_RE.test(text)) breaksPreferred = true;
  }
  return { requiresReadAloud, requiresAAC, extendedTime, breaksPreferred };
}

/**
 * Pure derivation from an approved (or presentation-approved) revision.
 * Accepts either a raw `accessProfile` object or a full revision record
 * (`{ accessProfile, cognitiveProfile, synthesisProfile, accommodations }`)
 * so a learner starting baseline from a governed revision receives the FULL
 * `BaselineAccessContext` (`requiresReadAloud`, `requiresAAC`, `responseMode`,
 * `extendedTime`, `breaksPreferred`, `sensory`, `interests`).
 */
export function deriveAccessFromProfileRevision(
  revisionOrAccessProfile: Record<string, unknown> | null | undefined,
): CanonicalAccessSignals {
  const raw = revisionOrAccessProfile ?? {};
  const isRevisionWrapper =
    "accessProfile" in raw ||
    "cognitiveProfile" in raw ||
    "synthesisProfile" in raw ||
    "accommodations" in raw;
  const p = (isRevisionWrapper ? (raw.accessProfile as Record<string, unknown>) : raw) ?? {};
  const cog = (isRevisionWrapper ? (raw.cognitiveProfile as Record<string, unknown>) : {}) ?? {};
  const synth = (isRevisionWrapper ? (raw.synthesisProfile as Record<string, unknown>) : {}) ?? {};
  const accEntries = isRevisionWrapper && Array.isArray(raw.accommodations) ? raw.accommodations : [];
  const fromAccList = deriveAccessFromIepAccommodations(accEntries);

  const regSupports: string[] = [
    ...(Array.isArray(synth.regulationSupports) ? synth.regulationSupports : []),
    ...(Array.isArray(cog.calmingStrategies) ? cog.calmingStrategies : []),
  ].filter((x): x is string => typeof x === "string");
  const regText = regSupports.join("; ");

  const sensoryNeeds: string[] = Array.isArray(synth.sensoryAccessNeeds)
    ? synth.sensoryAccessNeeds.filter((x: unknown): x is string => typeof x === "string")
    : [];
  const sensoryText = sensoryNeeds.join("; ");

  const rawInterests = [
    ...(Array.isArray(p.interests) ? p.interests : []),
    ...(Array.isArray(cog.specialInterests) ? cog.specialInterests : []),
    ...(Array.isArray(cog.motivationThemes) ? cog.motivationThemes : []),
    ...(Array.isArray(synth.interestsAndMotivators) ? synth.interestsAndMotivators : []),
  ].filter((x): x is string => typeof x === "string" && x.trim().length > 0);
  const interests = [...new Set(rawInterests)];

  const commProfile = (synth.communicationProfile as Record<string, unknown> | null | undefined) ?? null;

  return {
    requiresReadAloud:
      p.requiresReadAloud === true ||
      p.audioSupportRequired === true ||
      fromAccList.requiresReadAloud,
    requiresAAC:
      p.requiresAAC === true ||
      fromAccList.requiresAAC ||
      commProfile?.aacAvailable === true,
    responseMode: typeof p.responseMode === "string" && p.responseMode.trim() ? p.responseMode : null,
    // Extended time comes from explicit accommodations or accessProfile.extendedTime,
    // never from unvalidated response-latency multipliers (T01).
    extendedTime: p.extendedTime === true || fromAccList.extendedTime,
    breaksPreferred:
      p.requiresSensoryBreaks === true ||
      p.breaksPreferred === true ||
      fromAccList.breaksPreferred ||
      BREAKS_RE.test(regText),
    sensory: {
      reducedMotion: p.reducedMotion === true || SENSORY_MOTION_RE.test(sensoryText),
      reducedAudio: p.reducedAudio === true || SENSORY_AUDIO_RE.test(sensoryText),
    },
    interests,
  };
}

/** Canonical responseMethod → run response-mode token ("unknown" = no signal). */
const RESPONSE_METHOD_MODE: Record<string, string> = {
  typing: "keyboard",
  voice: "speech",
  touch_select: "touch",
  switch_scan: "switch_scan",
  eye_gaze: "eye_gaze",
  partner_response: "partner",
};

const ACC_01_MODE_MAP: Record<string, string> = {
  "Eye gaze": "eye_gaze",
  "Switch access": "switch_scan",
  "With a partner's help": "partner",
  "Speaking answers": "speech",
  "Mouse & keyboard": "keyboard",
  Touchscreen: "touch",
};

function unwrapBagValue(v: unknown): unknown {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const cell = v as { v?: unknown; k?: unknown };
    if ("v" in cell || "k" in cell) {
      return cell.k ? undefined : cell.v;
    }
  }
  return v;
}

function bagStringArray(bag: Record<string, unknown>, ...keys: string[]): string[] {
  const out: string[] = [];
  for (const k of keys) {
    const val = unwrapBagValue(bag[k]);
    if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === "string" && item.trim()) out.push(item);
      }
    }
  }
  return [...new Set(out)];
}

/** The presentation-relevant facts of ONE canonical parent/caregiver row. */
export interface CanonicalAccessSignals {
  requiresReadAloud: boolean;
  requiresAAC: boolean;
  responseMode: string | null;
  extendedTime: boolean;
  breaksPreferred: boolean;
  sensory: { reducedMotion: boolean; reducedAudio: boolean };
  interests: string[];
}

/**
 * Pure, deterministic derivation from a canonical parent_assessments row
 * (BD-2 item 2) — exported for tests. No LLM anywhere. "unknown" access
 * values are NO SIGNAL: they set nothing.
 */
export function deriveAccessFromCanonicalRow(row: {
  communicationMode?: string | null;
  deviceInteraction?: string | null;
  responseMethod?: string | null;
  attentionSpan?: string | null;
  responses?: unknown;
}): CanonicalAccessSignals {
  const bag = (row.responses && typeof row.responses === "object" ? row.responses : {}) as Record<
    string,
    any
  >;
  const sections = (bag.sections as Record<string, any> | undefined) ?? {};
  const accommodations = sections.accommodations ?? {};
  const attention = sections.attention ?? {};
  const sensorySection = sections.sensory ?? {};

  const interests: string[] = [
    ...new Set([
      ...(Array.isArray(sections.interests)
        ? sections.interests.filter((x: unknown): x is string => typeof x === "string")
        : []),
      ...bagStringArray(bag, "strengths.INT-01", "interests.interests", "preferredThemes"),
    ]),
  ];

  const com01 = bagStringArray(bag, "communication.COM-01");
  const acc01 = bagStringArray(bag, "communication.ACC-01");
  const reg01 = bagStringArray(bag, "attention.REG-01", "home.REG-02", "routines.REG-02");

  const requiresAAC =
    row.communicationMode === "aac_device" ||
    row.deviceInteraction === "partner_assisted" ||
    row.deviceInteraction === "hand_over_hand" ||
    row.responseMethod === "partner_response" ||
    sections.communication?.aacUsed === true ||
    com01.some((c) => AAC_RE.test(c));

  let responseMode: string | null =
    row.responseMethod && row.responseMethod !== "unknown"
      ? (RESPONSE_METHOD_MODE[row.responseMethod] ?? row.responseMethod)
      : null;
  if (!responseMode && acc01.length > 0) {
    for (const label of acc01) {
      if (ACC_01_MODE_MAP[label]) {
        responseMode = ACC_01_MODE_MAP[label];
        break;
      }
    }
  }

  const knownAccommodations: string[] = [
    ...new Set([
      ...(Array.isArray(accommodations.known)
        ? accommodations.known.filter((x: unknown): x is string => typeof x === "string")
        : []),
      ...bagStringArray(bag, "accommodations.known", "classroom.ACM-01", "service.ACM-02").filter(
        (x) => x !== "None yet",
      ),
    ]),
  ];
  const accommodationsText = knownAccommodations.join("; ");
  const regText = reg01.join("; ");

  const requiresReadAloud =
    accommodations.readAloud === true || READ_ALOUD_RE.test(accommodationsText);
  const extendedTime =
    accommodations.extendedTime === true || EXTENDED_TIME_RE.test(accommodationsText);
  const breaksPreferred =
    row.attentionSpan === "short" ||
    row.attentionSpan === "very_short" ||
    (typeof attention.breakStyle === "string" && attention.breakStyle.trim().length > 0) ||
    BREAKS_RE.test(accommodationsText) ||
    BREAKS_RE.test(regText);

  const sensitivities: string[] = [
    ...new Set([
      ...(Array.isArray(sensorySection.sensitivities)
        ? sensorySection.sensitivities.filter((x: unknown): x is string => typeof x === "string")
        : []),
      ...bagStringArray(bag, "sensory.sensory", "sensory.sensitivities", "sensoryProfile"),
      ...(Array.isArray(bag.sensoryProfile?.sensitivities)
        ? bag.sensoryProfile.sensitivities.filter((x: unknown): x is string => typeof x === "string")
        : []),
    ]),
  ];
  const sensitivityText = `${sensitivities.join("; ")}; ${regText}`;
  const sensory = {
    reducedMotion: SENSORY_MOTION_RE.test(sensitivityText),
    reducedAudio:
      SENSORY_AUDIO_RE.test(sensitivityText) ||
      reg01.some((r) => /quiet space|headphones/i.test(r)),
  };

  return { requiresReadAloud, requiresAAC, responseMode, extendedTime, breaksPreferred, sensory, interests };
}

/** Teacher/therapist rows contribute via their accommodation string lists and role-instrument responses. */
export function deriveAccessFromAccommodationList(
  entries: readonly unknown[],
  responsesBag?: unknown,
): Partial<CanonicalAccessSignals> {
  const fromList = deriveAccessFromIepAccommodations(entries);
  if (!responsesBag || typeof responsesBag !== "object") {
    return fromList;
  }
  const fromBag = deriveAccessFromCanonicalRow({ responses: responsesBag });
  return {
    requiresReadAloud: fromList.requiresReadAloud || fromBag.requiresReadAloud,
    requiresAAC: fromList.requiresAAC || fromBag.requiresAAC,
    responseMode: fromBag.responseMode,
    extendedTime: fromList.extendedTime || fromBag.extendedTime,
    breaksPreferred: fromList.breaksPreferred || fromBag.breaksPreferred,
    sensory: fromBag.sensory,
    interests: fromBag.interests,
  };
}

interface Tier {
  source: AccessFieldSource;
  signals: Partial<CanonicalAccessSignals>;
}

/**
 * Merge tiers in precedence order: for each field, the value comes from the
 * highest-precedence tier that DECLARES it (a boolean true, a non-null
 * response mode, a non-empty interests list, a sensory flag). Supports are
 * additive across tiers only in the sense that a lower tier never overrides a
 * higher tier's declaration OFF — a tier that says nothing simply does not
 * participate. Pure; exported for tests.
 */
export function mergeAccessTiers(tiers: readonly Tier[]): Pick<
  BaselineAccessContext,
  | "requiresReadAloud"
  | "requiresAAC"
  | "responseMode"
  | "extendedTime"
  | "breaksPreferred"
  | "sensory"
  | "interests"
  | "fieldSources"
> {
  const out = {
    requiresReadAloud: false,
    requiresAAC: false,
    responseMode: null as string | null,
    extendedTime: false,
    breaksPreferred: false,
    sensory: { reducedMotion: false, reducedAudio: false },
    interests: [] as string[],
    fieldSources: {} as BaselineAccessContext["fieldSources"],
  };
  for (const tier of tiers) {
    const s = tier.signals;
    if (s.requiresReadAloud === true && !out.requiresReadAloud) {
      out.requiresReadAloud = true;
      out.fieldSources.requiresReadAloud ??= tier.source;
    }
    if (s.requiresAAC === true && !out.requiresAAC) {
      out.requiresAAC = true;
      out.fieldSources.requiresAAC ??= tier.source;
    }
    if (s.responseMode && out.responseMode === null) {
      out.responseMode = s.responseMode;
      out.fieldSources.responseMode ??= tier.source;
    }
    if (s.extendedTime === true && !out.extendedTime) {
      out.extendedTime = true;
      out.fieldSources.extendedTime ??= tier.source;
    }
    if (s.breaksPreferred === true && !out.breaksPreferred) {
      out.breaksPreferred = true;
      out.fieldSources.breaksPreferred ??= tier.source;
    }
    if ((s.sensory?.reducedMotion || s.sensory?.reducedAudio) && !out.fieldSources.sensory) {
      out.sensory = {
        reducedMotion: s.sensory?.reducedMotion === true,
        reducedAudio: s.sensory?.reducedAudio === true,
      };
      out.fieldSources.sensory = tier.source;
    }
    if (s.interests && s.interests.length > 0 && out.interests.length === 0) {
      out.interests = [...s.interests];
      out.fieldSources.interests ??= tier.source;
    }
  }
  return out;
}

/**
 * Load the learner's access context. Never throws: an unreadable source
 * degrades to the empty context (with a warning at the call site) rather than
 * blocking the baseline — access supports are additive, and a learner must
 * still be able to run with none recorded.
 */
export async function loadBaselineAccessContext(
  db: any,
  learnerId: string,
  tenantId: string,
  learnerParentId?: string | null,
): Promise<BaselineAccessContext> {
  // Tier 2a — the governing revision (shared tenant-scoped selector): a newer
  // pending synthesis never feeds the baseline an access record no human
  // approved.
  const revision = await selectGoverningRevision(db, { tenantId, learnerId });

  // Tier 2b — owner decision H-3: with NO fully-approved governing revision,
  // the newest revision whose PRESENTATION fields the primary parent approved
  // contributes its accessProfile. PRESENTATION ONLY — placements on such a
  // revision never govern anything (reviewStatus stays pending_review).
  let presentationRevision: any = null;
  if (!revision) {
    const [row] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(
        and(
          eq(learnerAdaptiveProfiles.tenantId, tenantId),
          eq(learnerAdaptiveProfiles.learnerId, learnerId),
          isNotNull(learnerAdaptiveProfiles.presentationApprovedAt),
        ),
      )
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    presentationRevision = row ?? null;
  }

  // Tier 1 — official plane via the shared bundle loader: finalised
  // iep_profiles plus reviewed official evidence rows (verified/amended heads
  // only).
  const bundle = await loadOfficialEvidenceBundle(db, learnerId);
  const iepEntries = bundle.iepProfiles.flatMap((p) => p.accommodations);
  const officialAccommodations = bundle.evidence.filter((e) => e.kind === "accommodation");
  const fromIep = deriveAccessFromIepAccommodations([
    ...iepEntries,
    ...officialAccommodations.map((e) => e.text ?? ""),
  ]);

  const revisionRow = revision ?? presentationRevision;
  const fromRevision = deriveAccessFromProfileRevision(
    (revisionRow as Record<string, unknown>) ?? null,
  );

  // Tiers 3–5 — the canonical adult rows (BD-2 item 2 / H-2): the latest
  // completed row per voice/contributor, deterministic derivation, no approval
  // needed for PRESENTATION.
  const canonicalIds: string[] = [];
  const extraTiers: Tier[] = [];
  let primaryParentSignals: Partial<CanonicalAccessSignals> = {};
  let caregiverSignals: Partial<CanonicalAccessSignals> = {};
  if (learnerParentId !== undefined) {
    const rows = await db
      .select()
      .from(parentAssessments)
      .where(and(eq(parentAssessments.learnerId, learnerId), isNotNull(parentAssessments.completedAt)))
      .orderBy(desc(parentAssessments.completedAt))
      .limit(20);
    const primaryRow = rows.find(
      (r: any) =>
        (learnerParentId != null && r.submittedBy === learnerParentId) ||
        r.verifiedEducationDecisionAuthority === true ||
        (r.submittedBy == null && r.submitterRelationship == null),
    );
    if (primaryRow) {
      primaryParentSignals = deriveAccessFromCanonicalRow(primaryRow);
      canonicalIds.push(primaryRow.id);
    }

    // Co-parents and caregivers: latest completed row per unique submitter.
    const seenSubmitters = new Set<string>(primaryRow?.submittedBy ? [primaryRow.submittedBy] : []);
    for (const r of rows) {
      if (r === primaryRow) continue;
      const subKey = r.submittedBy ?? r.id;
      if (seenSubmitters.has(subKey)) continue;
      seenSubmitters.add(subKey);
      const sig = deriveAccessFromCanonicalRow(r);
      canonicalIds.push(r.id);
      if (r.submitterRelationship === "parent") {
        extraTiers.push({ source: "primary_parent", signals: sig });
      } else if (Object.keys(caregiverSignals).length === 0) {
        caregiverSignals = sig;
      } else {
        extraTiers.push({ source: "caregiver", signals: sig });
      }
    }
  }

  let teacherSignals: Partial<CanonicalAccessSignals> = {};
  let therapistSignals: Partial<CanonicalAccessSignals> = {};
  if (learnerParentId !== undefined) {
    const teacherRows = await db
      .select()
      .from(teacherAssessments)
      .where(and(eq(teacherAssessments.learnerId, learnerId), isNotNull(teacherAssessments.completedAt)))
      .orderBy(desc(teacherAssessments.completedAt))
      .limit(10);
    const seenTeachers = new Set<string>();
    for (const teacherRow of teacherRows) {
      const key = teacherRow.submittedBy ?? teacherRow.id;
      if (seenTeachers.has(key)) continue;
      seenTeachers.add(key);
      const sig = deriveAccessFromAccommodationList(
        Array.isArray(teacherRow.accommodations) ? teacherRow.accommodations : [],
        teacherRow.responses,
      );
      canonicalIds.push(teacherRow.id);
      if (Object.keys(teacherSignals).length === 0) {
        teacherSignals = sig;
      } else {
        extraTiers.push({ source: "teacher", signals: sig });
      }
    }

    const therapistRows = await db
      .select()
      .from(therapistAssessments)
      .where(
        and(eq(therapistAssessments.learnerId, learnerId), isNotNull(therapistAssessments.completedAt)),
      )
      .orderBy(desc(therapistAssessments.completedAt))
      .limit(10);
    // Keep latest completed row per (discipline, submittedBy) so an OT submission
    // never overwrites an SLP's AAC/communication recommendations.
    const seenTherapists = new Set<string>();
    for (const therapistRow of therapistRows) {
      const key = `${therapistRow.therapyDiscipline ?? "any"}:${therapistRow.submittedBy ?? therapistRow.id}`;
      if (seenTherapists.has(key)) continue;
      seenTherapists.add(key);
      const sig = deriveAccessFromAccommodationList(
        [
          ...(Array.isArray(therapistRow.recommendedAccommodations)
            ? therapistRow.recommendedAccommodations
            : []),
          ...(Array.isArray(therapistRow.regulationStrategies)
            ? therapistRow.regulationStrategies
            : []),
          ...(therapistRow.communicationNotes ? [therapistRow.communicationNotes] : []),
        ],
        therapistRow.responses,
      );
      canonicalIds.push(therapistRow.id);
      if (Object.keys(therapistSignals).length === 0) {
        therapistSignals = sig;
      } else {
        extraTiers.push({ source: "therapist", signals: sig });
      }
    }
  }

  const merged = mergeAccessTiers([
    { source: "iep_official", signals: fromIep },
    {
      source: revision ? "approved_revision" : "presentation_approved_revision",
      signals: revisionRow ? fromRevision : {},
    },
    { source: "primary_parent", signals: primaryParentSignals },
    ...extraTiers.filter((t) => t.source === "primary_parent"),
    { source: "teacher", signals: teacherSignals },
    ...extraTiers.filter((t) => t.source === "teacher"),
    { source: "therapist", signals: therapistSignals },
    ...extraTiers.filter((t) => t.source === "therapist"),
    { source: "caregiver", signals: caregiverSignals },
    ...extraTiers.filter((t) => t.source === "caregiver"),
  ]);

  return {
    ...merged,
    sources: {
      profileRevisionId: revisionRow ? String(revisionRow.id) : null,
      profileVersion: revisionRow ? Number(revisionRow.profileVersion) : null,
      ...(presentationRevision ? { presentationApprovedOnly: true } : {}),
      iepProfileIds: bundle.iepProfiles.map((p) => p.id),
      officialEvidenceIds: officialAccommodations.map((e) => e.id),
      canonicalAssessmentIds: canonicalIds,
    },
  };
}
