/**
 * Evidence extraction (ADR 0009 §1) — PURE conversion of source rows
 * (parent/caregiver/teacher/therapist assessments, the adaptive baseline,
 * verified IEP profiles) into canonical AssessmentEvidence records.
 *
 * Nothing here averages, resolves, or discards: every observation becomes its
 * own row with full context (who, relationship, setting, supports, validity),
 * including first-class "not observed / not applicable / unsure" states.
 * The synthesizer downstream is the only place rules apply — and it cites
 * these records by id.
 *
 * No DB, no IO.
 */

export type ContributorRole =
  | "learner"
  | "parent"
  | "caregiver"
  | "teacher"
  | "therapist"
  | "official"
  | "system";

export type EvidenceKind =
  | "self_report"
  | "informant_report"
  | "direct_observation"
  | "direct_task"
  | "standardized_record"
  | "official_iep_504";

export interface ExtractedEvidence {
  sourceAssessmentId: string;
  sourceKind: string;
  contributorId: string | null;
  contributorRole: ContributorRole;
  contributorRelationship?: string | null;
  discipline?: string | null;
  constructId: string;
  domain: string;
  evidenceKind: EvidenceKind;
  value?: unknown;
  scale?: string;
  knowledgeState?: "not_observed" | "not_applicable" | "unsure";
  setting?: string;
  frequency?: string;
  independenceLevel?: string;
  promptsUsed?: string[];
  administrationLanguage?: string;
  responseMode?: string;
  instrumentName?: string;
  instrumentVersion?: string | null;
  itemId?: string;
  validityFlags?: string[];
  sourceDocumentId?: string;
  narrativeExample?: string;
}

type Bag = Record<string, unknown>;

const KNOWLEDGE_MAP: Record<string, "not_observed" | "not_applicable" | "unsure"> = {
  not_observed: "not_observed",
  not_applicable: "not_applicable",
  na: "not_applicable",
  unsure: "unsure",
};

/** Role-instrument keys → construct/domain (mirrors apps/web constructs.ts). */
const ROLE_INSTRUMENT_CONSTRUCTS: Array<{ key: string; constructId: string; domain: string; scale?: string }> = [
  { key: "strengths.STR-01", constructId: "STR-01", domain: "strengths" },
  { key: "strengths.INT-01", constructId: "INT-01", domain: "interests" },
  { key: "communication.COM-01", constructId: "COM-01", domain: "communication" },
  { key: "communication.ACC-01", constructId: "ACC-01", domain: "access" },
  { key: "attention.EF-01", constructId: "EF-01", domain: "attention", scale: "freq4" },
  { key: "attention.REG-01", constructId: "REG-01", domain: "regulation" },
  { key: "home.ADL-01", constructId: "ADL-01", domain: "adaptive", scale: "freq4" },
  { key: "home.REG-02", constructId: "REG-02", domain: "regulation" },
  { key: "home.PRI-01", constructId: "PRI-01", domain: "priorities" },
  { key: "home.HIS-01", constructId: "HIS-01", domain: "reported_history" },
  { key: "routines.ADL-02", constructId: "ADL-02", domain: "adaptive", scale: "freq4" },
  { key: "routines.COM-03", constructId: "COM-03", domain: "communication", scale: "freq4" },
  { key: "routines.REG-02", constructId: "REG-02", domain: "regulation" },
  { key: "classroom.APA-01", constructId: "APA-01", domain: "academic_participation", scale: "freq4" },
  { key: "classroom.APA-02", constructId: "APA-02", domain: "academic_participation", scale: "freq4" },
  { key: "classroom.ACM-01", constructId: "ACM-01", domain: "accommodations" },
  { key: "classroom.RTI-01", constructId: "RTI-01", domain: "response_to_support" },
  { key: "classroom.CTX-01", constructId: "CTX-01", domain: "context" },
  { key: "service.SVC-01", constructId: "SVC-01", domain: "service" },
  { key: "service.SVC-02", constructId: "SVC-02", domain: "service" },
  { key: "service.REG-03", constructId: "REG-03", domain: "prompting" },
  { key: "service.ACM-02", constructId: "ACM-02", domain: "accommodations" },
  { key: "service.MEAS-01", constructId: "MEAS-01", domain: "service" },
];

/** Legacy shared-instrument keys → construct/domain. */
const LEGACY_INSTRUMENT_CONSTRUCTS: Array<{ key: string; constructId: string; domain: string }> = [
  { key: "interests.interests", constructId: "INT-01", domain: "interests" },
  { key: "strengths.goodAt", constructId: "STR-01", domain: "strengths" },
  { key: "sensory.sensory", constructId: "SEN-01", domain: "sensory" },
  { key: "energy.focus", constructId: "REG-01", domain: "regulation" },
  { key: "goals.goals", constructId: "PRI-01", domain: "priorities" },
  { key: "frustration.triggers", constructId: "REG-TRIGGERS", domain: "regulation" },
  { key: "accommodations.known", constructId: "ACM-KNOWN", domain: "accommodations" },
  { key: "services.current", constructId: "HIS-SERVICES", domain: "reported_history" },
  { key: "parentConcerns.areas", constructId: "PRI-CONCERNS", domain: "priorities" },
];

function evidenceContextFor(bag: Bag, key: string): Bag {
  const ctxBag = bag["evidenceContext"];
  if (!ctxBag || typeof ctxBag !== "object") return {};
  const ctx = (ctxBag as Bag)[key];
  return ctx && typeof ctx === "object" ? (ctx as Bag) : {};
}

function knowledgeOf(ctx: Bag): ExtractedEvidence["knowledgeState"] | undefined {
  const k = ctx["knowledge"];
  return typeof k === "string" ? KNOWLEDGE_MAP[k] : undefined;
}

function settingsOf(ctx: Bag): string | undefined {
  const s = ctx["settings"];
  if (Array.isArray(s) && s.length) return s.filter((x) => typeof x === "string").join("; ");
  return undefined;
}

/** One evidence record per answered (or knowledge-marked) construct key. */
function extractFromBag(args: {
  bag: Bag;
  base: Omit<ExtractedEvidence, "constructId" | "domain" | "value">;
  mappings: Array<{ key: string; constructId: string; domain: string; scale?: string }>;
}): ExtractedEvidence[] {
  const out: ExtractedEvidence[] = [];
  for (const m of args.mappings) {
    const raw = args.bag[m.key];
    const ctx = evidenceContextFor(args.bag, m.key);
    const knowledge = knowledgeOf(ctx);
    const hasValue =
      raw != null && (Array.isArray(raw) ? raw.length > 0 : String(raw).trim().length > 0);
    if (!hasValue && !knowledge) continue;
    out.push({
      ...args.base,
      constructId: m.constructId,
      domain: m.domain,
      value: hasValue ? raw : undefined,
      scale: m.scale,
      knowledgeState: knowledge,
      setting: settingsOf(ctx) ?? args.base.setting,
      frequency: typeof ctx["when"] === "string" ? (ctx["when"] as string) : undefined,
      independenceLevel:
        typeof ctx["support"] === "string" ? (ctx["support"] as string) : args.base.independenceLevel,
      narrativeExample: typeof ctx["example"] === "string" ? (ctx["example"] as string) : undefined,
      itemId: m.key,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Parent / caregiver
// ---------------------------------------------------------------------------

export interface ParentAssessmentSourceRow {
  id: string;
  submittedBy?: string | null;
  submitterRelationship?: string | null;
  verifiedEducationDecisionAuthority?: boolean | null;
  instrumentVersion?: string | null;
  locale?: string | null;
  communicationMode?: string | null;
  deviceInteraction?: string | null;
  responseMethod?: string | null;
  attentionSpan?: string | null;
  diagnoses?: unknown;
  responses?: Bag | null;
  completedAt?: Date | string | null;
}

/**
 * Parent/caregiver submissions are informant reports. The submitter's stated
 * relationship rides on every record; it NEVER implies decision authority.
 */
export function extractParentEvidence(row: ParentAssessmentSourceRow): ExtractedEvidence[] {
  const relationship = row.submitterRelationship ?? "parent";
  const role: ContributorRole = relationship === "caregiver" ? "caregiver" : "parent";
  const bag = (row.responses ?? {}) as Bag;
  const base: Omit<ExtractedEvidence, "constructId" | "domain" | "value"> = {
    sourceAssessmentId: row.id,
    sourceKind: "parent_assessment",
    contributorId: row.submittedBy ?? null,
    contributorRole: role,
    contributorRelationship: relationship,
    evidenceKind: "informant_report",
    administrationLanguage: row.locale ?? undefined,
    instrumentVersion: row.instrumentVersion ?? null,
    setting: "home",
  };

  const out: ExtractedEvidence[] = [];

  // Canonical access/communication scalars — the presentation-mode facts.
  if (row.communicationMode) {
    out.push({ ...base, constructId: "COM-MODE", domain: "communication", value: row.communicationMode, itemId: "communicationMode.mode" });
  }
  if (row.deviceInteraction) {
    out.push({ ...base, constructId: "ACC-DEVICE", domain: "access", value: row.deviceInteraction, itemId: "deviceInteraction.mode" });
  }
  if (row.responseMethod) {
    out.push({ ...base, constructId: "ACC-RESPONSE", domain: "access", value: row.responseMethod, itemId: "responseMethod.method" });
  }
  if (row.attentionSpan) {
    out.push({ ...base, constructId: "EF-SPAN", domain: "attention", value: row.attentionSpan, itemId: "attentionSpan" });
  }

  // Reported diagnoses stay REPORTED — they are history evidence, never a
  // category determination (ADR 0009 rule C).
  const diagnoses = Array.isArray(row.diagnoses)
    ? (row.diagnoses as unknown[]).filter((d): d is string => typeof d === "string")
    : [];
  if (diagnoses.length) {
    out.push({
      ...base,
      constructId: "HIS-DIAGNOSES",
      domain: "reported_history",
      value: diagnoses,
      validityFlags: ["unverified_report"],
      itemId: "diagnoses.list",
    });
  }

  out.push(
    ...extractFromBag({ bag, base, mappings: ROLE_INSTRUMENT_CONSTRUCTS }),
    ...extractFromBag({ bag, base, mappings: LEGACY_INSTRUMENT_CONSTRUCTS }),
  );
  return out;
}

// ---------------------------------------------------------------------------
// Teacher
// ---------------------------------------------------------------------------

export interface TeacherAssessmentSourceRow {
  id: string;
  submittedBy?: string | null;
  teacherRole?: string | null;
  gradeLevel?: string | null;
  subjectArea?: string | null;
  strengths?: unknown;
  challenges?: unknown;
  accommodations?: unknown;
  observations?: string | null;
  recommendedFocusAreas?: unknown;
  responses?: Bag | null;
  instrumentVersion?: string | null;
  locale?: string | null;
}

export function extractTeacherEvidence(row: TeacherAssessmentSourceRow): ExtractedEvidence[] {
  const bag = (row.responses ?? {}) as Bag;
  const base: Omit<ExtractedEvidence, "constructId" | "domain" | "value"> = {
    sourceAssessmentId: row.id,
    sourceKind: "teacher_assessment",
    contributorId: row.submittedBy ?? null,
    contributorRole: "teacher",
    contributorRelationship: row.teacherRole ?? "teacher",
    evidenceKind: "direct_observation",
    administrationLanguage: row.locale ?? undefined,
    instrumentVersion: row.instrumentVersion ?? null,
    setting: "classroom",
  };
  const out: ExtractedEvidence[] = [];
  const arr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

  if (arr(row.strengths).length) out.push({ ...base, constructId: "STR-01", domain: "strengths", value: arr(row.strengths), itemId: "strengths" });
  if (arr(row.challenges).length) out.push({ ...base, constructId: "CHA-01", domain: "challenges", value: arr(row.challenges), itemId: "challenges" });
  if (arr(row.accommodations).length) out.push({ ...base, constructId: "ACM-01", domain: "accommodations", value: arr(row.accommodations), itemId: "accommodations" });
  if (arr(row.recommendedFocusAreas).length) out.push({ ...base, constructId: "FOC-01", domain: "priorities", value: arr(row.recommendedFocusAreas), itemId: "recommendedFocusAreas" });
  if (row.observations) out.push({ ...base, constructId: "OBS-NARRATIVE", domain: "context", value: row.observations, itemId: "observations" });
  if (row.subjectArea) out.push({ ...base, constructId: "CTX-SUBJECT", domain: "context", value: row.subjectArea, itemId: "subjectArea" });

  out.push(...extractFromBag({ bag, base, mappings: ROLE_INSTRUMENT_CONSTRUCTS }));
  return out;
}

// ---------------------------------------------------------------------------
// Therapist
// ---------------------------------------------------------------------------

export interface TherapistAssessmentSourceRow {
  id: string;
  submittedBy?: string | null;
  therapyDiscipline?: string | null;
  areasOfFocus?: unknown;
  strengths?: unknown;
  challenges?: unknown;
  sensoryNotes?: string | null;
  communicationNotes?: string | null;
  regulationStrategies?: unknown;
  recommendedAccommodations?: unknown;
  observations?: string | null;
  responses?: Bag | null;
  instrumentVersion?: string | null;
  locale?: string | null;
}

export function extractTherapistEvidence(row: TherapistAssessmentSourceRow): ExtractedEvidence[] {
  const bag = (row.responses ?? {}) as Bag;
  const base: Omit<ExtractedEvidence, "constructId" | "domain" | "value"> = {
    sourceAssessmentId: row.id,
    sourceKind: "therapist_assessment",
    contributorId: row.submittedBy ?? null,
    contributorRole: "therapist",
    discipline: row.therapyDiscipline ?? null,
    evidenceKind: "direct_observation",
    administrationLanguage: row.locale ?? undefined,
    instrumentVersion: row.instrumentVersion ?? null,
    setting: "therapy",
  };
  const out: ExtractedEvidence[] = [];
  const arr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

  if (arr(row.strengths).length) out.push({ ...base, constructId: "STR-01", domain: "strengths", value: arr(row.strengths), itemId: "strengths" });
  if (arr(row.challenges).length) out.push({ ...base, constructId: "CHA-01", domain: "challenges", value: arr(row.challenges), itemId: "challenges" });
  if (arr(row.areasOfFocus).length) out.push({ ...base, constructId: "SVC-FOCUS", domain: "service", value: arr(row.areasOfFocus), itemId: "areasOfFocus" });
  if (arr(row.regulationStrategies).length) out.push({ ...base, constructId: "REG-01", domain: "regulation", value: arr(row.regulationStrategies), itemId: "regulationStrategies" });
  if (arr(row.recommendedAccommodations).length) out.push({ ...base, constructId: "ACM-02", domain: "accommodations", value: arr(row.recommendedAccommodations), itemId: "recommendedAccommodations" });
  if (row.sensoryNotes) out.push({ ...base, constructId: "SEN-NOTES", domain: "sensory", value: row.sensoryNotes, itemId: "sensoryNotes" });
  if (row.communicationNotes) out.push({ ...base, constructId: "COM-NOTES", domain: "communication", value: row.communicationNotes, itemId: "communicationNotes" });
  if (row.observations) out.push({ ...base, constructId: "OBS-NARRATIVE", domain: "context", value: row.observations, itemId: "observations" });

  out.push(...extractFromBag({ bag, base, mappings: ROLE_INSTRUMENT_CONSTRUCTS }));
  return out;
}

// ---------------------------------------------------------------------------
// Direct learner baseline (the ONLY source that may move placements)
// ---------------------------------------------------------------------------

export interface BaselineSourceInput {
  /** The baseline-derived learner_adaptive_profiles revision row. */
  adaptiveProfileRow: {
    id: string;
    profileVersion: number;
    academicPlacements?: Record<string, unknown> | null;
    accessProfile?: Record<string, unknown> | null;
    prerequisiteGaps?: unknown;
  } | null;
  /** learner_profiles telemetry row (processing speed etc.). */
  learnerProfileRow: {
    id: string;
    thetaPlacement?: number | null;
    subjectThetas?: Record<string, number> | null;
    processingSpeedMs?: number | null;
    itemsAdministered?: number | null;
    baselineCompletedAt?: Date | string | null;
  } | null;
  /**
   * Latest FINALIZED adaptive_baseline_sessions row — carries the learner's
   * exit ticket (self-report) and break telemetry in its state jsonb.
   */
  baselineSessionRow?: {
    id: string;
    state?: {
      exitTicket?: { feeling?: string; workedBest?: string[]; breaksTaken?: number };
    } | null;
  } | null;
}

export function extractBaselineEvidence(input: BaselineSourceInput): ExtractedEvidence[] {
  const out: ExtractedEvidence[] = [];
  const ap = input.adaptiveProfileRow;
  if (ap) {
    const placements = (ap.academicPlacements ?? {}) as Record<string, any>;
    for (const [subject, placement] of Object.entries(placements)) {
      // The legacy `all` pseudo-placement is an instructional override, not
      // a subject.
      if (subject === "all") continue;
      // A carried-forward placement was measured by an EARLIER revision,
      // not by this one. It is still ledgered under THIS revision — a
      // synthesis bundle reads only the latest baseline revision's
      // evidence, so skipping it would leave the carried subject's
      // placement (which the synthesizer copies verbatim) citing nothing.
      // It is flagged `carried_forward` and names the revision that
      // measured it and when, so it never reads as fresh direct evidence
      // (a carried ADULT decision names the revision that recorded it, plus
      // its own `carriedSource`).
      const carried = placement?.source === "carried_forward";
      out.push({
        sourceAssessmentId: ap.id,
        sourceKind: "adaptive_profile_baseline",
        contributorId: null,
        contributorRole: "learner",
        evidenceKind: "direct_task",
        constructId: `PLACEMENT-${subject.toUpperCase()}`,
        domain: "academic_placement",
        // Independent vs supported stay separate INSIDE the value — never blended.
        value: {
          subject,
          independentLevel: placement?.currentIndependentLevel,
          supportedLevel: placement?.currentSupportedLevel,
          targetGrade: placement?.targetGrade,
          confidence: placement?.confidence,
          ...(carried
            ? {
                carriedFromRevisionId: placement?.carriedFromRevisionId ?? null,
                assessedAt: placement?.assessedAt ?? null,
                // An adult decision carried forward (not a measurement) keeps its own source.
                ...(typeof placement?.carriedSource === "string" ? { carriedSource: placement.carriedSource } : {}),
              }
            : {}),
        },
        itemId: `academicPlacements.${subject}`,
        instrumentName: "adaptive-baseline",
        instrumentVersion: `profile-v${ap.profileVersion}`,
        ...(carried ? { validityFlags: ["carried_forward"] } : {}),
      });
    }
    const gaps = Array.isArray(ap.prerequisiteGaps) ? ap.prerequisiteGaps : [];
    if (gaps.length) {
      out.push({
        sourceAssessmentId: ap.id,
        sourceKind: "adaptive_profile_baseline",
        contributorId: null,
        contributorRole: "learner",
        evidenceKind: "direct_task",
        constructId: "PREREQ-GAPS",
        domain: "prerequisites",
        value: gaps,
        itemId: "prerequisiteGaps",
      });
    }
  }
  const lp = input.learnerProfileRow;
  if (lp && (lp.itemsAdministered ?? 0) > 0) {
    out.push({
      sourceAssessmentId: lp.id,
      sourceKind: "learner_profile_telemetry",
      contributorId: null,
      contributorRole: "system",
      evidenceKind: "direct_task",
      constructId: "TELEMETRY-PROCESSING",
      domain: "processing",
      value: {
        processingSpeedMs: lp.processingSpeedMs ?? null,
        itemsAdministered: lp.itemsAdministered ?? 0,
      },
      itemId: "learner_profiles.processing",
    });
  }

  // Learner voice + neutral break telemetry from the exit ticket. The
  // learner's own words are SELF-REPORT evidence (developmentally-appropriate
  // voice in the profile); breaks are regulation telemetry and NEVER a
  // negative signal (ADR 0009 §2, design SPECS §2).
  const session = input.baselineSessionRow;
  const ticket = session?.state?.exitTicket;
  if (session && ticket) {
    if (ticket.feeling || (ticket.workedBest?.length ?? 0) > 0) {
      out.push({
        sourceAssessmentId: `${session.id}:exit-ticket`,
        sourceKind: "baseline_exit_ticket",
        contributorId: null,
        contributorRole: "learner",
        evidenceKind: "self_report",
        constructId: "VOICE-EXIT",
        domain: "learner_voice",
        value: {
          feeling: ticket.feeling ?? null,
          workedBest: ticket.workedBest ?? [],
        },
        itemId: "exitTicket",
      });
    }
    if (typeof ticket.breaksTaken === "number" && ticket.breaksTaken > 0) {
      out.push({
        sourceAssessmentId: `${session.id}:breaks`,
        sourceKind: "baseline_session_telemetry",
        contributorId: null,
        contributorRole: "system",
        evidenceKind: "direct_task",
        constructId: "REG-BREAKS",
        domain: "regulation",
        value: { breaksTaken: ticket.breaksTaken },
        itemId: "breaksTaken",
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Verified official records (IEP)
// ---------------------------------------------------------------------------

export interface IepProfileSourceRow {
  id: string;
  disabilityCategories?: unknown;
  accommodations?: unknown;
  communicationSystem?: string | null;
  assistiveTechnology?: unknown;
  lifecycleState?: string | null;
  source?: string | null;
  revisionCounter?: number | null;
}

/**
 * Official IEP records are the ONLY source of verified disability categories,
 * required accommodations, and assistive technology (rule C). Draft/in-review
 * profiles are excluded — only finalised records count as verified.
 */
export function extractIepEvidence(row: IepProfileSourceRow): ExtractedEvidence[] {
  if (row.lifecycleState && row.lifecycleState !== "finalised") return [];
  const sourceAssessmentId = `${row.id}:rev${row.revisionCounter ?? 0}`;
  const base: Omit<ExtractedEvidence, "constructId" | "domain" | "value"> = {
    sourceAssessmentId,
    sourceKind: "iep_profile",
    contributorId: null,
    contributorRole: "official",
    evidenceKind: "official_iep_504",
    sourceDocumentId: row.id,
  };
  const out: ExtractedEvidence[] = [];
  const arr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

  if (arr(row.disabilityCategories).length) {
    out.push({ ...base, constructId: "IEP-CATEGORIES", domain: "official_record", value: arr(row.disabilityCategories), itemId: "disabilityCategories" });
  }
  if (arr(row.accommodations).length) {
    out.push({ ...base, constructId: "IEP-ACCOMMODATIONS", domain: "accommodations", value: arr(row.accommodations), itemId: "accommodations" });
  }
  if (row.communicationSystem) {
    out.push({ ...base, constructId: "IEP-COMMUNICATION-SYSTEM", domain: "communication", value: row.communicationSystem, itemId: "communicationSystem" });
  }
  if (arr(row.assistiveTechnology).length) {
    out.push({ ...base, constructId: "IEP-ASSISTIVE-TECH", domain: "access", value: arr(row.assistiveTechnology), itemId: "assistiveTechnology" });
  }
  return out;
}
