const TRUTHY_VALUES = new Set(["1", "true", "yes", "on"]);
const FALSY_VALUES = new Set(["0", "false", "no", "off", ""]);

export function readBooleanFromSource(
  source: Record<string, string | undefined>,
  name: string,
  defaultValue: boolean,
): boolean {
  const raw = source[name];
  if (raw === undefined || raw === null) {
    return defaultValue;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (TRUTHY_VALUES.has(normalized)) {
    return true;
  }
  if (FALSY_VALUES.has(normalized)) {
    return false;
  }
  return defaultValue;
}

export function booleanFromEnv(name: string, defaultValue: boolean): boolean {
  const env = typeof process !== "undefined" && process?.env ? process.env : {};
  return readBooleanFromSource(env as Record<string, string | undefined>, name, defaultValue);
}

export const ENTERPRISE_FLAG_ENV_VARS = {
  problemSessionLedger: "AIVO_FEATURE_PROBLEM_SESSION_LEDGER",
  tutorSurfaceProtocol: "AIVO_FEATURE_TUTOR_SURFACE_PROTOCOL",
  profileRecommendationsV2: "AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2",
  districtEnterpriseMode: "AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE",
  delegatedAdminRbacV2: "ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2",
  sisSync: "AIVO_FEATURE_SIS_SYNC",
  lti13: "AIVO_FEATURE_LTI_13",
  dataGovernanceCenter: "AIVO_FEATURE_DATA_GOVERNANCE_CENTER",
  responsibleAiGuardrails: "AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS",
  advancedContentGenerators: "AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS",
  selfRegulationHub: "AIVO_FEATURE_SELF_REGULATION_HUB",
  tutorAgenticMode: "AIVO_FEATURE_TUTOR_AGENTIC_MODE",
  monitorAgenticMode: "AIVO_FEATURE_MONITOR_AGENTIC_MODE",
  adaptiveBaselineV2: "AIVO_FEATURE_ADAPTIVE_BASELINE_V2",
  generatedLessons: "AIVO_FEATURE_GENERATED_LESSONS",
  stageRealSpeechCapture: "AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE",
  legacyClientBaseline: "AIVO_FEATURE_LEGACY_CLIENT_BASELINE",
  evidenceProfileSynthesis: "AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS",
  // Role Home Framework rollout (design_handoff_home_experience doc 18). One
  // flag per implementation wave; the legacy home composition renders while a
  // wave is off, so rollback is "unset the var" with nothing on the read path
  // to migrate. Waves W1 (shared component kit) and W6 (a11y/l10n/VRT gates)
  // carry no runtime gate — W1 is a library the gated homes import, W6 is a
  // CI/QA stage — so they deliberately have no env var here.
  homeFrameworkW2: "AIVO_FEATURE_HOME_FRAMEWORK_W2",
  homeFrameworkW3: "AIVO_FEATURE_HOME_FRAMEWORK_W3",
  homeFrameworkW4: "AIVO_FEATURE_HOME_FRAMEWORK_W4",
  homeFrameworkW5: "AIVO_FEATURE_HOME_FRAMEWORK_W5",
} as const;

export type EnterpriseFlagKey = keyof typeof ENTERPRISE_FLAG_ENV_VARS;

export type EnterpriseFeatureFlags = Record<EnterpriseFlagKey, boolean>;

export function resolveEnterpriseFlags(
  source: Record<string, string | undefined> = typeof process !== "undefined" && process?.env
    ? (process.env as Record<string, string | undefined>)
    : {},
): EnterpriseFeatureFlags {
  return {
    problemSessionLedger: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.problemSessionLedger,
      false,
    ),
    tutorSurfaceProtocol: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.tutorSurfaceProtocol,
      false,
    ),
    profileRecommendationsV2: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.profileRecommendationsV2,
      false,
    ),
    districtEnterpriseMode: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode,
      false,
    ),
    // Enforcement owner: packages/security/src/flags.ts
    // (ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2 → identity-svc / admin guards).
    // This manifest key is a read-model of the SAME env var with the SAME
    // default semantics (ON in production, OFF elsewhere — see
    // loadAdminEnterpriseFlags) so the admin flag console reports the
    // enforced value instead of a stale duplicate.
    delegatedAdminRbacV2: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.delegatedAdminRbacV2,
      source.NODE_ENV === "production",
    ),
    sisSync: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.sisSync, false),
    lti13: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.lti13, false),
    dataGovernanceCenter: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.dataGovernanceCenter,
      false,
    ),
    responsibleAiGuardrails: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.responsibleAiGuardrails,
      false,
    ),
    advancedContentGenerators: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.advancedContentGenerators,
      false,
    ),
    selfRegulationHub: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.selfRegulationHub,
      false,
    ),
    tutorAgenticMode: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.tutorAgenticMode,
      false,
    ),
    monitorAgenticMode: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.monitorAgenticMode,
      false,
    ),
    // Default TRUE: this IS the shipped production onboarding baseline, so the
    // flag is a KILL-SWITCH, not a rollout gate. Defaulting it off meant any
    // environment that failed to mount the configmap silently locked out a
    // shipped feature (exactly the class of outage AIVO-P0-01 documented).
    adaptiveBaselineV2: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.adaptiveBaselineV2,
      true,
    ),
    generatedLessons: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.generatedLessons,
      false,
    ),
    stageRealSpeechCapture: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.stageRealSpeechCapture,
      false,
    ),
    legacyClientBaseline: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.legacyClientBaseline,
      false,
    ),
    evidenceProfileSynthesis: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.evidenceProfileSynthesis,
      true,
    ),
    homeFrameworkW2: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.homeFrameworkW2,
      false,
    ),
    homeFrameworkW3: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.homeFrameworkW3,
      false,
    ),
    homeFrameworkW4: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.homeFrameworkW4,
      false,
    ),
    homeFrameworkW5: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.homeFrameworkW5,
      false,
    ),
  };
}

/**
 * Process-wide snapshot resolved once at import time. Kept as a plain
 * delegation to {@link resolveEnterpriseFlags} so the snapshot and the
 * per-request resolver can never drift (the delegatedAdminRbacV2 default,
 * for example, is env-dependent).
 */
export const enterpriseFeatureFlags: EnterpriseFeatureFlags = resolveEnterpriseFlags();

/**
 * districtEnterpriseMode gate for route registration (tenant-svc district /
 * school / class / roster routes, admin-svc district- and school-overview +
 * reports, and the web `/admin/district` console).
 *
 * Semantics:
 *   - When AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE is set, the parsed value
 *     wins (same parsing as {@link resolveEnterpriseFlags}).
 *   - When it is UNSET, the gate is ON outside production (dev/test parity
 *     with the historically ungated district surfaces) and OFF in
 *     production, where the enterprise configmap must opt a deployment in
 *     (infra/k8s/base/enterprise/feature-flags-configmap.yaml — a staged
 *     rollout flag, `false` until a district deployment enables it).
 */
export function districtEnterpriseModeEnabled(
  source: Record<string, string | undefined> = typeof process !== "undefined" && process?.env
    ? (process.env as Record<string, string | undefined>)
    : {},
): boolean {
  const raw = source[ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode];
  if (raw === undefined || raw === null) {
    return source.NODE_ENV !== "production";
  }
  const flags = resolveEnterpriseFlags(source);
  return flags.districtEnterpriseMode;
}

// ---------------------------------------------------------------------------
// Sprint 12 — admin surface metadata. Pairs every flag with a human-
// readable label, description, and risk band so the platform-admin
// feature-flag UI can render a calm read-only inventory instead of
// guessing what AIVO_FEATURE_... env vars mean.
// ---------------------------------------------------------------------------

export type FlagRiskBand = "low" | "medium" | "high";

export interface FlagMeta {
  key: EnterpriseFlagKey;
  envVar: string;
  label: string;
  description: string;
  /** Where the flag's reach lives — used as the section heading. */
  surface: "ai" | "enterprise" | "integrations" | "ux";
  riskBand: FlagRiskBand;
  defaultValue: boolean;
}

export const ENTERPRISE_FLAG_META: Record<EnterpriseFlagKey, FlagMeta> = {
  problemSessionLedger: {
    key: "problemSessionLedger",
    envVar: ENTERPRISE_FLAG_ENV_VARS.problemSessionLedger,
    label: "Problem session ledger",
    description:
      "Persists every baseline / tutor / homework attempt into the problem-session ledger so cross-surface analytics can replay them.",
    surface: "enterprise",
    riskBand: "low",
    defaultValue: true,
  },
  tutorSurfaceProtocol: {
    key: "tutorSurfaceProtocol",
    envVar: ENTERPRISE_FLAG_ENV_VARS.tutorSurfaceProtocol,
    label: "Tutor surface protocol",
    description:
      "Enables the structured tutor-response protocol with strict surface validation. Required for geometry / scratchpad workspaces.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: true,
  },
  profileRecommendationsV2: {
    key: "profileRecommendationsV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.profileRecommendationsV2,
    label: "Profile recommendations v2",
    description:
      "Brain-svc recommendation pipeline that scores accommodations + special interests jointly.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: true,
  },
  districtEnterpriseMode: {
    key: "districtEnterpriseMode",
    envVar: ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode,
    label: "District enterprise mode",
    description:
      "Activates district-scoped tenant routing, SSO / SCIM integration tabs, and the district admin reporting suite.",
    surface: "enterprise",
    riskBand: "high",
    defaultValue: true,
  },
  delegatedAdminRbacV2: {
    key: "delegatedAdminRbacV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.delegatedAdminRbacV2,
    label: "Delegated admin RBAC v2",
    description:
      "identity-svc enforces per-admin capability grants (delegated_admin_grants: normalized, scoped to tenant/district/school, revocable, expirable) unioned with the static role→permission matrix on the district/school admin routes, with capability-based BFF guards and the unified admin shell resolving through packages/security/src/flags.ts (same env var). Grants are managed + audited via /api/admin/grants. Off → legacy coarse role gating only.",
    surface: "enterprise",
    riskBand: "high",
    defaultValue: true,
  },
  sisSync: {
    key: "sisSync",
    envVar: ENTERPRISE_FLAG_ENV_VARS.sisSync,
    label: "SIS sync",
    description: "Two-way roster sync with Clever / Classlink. When off, rostering is CSV-only.",
    surface: "integrations",
    riskBand: "high",
    defaultValue: false,
  },
  lti13: {
    key: "lti13",
    envVar: ENTERPRISE_FLAG_ENV_VARS.lti13,
    label: "LTI 1.3",
    description: "LTI 1.3 launch endpoints for embedding AIVO inside an LMS.",
    surface: "integrations",
    riskBand: "medium",
    defaultValue: false,
  },
  dataGovernanceCenter: {
    key: "dataGovernanceCenter",
    envVar: ENTERPRISE_FLAG_ENV_VARS.dataGovernanceCenter,
    label: "Data governance center",
    description: "DSAR / retention / data-inventory tooling under /admin/platform/compliance.",
    surface: "enterprise",
    riskBand: "low",
    // GA: shipped and enabled in production (feature-flags-configmap.yaml sets
    // AIVO_FEATURE_DATA_GOVERNANCE_CENTER=true). This metadata documents the
    // production default; the runtime resolver stays opt-in per environment.
    defaultValue: true,
  },
  responsibleAiGuardrails: {
    key: "responsibleAiGuardrails",
    envVar: ENTERPRISE_FLAG_ENV_VARS.responsibleAiGuardrails,
    label: "Responsible-AI guardrails",
    description:
      "Sprint 4 baseline safety gate, content-generation evaluator, and tutor warn-mode checks. Off → fail open.",
    surface: "ai",
    riskBand: "medium",
    // GA: shipped and enabled in production (configmap sets
    // AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS=true). Documents the production
    // default; the runtime resolver stays opt-in per environment.
    defaultValue: true,
  },
  advancedContentGenerators: {
    key: "advancedContentGenerators",
    envVar: ENTERPRISE_FLAG_ENV_VARS.advancedContentGenerators,
    label: "Advanced content generators",
    description:
      "Subject-specific generators (math word problems, science investigations, ELA passages). Off → use generic lesson generator.",
    surface: "ai",
    riskBand: "medium",
    // GA: shipped and enabled in production (configmap sets
    // AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS=true). Documents the production
    // default; the runtime resolver stays opt-in per environment.
    defaultValue: true,
  },
  selfRegulationHub: {
    key: "selfRegulationHub",
    envVar: ENTERPRISE_FLAG_ENV_VARS.selfRegulationHub,
    label: "Self-regulation hub",
    description:
      "Homework self-regulation hand-off: when ON, ai-svc's homework vision adapter forwards focus/step-planning signals to homework-svc (focus monitor, four-step engine, self-regulation recommender). The always-on calm corner and in-stage break tools are core UX and are NOT gated by this flag.",
    surface: "ux",
    riskBand: "low",
    defaultValue: true,
  },
  tutorAgenticMode: {
    key: "tutorAgenticMode",
    envVar: ENTERPRISE_FLAG_ENV_VARS.tutorAgenticMode,
    label: "Agentic tutor mode (eval-gated, all subjects)",
    description:
      "In-lesson tutor agent loop: the tutor observes each answer and may insert scaffolds, remediation, or breaks. Implemented for all 14 tutors (services/tutor-svc/src/agent + services/ai-svc/src/ai_svc/agent, session route /api/tutors/agent-session); deterministic player when off. Defaults OFF and must stay OFF until live-agent certification passes: production boot verification requires a sealed scorecard bound to the exact deployed image digests (AGENT_SCORECARD_PATH / AGENT_IMAGE_DIGEST) with every enabled tutor passing — the scripted all-14 behavior harness proves guard/ladder plumbing only, not live decision quality.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  monitorAgenticMode: {
    key: "monitorAgenticMode",
    envVar: ENTERPRISE_FLAG_ENV_VARS.monitorAgenticMode,
    label: "Agentic Main Brain monitor (scorecard-gated)",
    description:
      "Bounded LLM annotation layer over the deterministic Main Brain monitor (services/recommendation-svc/src/services/monitor-agent.ts): pre-fetched learner context only, strict output schema, proposal-only. Defaults OFF; with the flag on, shadow mode is the runtime ceiling until a passing production scorecard for monitor-agent@MONITOR_AGENT_VERSION exists in model_scorecards (CI gate scripts/check-model-scorecards.mjs blocks enabling without one). AIVO_MONITOR_AGENT_SHADOW=true forces observe-only canary mode. The deterministic monitor is always the availability floor.",
    surface: "ai",
    riskBand: "high",
    defaultValue: false,
  },
  adaptiveBaselineV2: {
    key: "adaptiveBaselineV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.adaptiveBaselineV2,
    label: "Adaptive baseline v2 (server-authoritative)",
    description:
      "Routes the learner baseline through the server-authoritative adaptive session (assessment-svc /api/baseline/*): no client-owned item bank, render-safe items, server-side scoring, immutable bank snapshot, item-by-item selection. ON in production (this IS the production onboarding baseline; the k8s configmap sets it). Acts as a kill-switch: OFF makes assessment-svc answer 503 feature_disabled and the web onboarding routes fall back to the legacy local baseline. Requires ASSESSMENT_SVC_URL.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: true,
  },
  generatedLessons: {
    key: "generatedLessons",
    envVar: ENTERPRISE_FLAG_ENV_VARS.generatedLessons,
    label: "Generated lesson scripts",
    description:
      "learning-svc serves LLM-generated leveled lesson scripts (with quality-gate retry) from the generated_lesson_scripts ledger instead of only authored templates. Off → authored templates only.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  stageRealSpeechCapture: {
    key: "stageRealSpeechCapture",
    envVar: ENTERPRISE_FLAG_ENV_VARS.stageRealSpeechCapture,
    label: "Learner Stage real speech capture",
    description:
      "Speak steps on the Learner Stage record real microphone audio instead of the designed simulated recording (2.2–2.6 s + waveform). Stays OFF until the guardian consent flow ships (docs/stage-implementation/ADR-003-known-gaps.md). The tap-to-continue fallback is permanent and never gated by this flag.",
    surface: "ux",
    riskBand: "high",
    defaultValue: false,
  },
  legacyClientBaseline: {
    key: "legacyClientBaseline",
    envVar: ENTERPRISE_FLAG_ENV_VARS.legacyClientBaseline,
    label: "Legacy client-authoritative baseline",
    description:
      "Re-enables the retired /api/assessments/adaptive-baseline/* routes (client-supplied item bank + client-scored correctness). OFF → the routes return 410 Gone and the server-authoritative /api/baseline/* path is the only baseline (ADR 0009 §5). Exists solely as a migration-window escape hatch.",
    surface: "enterprise",
    riskBand: "high",
    defaultValue: false,
  },
  evidenceProfileSynthesis: {
    key: "evidenceProfileSynthesis",
    envVar: ENTERPRISE_FLAG_ENV_VARS.evidenceProfileSynthesis,
    label: "Evidence-ledger profile synthesis",
    description:
      "assessment-svc materialises the assessment_evidence ledger + bundle snapshots and serves synthesized learner-adaptive-profile revisions with field-level provenance and human review (ADR 0009 §§1–3). Off → submissions still persist, but no synthesis runs.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: true,
  },
  homeFrameworkW2: {
    key: "homeFrameworkW2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.homeFrameworkW2,
    label: "Role home framework — parent (W2)",
    description:
      "Renders the recomposed parent home (context header → one state-driven primary action → ≤3-item priority inbox → progress story → quiet plan-usage meter, boards 1a/1b) instead of the legacy KPI-grid composition. Off → ParentHomeView renders unchanged.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  homeFrameworkW3: {
    key: "homeFrameworkW3",
    envVar: ENTERPRISE_FLAG_ENV_VARS.homeFrameworkW3,
    label: "Role home framework — learner (W3)",
    description:
      "Renders the learner home from REAL lesson state (current-lesson mission card + quest trail from lesson runs, density variants per accessibility profile, board 1c) instead of the static catalog copy. Off → the legacy static quest page renders.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  homeFrameworkW4: {
    key: "homeFrameworkW4",
    envVar: ENTERPRISE_FLAG_ENV_VARS.homeFrameworkW4,
    label: "Role home framework — teacher + therapist (W4)",
    description:
      "Renders the teacher and therapist work-queue homes (primary-action ladder, priority inbox, attention/watchlist rows with evidence freshness, boards 1d/1e); the 4-KPI strips retire from the homes and stay on Reports. Off → both legacy KPI-first homes render.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  homeFrameworkW5: {
    key: "homeFrameworkW5",
    envVar: ENTERPRISE_FLAG_ENV_VARS.homeFrameworkW5,
    label: "Role home framework — caregiver (W5)",
    description:
      "Renders the permission-first caregiver home (scope chip instead of the permanent access banner, leak-proof restricted states, board 1f) AND enforces the doc-08 grant policy: with multiple accepted grants nothing learner-scoped loads until the caregiver makes a deliberate pick. Off → the legacy banner+KPI home renders and the first grant auto-selects.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
};

export function listFlagMeta(): FlagMeta[] {
  return Object.values(ENTERPRISE_FLAG_META);
}
