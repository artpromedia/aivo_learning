/**
 * Flag-backed public claims table (PR1 — release blocker B2 / B7).
 *
 * Maps public capabilities to the checked-in production flags, routing
 * configuration and model-serving evidence they require.
 *
 * When a public surface makes a positive claim whose required production flags
 * are OFF, `scripts/check-public-claims.mjs` fails the gate (P1) unless the
 * line is an explicit denial or future/planned disclosure.
 */
import fs from "node:fs";
import path from "node:path";
import { deniedAt } from "./public-scope-claims.mjs";

const ENTERPRISE_FLAGS_REL = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
const PROD_LEARNING_VALUES_REL = "infra/helm/aivo-service/values-production-learning-svc.yaml";
const HELM_VALUES = "infra/helm/aivo-service";
const WEB_SHOP_REL = "infra/k8s/web/base/web-shop.yaml";
// The web app (marketing, parent and learner pages) reads its own flag
// ConfigMap, which the production web overlay patches.
const WEB_FLAGS_REL = "infra/k8s/web/base/feature-flags-configmap.yaml";
const WEB_PROD_OVERLAY_REL = "infra/k8s/web/overlays/production/kustomization.yaml";
const WEB_FLAGS_CONFIGMAP = "aivo-web-flags";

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
 * The `/data/<KEY>` values the production web overlay sets on the web flag
 * ConfigMap, read from its one-line JSON-patch ops
 * (`- { op: replace, path: /data/KEY, value: "v" }`). Ops on any other target,
 * and `remove` ops, are not values and are left out.
 */
export function parseWebOverlayFlagPatches(text) {
  const out = {};
  let inWebFlags = false;
  for (const rawLine of text.split("\n")) {
    // Every `- target:` opens a new patch; only the one-line web-flags target counts.
    const target = /^\s*-\s*target:(.*)$/.exec(rawLine);
    if (target) {
      const inline = /^\s*\{([^}]*)\}\s*$/.exec(target[1]);
      inWebFlags = Boolean(inline)
        && /\bkind:\s*ConfigMap\b/.test(inline[1])
        && new RegExp(`\\bname:\\s*${WEB_FLAGS_CONFIGMAP}\\b`).test(inline[1]);
      continue;
    }
    if (!inWebFlags) continue;
    const op = /^\s*-\s*\{\s*op:\s*(?:replace|add)\s*,\s*path:\s*\/data\/([A-Za-z0-9_]+)\s*,\s*value:\s*(?:"([^"]*)"|'([^']*)'|([^\s}]+))\s*\}\s*$/.exec(rawLine);
    if (op) out[op[1]] = op[2] ?? op[3] ?? op[4] ?? "";
  }
  return out;
}

/**
 * Read the effective production flags for flag-backed claim evaluation.
 * Production learning-svc values override the shared enterprise ConfigMap.
 */
export function loadProductionFlags(root) {
  const flags = {};
  const readFlags = (rel) => {
    const file = path.join(root, rel);
    return fs.existsSync(file) ? parseYamlKeyValues(fs.readFileSync(file, "utf8")) : {};
  };
  // Production learning-svc values override the shared enterprise ConfigMap.
  for (const relPath of [ENTERPRISE_FLAGS_REL, PROD_LEARNING_VALUES_REL]) {
    Object.assign(flags, readFlags(relPath));
  }
  // The web ConfigMap governs the pages that carry public copy. Where it and
  // the backend disagree, the stricter value wins: a claim is backed only when
  // every surface that serves it has the feature on.
  const overlayFile = path.join(root, WEB_PROD_OVERLAY_REL);
  const webFlags = {
    ...readFlags(WEB_FLAGS_REL),
    ...(fs.existsSync(overlayFile) ? parseWebOverlayFlagPatches(fs.readFileSync(overlayFile, "utf8")) : {}),
  };
  for (const [key, value] of Object.entries(webFlags)) {
    if (!(key in flags) || (flags[key] === "true" && value !== "true")) flags[key] = value;
  }
  const shared = readFlags(`${HELM_VALUES}/values-production.yaml`);
  const ai = { ...shared, ...readFlags(`${HELM_VALUES}/values-production-ai-svc.yaml`) };
  for (const [key, value] of Object.entries(ai)) {
    if (/^AIVO_SELF_HOSTED_|^AIVO_(AI_KILL_SWITCH|MODEL_GATEWAY_URL|WORKLOAD_TOKEN_FILE)$/.test(key)) flags[key] = value;
  }
  const gateway = readFlags(`${HELM_VALUES}/values-production-model-serving-svc.yaml`);
  for (const [key, value] of Object.entries(gateway)) {
    if (/^AIVO_MODEL_(KILL_SWITCH$|RUNTIME_)/.test(key)) flags[key] = value;
  }
  const truthRel = "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json";
  const truthPath = path.join(root, truthRel);
  if (fs.existsSync(truthPath)) {
    const bindings = JSON.parse(fs.readFileSync(truthPath, "utf8")).productionPromotionStatus?.activeTrafficBindings;
    if (Number.isInteger(bindings)) flags.activeTrafficBindings = bindings;
  }
  const shopPath = path.join(root, WEB_SHOP_REL);
  if (fs.existsSync(shopPath)) {
    const shop = fs.readFileSync(shopPath, "utf8");
    const commerce = /^\s*- name: AIVO_COMMERCE_LIVE\s*\r?\n\s*value:\s*["']?(true|false)["']?\s*$/m.exec(shop);
    if (commerce) flags.AIVO_COMMERCE_LIVE = commerce[1];
  }
  return flags;
}

const OFF_VALUES = new Set(["", "0", "false", "off", "no"]);
const HOMEWORK_CHAT_MODELS = ["aivo-tutor", "aivo-educore", "aivo-reasoner"];
const csv = (value) => (value ?? "").split(",").map((item) => item.trim());

// Homework image and PDF OCR and the chat route require owned serving. A
// hosted pilot or a tenant-limited owned rollout cannot support public copy.
function ownedHomeworkBlockers(flags, models) {
  const blockers = [];
  if (flags.AIVO_SELF_HOSTED_FIRST && OFF_VALUES.has(flags.AIVO_SELF_HOSTED_FIRST.toLowerCase())) {
    blockers.push("AIVO_SELF_HOSTED_FIRST disables owned routing");
  }
  if (!OFF_VALUES.has((flags.AIVO_AI_KILL_SWITCH ?? "").toLowerCase())) blockers.push("AIVO_AI_KILL_SWITCH is engaged");
  if (!flags.AIVO_MODEL_GATEWAY_URL || !flags.AIVO_WORKLOAD_TOKEN_FILE) blockers.push("owned gateway routing or workload identity is unset");
  if (!(flags.activeTrafficBindings > 0)) blockers.push("no active model traffic binding is recorded");
  const served = csv(flags.AIVO_SELF_HOSTED_MODELS);
  const killed = csv(flags.AIVO_MODEL_KILL_SWITCH);
  const modelAvailable = models.some((model) => {
    const suffix = model.slice("aivo-".length).toUpperCase();
    const tenants = flags[`AIVO_SELF_HOSTED_TENANTS_AIVO_${suffix}`] || flags.AIVO_SELF_HOSTED_TENANTS || "*";
    const rollout = flags[`AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_${suffix}`] || flags.AIVO_SELF_HOSTED_ROLLOUT_PERCENT || "100";
    return (served.includes(model) || flags.AIVO_SELF_HOSTED_DEFAULT_MODEL === model)
      && !killed.includes(model)
      && Boolean(flags[`AIVO_MODEL_RUNTIME_AIVO_${suffix}_URL`])
      && tenants === "*" && /^[+-]?\d+$/.test(rollout) && Number(rollout) >= 100;
  });
  if (!modelAvailable) blockers.push(`no routed, enabled production runtime for ${models.join(" / ")} with full tenant rollout`);
  return blockers;
}

/**
 * Canonical table mapping each flag-backed public claim to:
 *  - `id`: stable claim identifier
 *  - `requiredFlags`: map of env flag key -> required production value (exact match)
 *  - `blockers`: optional check for capabilities with additional routing prerequisites
 *  - `patterns`: positive public-copy regexes that make this claim
 *  - `description`: human-readable explanation for findings
 */
export const FLAG_BACKED_CLAIMS = [
  {
    id: "shop-live-checkout",
    description: "Retail checkout requires AIVO_COMMERCE_LIVE=true and the Shop's live configuration check",
    requiredFlags: { AIVO_COMMERCE_LIVE: "true" },
    patterns: [
      /\b(?:the )?(?:Aivo )?Shop checkout is (?:now )?(?:live|open|available)\b/i,
      /\b(?:buy|order|purchase) (?:it )?now (?:from|at|in) the Aivo Shop\b/i,
    ],
  },
  {
    id: "homework-photo-and-pdf-reading",
    description: "Reading homework photos or PDFs requires an owned vision model that serves production traffic",
    requiredFlags: {},
    blockers: (flags) => ownedHomeworkBlockers(flags, ["aivo-vision"]),
    patterns: [
      /\bhomework (?:helper|help|support)\b[^.!?]{0,40}\b(?<action>reads?|reading|extracts?|scans?|interprets?)\b[^.!?]{0,28}\b(?:photos?|pictures?|images?|PDFs?)\b/di,
      /\b(?:snaps?|takes?|uploads?|scans?|reads?|reads? from)\b[^.!?]{0,70}\b(?:photos?|pictures?|images?|PDFs?)\b[^.!?]{0,36}\b(?:homework|worksheets?)\b/i,
      /\b(?:uploads?|reads?|scans?|extracts?)\b[^.!?]{0,32}\b(?:homework|worksheet)\b[^.!?]{0,32}\b(?:photos?|pictures?|images?|PDFs?)\b/i,
      /\b(?:homework (?:photos?|pictures?|images?|PDFs?)|(?:photo|PDF) homework)\b[^.!?]{0,24}\b(?:are (?:read|supported)|works?|reading is available)\b/i,
    ],
  },
  {
    id: "homework-helper-chat",
    description: "General Homework Helper coaching availability requires production traffic on an owned chat model",
    requiredFlags: {},
    blockers: (flags) => ownedHomeworkBlockers(flags, HOMEWORK_CHAT_MODELS),
    patterns: [
      /\b(?:unlimited|(?:\d+|two) (?:hours?|(?:active )?minutes?|active min\/mo) of) (?:AI )?homework (?:helper|help|coaching)\b/i,
      /\b(?:AI )?homework (?:helper|help|coaching)\b[^.!?]{0,14}\b(?<action>available on paid plans|included in (?:all |the )?paid plans|\d+ (?:active )?minutes|unlimited)\b/di,
      /\b(?:typed|AI[- ]powered|interactive) homework (?:chat|coaching|help)\b[^.!?]{0,16}\b(?<action>is available|is included|works|is live)\b/di,
      /\b(?:get|includes?|offers?) (?:live |AI |typed )?homework (?:chat|coaching|help)\b/i,
    ],
  },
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
      /\bAI[- ]personali[sz]ed lessons?\b/i,
      /\blessons? (?:generated|created|written|built) (?:just |uniquely |specifically )?for (?:your child|each (?:child|learner|student)|every (?:child|learner|student))\b/i,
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
      /\b(?:works?|learn(?:s|ing)?|lessons?|practice)\s+(?:fully\s+|completely\s+)?offline\b/i,
      /\bno (?:internet|wi-?fi|connection) (?:needed|required)\b/i,
      /\bwithout (?:an? )?(?:internet|wi-?fi) connection\b/i,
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
      /\b(?:generated|personali[sz]ed|narrated|animated) (?:explainer )?videos?\b/i,
      /\bvideo lessons?\b/i,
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
      /\bAIVO Pad (?:already )?includes Focus\b/i,
      /\bAIVO Focus(?: add-on)?\b[^.!?]{0,30}\b(?:sold separately|available now|starts right away)\b/i,
      /\bAIVO Pad\b[^.\n]{0,40}\b(?:ships|shipping|order now|pre-?order|deposit)\b/i,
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
 * Copy that matches a flag-backed pattern but renders ONLY behind the same
 * production gate the claim needs. Each entry names the file, the exact text
 * it carries and the code that gates it, so a reviewer can check the gate.
 * Never add copy here that a visitor can reach while the flags are off.
 */
export const GATED_SURFACE_ALLOWLIST = [
  {
    file: "apps/web/messages/en.json",
    text: "The Aivo Pad includes Focus on the Pad at no extra charge",
    gate: "marketing.focus.answer.a — rendered only when focusFeatureLive() is true (apps/web/src/app/(marketing)/focus/page.tsx); otherwise the page says Focus is not available",
  },
  {
    file: "apps/web/messages/en.json",
    text: "Aivo Pad includes Focus",
    gate: "parent.focus.entitlement.padIncludedNote — rendered only for a learner with a Pad (padIncluded || hasPadDevice) in FocusEntitlementCard.tsx / FocusAddonCard.tsx",
  },
  {
    file: "apps/web/messages/en.json",
    text: "Aivo Pad reservation deposit",
    gate: "marketing.aivoPad.reserve.payment.itemName — the deposit step renders only when AIVO_PAD_CONFIG.depositEnabled (Focus + managed-Android flags on and NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED=true; apps/web/src/lib/aivo-pad.ts)",
  },
];

export function isGatedSurface(fileRel, line) {
  return GATED_SURFACE_ALLOWLIST.some((e) => e.file === fileRel && line.includes(e.text));
}

/**
 * Evaluate which required flags are unmet in the loaded production flags map.
 */
export function unmetFlagsForClaim(claim, prodFlags) {
  const unmet = claim.blockers?.(prodFlags) ?? [];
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
export function scanFlagBackedClaims(line, prodFlags, { fileRel, legacyExempt = false } = {}) {
  if (!line) return [];
  const findings = [];
  const matchDenied = (match) => deniedAt(line, match.indices?.groups?.action?.[0] ?? match.index);
  for (const claim of FLAG_BACKED_CLAIMS) {
    // Preserve the established allowances for legacy patterns. Judge the
    // narrower homework rules per match so unrelated prose cannot hide one.
    if (!claim.blockers && (legacyExempt || PLANNED_OR_DENIAL_RE.test(line))) continue;
    if (claim.id === "focus-addon-and-pad-deposits" && isGatedSurface(fileRel, line)) continue;
    for (const re of claim.patterns) {
      let m = re.exec(line);
      if (m && claim.blockers && matchDenied(m)) {
        m = [...line.matchAll(new RegExp(re.source, `${re.flags}g`))].find((match) => !matchDenied(match));
      }
      if (m) {
        const unmet = unmetFlagsForClaim(claim, prodFlags);
        if (unmet.length === 0) break;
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
