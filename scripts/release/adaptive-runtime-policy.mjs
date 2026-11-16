#!/usr/bin/env node
/**
 * K12-7 adaptive runtime policy: the candidate's COMMITTED configuration for
 * the flags that decide which learning route can run and how strictly.
 *
 * Read straight from the deploy sources (Helm values and the flags
 * ConfigMaps), never typed in: for each flag, every place the committed
 * infrastructure sets it (file, line, value) and — when nothing sets it for
 * an environment — the code default, with the file that defines the default.
 * From those it derives the state of each learner route the release scope
 * matrix names:
 *
 *   tutor_agent_plan      the agentic tutor surface: the only path that serves
 *                         content packs through the objective-bound planner.
 *                         Needs the operator rollout flag AND the evidence
 *                         gate (services/tutor-svc/src/agent/agentic-availability.ts).
 *   k_lesson_session      the deterministic kindergarten lesson route
 *                         (contract k-lesson/1): pack plans for the K planning
 *                         band only, objective derived by the planner; no flag.
 *   lesson_shell_prepare  the lesson shell: authored templates under
 *                         AIVO_LESSON_SCRIPT_MODE, with the instruction-contract
 *                         enforcement mode it runs in.
 *   prek_observation      adult-recorded Pre-K observation: no rollout flag.
 *
 * This is a record of committed files. It is not the live configuration of
 * any environment: a secret, a manual ConfigMap edit or an unsynced cluster
 * can differ, and only a deployed-environment check can show that.
 *
 *   node scripts/release/adaptive-runtime-policy.mjs            write
 *   node scripts/release/adaptive-runtime-policy.mjs --check    exit 1 on drift
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = join(ROOT, "docs/release/adaptive-runtime-policy.json");
export const POLICY_SCHEMA = "aivo.adaptive-runtime-policy/v1";

/**
 * The flags, the service that reads each, the default the CODE applies when
 * the variable is unset, and the file that defines that default. A default is
 * listed only where the defining code was read; `null` means "not traced".
 */
export const FLAGS = [
  { flag: "AIVO_LESSON_SCRIPT_MODE", service: "learning-svc", codeDefault: "authored_only", definedIn: "services/learning-svc/src/services/lesson-script-mode.ts", effect: "source of lesson content: authored_only serves reviewed authored templates only; an llm mode is certification-gated at boot" },
  { flag: "AIVO_FEATURE_GENERATED_LESSONS", service: "learning-svc", codeDefault: null, definedIn: "services/learning-svc/src/services/lesson-script-mode.ts", effect: "kill switch: an explicit false forces authored_only; it never enables generation" },
  { flag: "AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT", service: "learning-svc", codeDefault: "record", definedIn: "services/learning-svc/src/services/instruction-contract-enforcement.ts", effect: "record: a serve that fails a hard conformance check proceeds, labelled unqualified_practice; enforce: it is a typed refusal. A serve inside a qualified coverage cell enforces regardless" },
  { flag: "AIVO_FEATURE_TUTOR_AGENTIC_MODE", service: "tutor-svc", codeDefault: "false", definedIn: "packages/feature-flags/src/enterprise-flags.ts", effect: "operator rollout flag for the agentic tutor surface; can only withhold it" },
  { flag: "TUTOR_AGENTIC_ENABLED", service: "tutor-svc", codeDefault: "unset (off)", definedIn: "services/tutor-svc/src/agent/eval-gate.ts", effect: "evidence gate for the agentic tutor surface: needs 1 plus a current, sha-verified live-model scorecard bound to the build" },
  { flag: "AIVO_DRAFT_TUTOR_CONTENT", service: "tutor-svc", codeDefault: "deny in production, allow elsewhere", definedIn: "services/tutor-svc/src/content-packs/draft-supplements.ts", effect: "whether draft (pending-review) tutor content may be layered on a reviewed pack" },
  { flag: "AIVO_MASTERY_MODEL_ENABLED", service: "learning-svc", codeDefault: "unset (off)", definedIn: "services/learning-svc/src/services/mastery-model-client.ts", effect: "whether lesson evidence is sent to the mastery model" },
  { flag: "AIVO_BASELINE_ITEM_MODE", service: "assessment-svc", codeDefault: null, definedIn: "infra/k8s/base/enterprise/feature-flags-configmap.yaml", effect: "baseline item presentation: reviewed_bank serves the reviewed calibrated bank only" },
  { flag: "AIVO_FEATURE_ADAPTIVE_BASELINE_V2", service: "assessment-svc", codeDefault: "true", definedIn: "packages/feature-flags/src/enterprise-flags.ts", effect: "the server-authoritative baseline is the onboarding baseline" },
  { flag: "AIVO_BASELINE_GRADE_WINDOW", service: "assessment-svc", codeDefault: "unset (±3 grades)", definedIn: "services/assessment-svc/src/services/baseline-grade-window.ts", effect: "how far below and above the enrolled grade a placement item may sit" },
  { flag: "AIVO_DELIVERY_POLICY", service: "assessment-svc", codeDefault: "1", definedIn: "packages/scoring/src/delivery-level.ts", effect: "delivery-policy/2 widens the downward placement reach to the K floor; upward stays ±3" },
];

const CONFIG_ROOTS = ["infra/helm/aivo-service", "infra/k8s"];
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

/** Which environment a committed config file applies to. */
export function environmentOf(path) {
  if (/(^|[/-])(staging|stg)([/.-]|$)/.test(path)) return "staging";
  if (/(^|[/-])(production|prod)([/.-]|$)/.test(path)) return "production";
  return "all";
}

/** Every non-comment assignment of `flag` in one YAML text: `FLAG: value` or `- name: FLAG` / `value: x`. */
export function findAssignments(text, flag) {
  const found = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*#/.test(line)) continue;
    const map = new RegExp(`^\\s*${flag}:\\s*["']?([^"'#\\s]*)["']?\\s*(#.*)?$`).exec(line);
    if (map) { found.push({ line: i + 1, value: map[1] }); continue; }
    if (new RegExp(`^\\s*-\\s*name:\\s*["']?${flag}["']?\\s*$`).test(line)) {
      for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
        const value = /^\s*value:\s*["']?([^"'#\s]*)["']?/.exec(lines[j]);
        if (value) { found.push({ line: j + 1, value: value[1] }); break; }
      }
    }
  }
  return found;
}

export function buildPolicy() {
  const files = CONFIG_ROOTS.flatMap((root) => yamlFiles(join(ROOT, root)));
  const texts = new Map(files.map((f) => [relative(ROOT, f), readFileSync(f, "utf8")]));
  const flags = FLAGS.map((def) => {
    const occurrences = [];
    for (const [path, text] of texts) {
      for (const hit of findAssignments(text, def.flag)) occurrences.push({ file: path, line: hit.line, value: hit.value, appliesTo: environmentOf(path) });
    }
    const effective = (environment) => {
      const scoped = occurrences.filter((o) => o.appliesTo === environment);
      const shared = occurrences.filter((o) => o.appliesTo === "all");
      const pool = scoped.length ? scoped : shared;
      const values = [...new Set(pool.map((o) => o.value))];
      if (values.length === 0) return { value: def.codeDefault, source: "code_default", where: def.definedIn };
      if (values.length > 1) return { value: null, source: "conflict", where: pool.map((o) => `${o.file}:${o.line}=${o.value}`).join(", ") };
      return { value: values[0], source: "explicit", where: pool.map((o) => `${o.file}:${o.line}`).join(", ") };
    };
    return { flag: def.flag, service: def.service, effect: def.effect, production: effective("production"), staging: effective("staging"), occurrences };
  });

  const get = (name, environment) => flags.find((f) => f.flag === name)[environment];
  const routesFor = (environment) => {
    const rollout = get("AIVO_FEATURE_TUTOR_AGENTIC_MODE", environment);
    const gate = get("TUTOR_AGENTIC_ENABLED", environment);
    const rolloutOn = rollout.source === "explicit" && TRUTHY.has(String(rollout.value).toLowerCase());
    const gateOn = gate.source === "explicit" && gate.value === "1";
    const mode = get("AIVO_LESSON_SCRIPT_MODE", environment);
    const enforcement = get("AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT", environment);
    return {
      tutor_agent_plan: {
        enabled: rolloutOn && gateOn,
        detail: rolloutOn && gateOn
          ? "AIVO_FEATURE_TUTOR_AGENTIC_MODE and TUTOR_AGENTIC_ENABLED are set in the committed configuration; the evidence gate still requires a sealed scorecard bound to the running image at boot"
          : `the agentic tutor surface is off in the committed ${environment} configuration (AIVO_FEATURE_TUTOR_AGENTIC_MODE ${rollout.source === "explicit" ? `= ${rollout.value}` : "is not set: code default false"}; TUTOR_AGENTIC_ENABLED ${gate.source === "explicit" ? `= ${gate.value}` : "is not set"}). It is the only path that serves content packs through the objective-bound planner, and it stays off until live-agent certification seals a scorecard for the deployed image digests (docs/quality/agent-certification.md)`,
      },
      lesson_shell_prepare: {
        enabled: true,
        detail: `AIVO_LESSON_SCRIPT_MODE = ${mode.value} (${mode.source}); instruction-contract enforcement = ${enforcement.value} (${enforcement.source}): ${enforcement.value === "enforce" ? "a hard conformance failure is a typed refusal" : "a serve that fails a hard conformance check proceeds, labelled unqualified_practice, except inside a qualified coverage cell"}`,
        contentMode: mode.value,
        enforcement: enforcement.value,
      },
      k_lesson_session: {
        enabled: null,
        detail: "no rollout flag gates the deterministic kindergarten lesson route (tutor-svc routes/kLessons.ts, contract k-lesson/1): it serves the K planning band only, derives its objective from the kindergarten packs, never uses the agentic flag or scorecard, and inherits the lesson shell's gates",
      },
      prek_observation: {
        enabled: null,
        detail: "no rollout flag gates adult-recorded Pre-K observation in the committed configuration; whether the routes answer in an environment is shown only by a check against that environment",
      },
    };
  };
  const production = routesFor("production");
  const staging = routesFor("staging");
  return {
    schema: POLICY_SCHEMA,
    note: "Generated by scripts/release/adaptive-runtime-policy.mjs from the committed Helm values and ConfigMaps — do not hand-edit. A record of committed files, not of any live environment.",
    sources: CONFIG_ROOTS,
    filesScanned: texts.size,
    flags,
    routes: Object.keys(production).map((route) => ({ route, production: production[route], staging: staging[route] })),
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
  for (const r of doc.routes) console.log(`${r.route}: production ${r.production.enabled === null ? "unflagged" : r.production.enabled ? "enabled" : "OFF"}, staging ${r.staging.enabled === null ? "unflagged" : r.staging.enabled ? "enabled" : "OFF"}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
