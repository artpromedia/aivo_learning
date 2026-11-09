/**
 * Deterministic profile synthesizer (ADR 0009 §2) — PURE composition of the
 * next learner-adaptive-profile revision from an immutable evidence bundle.
 *
 * The non-negotiable data rules, enforced STRUCTURALLY here:
 *
 *  A. Direct learner performance (evidenceKind direct_task) is the ONLY input
 *     to academic placements / prerequisite gaps — they are copied verbatim
 *     from the baseline-derived revision. Adult reports cannot touch theta,
 *     correctness, or independent placement because no code path reads them
 *     into those fields.
 *  B. Adult evidence (informant_report / direct_observation) feeds strengths,
 *     interests, communication & access needs, regulation supports, effective
 *     accommodations, contextual barriers, and hypotheses.
 *  C. Verified official records (official_iep_504) are the only source of
 *     REQUIRED accommodations and verified categories. Reported diagnoses
 *     stay reported/unverified.
 *  D. Contradictions are retained and published as ranges — never averaged,
 *     no last-write-wins, no role outranks another.
 *  E. Every synthesized assertion cites evidence ids (fieldProvenance).
 *  F. No LLM anywhere in this path — same bundle in, same revision out.
 *
 * No DB, no IO, no clock (the caller supplies `now`).
 */
import type { ContributorRole, EvidenceKind, ExtractedEvidence } from "./evidence-extractor.js";
import { hasAdultLanguageCap } from "./access-language-cap.js";

export const SYNTHESIS_VERSION = "profile-synthesizer/1.0.0";

export type PersistedEvidence = ExtractedEvidence & { id: string };

// Shapes mirror @aivo/pedagogy (kept structural to avoid a workspace dep,
// same convention as adaptive-profile-writer.ts).
interface FieldProvenance {
  evidenceIds: string[];
  evidenceKinds: EvidenceKind[];
  sourceRoles: ContributorRole[];
  settings: string[];
  confidence: number;
  contradiction: "none" | "range_published";
  verification: "verified" | "reported" | "demonstrated" | "derived";
  limitations?: string[];
}

export interface SynthesisInput {
  tenantId: string;
  learnerId: string;
  evidence: PersistedEvidence[];
  /** Latest baseline-derived revision — the ONLY placement source (rule A). */
  baselineRevision: {
    id: string;
    profileVersion: number;
    enrolledGrade: string;
    targetCurriculumGrade: string;
    academicPlacements: Record<string, unknown>;
    accessProfile: Record<string, unknown>;
    cognitiveProfile: Record<string, unknown>;
    prerequisiteGaps: unknown[];
  } | null;
  enrolledGradeFallback?: string | null;
  now: string;
}

export interface SynthesisOutput {
  academicPlacements: Record<string, unknown>;
  accessProfile: Record<string, unknown>;
  cognitiveProfile: Record<string, unknown>;
  accommodations: Array<{ source: string; accommodation: string; required: boolean; confidence: number }>;
  prerequisiteGaps: unknown[];
  synthesisProfile: Record<string, unknown>;
  fieldProvenance: Record<string, FieldProvenance>;
  evidenceProvenance: Array<{ source: string; detail: string; at: string }>;
  enrolledGrade: string;
  targetCurriculumGrade: string;
  revisionReason: "evidence_synthesis";
  selectionRules: Record<string, unknown>;
}

const KIND_BASE: Record<EvidenceKind, number> = {
  official_iep_504: 0.95,
  direct_task: 0.9,
  standardized_record: 0.85,
  direct_observation: 0.7,
  self_report: 0.6,
  informant_report: 0.5,
};

const FREQ_INDEX: Record<string, number> = {
  almost_always: 3,
  often: 2,
  sometimes: 1,
  rarely: 0,
  "Almost always": 3,
  Often: 2,
  Sometimes: 1,
  Rarely: 0,
};

/** Canonical responseMethod → pedagogy ResponseMode. */
const RESPONSE_MODE_MAP: Record<string, string> = {
  typing: "typing",
  voice: "speech",
  touch_select: "touch",
  switch_scan: "switch",
  eye_gaze: "eye_gaze",
  partner_response: "partner_assisted",
};

/**
 * Confidence considers evidence type, directness, number of independent
 * roles/contexts, and contradiction state. Replaces every binary coverage
 * score. A single adult report is hard-capped at 0.5.
 */
export function computeConfidence(evs: PersistedEvidence[], contradiction: boolean): number {
  if (evs.length === 0) return 0.1;
  let c = Math.max(...evs.map((e) => KIND_BASE[e.evidenceKind] ?? 0.4));
  const roles = new Set(evs.map((e) => e.contributorRole));
  const settings = new Set(evs.map((e) => e.setting).filter(Boolean));
  if (roles.size >= 2) c += 0.15;
  if (settings.size >= 2) c += 0.05;
  const onlyReports = evs.every(
    (e) => e.evidenceKind === "informant_report" || e.evidenceKind === "self_report",
  );
  if (onlyReports && evs.length === 1) c = Math.min(c, 0.5);
  if (contradiction) c = Math.min(c, 0.45);
  return Math.round(Math.min(0.98, Math.max(0.1, c)) * 100) / 100;
}

function byConstruct(evidence: PersistedEvidence[]): Map<string, PersistedEvidence[]> {
  const map = new Map<string, PersistedEvidence[]>();
  for (const e of evidence) {
    const list = map.get(e.constructId) ?? [];
    list.push(e);
    map.set(e.constructId, list);
  }
  return map;
}

function valuesOf(evs: PersistedEvidence[]): string[] {
  const out = new Set<string>();
  for (const e of evs) {
    if (Array.isArray(e.value)) for (const v of e.value) typeof v === "string" && out.add(v);
    else if (typeof e.value === "string" && e.value.trim()) out.add(e.value);
  }
  return [...out];
}

function answered(evs: PersistedEvidence[] | undefined): PersistedEvidence[] {
  return (evs ?? []).filter((e) => !e.knowledgeState && e.value != null);
}

function provenance(
  evs: PersistedEvidence[],
  verification: FieldProvenance["verification"],
  contradiction: FieldProvenance["contradiction"] = "none",
): FieldProvenance {
  return {
    evidenceIds: evs.map((e) => e.id),
    evidenceKinds: [...new Set(evs.map((e) => e.evidenceKind))],
    sourceRoles: [...new Set(evs.map((e) => e.contributorRole))],
    settings: [...new Set(evs.map((e) => e.setting).filter((s): s is string => !!s))],
    confidence: computeConfidence(evs, contradiction === "range_published"),
    contradiction,
    verification,
  };
}

/** Core constructs whose absence is a declared coverage gap. */
const CORE_CONSTRUCTS: Array<{ id: string; domain: string }> = [
  { id: "STR-01", domain: "strengths" },
  { id: "INT-01", domain: "interests" },
  { id: "COM-01", domain: "communication" },
  { id: "ACC-01", domain: "access" },
  { id: "EF-01", domain: "attention" },
  { id: "REG-01", domain: "regulation" },
];

const READ_ALOUD_LABELS = ["Read-aloud", "Read-aloud directions", "Read aloud", "read_aloud"];
const SENSORY_BREAK_LABELS = ["Sensory breaks", "movement_breaks"];
const REDUCED_CHOICE_LABELS = ["Reduced choices"];
const VISUAL_SUPPORT_LABELS = ["Visual supports", "Visual schedule", "visual_supports", "Visual timer"];
const AAC_LABELS = ["AAC device or app", "AAC always available", "aac_device"];

export function synthesizeProfileRevision(input: SynthesisInput): SynthesisOutput {
  const cmap = byConstruct(input.evidence);
  const fieldProvenance: Record<string, FieldProvenance> = {};
  const contradictions: Array<Record<string, unknown>> = [];
  const missingEvidence: Array<Record<string, unknown>> = [];
  const hypotheses: Array<Record<string, unknown>> = [];
  const limitations: string[] = [
    "Adult-reported evidence is observational and setting-bound; it never alters direct-performance placements or theta.",
    "Absence of evidence is recorded as a coverage gap, never as evidence of no need.",
  ];

  // ---- Rule A: placements come from the baseline revision, verbatim -------
  const base = input.baselineRevision;
  const academicPlacements = base ? { ...base.academicPlacements } : {};
  const prerequisiteGaps = base ? [...(base.prerequisiteGaps ?? [])] : [];
  if (base) {
    fieldProvenance["academicPlacements"] = provenance(
      answered(cmap.get("PLACEMENT") ?? []).concat(
        input.evidence.filter((e) => e.constructId.startsWith("PLACEMENT-")),
      ),
      "demonstrated",
    );
    if (fieldProvenance["academicPlacements"].evidenceIds.length === 0) {
      // Baseline revision exists but wasn't ledgered — cite the revision itself.
      fieldProvenance["academicPlacements"] = {
        evidenceIds: [base.id],
        evidenceKinds: ["direct_task"],
        sourceRoles: ["learner"],
        settings: [],
        confidence: 0.8,
        contradiction: "none",
        verification: "demonstrated",
      };
    }
  } else {
    missingEvidence.push({
      constructId: "PLACEMENT",
      domain: "academic_placement",
      reason: "insufficient_items",
      note: "No finalized adaptive baseline — placements are not_assessed, not defaulted.",
    });
    limitations.push("No direct adaptive baseline evidence: academic placements are not assessed.");
  }

  // ---- Strengths & interests (rule B) -------------------------------------
  const strengthsEv = answered(cmap.get("STR-01"));
  const strengths = valuesOf(strengthsEv);
  if (strengthsEv.length) fieldProvenance["synthesisProfile.strengths"] = provenance(strengthsEv, "reported");

  const interestsEv = answered(cmap.get("INT-01"));
  const interests = valuesOf(interestsEv);
  if (interestsEv.length) fieldProvenance["synthesisProfile.interestsAndMotivators"] = provenance(interestsEv, "reported");

  // ---- Communication profile ----------------------------------------------
  const comEv = answered(cmap.get("COM-01"));
  const comModeEv = answered(cmap.get("COM-MODE"));
  const iepComEv = answered(cmap.get("IEP-COMMUNICATION-SYSTEM"));
  const ctxLangEv = answered(cmap.get("CTX-01"));
  const allComEv = [...comEv, ...comModeEv, ...iepComEv];
  const expressiveForms = valuesOf(comEv);
  const aacAvailable =
    expressiveForms.some((f) => AAC_LABELS.includes(f)) ||
    valuesOf(comModeEv).includes("aac_device") ||
    iepComEv.length > 0;
  const communicationProfile = allComEv.length
    ? {
        expressiveForms,
        aacAvailable,
        bySetting: comEv.map((e) => ({
          setting: e.setting ?? "unspecified",
          forms: Array.isArray(e.value) ? e.value : [e.value],
          sourceRole: e.contributorRole,
        })),
        languageOfInstruction: valuesOf(ctxLangEv)[0],
      }
    : null;
  if (allComEv.length) {
    fieldProvenance["synthesisProfile.communicationProfile"] = provenance(
      allComEv,
      iepComEv.length ? "verified" : "reported",
    );
  }

  // ---- Contradiction scan on shared freq constructs (rule D) --------------
  for (const constructId of ["EF-01", "ADL-01", "ADL-02", "COM-03", "APA-01", "APA-02"]) {
    const evs = answered(cmap.get(constructId));
    if (evs.length < 2) continue;
    const indexed = evs
      .map((e) => ({ e, idx: FREQ_INDEX[String(e.value)] }))
      .filter((x) => x.idx !== undefined);
    if (indexed.length < 2) continue;
    const spread = Math.max(...indexed.map((x) => x.idx)) - Math.min(...indexed.map((x) => x.idx));
    if (spread >= 2) {
      contradictions.push({
        constructId,
        domain: evs[0].domain,
        summary: `Contributors reported meaningfully different frequencies for ${constructId} across settings — published as a range, not averaged.`,
        positions: indexed.map((x) => ({
          evidenceIds: [x.e.id],
          sourceRole: x.e.contributorRole,
          setting: x.e.setting,
          value: x.e.value,
        })),
        rule: "freq_spread_gte_2_publish_range",
        status: "explained_by_setting",
      });
      hypotheses.push({
        text: `${constructId} varies by setting — identify the conditions (supports, environment) behind the higher-frequency observations.`,
        evidenceIds: indexed.map((x) => x.e.id),
        testVia: "structured observation across settings",
      });
    }
  }

  // ---- Regulation / sensory supports --------------------------------------
  const regEv = [
    ...answered(cmap.get("REG-01")),
    ...answered(cmap.get("REG-02")),
    ...answered(cmap.get("REG-03")),
  ];
  const regulationSupports = valuesOf(regEv);
  if (regEv.length) fieldProvenance["synthesisProfile.regulationSupports"] = provenance(regEv, "reported");

  const senEv = [...answered(cmap.get("SEN-01")), ...answered(cmap.get("SEN-NOTES"))];
  const sensoryAccessNeeds = valuesOf(senEv);
  if (senEv.length) fieldProvenance["synthesisProfile.sensoryAccessNeeds"] = provenance(senEv, "reported");

  const triggerEv = answered(cmap.get("REG-TRIGGERS"));
  const contextualBarriers = valuesOf(triggerEv);
  if (triggerEv.length) fieldProvenance["synthesisProfile.contextualBarriers"] = provenance(triggerEv, "reported");

  // ---- Accommodations (rule B adults / rule C official) -------------------
  const accommodations: SynthesisOutput["accommodations"] = [];
  const seenAccommodation = new Set<string>();
  const pushAcc = (label: string, source: string, required: boolean, evs: PersistedEvidence[]) => {
    const key = `${label}`.toLowerCase();
    if (seenAccommodation.has(key)) {
      if (required) {
        const existing = accommodations.find((a) => a.accommodation.toLowerCase() === key);
        if (existing && !existing.required) {
          existing.required = true;
          existing.source = source;
        }
      }
      return;
    }
    seenAccommodation.add(key);
    accommodations.push({ source, accommodation: label, required, confidence: computeConfidence(evs, false) });
  };
  // Official first: required=true, never auto-faded (rule C).
  const iepAccEv = answered(cmap.get("IEP-ACCOMMODATIONS"));
  for (const label of valuesOf(iepAccEv)) pushAcc(label, "iep", true, iepAccEv);
  const teacherAccEv = [...answered(cmap.get("ACM-01"))];
  for (const label of valuesOf(teacherAccEv).filter((l) => l !== "None yet")) pushAcc(label, "teacher", false, teacherAccEv);
  const therapistAccEv = [...answered(cmap.get("ACM-02"))];
  for (const label of valuesOf(therapistAccEv)) pushAcc(label, "therapist", false, therapistAccEv);
  const parentAccEv = [...answered(cmap.get("ACM-KNOWN"))];
  for (const label of valuesOf(parentAccEv)) pushAcc(label, "parent", false, parentAccEv);
  const allAccEv = [...iepAccEv, ...teacherAccEv, ...therapistAccEv, ...parentAccEv];
  if (allAccEv.length) {
    fieldProvenance["accommodations"] = provenance(allAccEv, iepAccEv.length ? "verified" : "reported");
  }

  // ---- Access profile (rule B may adjust presentation, NEVER placement) ---
  const baseAccess = (base?.accessProfile ?? {}) as Record<string, unknown>;
  // D7: `languageComplexityLevel` is an ADULT language cap — kept only with
  // its adult source. A pre-D7 baseline stored its global θ band there with
  // no source; that is the baseline's measure, carried as baselineLanguageLevel
  // so it can never freeze a subject's language at the global band.
  const adultLanguageCap = hasAdultLanguageCap(baseAccess);
  const accessProfile: Record<string, unknown> = {
    readingAccessLevel: baseAccess.readingAccessLevel ?? "not_assessed",
    ...(adultLanguageCap
      ? {
          languageComplexityLevel: baseAccess.languageComplexityLevel,
          languageComplexitySource: baseAccess.languageComplexitySource,
        }
      : {}),
    baselineLanguageLevel:
      baseAccess.baselineLanguageLevel ??
      (adultLanguageCap ? undefined : baseAccess.languageComplexityLevel) ??
      "not_assessed",
    visualSupportLevel: baseAccess.visualSupportLevel ?? "light",
    audioSupportRequired: baseAccess.audioSupportRequired ?? false,
    responseMode: baseAccess.responseMode ?? "touch",
    choiceCountMax: baseAccess.choiceCountMax ?? 4,
    instructionChunkSize: baseAccess.instructionChunkSize ?? "medium",
    processingTimeMultiplier: baseAccess.processingTimeMultiplier ?? 1,
    requiresReadAloud: baseAccess.requiresReadAloud ?? false,
    requiresVisualSchedule: baseAccess.requiresVisualSchedule ?? false,
    requiresSensoryBreaks: baseAccess.requiresSensoryBreaks ?? false,
    requiresAAC: baseAccess.requiresAAC ?? false,
    reducedMotion: baseAccess.reducedMotion ?? false,
  };
  const accessEvidence: PersistedEvidence[] = [];

  const respEv = answered(cmap.get("ACC-RESPONSE"));
  if (respEv.length) {
    const mapped = RESPONSE_MODE_MAP[String(respEv[respEv.length - 1].value)];
    if (mapped) {
      accessProfile.responseMode = mapped;
      accessEvidence.push(...respEv);
    }
  }
  if (aacAvailable) {
    accessProfile.requiresAAC = true;
    accessEvidence.push(...allComEv);
  }
  const accLabels = valuesOf(allAccEv);
  if (accLabels.some((l) => READ_ALOUD_LABELS.some((r) => l.toLowerCase().includes(r.toLowerCase())))) {
    accessProfile.requiresReadAloud = true;
    accessProfile.audioSupportRequired = true;
    accessEvidence.push(...allAccEv);
  }
  if (accLabels.some((l) => SENSORY_BREAK_LABELS.some((r) => l.toLowerCase() === r.toLowerCase())) || valuesOf(regEv).includes("Movement breaks")) {
    accessProfile.requiresSensoryBreaks = true;
    accessEvidence.push(...regEv);
  }
  if (accLabels.some((l) => REDUCED_CHOICE_LABELS.includes(l))) {
    accessProfile.choiceCountMax = Math.min(Number(accessProfile.choiceCountMax) || 4, 3);
  }
  if (
    accLabels.some((l) => VISUAL_SUPPORT_LABELS.some((r) => l.toLowerCase() === r.toLowerCase())) ||
    valuesOf(regEv).some((l) => VISUAL_SUPPORT_LABELS.includes(l))
  ) {
    accessProfile.requiresVisualSchedule = true;
    if (accessProfile.visualSupportLevel === "none" || accessProfile.visualSupportLevel === "light") {
      accessProfile.visualSupportLevel = "moderate";
    }
  }
  if (accessEvidence.length) {
    fieldProvenance["accessProfile"] = provenance(
      [...new Map(accessEvidence.map((e) => [e.id, e])).values()],
      iepAccEv.length ? "verified" : "reported",
    );
  }

  // ---- Cognitive & learning profile ---------------------------------------
  const baseCognitive = (base?.cognitiveProfile ?? {}) as Record<string, unknown>;
  const cognitiveProfile: Record<string, unknown> = {
    attentionEnduranceMinutes: baseCognitive.attentionEnduranceMinutes ?? 15,
    workingMemorySupport: baseCognitive.workingMemorySupport ?? "none",
    taskInitiationSupport: baseCognitive.taskInitiationSupport ?? "none",
    cognitiveFlexibilitySupport: baseCognitive.cognitiveFlexibilitySupport ?? "none",
    frustrationTriggers: contextualBarriers,
    calmingStrategies: regulationSupports,
    motivationThemes: interests,
    specialInterests: interests,
  };
  if (regEv.length || triggerEv.length || interestsEv.length) {
    fieldProvenance["cognitiveProfile"] = provenance(
      [...regEv, ...triggerEv, ...interestsEv],
      "reported",
    );
  }

  // ---- Reported (unverified) context vs verified records (rule C) ---------
  const reportedContext: Array<Record<string, unknown>> = [];
  const reportedDiagEv = [...answered(cmap.get("HIS-DIAGNOSES")), ...answered(cmap.get("HIS-01")), ...answered(cmap.get("HIS-SERVICES"))];
  for (const e of reportedDiagEv) {
    const labels = Array.isArray(e.value) ? e.value : [e.value];
    for (const label of labels) {
      if (typeof label !== "string" || label === "Prefer not to say") continue;
      reportedContext.push({
        label,
        reportedByRole: e.contributorRole,
        evidenceIds: [e.id],
        verificationStatus: "unverified_report",
      });
    }
  }
  const iepCatEv = answered(cmap.get("IEP-CATEGORIES"));
  for (const e of iepCatEv) {
    const labels = Array.isArray(e.value) ? e.value : [e.value];
    for (const label of labels) {
      if (typeof label !== "string") continue;
      reportedContext.push({
        label,
        reportedByRole: "official",
        evidenceIds: [e.id],
        verificationStatus: "verified_official",
      });
    }
  }
  if (reportedDiagEv.length || iepCatEv.length) {
    fieldProvenance["synthesisProfile.reportedContext"] = provenance(
      [...reportedDiagEv, ...iepCatEv],
      iepCatEv.length ? "verified" : "reported",
    );
  }

  // ---- Declared and detected coverage gaps --------------------------------
  for (const e of input.evidence.filter((x) => x.knowledgeState)) {
    missingEvidence.push({
      constructId: e.constructId,
      domain: e.domain,
      reason: e.knowledgeState,
      declaredBy: e.contributorRole,
      evidenceIds: [e.id],
    });
  }
  for (const core of CORE_CONSTRUCTS) {
    const evs = cmap.get(core.id) ?? [];
    if (evs.length === 0) {
      missingEvidence.push({ constructId: core.id, domain: core.domain, reason: "no_contributor" });
    }
  }

  // ---- Per-domain evidence sufficiency ------------------------------------
  const domains = new Map<string, PersistedEvidence[]>();
  for (const e of input.evidence.filter((x) => !x.knowledgeState)) {
    const list = domains.get(e.domain) ?? [];
    list.push(e);
    domains.set(e.domain, list);
  }
  const evidenceSufficiency = [...domains.entries()].map(([domain, evs]) => {
    const roles = [...new Set(evs.map((e) => e.contributorRole))];
    const settings = new Set(evs.map((e) => e.setting).filter(Boolean));
    const hasDirect = evs.some((e) => e.evidenceKind === "direct_task" || e.evidenceKind === "official_iep_504");
    const level =
      roles.length >= 2 || hasDirect ? "sufficient" : roles.length === 1 ? "provisional" : "insufficient";
    return {
      domain,
      independentContexts: Math.max(settings.size, 1),
      contributorRoles: roles,
      hasDirectEvidence: hasDirect,
      recencyDays: null,
      level,
    };
  });
  for (const core of CORE_CONSTRUCTS) {
    if (!domains.has(core.domain)) {
      evidenceSufficiency.push({
        domain: core.domain,
        independentContexts: 0,
        contributorRoles: [],
        hasDirectEvidence: false,
        recencyDays: null,
        level: "not_assessed",
      });
    }
  }

  // ---- Learner voice (self-report — developmentally appropriate) ----------
  const voiceEv = answered(cmap.get("VOICE-EXIT"));
  const learnerVoice = voiceEv.flatMap((e) => {
    const v = (e.value ?? {}) as { feeling?: string | null; workedBest?: string[] };
    const entries: Array<Record<string, unknown>> = [];
    if (v.feeling) {
      entries.push({
        constructId: "VOICE-EXIT",
        quoteOrChoice: `How it felt: ${v.feeling}`,
        capturedVia: "exit_ticket",
        evidenceIds: [e.id],
      });
    }
    for (const w of v.workedBest ?? []) {
      entries.push({
        constructId: "VOICE-EXIT",
        quoteOrChoice: `What worked best: ${w}`,
        capturedVia: "choice",
        evidenceIds: [e.id],
      });
    }
    return entries;
  });
  if (voiceEv.length) {
    fieldProvenance["synthesisProfile.learnerVoice"] = provenance(voiceEv, "reported");
  }

  // ---- Contributor summary for provenance ---------------------------------
  const contributors = new Map<string, { role: ContributorRole; count: number }>();
  for (const e of input.evidence) {
    const key = `${e.contributorRole}:${e.contributorId ?? e.sourceAssessmentId}`;
    const cur = contributors.get(key) ?? { role: e.contributorRole, count: 0 };
    cur.count += 1;
    contributors.set(key, cur);
  }
  const evidenceProvenance = [...contributors.entries()].map(([key, v]) => ({
    source: v.role,
    detail: `${key}: ${v.count} evidence records (${SYNTHESIS_VERSION})`,
    at: input.now,
  }));

  const synthesisProfile = {
    communicationProfile,
    strengths,
    interestsAndMotivators: interests,
    regulationSupports,
    sensoryAccessNeeds,
    contextualBarriers,
    hypotheses,
    learnerVoice,
    contradictions,
    missingEvidence,
    evidenceSufficiency,
    limitations,
    reportedContext,
  };

  return {
    academicPlacements,
    accessProfile,
    cognitiveProfile,
    accommodations,
    prerequisiteGaps,
    synthesisProfile,
    fieldProvenance,
    evidenceProvenance,
    enrolledGrade: base?.enrolledGrade ?? input.enrolledGradeFallback ?? "unspecified",
    targetCurriculumGrade: base?.targetCurriculumGrade ?? input.enrolledGradeFallback ?? "unspecified",
    revisionReason: "evidence_synthesis",
    selectionRules: {
      synthesisVersion: SYNTHESIS_VERSION,
      latestCompletedPerContributor: true,
      placementsFrom: "baseline_revision_only",
      requiredAccommodationsFrom: "official_iep_504_only",
      contradictionPolicy: "retain_and_publish_range",
      missingEvidencePolicy: "declared_not_defaulted",
    },
  };
}
