/**
 * Session support plan + delivery ledger (Profile Visibility & Recap pack,
 * Oct 2026 — Prompt 1 §2/§3/§5).
 *
 * Owns three things for a lesson session, all keyed to the governing
 * profile outcome the prepare route already read (lookupGoverningProfile):
 *
 *   - the support PLAN: required / recommended / learner-selected supports
 *     (@aivo/pedagogy resolveSupportRequirements), judged against the
 *     served subject's constructs (canonical subject access policy);
 *   - the READINESS verdict: whether the chosen task + this client can
 *     deliver each support, with an honest verification level;
 *   - the DELIVERY ledger: validated client claims (presented / used /
 *     unavailable / restored). A required support reported unavailable makes
 *     every answer given meanwhile an ACCESS BARRIER (recorded in the
 *     existing access_barrier_events owner) — never a conceptual miss.
 *
 * Pure functions here; the routes own locking and persistence. Nothing in
 * this module scores, credits mastery or changes profile authority.
 */
import { accessBarrierEvents, lessonSupportDecisions, type GoverningProfileLookup } from "@aivo/db";
import {
  CLIENT_CAPABILITIES,
  evaluateSupportReadiness,
  requiredRenderFlags,
  resolveSupportRequirements,
  subjectAccessPolicyForTask,
  SUPPORT_CATALOG,
  SUPPORT_CONFORMANCE_POLICY_VERSION,
  SUPPORT_READINESS_VERSION,
  SUPPORT_REQUIREMENTS_VERSION,
  type AccessPlan,
  type ClientCapability,
  type ClientSupportDeliveryState,
  type ContractSupports,
  type LearnerSupportPreference,
  type ServedTaskSupportFacts,
  type SupportAuthority,
  type SupportKey,
  type SupportReadiness,
  type SupportUnavailableCause,
} from "@aivo/pedagogy";
import { learnerRenderSettings, type StoredSensoryProfile } from "@aivo/accessibility-contract";
import {
  RESPONSE_METHODS,
  withLearnerRenderSettings,
  withRequiredRenderFlags,
  type ClientCapabilities,
  type LessonSupportsWire,
  type RenderProfile,
  type SupportDeliveryReport,
} from "@aivo/lesson-shell";
import type { AccessBarrierKind } from "@aivo/aivo-intelligence-contracts";

export const SUPPORT_LEDGER_VERSION = "support-ledger/1" as const;

export interface SupportDeliveryEntry {
  state: ClientSupportDeliveryState;
  cause: SupportUnavailableCause | null;
  at: string;
  stepId: string | null;
  /** The plan revision the client reported under. */
  supportsRevision: number;
}

/** Persisted at session_data.lessonShell.supportLedger. Server state, never sent raw. */
export interface SessionSupportLedger {
  version: typeof SUPPORT_LEDGER_VERSION;
  /** Bumped whenever the plan in force changes (reconciliation). */
  revision: number;
  governingProfileStatus: "approved" | "none_on_file";
  profileRevisionId: string | null;
  /** The policy row the plan was judged under (brand subject slug). */
  subjectSlug: string | null;
  supports: ContractSupports;
  readiness: SupportReadiness;
  /** Latest validated client claim per support. */
  delivery: Partial<Record<SupportKey, SupportDeliveryEntry>>;
  /** REQUIRED supports currently reported unavailable (access barriers). */
  activeBarriers: SupportKey[];
  /** Capabilities the client declared at prepare (absent key = undeclared). */
  clientCapabilities: ClientCapabilities | null;
  /** Supports an adult attested they are providing at prepare. */
  adultAttestations: SupportKey[];
}

/** The authority vocabulary of the governing revision → support authority. */
function authorityOf(a: string): SupportAuthority {
  return (["iep", "therapist", "parent", "teacher", "baseline", "system"] as const).includes(a as never)
    ? (a as SupportAuthority)
    : "system";
}

/**
 * The learner's own stored accessibility preferences (learner_accessibility_prefs,
 * @aivo/accessibility-contract) → learner-selected supports. A false flag is
 * "not selected", never an "off" request: only an explicit choice could be.
 *
 * CC2 (audit CS1, CS3): the dyslexia font is read from the contract field
 * `dyslexiaFriendlyFont` (an older blob's `dyslexiaFont` too) and is the
 * `dyslexia_font` support, not larger text; the stored low-stimulation,
 * photosensitivity and CVI settings are the `low_stimulation` support. Both
 * come from the one shared rule, `learnerRenderSettings`.
 */
export function learnerPreferencesFromPrefs(prefs: unknown): LearnerSupportPreference[] {
  if (!prefs || typeof prefs !== "object") return [];
  const p = prefs as Record<string, unknown>;
  const settings = learnerRenderSettings(prefs);
  const on = (flag: string, token: string): LearnerSupportPreference[] => (p[flag] === true ? [{ token, preference: "on" }] : []);
  const off = (flag: string, token: string): LearnerSupportPreference[] => (p[flag] === true ? [{ token, preference: "off" }] : []);
  return [
    ...on("readAloud", "read_aloud"),
    ...off("audioOff", "read_aloud"),
    ...on("captionsAlwaysOn", "captions"),
    ...on("largeText", "large_text"),
    ...(settings.dyslexiaFont ? [{ token: "dyslexia_font", preference: "on" as const }] : []),
    ...(settings.lowStimulation ? [{ token: "low_stimulation", preference: "on" as const }] : []),
    ...on("highContrast", "high_contrast"),
    ...on("reducedMotion", "reduced_motion"),
    ...on("quietCelebration", "reduced_motion"),
    ...on("visualSupports", "visual_supports"),
    ...on("audioFirst", "audio_description"),
    ...on("shorterSteps", "chunking"),
    ...on("breakReminders", "breaks"),
    ...on("extraWaitTime", "extended_time"),
    ...on("extendedTime", "extended_time"),
    ...on("keyboardOptimized", "keyboard_input"),
    ...on("switchAccess", "switch_access"),
    ...on("switchScanning", "switch_access"),
    ...on("aacEnabled", "aac"),
    ...on("speechToText", "speech_to_text"),
  ];
}

/**
 * Resolve the support plan for one task. `none_on_file` resolves with no
 * required supports (honest baseline) — it is never presented as an
 * approved-profile plan.
 */
export function resolveSessionSupports(args: {
  lookup: Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>;
  tutorSlug: string;
  skillCode: string | null;
  activeAccommodations: readonly string[];
  accessPlan: Pick<AccessPlan, "audioSupport" | "visualSupport" | "stepSize" | "breakPolicy" | "responseMode"> | null;
  prefs: unknown;
}): { supports: ContractSupports; subjectSlug: string | null } {
  const row = subjectAccessPolicyForTask({ tutorSlug: args.tutorSlug, skillCode: args.skillCode });
  const required = (args.lookup.requiredAccommodationSources ?? []).map((r) => ({
    token: r.accommodation,
    authority: authorityOf(r.authority),
  }));
  const supports = resolveSupportRequirements({
    governingProfileStatus: args.lookup.status,
    required,
    activeAccommodations: args.activeAccommodations,
    accessPlan: args.accessPlan,
    learnerPreferences: learnerPreferencesFromPrefs(args.prefs),
    measuredConstructs: row?.defaultTaskConstructs ?? [],
    offeredResponseMethods: RESPONSE_METHODS,
    inapplicableSupports: row?.inapplicableSupports ?? [],
  });
  return { supports, subjectSlug: row?.slug ?? null };
}

/**
 * Required and construct-valid learner-selected supports' render flags
 * applied to the profile the client renders, then the learner's stored
 * settings (CC2: dyslexia font, low stimulation from the prefs and the
 * sensory profile, haptics, extra hints) through the shared
 * `learnerRenderSettings` rule.
 */
export function enforceRequiredRenderFlags(
  profile: RenderProfile,
  supports: ContractSupports,
  prefs?: unknown,
  sensory?: StoredSensoryProfile | null,
): RenderProfile {
  return withLearnerRenderSettings(
    requiredAndSelectedRenderFlags(profile, supports, prefs),
    learnerRenderSettings(prefs, sensory),
  );
}

function requiredAndSelectedRenderFlags(profile: RenderProfile, supports: ContractSupports, prefs?: unknown): RenderProfile {
  const selectedValidFlags = supports.requirements
    .filter((r) => r.level === "learner_selected" && r.taskValidity === "valid")
    .map((r) => SUPPORT_CATALOG[r.key]?.renderFlag)
    .filter((f): f is NonNullable<typeof f> => Boolean(f));
  const combinedFlags = [...new Set([...requiredRenderFlags(supports), ...selectedValidFlags])];
  const withFlags = withRequiredRenderFlags(profile, combinedFlags);
  const p = prefs && typeof prefs === "object" ? (prefs as Record<string, unknown>) : null;
  if (!p) return withFlags;
  const readAloudRequired = supports.requirements.some((r) => r.key === "read_aloud" && r.level === "required");
  if ((p.audioOff === true || p.muteAudio === true) && !readAloudRequired && withFlags.readAloudAuto) {
    return {
      ...withFlags,
      readAloudAuto: false,
      supports: withFlags.supports.filter((chip) => chip !== "Read aloud"),
    };
  }
  return withFlags;
}

/** The served task's support facts the readiness check needs. */
export function servedSupportFacts(args: {
  renderProfile: RenderProfile;
  /** The explainer storyboard travels with the lesson (narration cues ARE captions). */
  explainerServed: boolean;
  /** The described-narration variant was composed. */
  describedVariant: boolean;
}): ServedTaskSupportFacts {
  const rp = args.renderProfile;
  return {
    renderFlags: {
      readAloudAuto: rp.readAloudAuto,
      chunking: rp.chunking,
      reducedChoices: rp.reducedChoices,
      largeText: rp.largeText,
      visualsFirst: rp.visualsFirst,
      simplifiedCopy: rp.simplifiedCopy,
      breakReminders: rp.breakReminders,
      extraWaitTime: rp.extraWaitTime,
      reducedMotion: rp.reducedMotion,
      highContrast: rp.highContrast,
      switchScan: rp.switchScan,
      voiceSupport: rp.voiceSupport,
      dyslexiaFont: rp.dyslexiaFont === true,
      lowStimulation: rp.lowStimulation === true,
      firstThen: rp.firstThen === true,
      visualTimer: rp.visualTimer === true,
    },
    // The lesson shell accepts every response method on every step (D1);
    // a method switch never changes scoring.
    acceptedResponseMethods: RESPONSE_METHODS,
    includesMedia: args.explainerServed,
    mediaCaptioned: args.explainerServed,
    mediaDescribed: args.explainerServed && args.describedVariant,
    // The lesson shell has no timed items (movement and answers are never on a timer).
    hasTimedItems: false,
  };
}

export function newSupportLedger(args: {
  supports: ContractSupports;
  readiness: SupportReadiness;
  subjectSlug: string | null;
  profileRevisionId: string | null;
  clientCapabilities: ClientCapabilities | null;
  adultAttestations: SupportKey[];
  revision?: number;
}): SessionSupportLedger {
  return {
    version: SUPPORT_LEDGER_VERSION,
    revision: args.revision ?? 1,
    governingProfileStatus: args.supports.governingProfileStatus,
    profileRevisionId: args.profileRevisionId,
    subjectSlug: args.subjectSlug,
    supports: args.supports,
    readiness: args.readiness,
    delivery: {},
    activeBarriers: [],
    clientCapabilities: args.clientCapabilities,
    adultAttestations: args.adultAttestations,
  };
}

/** Capabilities the server could not verify for a required/recommended support. */
function capabilityReportRequested(readiness: SupportReadiness): ClientCapability[] {
  const caps = new Set<ClientCapability>();
  for (const s of readiness.supports) {
    if (s.state === "unknown" && SUPPORT_CATALOG[s.key].capability) caps.add(SUPPORT_CATALOG[s.key].capability!);
  }
  return [...caps].sort();
}

/** Learner-safe projection for PrepareLessonResponse.supports. No authority, no raw tokens. */
export function projectSupportsForClient(ledger: SessionSupportLedger): LessonSupportsWire {
  const byKey = new Map(ledger.readiness.supports.map((s) => [s.key, s] as const));
  return {
    requirementsVersion: SUPPORT_REQUIREMENTS_VERSION,
    readinessVersion: SUPPORT_READINESS_VERSION,
    policyVersion: SUPPORT_CONFORMANCE_POLICY_VERSION,
    revision: ledger.revision,
    governingProfileStatus: ledger.governingProfileStatus,
    readiness: {
      status: ledger.readiness.status,
      reasonCodes: ledger.readiness.reasonCodes,
      recoveryActions: ledger.readiness.recoveryActions,
    },
    supports: ledger.supports.requirements.map((r) => {
      const d = byKey.get(r.key);
      return {
        key: r.key,
        level: r.level,
        label: r.label,
        fadeable: false as const,
        taskValidity: r.taskValidity,
        state: d?.state ?? "unknown",
        route: d?.route ?? null,
        verification: d?.verification ?? "unverified",
        equivalent: d?.equivalent ?? null,
      };
    }),
    compatibleResponseMethods: ledger.supports.compatibleResponseMethods,
    capabilityReportRequested: capabilityReportRequested(ledger.readiness),
    unmappedRequiredSupport: ledger.supports.unmappedRequired.length > 0,
  };
}

/** Required support keys of the plan in force. */
export function requiredKeysOf(ledger: Pick<SessionSupportLedger, "supports">): SupportKey[] {
  return ledger.supports.requirements.filter((r) => r.level === "required").map((r) => r.key);
}

export interface DeliveryReportOutcome {
  ledger: SessionSupportLedger;
  /** The report targeted an older plan revision: recorded, not applied. */
  stale: boolean;
  /** The support is not part of this session's plan. */
  unknownSupport: boolean;
  changed: boolean;
}

/**
 * Apply ONE validated client claim to the ledger. A claim for a support the
 * plan does not contain is refused (the client cannot invent supports); a
 * claim made under an older plan revision is attributable but never applied
 * over the newer plan.
 */
export function applyDeliveryReport(ledger: SessionSupportLedger, report: SupportDeliveryReport, at: string): DeliveryReportOutcome {
  const inPlan = ledger.supports.requirements.some((r) => r.key === report.supportKey);
  if (!inPlan) return { ledger, stale: false, unknownSupport: true, changed: false };
  if (report.supportsRevision < ledger.revision) return { ledger, stale: true, unknownSupport: false, changed: false };
  const entry: SupportDeliveryEntry = {
    state: report.state,
    cause: report.cause ?? null,
    at,
    stepId: report.stepId ?? null,
    supportsRevision: report.supportsRevision,
  };
  const required = new Set(requiredKeysOf(ledger));
  const barriers = new Set(ledger.activeBarriers);
  if (report.state === "unavailable" && required.has(report.supportKey)) barriers.add(report.supportKey);
  if ((report.state === "restored" || report.state === "presented" || report.state === "used") && barriers.has(report.supportKey)) {
    barriers.delete(report.supportKey);
  }
  return {
    ledger: {
      ...ledger,
      delivery: { ...ledger.delivery, [report.supportKey]: entry },
      activeBarriers: [...barriers].sort(),
    },
    stale: false,
    unknownSupport: false,
    changed: true,
  };
}

/** Access-barrier vocabulary (@aivo/aivo-intelligence-contracts) for a reported cause. */
export function barrierKindFor(key: SupportKey, cause: SupportUnavailableCause | null): AccessBarrierKind {
  if (key === "aac" && (cause === "input_device_unavailable" || cause === null)) return "aac-unavailable";
  switch (cause) {
    case "tts_failed":
    case "audio_output_unavailable":
    case "media_failed":
      return "device-failure";
    case "speech_recognition_failed":
    case "recognition_ambiguous":
    case "input_device_unavailable":
      return "input-method-unavailable";
    case "network_failure":
      return "interruption";
    default:
      return "other";
  }
}

/** Append an access-barrier row (the existing owner; never a score, never an ability feature). */
export async function recordAccessBarrier(
  tx: any,
  args: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    key: SupportKey;
    cause: SupportUnavailableCause | null;
    responseMode: string | null;
    excludedEvidenceIds: string[];
    note: string;
    at: Date;
  },
): Promise<void> {
  await tx.insert(accessBarrierEvents).values({
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    sessionId: args.sessionId,
    sourceContext: "lesson",
    barrierKind: barrierKindFor(args.key, args.cause),
    responseMode: args.responseMode,
    excludedEvidenceIds: args.excludedEvidenceIds,
    note: args.note,
    occurredAt: args.at,
  });
}

export type SupportDecisionBoundary = "prepare" | "resume" | "reconcile";

/** REQUIRED supports the readiness evaluation could not deliver. */
export function unavailableRequiredKeys(readiness: SupportReadiness): SupportKey[] {
  return readiness.supports.filter((d) => d.level === "required" && d.state === "unavailable").map((d) => d.key);
}

/**
 * Append the decision record of one readiness evaluation (0335). A refusal
 * at prepare has no session, so this row is the only durable trace adults
 * can see. Recording never blocks or fails the learner's lesson: a write
 * failure is logged (the refusal itself still reaches the learner).
 */
export async function recordSupportDecision(
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    lessonSessionId: string | null;
    tutorSlug: string;
    boundary: SupportDecisionBoundary;
    ledger: SessionSupportLedger;
    log?: { warn: (o: unknown, m: string) => void };
  },
): Promise<void> {
  const { ledger } = args;
  try {
    await db.insert(lessonSupportDecisions).values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      lessonSessionId: args.lessonSessionId,
      tutorSlug: args.tutorSlug,
      subjectKey: ledger.subjectSlug,
      boundary: args.boundary,
      status: ledger.readiness.status,
      requiredKeys: requiredKeysOf(ledger),
      unavailableKeys: unavailableRequiredKeys(ledger.readiness),
      reasonCodes: ledger.readiness.reasonCodes,
      recoveryActions: ledger.readiness.recoveryActions,
      profileStatus: ledger.governingProfileStatus,
      profileRevisionId: ledger.profileRevisionId,
      supportsRevision: ledger.revision,
      readinessVersion: ledger.readiness.version,
      policyVersion: ledger.readiness.policyVersion,
    });
  } catch (err) {
    args.log?.warn({ event: "lesson_shell.support_decision_not_recorded", boundary: args.boundary, err }, "support decision record write failed");
  }
}

/** Normalize an optional client capability declaration to the declared vocabulary. */
export function capabilitiesOrNull(raw: unknown): ClientCapabilities | null {
  if (!raw || typeof raw !== "object") return null;
  const out: ClientCapabilities = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "boolean" && (CLIENT_CAPABILITIES as readonly string[]).includes(k)) (out as Record<string, boolean>)[k] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Adult attestations are honoured only from an adult caller; anything else is ignored. */
export function attestationsFor(raw: unknown, callerRole: string | null | undefined): SupportKey[] {
  const role = String(callerRole ?? "").toUpperCase();
  const adult = role !== "" && role !== "LEARNER" && role !== "STUDENT" && role !== "SERVICE";
  if (!adult || !Array.isArray(raw)) return [];
  return [...new Set(raw.filter((k): k is SupportKey => typeof k === "string" && k in SUPPORT_CATALOG))].sort();
}

export interface ShellSupportReconciliation {
  renderProfile: RenderProfile;
  ledger: SessionSupportLedger;
  /** The plan in force changed (revision bumped). */
  changed: boolean;
  profileRevisionChanged: boolean;
}

/**
 * Safe-boundary reconciliation (resume / reconcile route, P12): re-resolve the
 * plan from the CURRENT governing outcome. When it differs, the revision is
 * bumped, the new required render flags are applied to the session's render
 * profile, and delivery claims made under the old plan stay in the ledger
 * history (they are not re-applied to the new plan). Saved work is untouched.
 */
export function reconcileShellSupports(args: {
  previous: SessionSupportLedger | null;
  renderProfile: RenderProfile;
  lookup: Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>;
  tutorSlug: string;
  skillCode: string | null;
  activeAccommodations: readonly string[];
  accessPlan: Pick<AccessPlan, "audioSupport" | "visualSupport" | "stepSize" | "breakPolicy" | "responseMode"> | null;
  prefs: unknown;
  clientCapabilities: ClientCapabilities | null;
  adultAttestations: SupportKey[];
  explainerServed: boolean;
  describedVariant: boolean;
}): ShellSupportReconciliation {
  const { supports, subjectSlug } = resolveSessionSupports(args);
  const profileRevisionId = args.lookup.status === "approved" ? args.lookup.revision.id : null;
  const renderProfile = enforceRequiredRenderFlags(args.renderProfile, supports, args.prefs);
  const capabilities = args.clientCapabilities ?? args.previous?.clientCapabilities ?? null;
  const attestations = args.adultAttestations.length > 0 ? args.adultAttestations : (args.previous?.adultAttestations ?? []);
  const readiness = reevaluateReadiness({
    supports,
    renderProfile,
    explainerServed: args.explainerServed,
    describedVariant: args.describedVariant,
    clientCapabilities: capabilities,
    adultAttestations: attestations,
  });
  const prev = args.previous;
  const profileRevisionChanged = prev ? prev.profileRevisionId !== profileRevisionId : false;
  const changed = !prev || prev.supports.fingerprint !== supports.fingerprint || profileRevisionChanged;
  if (!changed && prev) {
    return {
      renderProfile,
      ledger: { ...prev, readiness, clientCapabilities: capabilities, adultAttestations: attestations },
      changed: false,
      profileRevisionChanged: false,
    };
  }
  const ledger = newSupportLedger({
    supports,
    readiness,
    subjectSlug,
    profileRevisionId,
    clientCapabilities: capabilities,
    adultAttestations: attestations,
    revision: (prev?.revision ?? 0) + 1,
  });
  // Barriers of supports still REQUIRED under the new plan carry over: a
  // reconnect does not certify that a failed device now works.
  const stillRequired = new Set(requiredKeysOf(ledger));
  ledger.activeBarriers = (prev?.activeBarriers ?? []).filter((k) => stillRequired.has(k));
  ledger.delivery = prev?.delivery ?? {};
  return { renderProfile, ledger, changed: true, profileRevisionChanged };
}

export interface SupportUndeliverableRefusal {
  code: "support_undeliverable";
  missingSupports: SupportKey[];
  adultReason: string;
}

/**
 * B6.7: When a confirmed required support whose delivery requires an explicit
 * client capability (`first_then`, `visual_timer`) cannot be delivered by an
 * older client, produce a typed `support_undeliverable` refusal with an
 * adult-facing explanation (never silently omit a required support).
 */
export function supportUndeliverableRefusal(readiness: SupportReadiness): SupportUndeliverableRefusal | null {
  if (readiness.status !== "blocked_recoverable") return null;
  const missingSupports = readiness.supports
    .filter(
      (s) =>
        s.level === "required" &&
        s.state === "unavailable" &&
        s.reasonCode === "client_capability_missing" &&
        SUPPORT_CATALOG[s.key]?.requireDeclaredCapability === true,
    )
    .map((s) => s.key);
  if (missingSupports.length === 0) return null;
  const labels = missingSupports.map((k) => SUPPORT_CATALOG[k].label).join(" and ");
  return {
    code: "support_undeliverable",
    missingSupports,
    adultReason: `This app version cannot deliver the learner's required ${labels} support. Update the app or open this lesson on the web so the lesson can start with every required support active.`,
  };
}

/** Re-evaluate readiness for an existing ledger (reconcile / resume). */
export function reevaluateReadiness(args: {
  supports: ContractSupports;
  renderProfile: RenderProfile;
  explainerServed: boolean;
  describedVariant: boolean;
  clientCapabilities: ClientCapabilities | null;
  adultAttestations: SupportKey[];
}): SupportReadiness {
  return evaluateSupportReadiness({
    supports: args.supports,
    served: servedSupportFacts({
      renderProfile: args.renderProfile,
      explainerServed: args.explainerServed,
      describedVariant: args.describedVariant,
    }),
    clientCapabilities: args.clientCapabilities,
    adultAttestations: args.adultAttestations,
  });
}
