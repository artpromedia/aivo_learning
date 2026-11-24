#!/usr/bin/env node
/**
 * Generated-lesson candidate manifest (C10): writes the
 * `aivo.journey-candidate/1` manifest the journey-evidence verifier
 * (scripts/curriculum/journey-evidence.mjs, C11) binds receipts to, for the
 * isolated `llm_required` candidate environment.
 *
 * Nothing in the manifest is typed in twice:
 *   - the pinned flags are READ from the candidate overlay
 *     (infra/helm/aivo-service/overlays/learning-svc-generated-lesson-candidate.yaml),
 *     so a receipt recorded under any other lesson mode or kill-switch
 *     position is refused as `flags_mismatch`;
 *   - the prompt / model-policy / lesson-schema versions are READ from
 *     services/learning-svc/src/services/lesson-script-versions.ts, the same
 *     constants a sealed scorecard binds to;
 *   - the tenant is written only as `tenantRef` (sha256 of the tenant id),
 *     the reference learning-svc stamps on its serving-decision receipts.
 *
 * The operator supplies what only the operator knows: the candidate id, the
 * exact commit, the environment name, the tenant, the candidate's database
 * and each client's build. A manifest is refused unless the journey-evidence
 * verifier's own `candidateProblems` accepts it.
 *
 * The database is named by `--database-ref` (C12): the value
 * `node scripts/release/journey-server-evidence-export.mjs --print-database-ref`
 * prints for the candidate's database. A real candidate must name it. The
 * server-evidence exporter reads no other database for this manifest, and the
 * verifier accepts no export from another one.
 *
 * `--synthetic` writes a manifest labelled synthetic. The verifier awards a
 * synthetic candidate nothing; it exists to show the shape, never as evidence.
 *
 *   node scripts/release/generated-lesson-candidate.mjs \
 *     --candidate-id <id> --commit <40-hex sha> --environment <name> \
 *     --tenant-id <tenant uuid> | --tenant-ref <64-hex sha256> \
 *     --database-ref <64-hex, from journey-server-evidence-export.mjs --print-database-ref> \
 *     [--web-build <label>] [--ios-build <label>] [--android-build <label>] \
 *     --not-before <YYYY-MM-DDTHH:MM:SSZ> [--max-receipt-age-hours 72] \
 *     [--paused] [--synthetic] [--out <path>]
 *
 * `--paused` records the kill switch as engaged (a pause rehearsal): receipts
 * for that manifest must show the paused state.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseTopLevelEnv } from "../ci/check-learning-svc-lesson-mode.mjs";
import { CANDIDATE_SCHEMA, candidateProblems } from "../curriculum/journey-evidence.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const CANDIDATE_OVERLAY_REL = "infra/helm/aivo-service/overlays/learning-svc-generated-lesson-candidate.yaml";
export const LESSON_VERSIONS_REL = "services/learning-svc/src/services/lesson-script-versions.ts";
export const SYNTHETIC_NOTICE = "SYNTHETIC SAMPLE - invented values, not learner, device or release evidence";

const TRUTHY = new Set(["1", "true", "yes", "on"]);
const FALSY = new Set(["0", "false", "no", "off", ""]);

/** sha256 of the tenant id — the same reference learning-svc writes on serving-decision receipts. */
export function tenantRefOf(tenantId) {
  return createHash("sha256").update(String(tenantId)).digest("hex");
}

/** Read one `export const NAME = "value";` from the lesson version pins. */
function versionConstant(source, name) {
  const match = new RegExp(`export const ${name}\\s*=\\s*"([^"]+)"`).exec(source);
  if (!match) throw new Error(`${LESSON_VERSIONS_REL}: ${name} not found`);
  return match[1];
}

/**
 * The flags a receipt of this candidate must match, derived from the overlay
 * text and the version pins. `paused` overrides the overlay's released
 * kill-switch position for a pause rehearsal.
 */
export function candidateFlags({ overlayText, versionsText, paused = false }) {
  const env = parseTopLevelEnv(overlayText);
  if (!env) throw new Error(`${CANDIDATE_OVERLAY_REL}: no top-level env map`);
  const mode = env.AIVO_LESSON_SCRIPT_MODE;
  if (mode !== "llm_required") {
    throw new Error(
      `${CANDIDATE_OVERLAY_REL}: AIVO_LESSON_SCRIPT_MODE is ${JSON.stringify(mode)} — a generated-lesson candidate serves llm_required`,
    );
  }
  const killRaw = String(env.AIVO_KILL_GENERATED_LESSONS ?? "").toLowerCase();
  const flagRaw = env.AIVO_FEATURE_GENERATED_LESSONS;
  const killEngaged = paused || TRUTHY.has(killRaw) || (flagRaw !== undefined && FALSY.has(String(flagRaw).toLowerCase()));
  return {
    lessonScriptMode: mode,
    lessonServingState: killEngaged ? "paused" : mode,
    generatedLessonsKillSwitch: killEngaged,
    lessonPromptVersion: versionConstant(versionsText, "LESSON_PROMPT_VERSION"),
    lessonModelPolicyVersion: versionConstant(versionsText, "MODEL_POLICY_VERSION"),
    lessonSchemaVersion: versionConstant(versionsText, "LESSON_SCHEMA_VERSION"),
  };
}

/**
 * Build the manifest. Throws when the journey-evidence verifier would not
 * accept it, or when a non-synthetic manifest is missing what makes it a
 * real candidate.
 */
export function buildCandidateManifest(input) {
  const {
    candidateId,
    commit,
    environment,
    tenantId,
    tenantRef,
    databaseRef,
    builds = {},
    notBefore,
    maxReceiptAgeHours = 72,
    paused = false,
    synthetic = false,
    overlayText,
    versionsText,
  } = input;
  if (tenantId && tenantRef) throw new Error("give --tenant-id or --tenant-ref, not both");
  const ref = tenantRef ?? (tenantId ? tenantRefOf(tenantId) : undefined);
  const manifest = {
    schema: CANDIDATE_SCHEMA,
    ...(synthetic ? { synthetic: true, notice: SYNTHETIC_NOTICE } : {}),
    candidateId,
    commit,
    environment,
    tenantRef: ref,
    ...(databaseRef === undefined ? {} : { databaseRef }),
    builds: { web: builds.web ?? null, ios: builds.ios ?? null, android: builds.android ?? null },
    flags: candidateFlags({ overlayText, versionsText, paused }),
    notBefore,
    maxReceiptAgeHours,
  };
  const problems = candidateProblems(manifest);
  if (problems.length > 0) {
    throw new Error(`candidate manifest is not a valid ${CANDIDATE_SCHEMA}: ${problems.join(", ")}`);
  }
  if (!synthetic) {
    if (/^0{40}$/.test(commit)) throw new Error("a real candidate names a real commit (use --synthetic for a sample)");
    if (/^(synthetic|fixture)[-_:.]/i.test(candidateId) || /^(synthetic|fixture)[-_:.]/i.test(environment)) {
      throw new Error("a candidate or environment named synthetic/fixture must be written with --synthetic");
    }
    if (manifest.databaseRef === undefined) {
      throw new Error("a real candidate names its database (--database-ref; print it with journey-server-evidence-export.mjs --print-database-ref)");
    }
    if (Object.values(manifest.builds).every((b) => b === null)) {
      throw new Error("a real candidate names at least one client build (--web-build / --ios-build / --android-build)");
    }
  }
  return manifest;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--paused") args.paused = true;
    else if (a === "--synthetic") args.synthetic = true;
    else if (a.startsWith("--") && argv[i + 1] !== undefined) args[a.slice(2)] = argv[(i += 1)];
    else throw new Error(`unexpected argument ${a}`);
  }
  return args;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const manifest = buildCandidateManifest({
      candidateId: args["candidate-id"],
      commit: args.commit,
      environment: args.environment,
      tenantId: args["tenant-id"],
      tenantRef: args["tenant-ref"],
      databaseRef: args["database-ref"],
      builds: { web: args["web-build"], ios: args["ios-build"], android: args["android-build"] },
      notBefore: args["not-before"],
      maxReceiptAgeHours: args["max-receipt-age-hours"] === undefined ? 72 : Number(args["max-receipt-age-hours"]),
      paused: args.paused === true,
      synthetic: args.synthetic === true,
      overlayText: fs.readFileSync(path.join(ROOT, CANDIDATE_OVERLAY_REL), "utf8"),
      versionsText: fs.readFileSync(path.join(ROOT, LESSON_VERSIONS_REL), "utf8"),
    });
    const text = `${JSON.stringify(manifest, null, 2)}\n`;
    if (args.out) {
      fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
      fs.writeFileSync(path.resolve(args.out), text);
      console.log(`generated-lesson-candidate: wrote ${args.out} (${manifest.synthetic ? "SYNTHETIC" : "candidate"} ${manifest.candidateId})`);
    } else {
      process.stdout.write(text);
    }
  } catch (err) {
    console.error(`generated-lesson-candidate: ${err.message}`);
    process.exit(1);
  }
}
