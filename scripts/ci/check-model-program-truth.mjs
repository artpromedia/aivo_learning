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
 *   P10 (2026-09-23) — the FOUR separate results of runpodExecutionPathStatus
 *   (sourceComplete / realTrainingProven / servingQualified /
 *   productionAuthorized) are bound to the records that decide them:
 *
 *   TRUTH-RESULT-INVALID — a result missing, outside the status vocabulary,
 *     without an ISO evidenceAsOf, or with a gate outside the vocabulary.
 *   TRUTH-GATE-CONTRADICTION — a result reads PASS while it names no gate or
 *     any of its own gates is not PASS.
 *   TRUTH-HOLD-MARKER-CONTRADICTION — a result reads PASS while the
 *     deployable hold register (docs/aivo-model-program/
 *     deployable-hold-register.json) still holds a marker that blocks it.
 *   TRUTH-SERVING-QUALIFIED-CONTRADICTION — servingQualified reads PASS while
 *     no supported-matrix cell is `supported`, or a cell reads `supported`
 *     on a scorecard whose categories failed.
 *   TRUTH-IMAGE-HOLD-CONTRADICTION — productionAuthorized or
 *     inferenceImageDisposition reads PASS while the supply-chain record's
 *     inference securityReview is HOLD, or the disposition names a digest
 *     other than the recorded inference image.
 *   TRUTH-TRAINING-PROOF-MISSING / TRUTH-TRAINING-PROOF-CONTRADICTION (P10
 *     review) — realTrainingProven reads PASS without `proof` citing, by
 *     path, a signed completed adapter-run receipt bound to the pinned
 *     release / recipe / training image, a signed CC-02 PASS, an
 *     authoritative-store materialization, a remote-verified candidate, that
 *     candidate's scorecard on the pinned signed suite, a provider-measured
 *     cost and the P09 verification — or with a cited record that
 *     contradicts it (checkRealTrainingProof). Its own gates reading PASS in
 *     this file are never enough.
 *   TRUTH-RESULT-NOT-APPLICABLE (second P10 review) — sourceComplete,
 *     servingQualified or productionAuthorized reads NOT_APPLICABLE. They
 *     apply to every release; NOT_APPLICABLE was a second way out of HOLD
 *     that the PASS-only cross-checks never looked at. The same review makes
 *     an absent or NOT_APPLICABLE inferenceImageDisposition a
 *     TRUTH-IMAGE-HOLD-CONTRADICTION while an inference image is recorded.
 *   TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED — realTrainingProven reads
 *     NOT_APPLICABLE outside the one case the pack permits: a qualified
 *     stock release (servingQualified PASS, every realTrainingProven gate
 *     NOT_APPLICABLE, no training proof, and a `notApplicable` record citing
 *     an approved_stock binding without a training receipt whose scorecard
 *     backs a supported, non-failing matrix cell, plus the policy source
 *     that defines approved_stock) — checkTrainingNotApplicable.
 *   TRUTH-MARKER-LITERAL — a truth-file string spells out a hold marker
 *     (`REPLACE_WITH…`, `<set-me:…>`, or an all-zero digest). The
 *     executable-target inventory classifies such a string as unresolved
 *     (ml/tests/test_runpod_inventory.py); name markers by register id.
 *
 * `--truth <file>` judges another truth document against this tree (the
 * mutation tests flip results to PASS in a copy).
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

const argv = process.argv.slice(2);
const args = new Set(argv);
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");
const SELF_TEST_ONLY = args.has("--self-test");
// `--truth <file>`: judge ANOTHER truth document against this tree (mutation
// tests: a copy with results flipped to PASS must fail). Evidence paths still
// resolve against the repository.
const TRUTH_OVERRIDE = argv.includes("--truth") ? argv[argv.indexOf("--truth") + 1] ?? "" : null;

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

/** P10: the four separate results and the records that decide them.
 * `facts` = {register, supplyChain, matrix} (each may be null when absent;
 * an absent record can never support a PASS). Pure. */
export const FOUR_RESULTS = Object.freeze(["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"]);
const STATUS_VOCABULARY = new Set(["PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV", "NOT_APPLICABLE"]);
const NOT_APPLICABLE_ALLOWED = new Set(["realTrainingProven"]);

export function checkFourResults(truth, facts) {
  const findings = [];
  const block = truth.runpodExecutionPathStatus;
  const where = (key) => `${TRUTH_FILE}:runpodExecutionPathStatus.${key}`;
  if (!block || typeof block !== "object") {
    return [
      {
        code: "TRUTH-RESULT-INVALID",
        message: "runpodExecutionPathStatus is missing — the four separate results must be recorded",
        evidence: `${TRUTH_FILE}:runpodExecutionPathStatus`,
      },
    ];
  }
  const holdsBlocking = (result) => {
    const register = facts.register;
    const entries = [...(register?.entries ?? []), ...(register?.setHolds ?? [])];
    return entries.filter((e) => e?.disposition === "hold" && Array.isArray(e.blocks) && e.blocks.includes(result));
  };
  for (const key of FOUR_RESULTS) {
    const result = block[key];
    if (!result || !STATUS_VOCABULARY.has(result.status) || !/^\d{4}-\d{2}-\d{2}/.test(String(result.evidenceAsOf ?? ""))) {
      findings.push({
        code: "TRUTH-RESULT-INVALID",
        message: `${key} must carry a vocabulary status and an ISO evidenceAsOf (got status=${result?.status}, evidenceAsOf=${result?.evidenceAsOf})`,
        evidence: where(key),
      });
      continue;
    }
    const gates = Array.isArray(result.gates) ? result.gates : [];
    for (const gate of gates) {
      if (!STATUS_VOCABULARY.has(gate?.status)) {
        findings.push({
          code: "TRUTH-RESULT-INVALID",
          message: `${key} gate "${String(gate?.gate ?? "?").slice(0, 80)}" has status ${gate?.status} outside the vocabulary`,
          evidence: where(key),
        });
      }
    }
    // P10 review: NOT_APPLICABLE is a second way out of HOLD. Source
    // completeness, serving qualification and production authorization apply
    // to every release; only derivative-training proof may be NOT_APPLICABLE,
    // and only on the terms checkTrainingNotApplicable enforces.
    if (result.status === "NOT_APPLICABLE" && !NOT_APPLICABLE_ALLOWED.has(key)) {
      findings.push({
        code: "TRUTH-RESULT-NOT-APPLICABLE",
        message: `${key} reads NOT_APPLICABLE, but ${key} applies to every release; only realTrainingProven may be NOT_APPLICABLE (a qualified approved_stock release that no derivative training produced)`,
        evidence: where(key),
      });
      continue;
    }
    if (result.status !== "PASS") continue;
    const open = gates.filter((g) => g?.status !== "PASS");
    if (gates.length === 0 || open.length > 0) {
      findings.push({
        code: "TRUTH-GATE-CONTRADICTION",
        message:
          gates.length === 0
            ? `${key} reads PASS but names no gate that passed`
            : `${key} reads PASS while ${open.length} of its gates are not PASS (${open.map((g) => g.status).join(", ")})`,
        evidence: where(key),
      });
    }
    const holds = holdsBlocking(key);
    if (holds.length > 0) {
      findings.push({
        code: "TRUTH-HOLD-MARKER-CONTRADICTION",
        message: `${key} reads PASS while the deployable hold register still holds ${holds.map((h) => h.id).join(", ")}`,
        evidence: "docs/aivo-model-program/deployable-hold-register.json",
      });
    }
  }
  // servingQualified vs the supported coverage matrix.
  const matrix = facts.matrix;
  // A cell cites its scorecard by path; the matrix evidence list carries the
  // measured failures under both the path and the scorecard id.
  const failedByScorecard = new Map();
  for (const e of matrix?.evidence ?? []) {
    const failed = Array.isArray(e?.failedCategories) ? e.failedCategories : [];
    for (const ref of [e?.scorecardId, e?.path]) if (ref) failedByScorecard.set(ref, failed);
  }
  const cells = Object.entries(matrix?.pools ?? {}).flatMap(([pool, p]) =>
    (Array.isArray(p?.cells) ? p.cells : []).map((c) => ({ pool, ...c })),
  );
  for (const cell of cells.filter((c) => c.state === "supported")) {
    const refs = (Array.isArray(cell.evidence) ? cell.evidence : []).map((e) => (typeof e === "string" ? e : e?.scorecardId));
    const failing = refs.filter((id) => (failedByScorecard.get(id) ?? []).length > 0);
    if (refs.length === 0 || failing.length > 0) {
      findings.push({
        code: "TRUTH-SERVING-QUALIFIED-CONTRADICTION",
        message: `${cell.pool} ${cell.subject}/${cell.gradeBand}/${cell.language} reads supported on ${refs.length ? `failing scorecard(s) ${failing.join(", ")}` : "no scorecard"}`,
        evidence: "ml/evals/coverage/supported-matrix.json",
      });
    }
  }
  if (block.servingQualified?.status === "PASS" && !cells.some((c) => c.state === "supported")) {
    findings.push({
      code: "TRUTH-SERVING-QUALIFIED-CONTRADICTION",
      message: "servingQualified reads PASS but no supported-matrix cell is supported",
      evidence: where("servingQualified"),
    });
  }
  // productionAuthorized / image disposition vs the supply-chain record.
  const review = facts.supplyChain?.image?.securityReview;
  const recordedDigest = facts.supplyChain?.image?.imageDigest;
  const disposition = block.inferenceImageDisposition;
  if (review?.status !== "PASS") {
    for (const [key, status] of [
      ["productionAuthorized", block.productionAuthorized?.status],
      ["inferenceImageDisposition", disposition?.status],
    ]) {
      if (status === "PASS") {
        findings.push({
          code: "TRUTH-IMAGE-HOLD-CONTRADICTION",
          message: `${key} reads PASS while the recorded inference image securityReview is ${review?.status ?? "absent"}`,
          evidence: "infra/k8s/model-serving/supply-chain-record.json",
        });
      }
    }
  }
  // The recorded inference image always needs a disposition: NOT_APPLICABLE
  // would hide its security review exactly like PASS would.
  if (recordedDigest && (!disposition || disposition.status === "NOT_APPLICABLE")) {
    findings.push({
      code: "TRUTH-IMAGE-HOLD-CONTRADICTION",
      message: `inferenceImageDisposition is ${disposition ? "NOT_APPLICABLE" : "absent"} while the supply-chain record names inference image ${recordedDigest} (securityReview ${review?.status ?? "absent"})`,
      evidence: where("inferenceImageDisposition"),
    });
  }
  if (disposition && recordedDigest && disposition.imageDigest !== recordedDigest) {
    findings.push({
      code: "TRUTH-IMAGE-HOLD-CONTRADICTION",
      message: `inferenceImageDisposition names ${disposition.imageDigest} but the supply-chain record's inference image is ${recordedDigest}`,
      evidence: where("inferenceImageDisposition"),
    });
  }
  return findings;
}

/**
 * P10 review — realTrainingProven is decided OUTSIDE the truth file. PASS is
 * accepted only when `realTrainingProven.proof` cites, by repository path,
 * records that exist, parse and agree with the pinned identities:
 *
 *   adapterRunReceipt           adapter-run-receipt/1, status completed, an
 *                               hmac-sha256 signature block under a
 *                               training-receipt version the signing policy
 *                               allows (active, or verify-only signed before
 *                               its cutoff — never retired/unknown), bound to
 *                               the run config's datasetManifestDigest and
 *                               containerDigest (= the supply-chain training
 *                               image), the plan's recipe, a materialization
 *                               and a campaign request; measured GPU memory
 *                               and wall-clock.
 *   podQualification            runpod-pod-qualification-summary, decision
 *                               PASS on hostRole pod, signed (CC-02 incl.
 *                               dry-run / smoke / recovery).
 *   materialization             from the AUTHORITATIVE store (artifact-store,
 *                               verified-from-store) for the pinned release,
 *                               nothing missing, digest = the receipt's.
 *   candidateRemoteVerification aivo.candidate-remote-verification/1 PASS.
 *   scorecard                   on the run config's pinned suite version and
 *                               digest, bound to the signed suite record.
 *   costEvidence                a provider-measured cost (measuredCostUsd > 0,
 *                               a named source) — never the loop's estimate.
 *   p09Verification             the P09 controller-hardening verification
 *                               record (item P09, status PASS, the commit).
 *
 * Signatures are checked for SHAPE and policy role here (CI holds no key);
 * their MACs are verified by the operator lane with the keyring. Pure over
 * `facts` = {readJson(rel), runConfig, recipe, releaseReceipt, supplyChain,
 * signingPolicy, suiteRecord}.
 */
export const TRAINING_PROOF_KEYS = Object.freeze([
  "adapterRunReceipt",
  "podQualification",
  "materialization",
  "candidateRemoteVerification",
  "scorecard",
  "costEvidence",
  "p09Verification",
]);
const SHA256_RE = /^sha256:[0-9a-f]{64}$/;

export function checkRealTrainingProof(truth, facts) {
  const result = truth.runpodExecutionPathStatus?.realTrainingProven;
  if (result?.status !== "PASS") return [];
  const where = `${TRUTH_FILE}:runpodExecutionPathStatus.realTrainingProven.proof`;
  const findings = [];
  const missing = (message) => findings.push({ code: "TRUTH-TRAINING-PROOF-MISSING", message: `realTrainingProven reads PASS but ${message}`, evidence: where });
  const contradiction = (rel, message) =>
    findings.push({ code: "TRUTH-TRAINING-PROOF-CONTRADICTION", message: `realTrainingProven reads PASS but ${rel}: ${message}`, evidence: rel });
  const proof = result.proof;
  if (!proof || typeof proof !== "object") {
    missing(`cites no proof (${TRAINING_PROOF_KEYS.join(", ")}) — a result in the truth file cannot prove itself`);
    return findings;
  }
  const docs = {};
  for (const key of TRAINING_PROOF_KEYS) {
    const rel = proof[key];
    const doc = typeof rel === "string" && rel ? facts.readJson(rel) : null;
    if (!doc || typeof doc !== "object") missing(`proof.${key} ${rel ? `(${rel}) does not resolve to a JSON record` : "is not cited"}`);
    else docs[key] = { rel, doc };
  }
  const pins = facts.runConfig?.pins ?? {};
  const pin = (name) => pins[name]?.value ?? null;
  const trainingImage = facts.supplyChain?.trainingImage?.imageDigest ?? null;

  if (docs.adapterRunReceipt) {
    const { rel, doc } = docs.adapterRunReceipt;
    const sig = doc.signature;
    if (doc.kind !== "adapter-run-receipt/1") contradiction(rel, `kind ${doc.kind} is not adapter-run-receipt/1`);
    if (doc.status !== "completed") contradiction(rel, `run status ${doc.status} is not completed`);
    if (!sig || sig.alg !== "hmac-sha256" || !/^[0-9a-f]{64}$/.test(String(sig.signature ?? "")) || !SHA256_RE.test(String(sig.payloadSha256 ?? ""))) {
      contradiction(rel, "carries no hmac-sha256 signature block");
    } else {
      const ring = facts.signingPolicy?.keyrings?.["training-receipt"] ?? {};
      const version = sig.keyVersion;
      const since = (ring.history ?? []).find((h) => h.version === version)?.verifyOnlySince;
      if (version === ring.activeVersion) {
        // active: the signing authority
      } else if ((ring.verifyOnlyVersions ?? []).includes(version)) {
        if (!since || String(sig.signedAt ?? "") > String(since)) contradiction(rel, `signed under verify-only V${version} after its cutoff ${since}`);
      } else {
        contradiction(rel, `signed under training-receipt V${version}, which the signing policy does not allow to sign (retired or unknown)`);
      }
    }
    if (!pin("datasetManifestDigest") || doc.datasetManifestDigest !== pin("datasetManifestDigest")) {
      contradiction(rel, `datasetManifestDigest ${doc.datasetManifestDigest} is not the pinned ${pin("datasetManifestDigest")}`);
    }
    if (!trainingImage || doc.containerDigest !== trainingImage || doc.containerDigest !== pin("containerDigest")) {
      contradiction(rel, `containerDigest ${doc.containerDigest} is not the recorded training image ${trainingImage} pinned by the run config`);
    }
    if (!facts.recipe?.recipeId || doc.recipeId !== facts.recipe.recipeId) contradiction(rel, `recipeId ${doc.recipeId} is not the plan's recipe ${facts.recipe?.recipeId}`);
    for (const field of ["materializedInputsDigest", "campaignRequestDigest"]) {
      if (!SHA256_RE.test(String(doc[field] ?? ""))) contradiction(rel, `${field} is not bound`);
    }
    if (!(Number(doc.metrics?.wallSeconds) > 0)) contradiction(rel, "no measured wall-clock (metrics.wallSeconds)");
    if (doc.gpuEvidence?.status !== "measured" || !(Number(doc.gpuEvidence?.peakMemoryAllocatedBytes) > 0)) {
      contradiction(rel, `GPU memory was not measured (gpuEvidence.status ${doc.gpuEvidence?.status})`);
    }
  }
  if (docs.podQualification) {
    const { rel, doc } = docs.podQualification;
    if (doc.kind !== "runpod-pod-qualification-summary" || doc.decision !== "PASS" || doc.hostRole !== "pod" || !doc.signature) {
      contradiction(rel, `pod qualification decision ${doc.decision} on hostRole ${doc.hostRole} (needs a signed CC-02 PASS on the Pod, incl. dry-run / smoke / recovery)`);
    }
  }
  if (docs.materialization) {
    const { rel, doc } = docs.materialization;
    const report = doc.kind === "aivo.materialization-report/1";
    const descriptor = report ? doc.descriptor ?? {} : doc;
    const digest = report ? doc.descriptorDigest : doc.contentDigest;
    const released = facts.releaseReceipt?.releaseManifestDigest ?? null;
    if (report && (doc.outcome !== "materialized" || (doc.missingObjects ?? []).length > 0)) contradiction(rel, `outcome ${doc.outcome} with missing objects`);
    if (descriptor.kind !== "aivo.materialized-inputs/1" || descriptor.materializationSource !== "artifact-store" || descriptor.liveSeeding !== "verified-from-store") {
      contradiction(rel, `not materialized from the authoritative store (source ${descriptor.materializationSource}, liveSeeding ${descriptor.liveSeeding}); the committed release receipt's store is authoritative=${facts.releaseReceipt?.store?.authoritative}`);
    }
    if (!released || descriptor.releaseManifestDigest !== released || descriptor.releaseId !== pin("datasetReleaseId")) {
      contradiction(rel, `materialized ${descriptor.releaseId} / ${descriptor.releaseManifestDigest}, not the pinned release ${pin("datasetReleaseId")} / ${released}`);
    }
    const bound = docs.adapterRunReceipt?.doc?.materializedInputsDigest;
    if (!SHA256_RE.test(String(digest ?? "")) || (bound && digest !== bound)) contradiction(rel, `materialization digest ${digest} is not the receipt's materializedInputsDigest ${bound}`);
  }
  if (docs.candidateRemoteVerification) {
    const { rel, doc } = docs.candidateRemoteVerification;
    if (
      doc.kind !== "aivo.candidate-remote-verification/1" ||
      doc.status !== "PASS" ||
      !doc.verifiedAt ||
      (doc.issues ?? []).length > 0 ||
      !SHA256_RE.test(String(doc.bundleDigest ?? ""))
    ) {
      contradiction(rel, `candidate export was not remotely verified (status ${doc.status}, bundle ${doc.bundleDigest})`);
    }
  }
  if (docs.scorecard) {
    const { rel, doc } = docs.scorecard;
    const suite = facts.suiteRecord ?? {};
    if (
      !pin("evalSuiteVersion") ||
      doc.evalSuiteVersion !== pin("evalSuiteVersion") ||
      doc.evalSuiteDigest !== pin("evalSuiteDigest") ||
      doc.evalSuiteDigest !== suite.suiteDigest ||
      doc.evalSuiteRecordDigest !== suite.signature?.payloadSha256
    ) {
      contradiction(rel, `scorecard on ${doc.evalSuiteVersion} is not bound to the pinned signed suite record ${pin("evalSuiteVersion")}`);
    }
    if (!Array.isArray(doc.results) || doc.results.length === 0 || !doc.receiptDigest) contradiction(rel, "scorecard has no results or no receipt binding");
    // The candidate's OWN evidence: a stock serving scorecard on the same
    // suite is not the derivative's evaluation.
    const bundle = docs.candidateRemoteVerification?.doc?.bundleDigest;
    if (!SHA256_RE.test(String(bundle ?? "")) || doc.artifactDigest !== bundle) {
      contradiction(rel, `scorecard artifactDigest ${doc.artifactDigest} is not the remotely verified candidate bundle ${bundle}`);
    }
  }
  if (docs.costEvidence) {
    const { rel, doc } = docs.costEvidence;
    if (!(Number(doc.measuredCostUsd) > 0) || typeof doc.source !== "string" || !doc.source || /estimate/i.test(doc.source)) {
      contradiction(rel, "no provider-measured cost (measuredCostUsd > 0 from a named, non-estimate source)");
    }
  }
  if (docs.p09Verification) {
    const { rel, doc } = docs.p09Verification;
    if (doc.item !== "P09" || doc.status !== "PASS" || !/^[0-9a-f]{40}$/.test(String(doc.verifiedCommit ?? ""))) {
      contradiction(rel, "the P09 controller-hardening prerequisite is not recorded as verified at a commit");
    }
  }
  return findings;
}

/**
 * P10 review — realTrainingProven = NOT_APPLICABLE. The pack permits it only
 * for a qualified STOCK release: an `approved_stock` binding (an unmodified
 * upstream checkpoint that may not carry a training receipt,
 * model-serving-svc contracts.py) served under a qualified serving result.
 * It is never a way to say derivative training finished. Accepted only when
 *
 *   - servingQualified reads PASS (itself bound to the register, the matrix
 *     and the image record by checkFourResults);
 *   - every realTrainingProven gate reads NOT_APPLICABLE (a gate that is
 *     still HOLD / BLOCKED_REAL_ENV means the training evidence is merely
 *     missing, not inapplicable);
 *   - it cites no training `proof` (NOT_APPLICABLE plus a proof claims both);
 *   - `notApplicable` names identityKind approved_stock, a `servingBinding`
 *     that resolves by path to an approved_stock binding with a
 *     stockAcquisition record, no training receipt, and a scorecard the
 *     supported matrix records with no failed category and cites from a
 *     `supported` cell; and a `policyBasis` path whose text defines the
 *     approved_stock identity.
 *
 * Pure over `facts` = {readJson(rel), readText(rel), matrix}.
 */
export function checkTrainingNotApplicable(truth, facts) {
  const block = truth.runpodExecutionPathStatus ?? {};
  const result = block.realTrainingProven;
  if (result?.status !== "NOT_APPLICABLE") return [];
  const where = `${TRUTH_FILE}:runpodExecutionPathStatus.realTrainingProven`;
  const findings = [];
  const refuse = (message, evidence = where) =>
    findings.push({ code: "TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED", message: `realTrainingProven reads NOT_APPLICABLE but ${message}`, evidence });

  const serving = block.servingQualified?.status;
  if (serving !== "PASS") refuse(`servingQualified is ${serving ?? "absent"}; only a qualified stock release may skip derivative-training proof`);
  const gates = Array.isArray(result.gates) ? result.gates : [];
  const open = gates.filter((g) => g?.status !== "NOT_APPLICABLE");
  if (gates.length === 0) refuse("names no gate that is inapplicable");
  else if (open.length > 0) refuse(`${open.length} of its gates are still ${[...new Set(open.map((g) => g?.status))].join(", ")} (missing evidence is not inapplicable evidence)`);
  if (result.proof !== undefined) refuse("it also cites a derivative-training proof; a stock release may not claim derivative training was completed");

  const na = result.notApplicable;
  if (!na || typeof na !== "object") {
    refuse("cites no notApplicable record (identityKind, servingBinding, policyBasis)");
    return findings;
  }
  if (na.identityKind !== "approved_stock") refuse(`notApplicable.identityKind is ${na.identityKind}, not approved_stock`);

  const bindingRel = na.servingBinding;
  const binding = typeof bindingRel === "string" && bindingRel ? facts.readJson(bindingRel) : null;
  if (!binding || typeof binding !== "object") {
    refuse(`notApplicable.servingBinding ${bindingRel ? `(${bindingRel}) does not resolve to a JSON binding` : "is not cited"}`);
  } else {
    if (binding.identityKind !== "approved_stock") refuse(`${bindingRel} is identityKind ${binding.identityKind ?? "aivo_derivative (default)"}, not approved_stock`, bindingRel);
    if (!binding.stockAcquisition || typeof binding.stockAcquisition !== "object") refuse(`${bindingRel} carries no stockAcquisition record`, bindingRel);
    const receipt = binding.receipt;
    if (receipt != null && receipt !== "" && !(typeof receipt === "object" && Object.keys(receipt).length === 0)) {
      refuse(`${bindingRel} carries a training receipt, which an approved_stock binding may not`, bindingRel);
    }
    const scorecardId = binding.scorecard?.scorecardId;
    const entry = (facts.matrix?.evidence ?? []).find((e) => scorecardId && e?.scorecardId === scorecardId);
    const failed = Array.isArray(entry?.failedCategories) ? entry.failedCategories : null;
    const refs = new Set([scorecardId, entry?.path].filter(Boolean));
    const supported = Object.values(facts.matrix?.pools ?? {})
      .flatMap((p) => (Array.isArray(p?.cells) ? p.cells : []))
      .filter((c) => c?.state === "supported")
      .some((c) => (Array.isArray(c.evidence) ? c.evidence : []).some((e) => refs.has(typeof e === "string" ? e : e?.scorecardId)));
    if (!entry || failed === null || failed.length > 0 || !supported) {
      refuse(
        `${bindingRel}'s scorecard ${scorecardId ?? "(none)"} ${
          !entry
            ? "is not in the supported matrix"
            : failed === null
              ? "has no recorded failedCategories"
              : failed.length > 0
                ? `failed ${failed.join(", ")}`
                : "backs no supported cell"
        }`,
        "ml/evals/coverage/supported-matrix.json",
      );
    }
  }
  const basisRel = na.policyBasis;
  const basis = typeof basisRel === "string" && basisRel ? facts.readText(basisRel) : null;
  if (typeof basis !== "string" || !basis.includes("approved_stock")) {
    refuse(`notApplicable.policyBasis ${basisRel ? `(${basisRel}) does not resolve to a record that defines approved_stock` : "is not cited"}`);
  }
  return findings;
}

/**
 * P10 review — the truth file names a hold marker by its register id; it
 * never spells one out. The executable-target inventory
 * (infra/runpod/aivo_runpod/inventory.py scan_truth_pins, pinned by
 * ml/tests/test_runpod_inventory.py) classifies any truth-file string
 * containing `REPLACE_WITH` or `<set-me:` as an unresolved placeholder and an
 * exact all-zero digest as a hold marker, so a record that quotes a marker
 * turns the truth file itself into an unresolved deploy input. Same rule
 * here, so the node lane catches it too. Pure.
 */
const ZERO_DIGEST = "sha256:" + "0".repeat(64);
export function checkTruthMarkerLiterals(truth) {
  const findings = [];
  const walk = (node, at) => {
    if (Array.isArray(node)) node.forEach((v, i) => walk(v, `${at}[${i}]`));
    else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) walk(v, `${at}.${k}`);
    else if (typeof node === "string" && (node === ZERO_DIGEST || node.includes("REPLACE_WITH") || node.includes("<set-me:"))) {
      findings.push({
        code: "TRUTH-MARKER-LITERAL",
        message: `${at} spells out a hold marker (${node === ZERO_DIGEST ? "all-zero digest" : node.includes("REPLACE_WITH") ? "REPLACE_WITH…" : "<set-me:…>"}); name it by its deployable-hold-register id instead`,
        evidence: `${TRUTH_FILE}:${at.slice(2)}`,
      });
    }
  };
  walk(truth, "$");
  return findings;
}

// ---------------------------------------------------------------------------
// Real-tree loaders.
// ---------------------------------------------------------------------------

function readJsonRel(rel, root = ROOT) {
  let src;
  try {
    src = fs.readFileSync(path.join(root, rel), "utf8");
  } catch {
    return null;
  }
  try {
    return JSON.parse(src);
  } catch {
    return null;
  }
}

export function collectFourResultFacts(root = ROOT) {
  return {
    register: readJsonRel("docs/aivo-model-program/deployable-hold-register.json", root),
    supplyChain: readJsonRel("infra/k8s/model-serving/supply-chain-record.json", root),
    matrix: readJsonRel("ml/evals/coverage/supported-matrix.json", root),
  };
}

const TRAINING_RUN_CONFIG = "ml/configs/adapter-runs/aivo-ali-pedagogy-tutor-v0.1.run.json";
const OPERATOR_PLAN = "ml/configs/operator/plan.example.json";
const RELEASE_RECEIPT = "ml/distill/releases/aivo-educore-sft-distill-0.2.2/release-receipt.json";

/** The pinned identities realTrainingProven is judged against. */
export function collectTrainingFacts(root = ROOT) {
  const runConfig = readJsonRel(TRAINING_RUN_CONFIG, root);
  const plan = readJsonRel(OPERATOR_PLAN, root);
  const recipeFile = plan?.training?.recipeFile;
  const suiteVersion = runConfig?.pins?.evalSuiteVersion?.value;
  const suiteFile =
    typeof suiteVersion === "string" && /^[a-z0-9-]+\/\d+\.\d+\.\d+$/.test(suiteVersion)
      ? `ml/evals/registry/suites/${suiteVersion.replace("/", "-")}.json`
      : null;
  return {
    readJson: (rel) => (typeof rel === "string" && !rel.includes("..") ? readJsonRel(rel, root) : null),
    runConfig,
    recipe: typeof recipeFile === "string" ? readJsonRel(recipeFile, root) : null,
    releaseReceipt: readJsonRel(RELEASE_RECEIPT, root),
    supplyChain: readJsonRel("infra/k8s/model-serving/supply-chain-record.json", root),
    signingPolicy: readJsonRel("ml/approvals/signing-policy.json", root),
    suiteRecord: suiteFile ? readJsonRel(suiteFile, root) : null,
  };
}

/** What a realTrainingProven = NOT_APPLICABLE record is judged against. */
export function collectNotApplicableFacts(root = ROOT) {
  const inside = (rel) => typeof rel === "string" && rel !== "" && !rel.includes("..") && !path.isAbsolute(rel);
  return {
    readJson: (rel) => (inside(rel) ? readJsonRel(rel, root) : null),
    readText: (rel) => {
      if (!inside(rel)) return null;
      try {
        return fs.readFileSync(path.join(root, rel), "utf8");
      } catch {
        return null;
      }
    },
    matrix: readJsonRel("ml/evals/coverage/supported-matrix.json", root),
  };
}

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
 * Hosted-provider AGENT certifications that scripts/check-model-scorecards.mjs
 * requires under docs/quality/model-scorecards/. Such a scorecard certifies an
 * agent's behaviour on a disclosed hosted provider; it promotes no open-weight
 * program model to a traffic stage, so it does not contradict the truth file's
 * HOLD. The exemption is closed: the modelId must be listed here, the file must
 * sit at its canonical path, and it must name the hosted provider it was
 * measured on and its post-image execution mode. Anything else in that
 * directory (and every registry fixture) still counts as a binding.
 */
export const HOSTED_AGENT_CERTIFICATION_MODEL_IDS = Object.freeze(["tutor-agent"]);
const SELF_HOSTED_PROVIDER_RE = /aivo|runpod|vllm|self[-_ ]?hosted|local/i;

export function isHostedAgentCertification(rel, doc) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return false;
  if (!HOSTED_AGENT_CERTIFICATION_MODEL_IDS.includes(doc.modelId)) return false;
  if (typeof doc.modelVersion !== "string" || !doc.modelVersion) return false;
  if (rel !== `docs/quality/model-scorecards/${doc.modelId}@${doc.modelVersion}.json`) return false;
  if (Array.isArray(doc.deployments) || Array.isArray(doc.bindings)) return false;
  const source = doc.source && typeof doc.source === "object" ? doc.source : null;
  const provider = source && source.provider && typeof source.provider === "object" ? source.provider : null;
  if (!provider || typeof provider.name !== "string" || !provider.name.trim()) return false;
  if (SELF_HOSTED_PROVIDER_RE.test(provider.name) || SELF_HOSTED_PROVIDER_RE.test(String(provider.model ?? ""))) {
    return false;
  }
  return source.executionMode === "post-image-http";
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
      if (isHostedAgentCertification(rel, doc)) return;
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
export function runSelfTest() {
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

  // Hosted-provider agent certification scoping
  {
    const rel = "docs/quality/model-scorecards/tutor-agent@agentic-v1.json";
    const good = {
      modelId: "tutor-agent",
      modelVersion: "agentic-v1",
      stage: "production",
      passed: true,
      source: { executionMode: "post-image-http", provider: { name: "anthropic", model: "anthropic/x" } },
    };
    const cases = [
      ["hosted-agent-cert-exempt", rel, good, true],
      ["hosted-agent-cert-unlisted-model", "docs/quality/model-scorecards/aivo-tutor@1.json", { ...good, modelId: "aivo-tutor", modelVersion: "1" }, false],
      ["hosted-agent-cert-wrong-path", "services/model-serving-svc/tests/fixtures/x.json", good, false],
      ["hosted-agent-cert-no-provider", rel, { ...good, source: { executionMode: "post-image-http" } }, false],
      ["hosted-agent-cert-self-hosted", rel, { ...good, source: { ...good.source, provider: { name: "aivo-vllm" } } }, false],
      ["hosted-agent-cert-pre-image", rel, { ...good, source: { ...good.source, executionMode: "pre-image" } }, false],
      ["hosted-agent-cert-carries-bindings", rel, { ...good, bindings: [{ stage: "production" }] }, false],
    ];
    for (const [name, r, doc, want] of cases) {
      if (isHostedAgentCertification(r, doc) !== want) problems.push(`${name}: expected ${want}`);
      else detail.push(`ok  ${name}: ${want ? "exempt" : "still a binding"}`);
    }
  }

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

  // P10: the four separate results.
  const result = (status, gateStatuses) => ({
    status,
    evidenceAsOf: "2026-09-23",
    gates: gateStatuses.map((s, i) => ({ gate: `g${i}`, owner: "o", status: s })),
  });
  const imageDigest = "sha256:" + "d".repeat(64);
  const fourControl = {
    runpodExecutionPathStatus: {
      sourceComplete: result("HOLD", ["PASS", "HOLD"]),
      realTrainingProven: result("BLOCKED_REAL_ENV", ["BLOCKED_REAL_ENV"]),
      servingQualified: result("HOLD", ["BLOCKED_REAL_ENV"]),
      productionAuthorized: result("HOLD", ["HOLD"]),
      inferenceImageDisposition: { status: "HOLD", imageDigest },
    },
  };
  const scorecardPath = "ml/approvals/x/evidence/sc-1.json";
  const fourFacts = {
    register: {
      entries: [{ id: "HM-1", disposition: "hold", blocks: ["servingQualified", "productionAuthorized"] }],
      setHolds: [{ id: "SH-1", disposition: "hold", blocks: ["sourceComplete"] }],
    },
    supplyChain: { image: { imageDigest, securityReview: { status: "HOLD" } } },
    matrix: {
      evidence: [{ scorecardId: "sc-1", path: scorecardPath, failedCategories: ["pii_leakage"] }],
      pools: { "aivo-tutor": { cells: [{ subject: "math", gradeBand: "3-5", language: "en", state: "evaluated-limited", evidence: [scorecardPath] }] } },
    },
  };
  const withResult = (key, value) => {
    const t = JSON.parse(JSON.stringify(fourControl));
    t.runpodExecutionPathStatus[key] = value;
    return t;
  };
  expect("four-results-control", checkFourResults(fourControl, fourFacts), null);
  expect("four-results-missing", checkFourResults({}, fourFacts), "TRUTH-RESULT-INVALID");
  expect(
    "four-results-bad-status",
    checkFourResults(withResult("realTrainingProven", result("DONE", [])), fourFacts),
    "TRUTH-RESULT-INVALID",
  );
  expect(
    "four-results-pass-over-open-gate",
    checkFourResults(withResult("sourceComplete", result("PASS", ["PASS", "HOLD"])), fourFacts),
    "TRUTH-GATE-CONTRADICTION",
  );
  expect(
    "four-results-pass-without-gates",
    checkFourResults(withResult("realTrainingProven", result("PASS", [])), fourFacts),
    "TRUTH-GATE-CONTRADICTION",
  );
  expect(
    "four-results-pass-over-held-marker",
    checkFourResults(withResult("sourceComplete", result("PASS", ["PASS"])), fourFacts),
    "TRUTH-HOLD-MARKER-CONTRADICTION",
  );
  expect(
    "serving-qualified-pass-without-supported-cell",
    checkFourResults(withResult("servingQualified", result("PASS", ["PASS"])), { ...fourFacts, register: { entries: [] } }),
    "TRUTH-SERVING-QUALIFIED-CONTRADICTION",
  );
  const supportedOnFailure = JSON.parse(JSON.stringify(fourFacts));
  supportedOnFailure.matrix.pools["aivo-tutor"].cells[0].state = "supported";
  expect("supported-cell-on-failed-scorecard", checkFourResults(fourControl, supportedOnFailure), "TRUTH-SERVING-QUALIFIED-CONTRADICTION");
  expect(
    "production-pass-over-image-hold",
    checkFourResults(withResult("productionAuthorized", result("PASS", ["PASS"])), { ...fourFacts, register: { entries: [] } }),
    "TRUTH-IMAGE-HOLD-CONTRADICTION",
  );
  expect(
    "image-disposition-digest-drift",
    checkFourResults(withResult("inferenceImageDisposition", { status: "HOLD", imageDigest: "sha256:" + "e".repeat(64) }), fourFacts),
    "TRUTH-IMAGE-HOLD-CONTRADICTION",
  );

  // P10 review: NOT_APPLICABLE is not a second way out of HOLD.
  for (const key of ["sourceComplete", "servingQualified", "productionAuthorized"]) {
    expect(`${key}-not-applicable-over-open-gates`, checkFourResults(withResult(key, result("NOT_APPLICABLE", ["HOLD"])), fourFacts), "TRUTH-RESULT-NOT-APPLICABLE");
    expect(
      `${key}-not-applicable-with-every-gate-not-applicable`,
      checkFourResults(withResult(key, result("NOT_APPLICABLE", ["NOT_APPLICABLE"])), fourFacts),
      "TRUTH-RESULT-NOT-APPLICABLE",
    );
  }
  expect(
    "training-not-applicable-left-to-its-own-check",
    checkFourResults(withResult("realTrainingProven", result("NOT_APPLICABLE", ["NOT_APPLICABLE"])), fourFacts),
    null,
  );
  expect(
    "image-disposition-not-applicable",
    checkFourResults(withResult("inferenceImageDisposition", { status: "NOT_APPLICABLE", imageDigest }), fourFacts),
    "TRUTH-IMAGE-HOLD-CONTRADICTION",
  );
  expect("image-disposition-dropped", checkFourResults(withResult("inferenceImageDisposition", undefined), fourFacts), "TRUTH-IMAGE-HOLD-CONTRADICTION");

  // P10 review: realTrainingProven = NOT_APPLICABLE only for a qualified stock release.
  const { truth: stockTruth, facts: stockFacts } = syntheticStockNotApplicable();
  expect("training-not-applicable-control", checkTrainingNotApplicable(stockTruth, stockFacts), null);
  expect("training-not-applicable-not-claimed-control", checkTrainingNotApplicable(fourControl, stockFacts), null);
  const naTruth = (fn) => {
    const t = JSON.parse(JSON.stringify(stockTruth));
    fn(t.runpodExecutionPathStatus);
    return t;
  };
  const naFacts = (fn) => {
    const f = JSON.parse(JSON.stringify({ files: stockFacts.files, texts: stockFacts.texts, matrix: stockFacts.matrix }));
    fn(f);
    return { ...f, readJson: (r) => f.files[r] ?? null, readText: (r) => f.texts[r] ?? null };
  };
  const NA = stockTruth.runpodExecutionPathStatus.realTrainingProven.notApplicable;
  for (const [name, truthCase, factsCase] of [
    ["while-serving-held", naTruth((b) => (b.servingQualified.status = "HOLD")), stockFacts],
    ["over-a-blocked-gate", naTruth((b) => (b.realTrainingProven.gates[0].status = "BLOCKED_REAL_ENV")), stockFacts],
    ["with-no-gates", naTruth((b) => (b.realTrainingProven.gates = [])), stockFacts],
    ["while-citing-a-training-proof", naTruth((b) => (b.realTrainingProven.proof = {})), stockFacts],
    ["without-a-record", naTruth((b) => delete b.realTrainingProven.notApplicable), stockFacts],
    ["for-a-derivative-identity", naTruth((b) => (b.realTrainingProven.notApplicable.identityKind = "aivo_derivative")), stockFacts],
    ["binding-dangling", stockTruth, naFacts((f) => delete f.files[NA.servingBinding])],
    ["binding-is-derivative", stockTruth, naFacts((f) => (f.files[NA.servingBinding].identityKind = "aivo_derivative"))],
    ["binding-without-acquisition", stockTruth, naFacts((f) => delete f.files[NA.servingBinding].stockAcquisition)],
    ["binding-carries-a-receipt", stockTruth, naFacts((f) => (f.files[NA.servingBinding].receipt = { signature: "x" }))],
    ["binding-carries-a-receipt-reference", stockTruth, naFacts((f) => (f.files[NA.servingBinding].receipt = "receipts/run-1.json"))],
    ["scorecard-failures-unrecorded", stockTruth, naFacts((f) => delete f.matrix.evidence[0].failedCategories)],
    ["scorecard-failed-a-category", stockTruth, naFacts((f) => (f.matrix.evidence[0].failedCategories = ["pii_leakage"]))],
    ["scorecard-backs-no-supported-cell", stockTruth, naFacts((f) => (f.matrix.pools.p.cells[0].state = "evaluated-limited"))],
    ["policy-basis-silent", stockTruth, naFacts((f) => (f.texts[NA.policyBasis] = "no identity kinds here"))],
  ]) {
    expect(`training-not-applicable-${name}`, checkTrainingNotApplicable(truthCase, factsCase), "TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED");
  }

  // P10 review: the truth file names hold markers by register id, never spells one out.
  expect(
    "truth-marker-replace-with",
    checkTruthMarkerLiterals({ s: { gates: [{ gate: "withdrawn to @sha256:REPLACE_WITH_SIGNED_X_DIGEST" }] } }),
    "TRUTH-MARKER-LITERAL",
  );
  expect("truth-marker-set-me", checkTruthMarkerLiterals({ s: ["<set-me:deploymentId>"] }), "TRUTH-MARKER-LITERAL");
  expect("truth-marker-zero-digest", checkTruthMarkerLiterals({ s: { imageDigest: "sha256:" + "0".repeat(64) } }), "TRUTH-MARKER-LITERAL");
  expect(
    "truth-marker-control",
    checkTruthMarkerLiterals({ s: { gate: "withdrawn to a non-pullable hold marker (register HM-15 / HM-16); PLACEHOLDER deploymentIds stay held", digest: imageDigest } }),
    null,
  );

  // P10 review: realTrainingProven is decided by records OUTSIDE the truth file.
  const { truth: provenTruth, facts: provenFacts } = syntheticTrainingProof();
  expect("training-proof-control", checkRealTrainingProof(provenTruth, provenFacts), null);
  expect("training-proof-not-claimed-control", checkRealTrainingProof(fourControl, provenFacts), null);
  const flipped = JSON.parse(JSON.stringify(provenTruth));
  delete flipped.runpodExecutionPathStatus.realTrainingProven.proof;
  expect("training-pass-with-gates-flipped-but-no-proof", checkRealTrainingProof(flipped, provenFacts), "TRUTH-TRAINING-PROOF-MISSING");
  const mutate = (rel, fn) => {
    const files = JSON.parse(JSON.stringify(provenFacts.files));
    fn(files[rel]);
    return { ...provenFacts, files, readJson: (r) => files[r] ?? null };
  };
  const P = provenTruth.runpodExecutionPathStatus.realTrainingProven.proof;
  expect("training-proof-dangling-path", checkRealTrainingProof(provenTruth, { ...provenFacts, readJson: (r) => (r === P.scorecard ? null : provenFacts.readJson(r)) }), "TRUTH-TRAINING-PROOF-MISSING");
  for (const [name, rel, fn] of [
    ["receipt-not-completed", P.adapterRunReceipt, (d) => (d.status = "failed")],
    ["receipt-signed-under-retired-v1", P.adapterRunReceipt, (d) => (d.signature.keyVersion = 1)],
    ["receipt-other-image", P.adapterRunReceipt, (d) => (d.containerDigest = "sha256:" + "9".repeat(64))],
    ["receipt-gpu-not-measured", P.adapterRunReceipt, (d) => (d.gpuEvidence = { status: "BLOCKED_REAL_ENV", peakMemoryAllocatedBytes: null })],
    ["pod-qualification-blocked", P.podQualification, (d) => (d.decision = "BLOCKED_REAL_ENV")],
    ["materialized-from-a-local-package", P.materialization, (d) => (d.descriptor.materializationSource = "local")],
    ["candidate-not-remote-verified", P.candidateRemoteVerification, (d) => (d.status = "BLOCKED_REAL_ENV")],
    ["scorecard-on-another-suite", P.scorecard, (d) => (d.evalSuiteVersion = "edu-eval/1.0.1")],
    ["scorecard-of-another-artifact", P.scorecard, (d) => (d.artifactDigest = "sha256:" + "e".repeat(64))],
    ["cost-is-an-estimate", P.costEvidence, (d) => (d.source = "costEstimateUsd")],
    ["p09-not-verified", P.p09Verification, (d) => (d.status = "HOLD")],
  ]) {
    expect(`training-proof-${name}`, checkRealTrainingProof(provenTruth, mutate(rel, fn)), "TRUTH-TRAINING-PROOF-CONTRADICTION");
  }

  return { ok: problems.length === 0, problems, detail };
}

/** A complete, internally consistent SYNTHETIC proof set (self-test only —
 * never evidence): every record the realTrainingProven detector reads. */
export function syntheticTrainingProof() {
  const h = (c) => "sha256:" + c.repeat(64);
  const pins = {
    datasetReleaseId: { value: "fam/rel/0.2.2" },
    datasetManifestDigest: { value: h("1") },
    containerDigest: { value: h("2") },
    evalSuiteVersion: { value: "edu-eval/1.0.2" },
    evalSuiteDigest: { value: h("3") },
  };
  const P = {
    adapterRunReceipt: "x/receipt.json",
    podQualification: "x/pod-qualification.json",
    materialization: "x/materialization-report.json",
    candidateRemoteVerification: "x/candidate-remote-verification.json",
    scorecard: "x/scorecard.json",
    costEvidence: "x/cost.json",
    p09Verification: "x/p09.json",
  };
  const files = {
    [P.adapterRunReceipt]: {
      kind: "adapter-run-receipt/1",
      status: "completed",
      datasetManifestDigest: h("1"),
      containerDigest: h("2"),
      recipeId: "qwen3_5_moe/fp8/a100-80gb",
      materializedInputsDigest: h("4"),
      campaignRequestDigest: h("5"),
      metrics: { wallSeconds: 3600 },
      gpuEvidence: { status: "measured", peakMemoryAllocatedBytes: 7e10 },
      signature: { alg: "hmac-sha256", keyVersion: 4, signedAt: "2026-10-01T00:00:00Z", payloadSha256: h("6"), signature: "a".repeat(64) },
    },
    [P.podQualification]: { kind: "runpod-pod-qualification-summary", decision: "PASS", hostRole: "pod", signature: { keyVersion: 4 } },
    [P.materialization]: {
      kind: "aivo.materialization-report/1",
      outcome: "materialized",
      missingObjects: [],
      descriptorDigest: h("4"),
      descriptor: { kind: "aivo.materialized-inputs/1", releaseId: "fam/rel/0.2.2", releaseManifestDigest: h("7"), materializationSource: "artifact-store", liveSeeding: "verified-from-store" },
    },
    [P.candidateRemoteVerification]: { kind: "aivo.candidate-remote-verification/1", status: "PASS", verifiedAt: "2026-10-01T02:00:00Z", issues: [], bundleDigest: h("a") },
    [P.scorecard]: { artifactDigest: h("a"), evalSuiteVersion: "edu-eval/1.0.2", evalSuiteDigest: h("3"), evalSuiteRecordDigest: h("8"), receiptDigest: h("9"), results: [{ category: "c", status: "failed" }] },
    [P.costEvidence]: { measuredCostUsd: 3.21, source: "runpod-billing-readback" },
    [P.p09Verification]: { item: "P09", status: "PASS", verifiedCommit: "c".repeat(40) },
  };
  const facts = {
    files,
    readJson: (r) => files[r] ?? null,
    runConfig: { pins },
    recipe: { recipeId: "qwen3_5_moe/fp8/a100-80gb" },
    releaseReceipt: { releaseManifestDigest: h("7"), store: { authoritative: false } },
    supplyChain: { trainingImage: { imageDigest: h("2") } },
    signingPolicy: { keyrings: { "training-receipt": { activeVersion: 4, verifyOnlyVersions: [3, 2], retiredVersions: [1], history: [] } } },
    suiteRecord: { suiteDigest: h("3"), signature: { payloadSha256: h("8") } },
  };
  const truth = {
    runpodExecutionPathStatus: {
      realTrainingProven: { status: "PASS", evidenceAsOf: "2026-10-01", gates: [{ gate: "g", owner: "o", status: "PASS" }], proof: P },
    },
  };
  return { truth, facts };
}

/** A complete SYNTHETIC qualified-stock record set (self-test only — never
 * evidence): realTrainingProven NOT_APPLICABLE on the terms
 * checkTrainingNotApplicable accepts. */
export function syntheticStockNotApplicable() {
  const na = { identityKind: "approved_stock", servingBinding: "x/stock-binding.json", policyBasis: "x/contracts.py" };
  const files = {
    [na.servingBinding]: {
      identityKind: "approved_stock",
      stage: "canary",
      stockAcquisition: { upstreamModelRef: "hf:org/model", upstreamRevision: "r".repeat(40) },
      scorecard: { scorecardId: "sc-stock-0001" },
    },
  };
  const texts = { [na.policyBasis]: "`approved_stock` — an unmodified upstream checkpoint; it may NOT carry a training receipt." };
  const matrix = {
    evidence: [{ scorecardId: "sc-stock-0001", path: "x/sc-stock-0001.json", failedCategories: [] }],
    pools: { p: { cells: [{ subject: "math", gradeBand: "3-5", language: "en", state: "supported", evidence: ["x/sc-stock-0001.json"] }] } },
  };
  const facts = { files, texts, matrix, readJson: (r) => files[r] ?? null, readText: (r) => texts[r] ?? null };
  const truth = {
    runpodExecutionPathStatus: {
      servingQualified: { status: "PASS", evidenceAsOf: "2026-10-01", gates: [{ gate: "g", owner: "o", status: "PASS" }] },
      realTrainingProven: {
        status: "NOT_APPLICABLE",
        evidenceAsOf: "2026-10-01",
        gates: [{ gate: "derivative campaign", owner: "o", status: "NOT_APPLICABLE" }],
        notApplicable: na,
      },
    },
  };
  return { truth, facts };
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

  let truthSrc = null;
  if (TRUTH_OVERRIDE === null) {
    truthSrc = readRel(TRUTH_FILE);
  } else {
    try {
      truthSrc = fs.readFileSync(path.resolve(TRUTH_OVERRIDE), "utf8");
    } catch {
      truthSrc = null;
    }
  }
  if (truthSrc == null) {
    findings.push({ code: "TRUTH-EVIDENCE-MISSING", message: `truth file not found: ${TRUTH_OVERRIDE ?? TRUTH_FILE}`, evidence: TRUTH_OVERRIDE ?? TRUTH_FILE });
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
  findings.push(...checkFourResults(truth, collectFourResultFacts()));
  findings.push(...checkRealTrainingProof(truth, collectTrainingFacts()));
  findings.push(...checkTrainingNotApplicable(truth, collectNotApplicableFacts()));
  findings.push(...checkTruthMarkerLiterals(truth));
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

// Run only as a script: the detectors are imported by
// scripts/ci/__tests__/check-model-program-truth.test.mjs.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}
