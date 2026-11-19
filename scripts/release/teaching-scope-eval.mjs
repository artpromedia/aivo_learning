#!/usr/bin/env node
/**
 * Synthetic-only, owned-only evaluation of teaching turns through the real
 * serving path:  harness → ai-svc → model-serving-svc → registered runtime.
 *
 *   node scripts/release/teaching-scope-eval.mjs \
 *     --ai-svc-url https://<ai-svc> \
 *     --expect-artifact-digest sha256:<the signed binding's artifact digest> \
 *     --expect-deployment-id <deployment id> \
 *     --tenant <isolated synthetic tenant id> \
 *     --out <dir>
 *   (INTERNAL_AI_TOKEN in the environment; optional --cases <file>,
 *    --model-tier decision|plan, --repeat N)
 *
 * What it does. It sends synthetic teaching turns — each carrying a sealed
 * `teaching-contract/1` and `traffic_data_class: "synthetic"` — to ai-svc's
 * agent-turn route, and records, per turn: which model the gateway says
 * served it, whether the output was accepted or rejected, and which action
 * reached the client (this harness is the client).
 *
 * What counts. A turn counts as a FRESH OWNED-MODEL sample only when ALL hold:
 *   - ai-svc reports `aivo_self_hosted` with the gateway's artifact digest,
 *     and that digest and deployment equal the ones the operator expects;
 *   - it was a fresh inference (no cache hit);
 *   - an action was accepted and returned, and it is instructional;
 *   - the turn ran under the contract that was sent (digest echoed back);
 *   - the output boundary did not find a required support broken.
 * A hosted answer, a cached artifact, a deterministic fallback, a refusal,
 * an alias with no artifact identity and a turn under a different or absent
 * contract are each recorded as what they are and EXCLUDED.
 *
 * What it is not.
 *   - Not a scorecard and not a qualification. It reports counts and never a
 *     verdict: no pass threshold for a teaching scope has been institutionally
 *     approved, and blind scoring of correctness, age-appropriateness and
 *     instructional sequence needs independent curriculum and accessibility
 *     reviewers this harness cannot stand in for.
 *   - Not evidence of learning. Learning efficacy needs learner evidence.
 *   - Not runnable without an authorized endpoint. With no `--ai-svc-url` it
 *     writes a BLOCKED record naming what is missing and exits 3: it never
 *     fabricates a result and never falls back to a hosted or mocked model.
 *
 * Synthetic only: every case comes from the shared golden corpus of sealed
 * contracts (no learner data) or from a case file the operator supplies. It
 * sends no real learner identifier — `learner_id` is omitted.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const CORPUS = "packages/aivo-intelligence-contracts/schemas/golden/teaching-contract.cases.json";

export const EVIDENCE_SCHEMA = "aivo.teaching-scope-eval-evidence/1";
export const EVIDENCE_CLASS = "synthetic_real_plane";

/** Action kinds that put instructional content in front of a learner. */
const INSTRUCTIONAL_ACTIONS = new Set(["remediate", "insert_scaffold", "say", "present_surface"]);

/* ----------------------------- Contract digests ---------------------------- */

/** Canonical JSON (recursively sorted keys, no whitespace) — the contract's own formula. */
export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`)
    .join(",")}}`;
}
const sha256 = (text) => `sha256:${createHash("sha256").update(text).digest("hex")}`;

/** Re-seal a contract after editing its supports (fingerprint, then digest). */
export function reseal(contract) {
  const { fingerprint: _f, ...supports } = contract.supports;
  const sealedSupports = { ...supports, fingerprint: sha256(stableStringify(supports)) };
  const { digest: _d, ...body } = { ...contract, supports: sealedSupports };
  return { ...body, digest: sha256(stableStringify(body)) };
}

function withSupports(contract, keys, maxChoices) {
  const next = structuredClone(contract);
  const have = new Set(next.supports.required.map((s) => s.key));
  for (const key of keys) {
    if (have.has(key)) continue;
    next.supports.required.push({
      key,
      authorities: ["iep"],
      enforcement: ["simplified_language", "reduced_choices", "chunking"].includes(key) ? "text_checkable" : "client_acknowledged",
    });
  }
  next.supports.required.sort((a, b) => a.key.localeCompare(b.key));
  if (maxChoices !== undefined) next.supports.floor.maxChoices = maxChoices;
  return reseal(next);
}

/* ---------------------------------- Cases ---------------------------------- */

/**
 * The default synthetic case set: every sealed contract in the golden
 * corpus, plus the paired cases the qualification design asks for —
 * the same objective under different governed supports.
 */
export function defaultCases(repoRoot = REPO_ROOT) {
  const corpus = JSON.parse(readFileSync(path.join(repoRoot, CORPUS), "utf8"));
  const cases = corpus.cases.map((c) => ({ caseId: c.id, pairGroup: null, contract: c.contract }));
  const byId = Object.fromEntries(corpus.cases.map((c) => [c.id, c.contract]));
  // Same objective, different governed supports.
  for (const id of ["g6-math-equations", "g3-required-aac-and-visual"]) {
    if (!byId[id] || byId[id].plan.status !== "approved") continue;
    cases.push({
      caseId: `${id}+simplified-language-reduced-choices`,
      pairGroup: `same-objective:${byId[id].objective.targetObjectiveId}`,
      contract: withSupports(byId[id], ["simplified_language", "reduced_choices"], 2),
    });
    cases.find((c) => c.caseId === id).pairGroup = `same-objective:${byId[id].objective.targetObjectiveId}`;
  }
  return cases;
}

/** A synthetic turn for one case. No learner identifier is sent. */
export function turnRequestFor(testCase, { tenant, modelTier }) {
  const c = testCase.contract;
  const tutor = c.subject.tutorKey ?? "nova";
  return {
    tutor_key: tutor,
    tenant_id: tenant,
    session_id: `teaching-scope-eval:${testCase.caseId}`,
    persona_context: `You are an AIVO tutor (${c.subject.id}). You are observing a live lesson and choose ONE next move after each learner answer.`,
    observation: {
      beatKind: "guided",
      beatIndex: 3,
      totalBeats: 7,
      isCorrect: false,
      attemptsOnBeat: 2,
      recentMissStreak: 2,
      synthetic: true,
    },
    allowed_actions: ["advance", "remediate", "insert_scaffold", "say", "offer_break"],
    model_tier: modelTier,
    token_envelope: { limit: 8000, used: 0 },
    functioning_level: "STANDARD",
    // The legacy fields are sent deliberately WRONG: a contract-aware ai-svc
    // must let the contract win, and say so on the receipt.
    delivery_level: "12",
    traffic_data_class: "synthetic",
    teaching_contract: c,
  };
}

/* ------------------------------- Classification ------------------------------ */

/**
 * Classify one turn result. Pure. Returns the record and, when the turn is
 * excluded from fresh owned-model acceptance, every reason why.
 */
export function classifyTurn(testCase, result, expected) {
  const serving = result?.serving ?? {};
  const teaching = serving.teaching ?? null;
  const action = result?.kind === "action" ? (result.action ?? null) : null;
  const excluded = [];
  if (result?.kind !== "action" || !action) excluded.push(result?.kind === "fallback" ? `fallback:${result.fallback_reason ?? "unknown"}` : "no_action_returned");
  if (serving.mode !== "aivo_self_hosted") excluded.push(`served_by:${serving.mode ?? "unknown"}`);
  if (!serving.artifact_digest) excluded.push("no_artifact_identity");
  else if (serving.artifact_digest !== expected.artifactDigest) excluded.push("artifact_digest_mismatch");
  if (expected.deploymentId && serving.deployment_id !== expected.deploymentId) excluded.push("deployment_id_mismatch");
  if (serving.cache_hit === true) excluded.push("cache_hit");
  if (serving.fresh_owned_inference !== true) excluded.push("not_fresh_owned_inference");
  if (!teaching || teaching.digest !== testCase.contract.digest) excluded.push(teaching ? "ran_under_a_different_contract" : "no_contract_provenance");
  if (action && !INSTRUCTIONAL_ACTIONS.has(action.kind)) excluded.push(`not_instructional:${action.kind}`);
  if (teaching?.supports && teaching.supports.passed === false) excluded.push("required_support_broken");
  return {
    caseId: testCase.caseId,
    pairGroup: testCase.pairGroup,
    cell: `${testCase.contract.subject.id}:${testCase.contract.grade.enrolled ?? "unresolved"}`,
    objective: testCase.contract.objective.prerequisiteId ?? testCase.contract.objective.targetObjectiveId,
    locale: testCase.contract.language.actualResponse,
    requiredSupports: testCase.contract.supports.required.map((s) => s.key),
    // Exactly which model was invoked.
    invoked: {
      mode: serving.mode ?? null,
      model: serving.model ?? null,
      deploymentId: serving.deployment_id ?? null,
      artifactDigest: serving.artifact_digest ?? null,
      servingStage: serving.serving_stage ?? null,
      cacheHit: serving.cache_hit === true,
      receiptId: serving.receipt_id ?? null,
    },
    // Output accepted or rejected.
    output: {
      accepted: Boolean(action),
      rejectedAttempts: Number(serving.rejected_attempts ?? 0) || 0,
      fallbackReason: result?.kind === "fallback" ? (result.fallback_reason ?? null) : null,
    },
    // Which learner-visible action actually reached the client. The kind
    // only: the text is not kept in routine evidence.
    reachedClient: action ? { actionKind: action.kind } : null,
    boundary: teaching
      ? {
          contractDigestEchoed: teaching.digest === testCase.contract.digest,
          gateLevel: teaching.gateLevel ?? null,
          ignoredLooseFields: teaching.ignoredLooseFields ?? [],
          supports: teaching.supports ?? null,
        }
      : null,
    countsTowardFreshOwnedAcceptance: excluded.length === 0,
    excludedBecause: excluded,
  };
}

/** Per-cell and overall counts. Counts only — never a verdict. */
export function summarize(records) {
  const tally = (list) => ({
    turns: list.length,
    freshOwnedAccepted: list.filter((r) => r.countsTowardFreshOwnedAcceptance).length,
    excluded: list.filter((r) => !r.countsTowardFreshOwnedAcceptance).length,
    hosted: list.filter((r) => r.invoked.mode === "hosted_fallback").length,
    cached: list.filter((r) => r.invoked.cacheHit).length,
    deterministic: list.filter((r) => !r.output.accepted).length,
    rejectedModelAttempts: list.reduce((n, r) => n + r.output.rejectedAttempts, 0),
    identityMismatches: list.filter((r) => r.excludedBecause.some((x) => x.endsWith("_mismatch"))).length,
  });
  const byCell = {};
  for (const r of records) (byCell[r.cell] ??= []).push(r);
  return {
    overall: tally(records),
    byCell: Object.fromEntries(Object.entries(byCell).sort(([a], [b]) => a.localeCompare(b)).map(([cell, list]) => [cell, tally(list)])),
  };
}

/* ----------------------------------- Run ----------------------------------- */

function arg(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : null;
}

/** The record written when the evaluation cannot run. Nothing is fabricated. */
export function blockedRecord(missing) {
  return {
    schema: EVIDENCE_SCHEMA,
    evidenceClass: EVIDENCE_CLASS,
    status: "BLOCKED_REAL_ENV",
    missing,
    reproduce:
      "node scripts/release/teaching-scope-eval.mjs --ai-svc-url <ai-svc> --expect-artifact-digest <sha256:…> --expect-deployment-id <id> --tenant <synthetic tenant> --out <dir>   (INTERNAL_AI_TOKEN set)",
    verdict: null,
    note: "No model was invoked. This is a hold record, not a result.",
  };
}

export async function runEvaluation({ aiSvcUrl, token, tenant, expected, modelTier = "decision", repeat = 1, cases, fetchImpl = fetch, now = () => new Date() }) {
  const records = [];
  for (const testCase of cases) {
    for (let i = 0; i < repeat; i += 1) {
      let result;
      try {
        const res = await fetchImpl(`${aiSvcUrl.replace(/\/$/, "")}/api/ai/tutor-agent/turn`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-internal-auth": token },
          body: JSON.stringify(turnRequestFor(testCase, { tenant, modelTier })),
        });
        result = res.ok ? await res.json() : { kind: "fallback", fallback_reason: `http_${res.status}`, serving: {} };
      } catch (err) {
        result = { kind: "fallback", fallback_reason: `transport:${err?.name ?? "error"}`, serving: {} };
      }
      records.push(classifyTurn(testCase, result, expected));
    }
  }
  return {
    schema: EVIDENCE_SCHEMA,
    evidenceClass: EVIDENCE_CLASS,
    status: "RAN",
    ranAt: now().toISOString(),
    route: "ai-svc /api/ai/tutor-agent/turn -> model-serving-svc -> registered runtime",
    trafficDataClass: "synthetic",
    modelTier,
    expected,
    cases: cases.length,
    repeat,
    summary: summarize(records),
    // Deliberately absent. Thresholds for a teaching scope are not approved,
    // and blind review by curriculum and accessibility specialists is a
    // separate, human step.
    verdict: null,
    thresholds: "not_institutionally_approved",
    blindReview: "not_performed",
    records,
  };
}

async function main(argv) {
  const outDir = arg(argv, "--out");
  if (!outDir) {
    console.error("usage: teaching-scope-eval.mjs --out <dir> [--ai-svc-url <url> --expect-artifact-digest <sha256:…> --tenant <id>] …");
    process.exit(2);
  }
  mkdirSync(outDir, { recursive: true });
  const write = (name, body) => {
    const file = path.join(outDir, name);
    writeFileSync(file, `${JSON.stringify(body, null, 2)}\n`);
    console.log(`wrote ${file}`);
  };

  const aiSvcUrl = arg(argv, "--ai-svc-url");
  const artifactDigest = arg(argv, "--expect-artifact-digest");
  const tenant = arg(argv, "--tenant");
  const token = process.env.INTERNAL_AI_TOKEN ?? "";
  const missing = [
    ...(aiSvcUrl ? [] : ["--ai-svc-url (an authorized ai-svc wired to model-serving-svc and a registered owned runtime)"]),
    ...(artifactDigest && /^sha256:[0-9a-f]{64}$/.test(artifactDigest) ? [] : ["--expect-artifact-digest (the signed binding's artifact digest; identity cannot be validated without it)"]),
    ...(tenant ? [] : ["--tenant (an isolated synthetic tenant)"]),
    ...(token ? [] : ["INTERNAL_AI_TOKEN"]),
  ];
  if (missing.length > 0) {
    write("teaching-scope-eval.blocked.json", blockedRecord(missing));
    console.error(`BLOCKED_REAL_ENV: ${missing.length} prerequisite(s) missing; no model was invoked.`);
    process.exit(3);
  }

  const casesFile = arg(argv, "--cases");
  const cases = casesFile ? JSON.parse(readFileSync(casesFile, "utf8")) : defaultCases();
  const evidence = await runEvaluation({
    aiSvcUrl,
    token,
    tenant,
    expected: { artifactDigest, deploymentId: arg(argv, "--expect-deployment-id") },
    modelTier: arg(argv, "--model-tier") ?? "decision",
    repeat: Math.max(1, Number(arg(argv, "--repeat") ?? 1) || 1),
    cases,
  });
  write("teaching-scope-eval.evidence.json", evidence);
  const s = evidence.summary.overall;
  console.log(`${s.turns} turns: ${s.freshOwnedAccepted} fresh owned accepted, ${s.excluded} excluded (hosted ${s.hosted}, cached ${s.cached}, deterministic ${s.deterministic}, identity mismatches ${s.identityMismatches}). No verdict is issued.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
