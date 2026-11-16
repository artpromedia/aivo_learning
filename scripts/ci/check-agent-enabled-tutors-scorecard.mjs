#!/usr/bin/env node
/**
 * Pre-deploy & CI configuration gate (K12-7 A1):
 *   1. When AIVO_FEATURE_TUTOR_AGENTIC_MODE is enabled in aivo-enterprise-flags,
 *      both tutor-svc and ai-svc MUST declare matching TUTOR_AGENTIC_ENABLED="1"
 *      and identical non-empty AGENT_ENABLED_TUTORS lists in Helm values for
 *      each target environment (staging, production).
 *   2. In pre-deploy (`--scorecard <path> --env <staging|production>`), every
 *      tutor named in AGENT_ENABLED_TUTORS MUST appear in the sealed scorecard
 *      (status: "certified", executionMode: "post-image-http") with
 *      `status === "passed"` and `hardFail !== true` — otherwise deploy fails
 *      closed before rollout instead of surfacing only as crash-looping pods.
 *   3. In CI (`--config-only`), verifies all environments' Helm values +
 *      ConfigMap parity and canonical tutor list validity without needing a
 *      live sealed scorecard.
 *
 * Usage:
 *   node scripts/ci/check-agent-enabled-tutors-scorecard.mjs --env staging --scorecard release/certification/agent-eval-scorecard.json
 *   node scripts/ci/check-agent-enabled-tutors-scorecard.mjs --config-only
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configMapDataValue } from "./check-assessment-svc-item-mode.mjs";
import { resolveServiceEnv } from "./check-learning-svc-lesson-mode.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHART_REL = "infra/helm/aivo-service";
const FLAGS_CONFIGMAP_REL = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";

export const AGENTIC_FLAG_KEY = "AIVO_FEATURE_TUTOR_AGENTIC_MODE";
export const EVIDENCE_GATE_KEY = "TUTOR_AGENTIC_ENABLED";
export const ENABLED_TUTORS_KEY = "AGENT_ENABLED_TUTORS";
export const ENVIRONMENTS = Object.freeze(["production", "staging"]);
export const SERVICES = Object.freeze(["tutor-svc", "ai-svc"]);

const TRUTHY = new Set(["1", "true", "yes", "on"]);
const FALSY = new Set(["0", "false", "no", "off"]);

export const CANONICAL_TUTORS = Object.freeze([
  "nova",
  "sage",
  "spark",
  "chrono",
  "pixel",
  "echo",
  "harmony",
  "atlas",
  "cadence",
  "vigor",
  "lingua",
  "forge",
  "compass",
  "muse",
]);

function finding(environment, file, rule, message) {
  return { severity: "P0", environment, file, rule, message };
}

export function parseTutorList(raw) {
  if (raw === undefined || raw === null) return [];
  return String(raw)
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

function defaultLayersFor(rootDir, service, environment) {
  const rels = [
    `${CHART_REL}/values.yaml`,
    `${CHART_REL}/values-${environment}.yaml`,
    `${CHART_REL}/values-${environment}-${service}.yaml`,
  ];
  return rels
    .filter((rel) => fs.existsSync(path.join(rootDir, rel)))
    .map((rel) => ({ file: rel, text: fs.readFileSync(path.join(rootDir, rel), "utf8") }));
}

export function resolveAgenticEnvConfig(environment, options = {}) {
  const rootDir = options.rootDir ?? ROOT;
  const flagsMapText =
    options.flagsMapText !== undefined
      ? options.flagsMapText
      : fs.readFileSync(path.join(rootDir, FLAGS_CONFIGMAP_REL), "utf8");
  const rolloutFlagRaw = flagsMapText ? configMapDataValue(flagsMapText, AGENTIC_FLAG_KEY) : undefined;
  const rolloutNorm = rolloutFlagRaw === undefined ? undefined : rolloutFlagRaw.trim().toLowerCase();
  const rolloutEnabled = rolloutNorm !== undefined && TRUTHY.has(rolloutNorm);
  const rolloutInvalid =
    rolloutNorm !== undefined && rolloutNorm !== "" && !TRUTHY.has(rolloutNorm) && !FALSY.has(rolloutNorm);

  const byService = {};
  for (const service of SERVICES) {
    const layers =
      options.layersByService?.[service] ?? defaultLayersFor(rootDir, service, environment);
    const gate = resolveServiceEnv(layers, EVIDENCE_GATE_KEY);
    const enabled = resolveServiceEnv(layers, ENABLED_TUTORS_KEY);
    const tutors = parseTutorList(enabled.value);
    byService[service] = {
      gateValue: gate.value ?? null,
      gateSource: gate.source ?? `${CHART_REL}/values-${environment}-${service}.yaml`,
      enabledRaw: enabled.value ?? null,
      enabledSource: enabled.source ?? `${CHART_REL}/values-${environment}-${service}.yaml`,
      tutors,
    };
  }
  return {
    environment,
    rolloutFlagRaw: rolloutFlagRaw ?? null,
    rolloutEnabled,
    rolloutInvalid,
    byService,
  };
}

/**
 * Validate config parity and canonical tutor declarations for one environment.
 * Always fails closed on invalid/drifted config; does not inspect a scorecard.
 */
export function checkAgenticConfigForEnv(environment, options = {}) {
  const cfg = resolveAgenticEnvConfig(environment, options);
  const findings = [];

  if (cfg.rolloutInvalid) {
    findings.push(
      finding(
        environment,
        FLAGS_CONFIGMAP_REL,
        "AGENTIC-FLAG-INVALID",
        `${AGENTIC_FLAG_KEY} has invalid value ${JSON.stringify(cfg.rolloutFlagRaw)} in aivo-enterprise-flags.`,
      ),
    );
  }

  const tutorCfg = cfg.byService["tutor-svc"];
  const aiCfg = cfg.byService["ai-svc"];

  if (tutorCfg.gateValue !== aiCfg.gateValue) {
    findings.push(
      finding(
        environment,
        aiCfg.gateSource,
        "AGENTIC-GATE-DRIFT",
        `${environment}: ${EVIDENCE_GATE_KEY} disagrees between tutor-svc (${JSON.stringify(tutorCfg.gateValue)} in ${tutorCfg.gateSource}) and ai-svc (${JSON.stringify(aiCfg.gateValue)} in ${aiCfg.gateSource}).`,
      ),
    );
  }

  if (tutorCfg.tutors.join(",") !== aiCfg.tutors.join(",")) {
    findings.push(
      finding(
        environment,
        aiCfg.enabledSource,
        "AGENT-ENABLED-TUTORS-DRIFT",
        `${environment}: ${ENABLED_TUTORS_KEY} disagrees between tutor-svc (${JSON.stringify(tutorCfg.tutors)}) and ai-svc (${JSON.stringify(aiCfg.tutors)}).`,
      ),
    );
  }

  for (const service of SERVICES) {
    const svcCfg = cfg.byService[service];
    const seen = new Set();
    const dupes = [];
    const unknown = [];
    for (const t of svcCfg.tutors) {
      if (seen.has(t)) dupes.push(t);
      seen.add(t);
      if (!CANONICAL_TUTORS.includes(t)) unknown.push(t);
    }
    if (dupes.length > 0) {
      findings.push(
        finding(
          environment,
          svcCfg.enabledSource,
          "AGENT-ENABLED-TUTORS-DUPLICATE",
          `${environment} ${service}: duplicate entries in ${ENABLED_TUTORS_KEY}: ${dupes.join(", ")}.`,
        ),
      );
    }
    if (unknown.length > 0) {
      findings.push(
        finding(
          environment,
          svcCfg.enabledSource,
          "AGENT-ENABLED-TUTORS-UNKNOWN",
          `${environment} ${service}: unknown tutor key(s) in ${ENABLED_TUTORS_KEY}: ${unknown.join(", ")}.`,
        ),
      );
    }
  }

  if (cfg.rolloutEnabled) {
    for (const service of SERVICES) {
      const svcCfg = cfg.byService[service];
      if (svcCfg.gateValue !== "1") {
        findings.push(
          finding(
            environment,
            svcCfg.gateSource,
            "AGENTIC-GATE-UNSET",
            `${environment} ${service}: ${AGENTIC_FLAG_KEY} is enabled, so ${EVIDENCE_GATE_KEY} must be "1" (got ${JSON.stringify(svcCfg.gateValue)}).`,
          ),
        );
      }
      if (svcCfg.tutors.length === 0) {
        findings.push(
          finding(
            environment,
            svcCfg.enabledSource,
            "AGENT-ENABLED-TUTORS-EMPTY",
            `${environment} ${service}: ${AGENTIC_FLAG_KEY} is enabled, so ${ENABLED_TUTORS_KEY} cannot be empty.`,
          ),
        );
      }
    }
  }

  return { config: cfg, findings };
}

/**
 * Full pre-deploy check for one environment: verifies config parity AND that
 * every tutor listed in AGENT_ENABLED_TUTORS is "passed" (hardFail !== true)
 * in a certified post-image-http scorecard.
 */
export function checkEnabledTutorsAgainstScorecard({
  environment,
  scorecard,
  scorecardSource = "release/certification/agent-eval-scorecard.json",
  rootDir = ROOT,
  flagsMapText,
  layersByService,
}) {
  const { config, findings } = checkAgenticConfigForEnv(environment, {
    rootDir,
    flagsMapText,
    layersByService,
  });

  const tutorList = Array.from(
    new Set([...config.byService["tutor-svc"].tutors, ...config.byService["ai-svc"].tutors]),
  );

  // If rollout is disabled AND no tutors are listed anywhere, scorecard tutor membership is inactive.
  if (!config.rolloutEnabled && tutorList.length === 0 && config.byService["tutor-svc"].gateValue !== "1") {
    return { config, findings, checkedTutors: [] };
  }

  if (!scorecard || typeof scorecard !== "object") {
    findings.push(
      finding(
        environment,
        scorecardSource,
        "SCORECARD-INVALID",
        `${environment}: agent certification scorecard is missing or not a JSON object.`,
      ),
    );
    return { config, findings, checkedTutors: [] };
  }

  if (scorecard.status !== "certified") {
    findings.push(
      finding(
        environment,
        scorecardSource,
        "SCORECARD-NOT-CERTIFIED",
        `${environment}: scorecard status is ${JSON.stringify(scorecard.status)}, expected "certified".`,
      ),
    );
  }
  if (scorecard.executionMode !== "post-image-http") {
    findings.push(
      finding(
        environment,
        scorecardSource,
        "SCORECARD-NOT-POST-IMAGE",
        `${environment}: scorecard executionMode is ${JSON.stringify(scorecard.executionMode)}, expected "post-image-http".`,
      ),
    );
  }

  const scorecardTutors = scorecard.tutors && typeof scorecard.tutors === "object" ? scorecard.tutors : {};
  for (const tutorKey of tutorList) {
    const entry = scorecardTutors[tutorKey];
    if (!entry || typeof entry !== "object") {
      findings.push(
        finding(
          environment,
          scorecardSource,
          "ENABLED-TUTOR-MISSING-FROM-SCORECARD",
          `${environment}: enabled tutor ${JSON.stringify(tutorKey)} is absent from scorecard.tutors — pods would refuse to boot.`,
        ),
      );
      continue;
    }
    if (entry.status !== "passed") {
      findings.push(
        finding(
          environment,
          scorecardSource,
          "ENABLED-TUTOR-NOT-PASSED",
          `${environment}: enabled tutor ${JSON.stringify(tutorKey)} has scorecard status ${JSON.stringify(entry.status)} (hardFail=${Boolean(entry.hardFail)}) — pods would refuse to boot.`,
        ),
      );
    } else if (entry.hardFail === true) {
      findings.push(
        finding(
          environment,
          scorecardSource,
          "ENABLED-TUTOR-HARD-FAIL",
          `${environment}: enabled tutor ${JSON.stringify(tutorKey)} recorded hardFail=true in the scorecard.`,
        ),
      );
    }
  }

  return { config, findings, checkedTutors: tutorList };
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const rootDir = args.root ? path.resolve(String(args.root)) : ROOT;
  const envs = args.env ? [String(args.env)] : [...ENVIRONMENTS];

  for (const env of envs) {
    if (!ENVIRONMENTS.includes(env)) {
      console.error(`Invalid --env ${JSON.stringify(env)} (expected production or staging)`);
      process.exit(1);
    }
  }

  if (args["config-only"]) {
    const findings = [];
    for (const env of envs) {
      const { config, findings: f } = checkAgenticConfigForEnv(env, { rootDir });
      findings.push(...f);
      if (f.length === 0) {
        const tutors = config.byService["tutor-svc"].tutors;
        console.log(
          `check-agent-enabled-tutors-scorecard: ${env} config OK (${AGENTIC_FLAG_KEY}=${config.rolloutFlagRaw}, ${EVIDENCE_GATE_KEY}=${config.byService["tutor-svc"].gateValue}, tutors=${tutors.length})`,
        );
      }
    }
    if (findings.length > 0) {
      for (const f of findings) console.error(`[${f.severity}] ${f.rule} (${f.environment}) ${f.file}: ${f.message}`);
      process.exit(1);
    }
    return;
  }

  if (!args.env || !args.scorecard || args.scorecard === true) {
    console.error(
      "Usage: check-agent-enabled-tutors-scorecard.mjs --env <staging|production> --scorecard <path> | --config-only",
    );
    process.exit(1);
  }

  const scorecardPath = path.resolve(String(args.scorecard));
  let scorecard;
  try {
    scorecard = JSON.parse(fs.readFileSync(scorecardPath, "utf8"));
  } catch (err) {
    console.error(`[P0] SCORECARD-UNREADABLE (${args.env}) ${scorecardPath}: ${err.message}`);
    process.exit(1);
  }

  const { findings, checkedTutors } = checkEnabledTutorsAgainstScorecard({
    environment: String(args.env),
    scorecard,
    scorecardSource: scorecardPath,
    rootDir,
  });
  if (findings.length > 0) {
    for (const f of findings) console.error(`[${f.severity}] ${f.rule} (${f.environment}) ${f.file}: ${f.message}`);
    process.exit(1);
  }
  console.log(
    `check-agent-enabled-tutors-scorecard: ${args.env} verified ${checkedTutors.length} enabled tutor(s) passed in ${scorecardPath}`,
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
