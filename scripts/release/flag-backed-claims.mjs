/**
 * Flag-backed public claims table (PR1 — release blocker B2 / B7).
 *
 * Maps capability claims to the exact production feature flags they require
 * in `infra/k8s/base/enterprise/feature-flags-configmap.yaml` and
 * `infra/helm/aivo-service/values-production-learning-svc.yaml`.
 *
 * When a public surface makes a positive claim whose required production flags
 * are OFF, `scripts/check-public-claims.mjs` fails the gate (P1) unless the
 * line is an explicit denial or future/planned disclosure.
 */
import fs from "node:fs";
import path from "node:path";

const ENTERPRISE_FLAGS_REL = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
const PROD_LEARNING_VALUES_REL = "infra/helm/aivo-service/values-production-learning-svc.yaml";

/**
 * Parse simple `KEY: "value"` / `KEY: value` YAML lines from our ConfigMap and
 * Helm values files without external dependencies.
 */
export function parseYamlKeyValues(text) {
  const out = {};
  for (const rawLine of text.split("\n")) {
    const line = rawLine.replace(/#.*$/, "");
    const m = /^\s+([A-Z][A-Z0-9_]{2,})\s*:\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))\s*$/.exec(line);
    if (!m) continue;
    out[m[1]] = (m[2] ?? m[3] ?? m[4] ?? "").trim();
  }
  return out;
}

/**
 * Read the effective production flags for flag-backed claim evaluation.
 * Production learning-svc values override the shared enterprise ConfigMap.
 */
export function loadProductionFlags(root) {
  const flags = {};
  for (const relPath of [ENTERPRISE_FLAGS_REL, PROD_LEARNING_VALUES_REL]) {
    const abs = path.join(root, relPath);
    if (!fs.existsSync(abs)) continue;
    Object.assign(flags, parseYamlKeyValues(fs.readFileSync(abs, "utf8")));
  }
  return flags;
}

/**
 * Canonical table mapping each flag-backed public claim to:
 *  - `id`: stable claim identifier
 *  - `requiredFlags`: map of env flag key -> required production value (exact match)
 *  - `patterns`: positive public-copy regexes that make this claim
 *  - `description`: human-readable explanation for findings
 */
export const FLAG_BACKED_CLAIMS = [
  {
    id: "generated-ai-lessons",
    description: "Personalized / AI-generated lessons require AIVO_FEATURE_GENERATED_LESSONS=true and AIVO_LESSON_SCRIPT_MODE=llm_required",
    requiredFlags: {
      AIVO_FEATURE_GENERATED_LESSONS: "true",
      AIVO_LESSON_SCRIPT_MODE: "llm_required",
    },
    patterns: [
      /\bpersonalized AI lessons\b/i,
      /\bAI-generated lessons\b/i,
      /\bcustom AI lessons\b/i,
    ],
  },
  {
    id: "special-interest-lessons",
    description: "Interest-themed generated lessons require generated lessons to be enabled in production",
    requiredFlags: {
      AIVO_FEATURE_GENERATED_LESSONS: "true",
      AIVO_LESSON_SCRIPT_MODE: "llm_required",
    },
    patterns: [
      /\bspecial interests\s*\(like trains or dinosaurs!?\)/i,
      /\bconnects math and reading to special interests\b/i,
    ],
  },
  {
    id: "iep-built-lessons",
    description: "Automatically differentiating or mapping every lesson to IEP goals requires generated lessons & IEP canonical cutover",
    requiredFlags: {
      AIVO_FEATURE_GENERATED_LESSONS: "true",
      AIVO_FEATURE_IEP_CANONICAL_CUTOVER: "true",
    },
    patterns: [
      /\bautomatically differentiate instruction for every IEP\b/i,
      /\baligns every session to IEP goals\b/i,
      /\bmaps each session to IEP goals\b/i,
    ],
  },
  {
    id: "offline-learning-packages",
    description: "Offline saved lessons require AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES=true",
    requiredFlags: {
      AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES: "true",
    },
    patterns: [
      /\bno internet,\s*your saved lesson still works\b/i,
      /\boffline lessons? (?:work|available|included)\b/i,
    ],
  },
  {
    id: "speech-practice-fluency",
    description: "Live speech practice and speech fluency metrics require AIVO_FEATURE_LEARNER_VOICE=true and AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE=true",
    requiredFlags: {
      AIVO_FEATURE_LEARNER_VOICE: "true",
      AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE: "true",
    },
    patterns: [
      /\bspeech fluency\b/i,
    ],
  },
  {
    id: "whole-learner-sel",
    description: "Social-emotional learning (SEL) lessons require AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL=true",
    requiredFlags: {
      AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL: "true",
    },
    patterns: [
      /\bsocial-emotional learning\s+(?:lessons?|curriculum|modules?|sessions?|programs?|activities|included|available)\b/i,
      /\bSEL\s+(?:lessons?|curriculum|modules?|sessions?|programs?|activities)\b/i,
    ],
  },
  {
    id: "lesson-explainer-video",
    description: "Generated explainer videos require AIVO_FEATURE_LESSON_EXPLAINERS=true",
    requiredFlags: {
      AIVO_FEATURE_LESSON_EXPLAINERS: "true",
    },
    patterns: [
      /\bmultimodal micro-sprints\b/i,
      /\bAI-generated video lessons?\b/i,
    ],
  },
  {
    id: "focus-addon-and-pad-deposits",
    description: "Aivo Focus add-on offers and Aivo Pad deposits require AIVO_FEATURE_FOCUS_SESSIONS=true and AIVO_FEATURE_FOCUS_MANAGED_ANDROID=true",
    requiredFlags: {
      AIVO_FEATURE_FOCUS_SESSIONS: "true",
      AIVO_FEATURE_FOCUS_MANAGED_ANDROID: "true",
    },
    patterns: [
      /\breserve with a refundable\b/i,
      /\bworks with every Aivo plan\b/i,
    ],
  },
  {
    id: "lms-integrations-live",
    description: "Live LTI 1.3 / Google Classroom / Canvas sync requires AIVO_FEATURE_LTI_13=true and AIVO_FEATURE_CLASSROOM_SYNC=true",
    requiredFlags: {
      AIVO_FEATURE_LTI_13: "true",
      AIVO_FEATURE_CLASSROOM_SYNC: "true",
    },
    patterns: [
      /\b(?:Google Classroom|Canvas|LTI\s*1\.3)\b[^.\n]{0,40}\b(?:available now|included today|ready today|syncs automatically)\b/i,
    ],
  },
  {
    id: "data-residency-options",
    description: "Multi-region data residency options require multi-region deployment beyond single US region",
    requiredFlags: {
      AIVO_FEATURE_MULTI_REGION_RESIDENCY: "true",
    },
    patterns: [
      /\bdata-residency assurances\b/i,
      /\bresidency options\b/i,
    ],
  },
];

/**
 * Evaluate which required flags are unmet in the loaded production flags map.
 */
export function unmetFlagsForClaim(claim, prodFlags) {
  const unmet = [];
  for (const [key, expected] of Object.entries(claim.requiredFlags)) {
    const actual = prodFlags[key] ?? "<unset>";
    if (actual !== expected) {
      unmet.push(`${key}=${actual} (needs ${expected})`);
    }
  }
  return unmet;
}

const PLANNED_OR_DENIAL_RE =
  /\b(do(es)? not|don['’]t|never|not yet|not available|unavailable|coming soon|planned|preview|waitlist|when enabled|where enabled|dark launch|disabled|off in production|pilot illustration|illustrative)\b/i;

/**
 * Scan one line of public copy against all flag-backed claims whose required
 * production flags are currently OFF.
 */
export function scanFlagBackedClaims(line, prodFlags) {
  if (!line || PLANNED_OR_DENIAL_RE.test(line)) return [];
  const findings = [];
  for (const claim of FLAG_BACKED_CLAIMS) {
    const unmet = unmetFlagsForClaim(claim, prodFlags);
    if (unmet.length === 0) continue;
    for (const re of claim.patterns) {
      const m = re.exec(line);
      if (m) {
        findings.push({
          claimId: claim.id,
          severity: "P1",
          matched: m[0],
          unmet,
          message: `flag-backed claim "${claim.id}" matched "${m[0]}" while production flags are off: ${unmet.join(", ")}`,
        });
        break;
      }
    }
  }
  return findings;
}
