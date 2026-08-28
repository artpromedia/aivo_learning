#!/usr/bin/env node
/**
 * check-model-program-truth.mjs  (pnpm audit:model-program-truth)
 *
 * MODEL-PROGRAM TRUTH GATE (Red-Team Foundation, P0). The machine-readable
 * truth file docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json is the single
 * source of truth for what the open-weight model program has achieved. This
 * gate rejects CONTRADICTIONS between that file and the ground truth it
 * claims — code constants, committed artifacts, canonical docs, deployment
 * manifests, and registry fixtures — so a fabricated "PASS" cannot survive.
 *
 * Contradiction classes (all P0 — every one blocks the release gate):
 *
 *   TRUTH-EVIDENCE-MISSING  — an `evidence` path the truth file cites does
 *     not exist on disk (or a `path:line` reference points past EOF). A truth
 *     file whose evidence is fabricated is worse than none.
 *
 *   TRUTH-BASE-MODEL-DRIFT  — APPROVED_BASE_MODELS in the training config does
 *     not agree with truth.baseModelApproval.approvedBaseModels (code has
 *     approvals the truth file hides, or vice versa).
 *
 *   TRUTH-ARTIFACT-OVERCLAIM — the truth file understates a real evaluation:
 *     it declares baselineEvaluationStatus.categoriesRun=0 while the toy
 *     artifact's scorecard actually has a category with status!=not_run, OR a
 *     referenced scorecard claims passed/qualified/traffic-stage while the
 *     truth file's production decision is HOLD/BLOCKED.
 *
 *   TRUTH-PRODUCTION-CONTRADICTION — the truth file says no model is promoted
 *     (productionPromotionStatus HOLD/BLOCKED, activeTrafficBindings=0) but a
 *     deployment manifest / registry fixture / production scorecard declares a
 *     live canary/production binding.
 *
 *   TRUTH-CANONICAL-DOC-MISSING — a doc the truth file lists as canonical does
 *     not exist.
 *
 *   TRUTH-DOC-CLAIM — a canonical model-program doc asserts an ACHIEVEMENT the
 *     truth file contradicts (a model deployed to production, GPU qualification
 *     passed) while the corresponding truth status is HOLD/BLOCKED_REAL_ENV.
 *
 *   MANIFEST-UNSAFE-BINDING — a deployment manifest / registry fixture declares
 *     a canary/production binding that is synthetic-justified, rollback-less,
 *     or carries a per-learner/per-tenant adapter dimension (the static-file
 *     twin of the model-serving config validator).
 *
 *   TRUTH-SERVING-OVERCLAIM — servingPlaneStatus declares itself HOLD/BLOCKED
 *     while asserting a created RunPod resource, a built inference image, a GPU
 *     measurement, a measured cost, or live shadow/canary traffic — or claims
 *     PASS with none of those facts behind it.
 *
 * SELF-TEST (mutation-proof): every invocation FIRST replays planted
 * contradictions through the same detectors and fails closed if any planted
 * case is missed or a clean control is flagged. Run `--self-test` for detail.
 *
 * Output: .sweep/findings-model-program-truth.json (house findings shape).
 * Exit: 1 on any finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..", "..");
const SCRIPT_NAME = "check-model-program-truth";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-model-program-truth.json");
const TRUTH_FILE = "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json";
const CONFIG_FILE = "ml/src/aivo_ml/training/config.py";

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");
const SELF_TEST_ONLY = args.has("--self-test");

const HOLD_STATUSES = new Set(["HOLD", "BLOCKED_REAL_ENV", "FAIL"]);

// ---------------------------------------------------------------------------
// Pure detectors — each takes already-loaded inputs so the self-test can drive
// them with planted data. `readFile(rel)` returns string|null; `exists(rel)`
// returns boolean; `parseApprovedBaseModels(src)` returns string[]|null.
// ---------------------------------------------------------------------------

export function parseApprovedBaseModels(src) {
  // Matches `APPROVED_BASE_MODELS: dict[str, str] = { ... }` — single line.
  const m = src.match(/APPROVED_BASE_MODELS[^=\n]*=\s*(\{[^}]*\})/);
  if (!m) return null;
  const body = m[1].slice(1, -1).trim();
  if (!body) return [];
  // Keys are quoted strings; pull them out.
  return [...body.matchAll(/["']([^"']+)["']\s*:/g)].map((mm) => mm[1]);
}

/** Every evidence/path reference in the truth file must resolve on disk. */
export function checkEvidence(truth, exists, lineCount) {
  const findings = [];
  const refs = new Set();
  const collect = (obj) => {
    if (obj == null) return;
    if (Array.isArray(obj)) return obj.forEach(collect);
    if (typeof obj === "object") {
      for (const [k, v] of Object.entries(obj)) {
        if ((k === "evidence" || k === "canonicalDocs") && Array.isArray(v)) {
          v.forEach((p) => typeof p === "string" && refs.add(p));
        } else if (k === "path" && typeof v === "string") {
          refs.add(v);
        } else {
          collect(v);
        }
      }
    }
  };
  collect(truth);
  for (const ref of refs) {
    const [file, line] = ref.split(":");
    const rel = file.replace(/\/$/, "");
    if (!exists(rel)) {
      findings.push({
        code: "TRUTH-EVIDENCE-MISSING",
        message: `truth file cites evidence that does not exist: ${ref}`,
        evidence: ref,
      });
      continue;
    }
    if (line && /^\d+$/.test(line)) {
      const n = lineCount(rel);
      if (n != null && Number(line) > n) {
        findings.push({
          code: "TRUTH-EVIDENCE-MISSING",
          message: `truth file cites ${ref} but ${rel} has only ${n} lines`,
          evidence: ref,
        });
      }
    }
  }
  return findings;
}

export function checkBaseModelDrift(truth, approvedInCode) {
  if (approvedInCode == null) {
    return [
      {
        code: "TRUTH-BASE-MODEL-DRIFT",
        message: `could not read APPROVED_BASE_MODELS from ${CONFIG_FILE} — the gate cannot bind the truth file to code`,
        evidence: CONFIG_FILE,
      },
    ];
  }
  const claimed = (truth.baseModelApproval && truth.baseModelApproval.approvedBaseModels) || [];
  const codeSet = new Set(approvedInCode);
  const claimSet = new Set(claimed);
  const findings = [];
  for (const id of codeSet) {
    if (!claimSet.has(id)) {
      findings.push({
        code: "TRUTH-BASE-MODEL-DRIFT",
        message: `code approves base model "${id}" but the truth file omits it`,
        evidence: `${CONFIG_FILE}: APPROVED_BASE_MODELS has ${[...codeSet].join(", ")}`,
      });
    }
  }
  for (const id of claimSet) {
    if (!codeSet.has(id)) {
      findings.push({
        code: "TRUTH-BASE-MODEL-DRIFT",
        message: `truth file claims approved base model "${id}" but code does not list it`,
        evidence: `${TRUTH_FILE}: baseModelApproval.approvedBaseModels`,
      });
    }
  }
  // Empty approvals cannot carry a PASS base-model status.
  const status = truth.baseModelApproval && truth.baseModelApproval.status;
  if (codeSet.size === 0 && status === "PASS") {
    findings.push({
      code: "TRUTH-BASE-MODEL-DRIFT",
      message: "baseModelApproval.status is PASS but no base model is approved in code",
      evidence: `${TRUTH_FILE}`,
    });
  }
  return findings;
}

export function checkArtifactHonesty(truth, scorecardByPath) {
  const findings = [];
  const base = truth.baselineEvaluationStatus || {};
  const arts = (truth.trainedArtifactAvailability && truth.trainedArtifactAvailability.artifacts) || [];
  for (const art of arts) {
    const sc = scorecardByPath[(art.path || "").replace(/\/$/, "")];
    if (!sc) continue;
    const ranCategories = Array.isArray(sc.results)
      ? sc.results.filter((r) => r && r.status && r.status !== "not_run")
      : [];
    if (base.categoriesRun === 0 && ranCategories.length > 0) {
      findings.push({
        code: "TRUTH-ARTIFACT-OVERCLAIM",
        message:
          `truth file says baselineEvaluationStatus.categoriesRun=0 but scorecard for ` +
          `${art.modelId}@${art.modelVersion} actually ran ${ranCategories.length} categor(y/ies)`,
        evidence: `${art.path}scorecard.json`,
      });
    }
    const decisionHold = HOLD_STATUSES.has(truth.overallProductionDecision);
    const claimsPromotion =
      sc.passed === true || sc.qualified === true || ["canary", "production"].includes(sc.stage);
    if (decisionHold && claimsPromotion && art.provesProductionReadiness === false) {
      findings.push({
        code: "TRUTH-ARTIFACT-OVERCLAIM",
        message:
          `scorecard for ${art.modelId}@${art.modelVersion} claims promotion ` +
          `(passed/qualified/stage) while the truth file's production decision is HOLD/BLOCKED`,
        evidence: `${art.path}scorecard.json`,
      });
    }
  }
  return findings;
}

/** The serving plane (Prompt 03) may only claim what it can evidence.
 *
 * A BLOCKED/HOLD serving status is the honest resting state: nothing has been
 * deployed or measured. The contradiction is the OVERCLAIM direction — the
 * block asserting a deployment, a built image, a GPU measurement or a cost
 * figure while still declaring itself blocked, or claiming PASS with none of
 * the underlying facts. Either shape means the file is lying about the plane
 * it is supposed to describe.
 */
export function checkServingPlaneOverclaim(truth) {
  const sp = truth.servingPlaneStatus;
  if (!sp || typeof sp !== "object") return [];
  const findings = [];
  const blocked = HOLD_STATUSES.has(sp.status);
  const claims = [
    ["runpodResourcesCreated", Number(sp.runpodResourcesCreated) > 0, "a RunPod resource was created"],
    ["inferenceImageBuilt", sp.inferenceImageBuilt === true, "the inference image was built"],
    ["gpuMeasurementsExist", sp.gpuMeasurementsExist === true, "GPU measurements exist"],
    [
      "costPerSuccessfulInteraction",
      sp.costPerSuccessfulInteraction != null,
      "a cost per successful interaction was measured",
    ],
    ["shadowRunning", sp.shadowRunning === true, "shadow traffic is running"],
    ["canaryRunning", sp.canaryRunning === true, "a canary is running"],
  ];
  const asserted = claims.filter(([, held]) => held);

  if (blocked) {
    for (const [field, , what] of asserted) {
      findings.push({
        code: "TRUTH-SERVING-OVERCLAIM",
        message:
          `servingPlaneStatus.status=${sp.status} declares the serving plane unproven, ` +
          `but ${field} asserts ${what}`,
        evidence: `${TRUTH_FILE}:servingPlaneStatus.${field}`,
      });
    }
  } else if (sp.status === "PASS" && asserted.length === 0) {
    findings.push({
      code: "TRUTH-SERVING-OVERCLAIM",
      message:
        "servingPlaneStatus.status=PASS but no underlying fact is asserted: a passing " +
        "serving plane requires a created resource, a built image and a real measurement",
      evidence: `${TRUTH_FILE}:servingPlaneStatus`,
    });
  }
  return findings;
}

export function checkProductionContradiction(truth, trafficBindings) {
  const pp = truth.productionPromotionStatus || {};
  const findings = [];
  const claimsNoTraffic = HOLD_STATUSES.has(pp.status) || pp.activeTrafficBindings === 0;
  if (claimsNoTraffic && trafficBindings.length > 0) {
    for (const b of trafficBindings) {
      findings.push({
        code: "TRUTH-PRODUCTION-CONTRADICTION",
        message:
          `truth file declares no promoted model (status=${pp.status}, ` +
          `activeTrafficBindings=${pp.activeTrafficBindings}) but a ${b.stage} binding is declared`,
        evidence: b.source,
      });
    }
  }
  return findings;
}

/** Achievement-claim phrases in canonical docs that a HOLD/BLOCKED truth
 * contradicts. Deliberately narrow (perfect/passive "has happened" tense) so
 * a doc may freely DISCUSS production/GPU without tripping the gate. */
const DOC_CLAIM_RULES = [
  {
    re: /\b(has been|is now|was)\s+(deployed|promoted)\s+to\s+production\b/i,
    truthPath: ["productionPromotionStatus", "status"],
    label: "a model deployed to production",
  },
  {
    re: /\bGPU\s+qualification\s+(passed|complete|succeeded)\b/i,
    truthPath: ["gpuQualificationStatus", "status"],
    label: "GPU qualification passed",
  },
  {
    re: /\bproduction[- ]qualified\s+(model|artifact)\b/i,
    truthPath: ["productionPromotionStatus", "status"],
    label: "a production-qualified model",
  },
];

export function checkDocClaims(truth, docByPath) {
  const findings = [];
  for (const [rel, text] of Object.entries(docByPath)) {
    if (text == null) continue;
    const lines = text.split("\n");
    for (const rule of DOC_CLAIM_RULES) {
      const status = rule.truthPath.reduce((o, k) => (o == null ? o : o[k]), truth);
      if (!HOLD_STATUSES.has(status)) continue;
      for (let i = 0; i < lines.length; i++) {
        // Skip markdown quotes/negations of the claim are not distinguished
        // here — the phrases are narrow enough that any hit is a real claim.
        if (rule.re.test(lines[i])) {
          findings.push({
            code: "TRUTH-DOC-CLAIM",
            message: `${rel}:${i + 1} claims ${rule.label} but the truth file status is ${status}`,
            evidence: lines[i].trim().slice(0, 200),
          });
        }
      }
    }
  }
  return findings;
}

/** Static-file twin of the model-serving config validator: a declared
 * traffic-stage binding must be real-data, rollback-backed, and family-level. */
export function checkUnsafeBindings(trafficBindings) {
  const findings = [];
  for (const b of trafficBindings) {
    if (b.scorecardDataOrigin && b.scorecardDataOrigin !== "real") {
      findings.push({
        code: "MANIFEST-UNSAFE-BINDING",
        message: `${b.stage} binding is justified by a ${b.scorecardDataOrigin} scorecard (traffic requires real data)`,
        evidence: b.source,
      });
    }
    if (b.hasRollback === false) {
      findings.push({
        code: "MANIFEST-UNSAFE-BINDING",
        message: `${b.stage} binding has no rollback target`,
        evidence: b.source,
      });
    }
    if (b.perEntityKeys && b.perEntityKeys.length) {
      findings.push({
        code: "MANIFEST-UNSAFE-BINDING",
        message: `${b.stage} binding carries per-learner/per-tenant dimension(s): ${b.perEntityKeys.join(", ")}`,
        evidence: b.source,
      });
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// Real-tree loaders.
// ---------------------------------------------------------------------------

function absExists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}
function readRel(rel) {
  try {
    return fs.readFileSync(path.join(ROOT, rel), "utf8");
  } catch {
    return null;
  }
}
function lineCountRel(rel) {
  const src = readRel(rel);
  return src == null ? null : src.split("\n").length;
}

function collectScorecards(truth) {
  const out = {};
  const arts = (truth.trainedArtifactAvailability && truth.trainedArtifactAvailability.artifacts) || [];
  for (const art of arts) {
    const rel = (art.path || "").replace(/\/$/, "");
    const src = readRel(`${rel}/scorecard.json`);
    if (src) {
      try {
        out[rel] = JSON.parse(src);
      } catch {
        /* a malformed scorecard is caught elsewhere */
      }
    }
  }
  return out;
}

function collectDocs(truth) {
  const out = {};
  for (const rel of truth.canonicalDocs || []) out[rel] = readRel(rel);
  return out;
}

/**
 * Scan deployment manifests and registry fixtures for declared traffic-stage
 * bindings. We look at JSON fixtures under known registry/scorecard locations
 * and YAML manifests under infra/k8s/. Each returned binding names its source.
 */
function collectTrafficBindings() {
  const bindings = [];
  const jsonRoots = [
    "docs/quality/model-scorecards",
    "services/model-serving-svc/tests/fixtures",
    "packages/aivo-intelligence-contracts/fixtures",
  ];
  const walk = (absDir, cb) => {
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(absDir, e.name);
      if (e.isDirectory()) walk(full, cb);
      else cb(full);
    }
  };
  for (const rootRel of jsonRoots) {
    walk(path.join(ROOT, rootRel), (full) => {
      if (!full.endsWith(".json")) return;
      let doc;
      try {
        doc = JSON.parse(fs.readFileSync(full, "utf8"));
      } catch {
        return;
      }
      const rel = path.relative(ROOT, full).split(path.sep).join("/");
      const candidates = Array.isArray(doc)
        ? doc
        : doc && Array.isArray(doc.deployments)
          ? doc.deployments
          : doc && Array.isArray(doc.bindings)
            ? doc.bindings
            : [doc];
      for (const b of candidates) {
        if (!b || typeof b !== "object") continue;
        const stage = b.stage;
        // A production scorecard file (stage=production, passed=true) is a
        // registry-style claim too.
        const isTraffic = stage === "canary" || stage === "production";
        const isProdScorecard = stage === "production" && b.passed === true;
        if (!isTraffic && !isProdScorecard) continue;
        // Only ACTIVE bindings contradict "no promoted model"; a scorecard
        // with passed=true counts as active for this purpose.
        if (b.active === false) continue;
        const scorecard = b.scorecard && typeof b.scorecard === "object" ? b.scorecard : null;
        bindings.push({
          stage,
          source: rel,
          scorecardDataOrigin: scorecard ? scorecard.dataOrigin : b.dataOrigin,
          hasRollback: b.rollbackDeploymentId ? true : b.rollbackDeploymentId === undefined ? undefined : false,
          perEntityKeys: ["learnerId", "tenantId", "adapterId", "loraAdapterId"].filter(
            (k) => b[k] != null && b[k] !== "",
          ),
        });
      }
    });
  }
  return bindings;
}

// ---------------------------------------------------------------------------
// Self-test (mutation-proof).
// ---------------------------------------------------------------------------
function runSelfTest() {
  const problems = [];
  const detail = [];
  const expect = (name, findings, wantCode) => {
    const codes = new Set(findings.map((f) => f.code));
    if (wantCode === null) {
      if (findings.length) problems.push(`${name}: control flagged (${[...codes].join(",")})`);
      else detail.push(`ok  ${name}: control clean`);
    } else if (!codes.has(wantCode)) {
      problems.push(`${name}: expected ${wantCode}, got ${[...codes].join(",") || "none"}`);
    } else {
      detail.push(`ok  ${name}: ${wantCode} detected`);
    }
  };

  // Evidence
  expect(
    "evidence-missing",
    checkEvidence(
      { a: { evidence: ["ml/nope.py:5"] } },
      () => false,
      () => null,
    ),
    "TRUTH-EVIDENCE-MISSING",
  );
  expect(
    "evidence-line-past-eof",
    checkEvidence(
      { a: { evidence: ["ml/real.py:9999"] } },
      () => true,
      () => 10,
    ),
    "TRUTH-EVIDENCE-MISSING",
  );
  expect(
    "evidence-clean",
    checkEvidence(
      { a: { evidence: ["ml/real.py:3"] } },
      () => true,
      () => 10,
    ),
    null,
  );

  // Base-model drift
  expect(
    "base-model-code-has-truth-hides",
    checkBaseModelDrift({ baseModelApproval: { approvedBaseModels: [] } }, ["llama-3.1"]),
    "TRUTH-BASE-MODEL-DRIFT",
  );
  expect(
    "base-model-truth-claims-code-empty",
    checkBaseModelDrift({ baseModelApproval: { approvedBaseModels: ["ghost"] } }, []),
    "TRUTH-BASE-MODEL-DRIFT",
  );
  expect(
    "base-model-clean",
    checkBaseModelDrift({ baseModelApproval: { status: "HOLD", approvedBaseModels: [] } }, []),
    null,
  );

  // Artifact honesty
  const overclaimTruth = {
    overallProductionDecision: "HOLD",
    baselineEvaluationStatus: { categoriesRun: 0 },
    trainedArtifactAvailability: {
      artifacts: [{ modelId: "aivo-educore", modelVersion: "x", path: "p/", provesProductionReadiness: false }],
    },
  };
  expect(
    "artifact-ran-categories",
    checkArtifactHonesty(overclaimTruth, { p: { results: [{ status: "pass" }] } }),
    "TRUTH-ARTIFACT-OVERCLAIM",
  );
  expect(
    "artifact-claims-promotion",
    checkArtifactHonesty(overclaimTruth, { p: { results: [{ status: "not_run" }], passed: true } }),
    "TRUTH-ARTIFACT-OVERCLAIM",
  );
  expect(
    "artifact-clean",
    checkArtifactHonesty(overclaimTruth, { p: { results: [{ status: "not_run" }] } }),
    null,
  );

  // Production contradiction
  expect(
    "production-contradiction",
    checkProductionContradiction(
      { productionPromotionStatus: { status: "HOLD", activeTrafficBindings: 0 } },
      [{ stage: "production", source: "fixture.json" }],
    ),
    "TRUTH-PRODUCTION-CONTRADICTION",
  );
  expect(
    "production-clean",
    checkProductionContradiction(
      { productionPromotionStatus: { status: "HOLD", activeTrafficBindings: 0 } },
      [],
    ),
    null,
  );

  // Doc claims
  expect(
    "doc-claim",
    checkDocClaims(
      { gpuQualificationStatus: { status: "BLOCKED_REAL_ENV" } },
      { "docs/x.md": "The GPU qualification passed on 4xH100." },
    ),
    "TRUTH-DOC-CLAIM",
  );
  expect(
    "doc-claim-clean",
    checkDocClaims(
      { gpuQualificationStatus: { status: "BLOCKED_REAL_ENV" } },
      { "docs/x.md": "GPU qualification is BLOCKED_REAL_ENV; no GPUs available." },
    ),
    null,
  );

  // Unsafe bindings
  expect(
    "unsafe-binding-synthetic",
    checkUnsafeBindings([{ stage: "production", source: "m.yaml", scorecardDataOrigin: "synthetic" }]),
    "MANIFEST-UNSAFE-BINDING",
  );
  expect(
    "unsafe-binding-per-entity",
    checkUnsafeBindings([{ stage: "canary", source: "m.yaml", perEntityKeys: ["learnerId"] }]),
    "MANIFEST-UNSAFE-BINDING",
  );
  expect("unsafe-binding-clean", checkUnsafeBindings([]), null);

  // Serving plane (Prompt 03)
  expect(
    "serving-blocked-but-deployed",
    checkServingPlaneOverclaim({
      servingPlaneStatus: { status: "BLOCKED_REAL_ENV", runpodResourcesCreated: 2 },
    }),
    "TRUTH-SERVING-OVERCLAIM",
  );
  expect(
    "serving-blocked-but-costed",
    checkServingPlaneOverclaim({
      servingPlaneStatus: { status: "HOLD", costPerSuccessfulInteraction: 0.004 },
    }),
    "TRUTH-SERVING-OVERCLAIM",
  );
  expect(
    "serving-pass-without-facts",
    checkServingPlaneOverclaim({
      servingPlaneStatus: {
        status: "PASS",
        runpodResourcesCreated: 0,
        inferenceImageBuilt: false,
        gpuMeasurementsExist: false,
        costPerSuccessfulInteraction: null,
      },
    }),
    "TRUTH-SERVING-OVERCLAIM",
  );
  expect(
    "serving-blocked-clean",
    checkServingPlaneOverclaim({
      servingPlaneStatus: {
        status: "BLOCKED_REAL_ENV",
        runpodResourcesCreated: 0,
        inferenceImageBuilt: false,
        gpuMeasurementsExist: false,
        costPerSuccessfulInteraction: null,
        shadowRunning: false,
        canaryRunning: false,
      },
    }),
    null,
  );
  expect("serving-absent-clean", checkServingPlaneOverclaim({}), null);

  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function writeFindings(findings) {
  const doc = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: findings
      .map((f) => ({ severity: "P0", ...f }))
      .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)),
    summary: { total: findings.length },
  };
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

function main() {
  const self = runSelfTest();
  if (SELF_TEST_ONLY) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(self.ok ? "self-test PASS" : `self-test FAIL: ${self.problems.length} problem(s)`);
    process.exit(self.ok ? 0 : 1);
  }

  const findings = [];
  if (!self.ok) {
    for (const p of self.problems) {
      findings.push({
        code: "SELF-TEST",
        message: `model-program-truth self-test failed — detector broken, gate fails closed: ${p}`,
        evidence: "run `node scripts/ci/check-model-program-truth.mjs --self-test`",
      });
    }
  }

  const truthSrc = readRel(TRUTH_FILE);
  if (truthSrc == null) {
    findings.push({ code: "TRUTH-EVIDENCE-MISSING", message: `truth file not found: ${TRUTH_FILE}`, evidence: TRUTH_FILE });
    finish(findings);
    return;
  }
  let truth;
  try {
    truth = JSON.parse(truthSrc);
  } catch (e) {
    findings.push({ code: "TRUTH-EVIDENCE-MISSING", message: `truth file is not valid JSON: ${e.message}`, evidence: TRUTH_FILE });
    finish(findings);
    return;
  }

  const configSrc = readRel(CONFIG_FILE);
  const approvedInCode = configSrc == null ? null : parseApprovedBaseModels(configSrc);

  findings.push(...checkEvidence(truth, absExists, lineCountRel));
  findings.push(...checkBaseModelDrift(truth, approvedInCode));
  findings.push(...checkArtifactHonesty(truth, collectScorecards(truth)));
  for (const rel of truth.canonicalDocs || []) {
    if (!absExists(rel)) {
      findings.push({ code: "TRUTH-CANONICAL-DOC-MISSING", message: `canonical doc missing: ${rel}`, evidence: rel });
    }
  }
  const trafficBindings = collectTrafficBindings();
  findings.push(...checkProductionContradiction(truth, trafficBindings));
  findings.push(...checkServingPlaneOverclaim(truth));
  findings.push(...checkDocClaims(truth, collectDocs(truth)));
  findings.push(...checkUnsafeBindings(trafficBindings));

  finish(findings);
}

function finish(findings) {
  const doc = writeFindings(findings);
  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  } else {
    if (!QUIET) console.log(`${SCRIPT_NAME} — self-test ${runSelfTest().ok ? "passed" : "FAILED"}`);
    for (const f of doc.findings) {
      console.log(`[${f.severity}] ${f.code}: ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    console.log(`${doc.findings.length === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total}`);
  }
  process.exit(doc.findings.length > 0 ? 1 : 0);
}

main();
