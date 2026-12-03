#!/usr/bin/env node
/**
 * K12-7 adaptive runtime policy: the candidate's COMMITTED configuration for
 * the flags that decide which learning route can run and how strictly.
 *
 * Read straight from the deploy sources, never typed in, and attributed PER
 * SERVICE by what that service's pod actually receives:
 *
 *   1. the Helm `env` map of infra/helm/aivo-service/values.yaml,
 *      values-<env>.yaml and values-<env>-<service>.yaml (Helm deep-merges the
 *      map; the most specific file wins; a container env entry outranks any
 *      envFrom copy of the same key);
 *   2. a ConfigMap, but ONLY when the service's effective `envFrom` names it
 *      (Helm replaces lists, so the most specific values file that declares
 *      `envFrom` decides). A flag declared in a ConfigMap the pod does not
 *      mount is reported under `declaredButNotMounted` and does not count;
 *   3. otherwise the code default, with the file that defines it.
 *
 * From those it derives the state of each learner route the release scope
 * matrix names:
 *
 *   tutor_agent_plan      the agentic tutor surface: the only route that
 *                         serves the objective-bound pack loop for every band.
 *                         Needs the operator rollout flag AND the evidence
 *                         gate AND a per-tutor enablement.
 *   k_lesson_session      the deterministic kindergarten lesson route
 *                         (contract k-lesson/1): pack plans for the K planning
 *                         band only; no flag.
 *   lesson_shell_prepare  the lesson shell's content source under
 *                         AIVO_LESSON_SCRIPT_MODE and its instruction-contract
 *                         enforcement mode.
 *   prek_observation      adult-recorded Pre-K observation: no rollout flag.
 *
 * This is a record of committed files. It is not the live configuration of
 * any environment: the aivo-common-env Secret is synced from a vault and
 * cannot be read here, and a manual ConfigMap edit or an unsynced cluster can
 * differ. Only a deployed-environment check can show that.
 *
 *   node scripts/release/adaptive-runtime-policy.mjs            write
 *   node scripts/release/adaptive-runtime-policy.mjs --check    exit 1 on drift
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = join(ROOT, "docs/release/adaptive-runtime-policy.json");
export const POLICY_SCHEMA = "aivo.adaptive-runtime-policy/v2";
export const ENVIRONMENTS = ["production", "staging"];
const HELM_DIR = "infra/helm/aivo-service";
const CONFIGMAP_ROOTS = ["infra/k8s"];

/**
 * The flags, the service whose pod reads each, the default the CODE applies
 * when the variable is unset, and the file that defines that default. A
 * default that depends on NODE_ENV is given per environment. Every default
 * was read in the defining file (docs/adaptive-learning/k12-7-runtime-flags.json
 * records the line); none is assumed.
 */
export const FLAGS = [
  // ── lesson shell (learning-svc) ─────────────────────────────────────────
  { flag: "AIVO_LESSON_SCRIPT_MODE", service: "learning-svc", codeDefault: "authored_only", definedIn: "services/learning-svc/src/services/lesson-script-mode.ts", effect: "source of lesson content: authored_only serves reviewed authored templates only; an llm mode refuses to boot in production or staging without a sealed scorecard" },
  { flag: "AIVO_FEATURE_GENERATED_LESSONS", service: "learning-svc", codeDefault: "unset (kill switch not engaged)", definedIn: "services/learning-svc/src/services/lesson-script-mode.ts", effect: "kill switch only: an explicit false forces authored_only; true enables nothing by itself" },
  { flag: "AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT", service: "learning-svc", codeDefault: "record", definedIn: "services/learning-svc/src/services/instruction-contract-enforcement.ts", effect: "record: a serve that fails a hard conformance check proceeds, labelled unqualified_practice; enforce: it is a typed refusal. A serve inside a qualified coverage cell enforces regardless" },
  { flag: "AIVO_DRAFT_CONCEPT_CONTENT", service: "learning-svc", codeDefault: { production: "deny (unset, NODE_ENV=production)", staging: "allow (unset, NODE_ENV=staging)" }, definedIn: "services/learning-svc/src/services/concepts/registry.ts", effect: "whether a draft_pending_review concept bundle and its entry check may serve; unset denies only when NODE_ENV is production" },
  { flag: "AIVO_FEATURE_STUDIO_PRACTICE_LESSONS", service: "learning-svc", codeDefault: "true", definedIn: "packages/feature-flags/src/enterprise-flags.ts", effect: "under authored_only, a grade with no authored lesson is served a compiled, unscored studio practice lesson (evidence role practice_only)" },
  { flag: "AIVO_FEATURE_TASK_SUPPORT_BINDING", service: "learning-svc", codeDefault: "false", definedIn: "packages/feature-flags/src/enterprise-flags.ts", effect: "off: no approved bank item is bound into a lesson at prepare" },
  { flag: "AIVO_FEATURE_TEACHING_PROGRAMS", service: "learning-svc", codeDefault: "false", definedIn: "packages/feature-flags/src/enterprise-flags.ts", effect: "off: target-bound teaching programs (the authored path whose misconception branch re-checks on a fresh item) are not selected" },
  { flag: "AIVO_FEATURE_SCORED_LESSONS", service: "learning-svc", codeDefault: "false", definedIn: "packages/feature-flags/src/enterprise-flags.ts", effect: "off: objective-bound scored lessons (worked model, guided item with reteach, independent check on a fresh item, transfer, reserve recheck and delayed forms) are not selected and their skills keep their studio practice lesson. on: the lesson is selected for its exact skill, and is served as practice only until qualified reviewers approve the current digest of its forms (content review kind scored_lesson_forms)" },
  { flag: "AIVO_OPEN_TOPIC_LESSONS", service: "learning-svc", codeDefault: "unset (off)", definedIn: "services/learning-svc/src/services/topic-intake.ts", effect: "off: an open-topic prepare is a typed 403 open_topic_disabled" },
  { flag: "AIVO_MASTERY_MODEL_ENABLED", service: "learning-svc", codeDefault: "unset (off)", definedIn: "services/learning-svc/src/services/mastery-signal-emitter.ts", effect: "whether item-level lesson evidence is sent to the mastery model" },
  { flag: "AIVO_DRAFT_EXPLANATION_CONTENT", service: "learning-svc", codeDefault: { production: "deny (unset, NODE_ENV=production)", staging: "allow (unset, NODE_ENV=staging)" }, definedIn: "services/learning-svc/src/services/lesson-explanations.ts", effect: "whether a draft expanded explanation may serve; same deny-in-production shape as the concept policy" },
  { flag: "AIVO_WEEKLY_PLAN_PRIORITY", service: "learning-svc", codeDefault: "unset (the weekly plan outranks an external focus)", definedIn: "services/learning-svc/src/services/instructional-target.ts", effect: "target precedence between a direct weekly plan and a Classroom Sync focus entry" },
  { flag: "AIVO_ALLOW_UNGATED_TUTORS", service: "learning-svc", codeDefault: "unset (false)", definedIn: "services/learning-svc/src/routes/lesson-shell.ts", effect: "unset: prepare and the hub enforce entitlement and weekly usage" },
  { flag: "AIVO_ASSIGNMENT_ROSTER_ENFORCEMENT", service: "learning-svc", codeDefault: "unset (enforced)", definedIn: "services/learning-svc/src/routes/assignments.ts", effect: "a teacher may assign only learners with an accepted roster link; audit downgrades the refusal to a logged warning" },
  { flag: "LEARNING_SVC_FAIL_OPEN", service: "learning-svc", codeDefault: { production: "false (unset, NODE_ENV=production)", staging: "true (unset, NODE_ENV=staging)" }, definedIn: "services/learning-svc/src/lib/downstream.ts", effect: "downstream-failure policy for brain-svc reads: unset fails closed only when NODE_ENV is production" },
  // ── tutor surface and kindergarten route (tutor-svc) ────────────────────
  { flag: "AIVO_FEATURE_TUTOR_AGENTIC_MODE", service: "tutor-svc", codeDefault: "false", definedIn: "packages/feature-flags/src/enterprise-flags.ts", effect: "operator rollout flag for the agentic tutor surface; can only withhold it" },
  { flag: "TUTOR_AGENTIC_ENABLED", service: "tutor-svc", codeDefault: "unset (off)", definedIn: "services/tutor-svc/src/agent/eval-gate.ts", effect: "evidence gate for the agentic tutor surface: needs 1 plus a current, sha-verified live-model scorecard bound to the build" },
  { flag: "AGENT_ENABLED_TUTORS", service: "tutor-svc", codeDefault: "unset (no tutor enabled)", definedIn: "services/tutor-svc/src/agent/tutor-controls.ts", effect: "per-tutor certification boundary: unset in production or staging enables no tutor agent" },
  { flag: "AIVO_DRAFT_TUTOR_CONTENT", service: "tutor-svc", codeDefault: { production: "deny (unset, NODE_ENV=production)", staging: "allow (unset, NODE_ENV=staging)" }, definedIn: "services/tutor-svc/src/content-packs/draft-supplements.ts", effect: "whether draft (pending-review) tutor content may be layered on a reviewed pack; unset denies only when NODE_ENV is production" },
  { flag: "AIVO_ALLOW_SCAFFOLD_CONTENT", service: "tutor-svc", codeDefault: "unset (false)", definedIn: "services/tutor-svc/src/lib/learnerContext.ts", effect: "unset: a band whose coverage entry is not authored is never planned (409 band_not_authored)" },
  { flag: "AIVO_BRAIN_CONTEXT_STALE_DAYS", service: "tutor-svc", codeDefault: "unset (age never downgrades the profile)", definedIn: "services/tutor-svc/src/lib/brain.ts", effect: "opt-in: an approved learner profile older than N days is treated as stale and not served; the kindergarten route requires a usable profile" },
  { flag: "AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", service: "tutor-svc", codeDefault: "false", definedIn: "packages/feature-flags/src/enterprise-flags.ts", effect: "chat and homework output evaluation; tutor-svc refuses to boot in production or staging without it" },
  // ── placement (assessment-svc) ──────────────────────────────────────────
  { flag: "AIVO_BASELINE_ITEM_MODE", service: "assessment-svc", codeDefault: "reviewed_bank", definedIn: "services/assessment-svc/src/services/baseline-item-mode.ts", effect: "baseline item presentation: reviewed_bank serves the reviewed calibrated bank only" },
  { flag: "AIVO_FEATURE_ADAPTIVE_BASELINE_V2", service: "assessment-svc", codeDefault: "true", definedIn: "packages/feature-flags/src/enterprise-flags.ts", effect: "the server-authoritative baseline is the onboarding baseline" },
  { flag: "AIVO_BASELINE_ESTIMATOR", service: "assessment-svc", codeDefault: "unset (sgd)", definedIn: "services/assessment-svc/src/routes/baseline-run.ts", effect: "serving estimator for the baseline; anything but posterior serves the SGD walk" },
  { flag: "AIVO_BASELINE_DISCOVERY_SECTIONS", service: "assessment-svc", codeDefault: "unset (legacy single run)", definedIn: "services/assessment-svc/src/services/baseline-coverage.ts", effect: "selection used for the bank-coverage answer behind placement deferral: legacy single run unless 1 or true" },
  { flag: "AIVO_BASELINE_GRADE_WINDOW", service: "assessment-svc", codeDefault: "unset (±3 grades)", definedIn: "services/assessment-svc/src/services/baseline-grade-window.ts", effect: "how far below and above the enrolled grade a placement item may sit" },
  { flag: "AIVO_DELIVERY_POLICY", service: "assessment-svc", codeDefault: "unset (1)", definedIn: "packages/scoring/src/delivery-level.ts", effect: "delivery-policy/2 widens the downward placement reach to the K floor; upward stays ±3" },
  { flag: "AIVO_BASELINE_BANK_ACCEPT_NARROWER", service: "assessment-svc", codeDefault: "unset (a narrower bank version is held)", definedIn: "services/assessment-svc/src/services/assessment-bank-db.ts", effect: "names a baseline-core version with an approval reference (<bankId>@<version>;approval=<ref>) that may become the default although it covers fewer scopes; entries without an approval reference are refused and audited" },
];

const TRUTHY = new Set(["1", "true", "yes", "on"]);

function yamlFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) { if (name !== "templates") walk(p); } else if (/\.ya?ml$/.test(name)) out.push(p);
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
}

/** The lines of one top-level YAML block (`key:` at column 0 up to the next top-level key), with line numbers. */
export function topLevelBlock(text, key) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => new RegExp(`^${key}:\\s*(#.*)?$`).test(l));
  if (start < 0) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^[A-Za-z_]/.test(lines[i])) break;
    body.push({ line: i + 1, text: lines[i] });
  }
  return { line: start + 1, body };
}

/** `KEY: value` entries of a Helm values file's top-level `env` map. */
export function helmEnvMap(text) {
  const block = topLevelBlock(text, "env");
  const out = new Map();
  if (!block) return out;
  for (const { line, text: l } of block.body) {
    const m = /^ {2}([A-Za-z_][A-Za-z0-9_]*):\s*["']?([^"'#\s]*)["']?\s*(#.*)?$/.exec(l);
    if (m) out.set(m[1], { line, value: m[2] });
  }
  return out;
}

/** ConfigMap and Secret names a Helm values file's top-level `envFrom` list mounts; null when the file does not declare the list. */
export function helmEnvFrom(text) {
  const block = topLevelBlock(text, "envFrom");
  if (!block) return null;
  const refs = [];
  let kind = null;
  for (const { line, text: l } of block.body) {
    if (/^\s*#/.test(l)) continue;
    const k = /^\s*-?\s*(configMapRef|secretRef):/.exec(l);
    if (k) { kind = k[1] === "configMapRef" ? "configMap" : "secret"; continue; }
    const n = /^\s*name:\s*["']?([^"'#\s]+)/.exec(l);
    if (n && kind) { refs.push({ kind, name: n[1], line }); kind = null; }
  }
  return refs;
}

/** Every `data` assignment of every ConfigMap document in one manifest text. */
export function configMapEntries(text) {
  const out = [];
  const lines = text.split("\n");
  let docStart = 0;
  const flush = (end) => {
    const doc = lines.slice(docStart, end);
    if (!doc.some((l) => /^kind:\s*ConfigMap\s*$/.test(l))) return;
    const meta = doc.findIndex((l) => /^metadata:\s*$/.test(l));
    let name = null;
    for (let i = meta + 1; meta >= 0 && i < doc.length && !/^[A-Za-z_]/.test(doc[i]); i++) {
      const m = /^ {2}name:\s*["']?([^"'#\s]+)/.exec(doc[i]);
      if (m) { name = m[1]; break; }
    }
    const data = doc.findIndex((l) => /^data:\s*$/.test(l));
    for (let i = data + 1; data >= 0 && i < doc.length && !/^[A-Za-z_]/.test(doc[i]); i++) {
      const m = /^ {2}([A-Za-z_][A-Za-z0-9_]*):\s*["']?([^"'#\s]*)["']?\s*(#.*)?$/.exec(doc[i]);
      if (m) out.push({ configMap: name, key: m[1], value: m[2], line: docStart + i + 1 });
    }
  };
  for (let i = 0; i < lines.length; i++) {
    if (/^---\s*$/.test(lines[i])) { flush(i); docStart = i + 1; }
  }
  flush(lines.length);
  return out;
}

function defaultFor(def, environment) {
  return typeof def.codeDefault === "string" ? def.codeDefault : def.codeDefault[environment];
}

/** What the committed Helm values give one service's pod in one environment. */
export function podSources(read, service, environment) {
  const chain = [`${HELM_DIR}/values.yaml`, `${HELM_DIR}/values-${environment}.yaml`, `${HELM_DIR}/values-${environment}-${service}.yaml`];
  const present = chain.filter((f) => read(f) !== null);
  const env = new Map();
  let envFrom = [];
  let envFromFile = null;
  for (const file of present) {
    const text = read(file);
    for (const [key, hit] of helmEnvMap(text)) env.set(key, { ...hit, file });
    const refs = helmEnvFrom(text);
    if (refs) { envFrom = refs; envFromFile = file; }
  }
  return { valuesFiles: present, env, envFrom, envFromFile };
}

export function buildPolicy() {
  const cache = new Map();
  const read = (rel) => {
    if (!cache.has(rel)) cache.set(rel, existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : null);
    return cache.get(rel);
  };
  const configMaps = CONFIGMAP_ROOTS.flatMap((root) => yamlFiles(join(ROOT, root)))
    .flatMap((f) => configMapEntries(readFileSync(f, "utf8")).map((e) => ({ ...e, file: relative(ROOT, f) })));

  const services = [...new Set(FLAGS.map((f) => f.service))].sort();
  const pods = {};
  for (const service of services) {
    pods[service] = {};
    for (const environment of ENVIRONMENTS) pods[service][environment] = podSources(read, service, environment);
  }

  const effective = (def, environment) => {
    const pod = pods[def.service][environment];
    const direct = pod.env.get(def.flag);
    if (direct) return { value: direct.value, source: "explicit", via: "helm_env", where: `${direct.file}:${direct.line}` };
    const mounted = new Set(pod.envFrom.filter((r) => r.kind === "configMap").map((r) => r.name));
    const hits = configMaps.filter((e) => e.key === def.flag && mounted.has(e.configMap));
    const values = [...new Set(hits.map((h) => h.value))];
    if (values.length > 1) return { value: null, source: "conflict", via: "mounted_configmap", where: hits.map((h) => `${h.file}:${h.line}=${h.value}`).join(", ") };
    if (values.length === 1) return { value: values[0], source: "explicit", via: "mounted_configmap", where: hits.map((h) => `${h.file}:${h.line}`).join(", ") };
    return { value: defaultFor(def, environment), source: "code_default", via: "code_default", where: def.definedIn };
  };

  const flags = FLAGS.map((def) => {
    const row = { flag: def.flag, service: def.service, effect: def.effect };
    const unmounted = [];
    for (const environment of ENVIRONMENTS) {
      row[environment] = effective(def, environment);
      const mounted = new Set(pods[def.service][environment].envFrom.filter((r) => r.kind === "configMap").map((r) => r.name));
      for (const e of configMaps) {
        if (e.key !== def.flag || mounted.has(e.configMap)) continue;
        unmounted.push({ environment, configMap: e.configMap, where: `${e.file}:${e.line}`, value: e.value });
      }
    }
    // A ConfigMap the pod does not mount cannot set the flag for it; listed so
    // a reader who finds the declaration knows why it does not count.
    row.declaredButNotMounted = unmounted;
    return row;
  });

  const get = (name, environment) => flags.find((f) => f.flag === name)[environment];
  const routesFor = (environment) => {
    const rollout = get("AIVO_FEATURE_TUTOR_AGENTIC_MODE", environment);
    const gate = get("TUTOR_AGENTIC_ENABLED", environment);
    const tutors = get("AGENT_ENABLED_TUTORS", environment);
    const rolloutOn = rollout.source === "explicit" && TRUTHY.has(String(rollout.value).toLowerCase());
    const gateOn = gate.source === "explicit" && gate.value === "1";
    const tutorsOn = tutors.source === "explicit" && String(tutors.value).length > 0;
    const agentOn = rolloutOn && gateOn && tutorsOn;
    const mode = get("AIVO_LESSON_SCRIPT_MODE", environment);
    const enforcement = get("AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT", environment);
    const lessonSource = mode.value === "llm_required"
      ? "Fresh lessons require generated content and return a typed refusal when it is unavailable"
      : "The lesson shell serves authored lesson-shell templates, never a content pack";
    const say = (f) => (f.source === "explicit" ? `= ${f.value}` : "is not set");
    return {
      tutor_agent_plan: {
        enabled: agentOn,
        detail: agentOn
          ? "AIVO_FEATURE_TUTOR_AGENTIC_MODE, TUTOR_AGENTIC_ENABLED and AGENT_ENABLED_TUTORS are set in the committed configuration; the evidence gate still requires a sealed scorecard bound to the running image at boot"
          : `the agentic tutor surface is off in the committed ${environment} configuration (AIVO_FEATURE_TUTOR_AGENTIC_MODE ${say(rollout)}; TUTOR_AGENTIC_ENABLED ${say(gate)}; AGENT_ENABLED_TUTORS ${say(tutors)}). It is the only route that serves the objective-bound pack loop for every grade band, and it stays off until live-agent certification seals a scorecard for the deployed image digests (docs/quality/agent-certification.md)`,
      },
      lesson_shell_prepare: {
        enabled: true,
        detail: `AIVO_LESSON_SCRIPT_MODE = ${mode.value} (${mode.source}); instruction-contract enforcement = ${enforcement.value} (${enforcement.source}): ${enforcement.value === "enforce" ? "a hard conformance failure is a typed refusal" : "a serve that fails a hard conformance check proceeds, labelled unqualified_practice, except inside a qualified coverage cell"}. ${lessonSource}`,
        contentMode: mode.value,
        enforcement: enforcement.value,
      },
      k_lesson_session: {
        enabled: null,
        detail: "no rollout flag gates the deterministic kindergarten lesson route (tutor-svc routes/kLessons.ts, contract k-lesson/1). It serves the K planning band only and never uses the agentic flag or scorecard. The objective is either assigned by a SERVICE caller (validated against the tutor's graphs and planned from the first K-2 band-group pack that closes it) or derived by rotation across the kindergarten-labelled packs, skipping completed skills. No committed caller supplies an assignment (docs/adaptive-learning/k12-7-decision-path-trace.md, gap G-K1), so a learner today reaches kindergarten-labelled packs only",
        objectiveSources: ["service_assigned", "rotation_over_kindergarten_packs"],
        serviceAssignmentHasProductionCaller: false,
      },
      prek_observation: {
        enabled: null,
        detail: "no rollout flag gates adult-recorded Pre-K observation in the committed configuration; whether the routes answer in an environment is shown only by a check against that environment",
      },
    };
  };
  const byEnvironment = Object.fromEntries(ENVIRONMENTS.map((e) => [e, routesFor(e)]));
  return {
    schema: POLICY_SCHEMA,
    note: "Generated by scripts/release/adaptive-runtime-policy.mjs from the committed Helm values and ConfigMaps — do not hand-edit. A record of committed files, not of any live environment.",
    notVisibleInTheRepository: "The aivo-common-env Secret is synced from a vault. A variable delivered through it overrides a code default and cannot be read here, so every code_default entry carries that caveat.",
    pods: Object.fromEntries(services.map((service) => [service, Object.fromEntries(ENVIRONMENTS.map((environment) => {
      const pod = pods[service][environment];
      return [environment, { valuesFiles: pod.valuesFiles, envFromDeclaredIn: pod.envFromFile, mounts: pod.envFrom.map((r) => `${r.kind}:${r.name}`) }];
    }))])),
    flags,
    routes: Object.keys(byEnvironment.production).map((route) => ({ route, ...Object.fromEntries(ENVIRONMENTS.map((e) => [e, byEnvironment[e][route]])) })),
  };
}

function main() {
  const text = `${JSON.stringify(buildPolicy(), null, 1)}\n`;
  if (process.argv.includes("--check")) {
    if (!existsSync(OUT) || readFileSync(OUT, "utf8") !== text) {
      console.error("adaptive runtime policy is stale — run node scripts/release/adaptive-runtime-policy.mjs");
      process.exit(1);
    }
    console.log("adaptive runtime policy fresh.");
    return;
  }
  writeFileSync(OUT, text);
  const doc = JSON.parse(text);
  const state = (r) => (r.enabled === null ? "unflagged" : r.enabled ? "enabled" : "OFF");
  for (const r of doc.routes) console.log(`${r.route}: production ${state(r.production)}, staging ${state(r.staging)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
