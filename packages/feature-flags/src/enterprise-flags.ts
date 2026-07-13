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
  adaptiveBaselineV2: "AIVO_FEATURE_ADAPTIVE_BASELINE_V2",
  generatedLessons: "AIVO_FEATURE_GENERATED_LESSONS",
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
    adaptiveBaselineV2: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.adaptiveBaselineV2,
      false,
    ),
    generatedLessons: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.generatedLessons,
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
    defaultValue: false,
  },
  tutorSurfaceProtocol: {
    key: "tutorSurfaceProtocol",
    envVar: ENTERPRISE_FLAG_ENV_VARS.tutorSurfaceProtocol,
    label: "Tutor surface protocol",
    description:
      "Enables the structured tutor-response protocol with strict surface validation. Required for geometry / scratchpad workspaces.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  profileRecommendationsV2: {
    key: "profileRecommendationsV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.profileRecommendationsV2,
    label: "Profile recommendations v2",
    description:
      "Brain-svc recommendation pipeline that scores accommodations + special interests jointly.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  districtEnterpriseMode: {
    key: "districtEnterpriseMode",
    envVar: ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode,
    label: "District enterprise mode",
    description:
      "Activates district-scoped tenant routing, SSO / SCIM integration tabs, and the district admin reporting suite.",
    surface: "enterprise",
    riskBand: "high",
    defaultValue: false,
  },
  delegatedAdminRbacV2: {
    key: "delegatedAdminRbacV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.delegatedAdminRbacV2,
    label: "Delegated admin RBAC v2",
    description:
      "Turns on capability-based delegated-admin enforcement across identity-svc, BFF guards, and the unified admin shell. Enforcement owner: packages/security/src/flags.ts; this key mirrors that resolution (same env var).",
    surface: "enterprise",
    riskBand: "high",
    // Documents the non-production default. packages/security (and the
    // resolver above) default this ON when NODE_ENV=production; the
    // production configmap may still pin it explicitly.
    defaultValue: false,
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
      "Learner-facing emotion / focus / break-time companion. Surfaced inside the stage runtime.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  tutorAgenticMode: {
    key: "tutorAgenticMode",
    envVar: ENTERPRISE_FLAG_ENV_VARS.tutorAgenticMode,
    label: "Agentic tutor mode (eval-gated, all subjects)",
    description:
      "In-lesson tutor agent loop: the tutor observes each answer and may insert scaffolds, remediation, or breaks. Available for all 14 tutors via the runtime roster (apps/web-v2/lib/bff/agent-pilot.ts); deterministic player when off. Defaults OFF and must stay OFF for a tutor until that tutor passes the real-model eval gate — the all-14 tutor:behavior gate proves guard/ladder plumbing with a scripted model, not live decision quality.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  adaptiveBaselineV2: {
    key: "adaptiveBaselineV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.adaptiveBaselineV2,
    label: "Adaptive baseline v2 (server-authoritative)",
    description:
      "Routes the learner baseline through the server-authoritative adaptive session (assessment-svc /api/baseline/*): no client-owned item bank, render-safe items, server-side scoring, immutable bank snapshot, item-by-item selection. Replaces the fixed LLM-batch flow. Requires ASSESSMENT_SVC_URL. Defaults OFF; compare against the legacy flow before removing the fallback.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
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
};

export function listFlagMeta(): FlagMeta[] {
  return Object.values(ENTERPRISE_FLAG_META);
}
