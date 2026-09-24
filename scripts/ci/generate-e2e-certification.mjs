#!/usr/bin/env node
// =============================================================================
// scripts/ci/generate-e2e-certification.mjs
// -----------------------------------------------------------------------------
// Machine-readable E2E certification manifest for ONE platform of ONE run
// (Prompt 4 WS6). Consumes the per-flow journals the sharded runner
// (apps/mobile/scripts/run-maestro-flows.mjs) writes incrementally, and binds
// them to the exact release: SHA, workflow run, native artifact hash, device,
// fixture manifest, per-flow timestamps and verdicts, and the mandatory-
// journey coverage register (mapped flows + documented exceptions).
//
// Completeness is judged against the PLAN, not against what happened to run:
// every planned flow must have exactly one final journal record with status
// "passed". Anything else — failed, not-executed, missing, duplicated —
// makes the manifest complete:false with named reasons, and the generator
// exits 2 (the manifest is still written: evidence of a red run is still
// evidence, and the verdict/summary steps render it).
//
// CLI:
//   node scripts/ci/generate-e2e-certification.mjs \
//     --journals "<dir with journal*.jsonl>" \
//     --planned-flows "a.yaml b.yaml …" \
//     --sha <40hex> --run-id <id> --run-attempt <n> \
//     --platform android|ios --suite <suite> \
//     --app-version <v> --build-number <n> \
//     --artifact <path-to-apk-or-app-archive>            (hashed here)
//     --device-json '{"profile":"pixel_7","apiLevel":36,…}' \
//     [--fixture-manifest <journey-fixture-manifest.json>] \
//     [--toolchain <toolchain.txt>] \
//     [--test-plan <e2e-test-plan.json> --plan-digest <64hex> --plan-lane <lane>] \
//     [--served-release <served-release.json>] \
//     --out <cert.json>
//
// Release binding (P06 "report the test-plan digest … and deployed service
// SHAs"; g4). Two more identities ride in every manifest:
//   testPlan      — the plan job's EXECUTED TEST PLAN record (shard/lease
//                   matrices, device lanes, tags, smoke selections, the
//                   timing-baseline and journey-group digests), embedded
//                   whole, with its digest. The generator refuses (problem →
//                   complete:false) a record whose digest is not the plan
//                   job's `plan_digest` output, a record made for another
//                   release, or a lane whose certified flow list is not the
//                   plan's (--plan-lane: android | ios for the sharded lane,
//                   <platform>-device:<label> for a device lane).
//   servedRelease — seed-preflight's staging release verification
//                   (scripts/e2e/staging-release-verify.mjs RELEASE_VERIFY_OUT):
//                   the sha each fixture surface (web, identity, family,
//                   tutor, learning) actually served, as observed BEFORE any
//                   fixture convergence. Recorded as observed; the P01
//                   validator (verify-e2e-certification.mjs
//                   releaseBindingProblems) requires every surface to serve
//                   the candidate.
// Either identity absent is recorded as null (never guessed); a candidate
// validator requiring the binding refuses the manifest.
//
// Unit tests: scripts/ci/__tests__/e2e-certification.test.mjs
// =============================================================================
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LEDGER_CHECK_FLOWS } from "../e2e/verify-lesson-completion-ledger.mjs";
import {
  TEST_PLAN_SCHEMA,
  flowSetSha256,
  laneFlows,
  testPlanDigest,
} from "../../apps/mobile/scripts/e2e-test-plan.mjs";

export const E2E_CERTIFICATION_VERSION = 1;

/** What scripts/e2e/staging-release-verify.mjs writes to RELEASE_VERIFY_OUT. */
export const SERVED_RELEASE_SCHEMA = "aivo.staging-release-verify/v1";

const HEX64 = /^[0-9a-f]{64}$/;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Bind the manifest to the plan job's executed test plan. Pure.
 * `record` is the parsed plan record (null when the artifact was absent),
 * `expectedDigest` the plan job's `plan_digest` output. Returns
 * { testPlan, problems }: testPlan is null when neither was supplied.
 */
export function buildTestPlanBinding({ record, expectedDigest, lane, plannedFlows, sha }) {
  const problems = [];
  const expected = String(expectedDigest ?? "").trim().toLowerCase();
  if (record == null && !expected) return { testPlan: null, problems };
  if (record == null) {
    problems.push(`the plan job published test-plan digest ${expected} but its plan record is missing — the executed plan is unidentified`);
    return { testPlan: null, problems };
  }
  if (!isObject(record) || record.schema !== TEST_PLAN_SCHEMA) {
    problems.push(`test-plan record is not a ${TEST_PLAN_SCHEMA} document`);
    return { testPlan: null, problems };
  }
  const digest = testPlanDigest(record);
  if (!HEX64.test(expected)) {
    problems.push("no plan-job digest to bind the test-plan record to (a record alone is self-attesting)");
  } else if (digest !== expected) {
    problems.push(`test-plan record digest ${digest} is not the plan job's ${expected} — the record is not the plan this run executed`);
  }
  if (typeof record.releaseSha !== "string" || record.releaseSha.toLowerCase() !== String(sha).toLowerCase()) {
    problems.push(`test plan was made for release ${record.releaseSha ?? "(none)"}, the manifest certifies ${sha}`);
  }
  const lf = laneFlows(record, lane);
  if (!lf) {
    problems.push(`test plan has no lane ${lane}`);
  } else {
    const planned = new Set(plannedFlows);
    const inPlan = new Set(lf);
    const missing = [...inPlan].filter((f) => !planned.has(f));
    const extra = [...planned].filter((f) => !inPlan.has(f));
    if (missing.length || extra.length || lf.length !== inPlan.size) {
      problems.push(
        `certified flows are not the plan's ${lane} lane` +
          (missing.length ? ` (planned but not certified: ${missing.join(", ")})` : "") +
          (extra.length ? ` (certified but not planned: ${extra.join(", ")})` : "") +
          (lf.length !== inPlan.size ? " (the plan lists a flow twice)" : ""),
      );
    }
  }
  return {
    testPlan: {
      schema: TEST_PLAN_SCHEMA,
      digest,
      lane,
      laneFlowsSha256: lf ? flowSetSha256(lf) : null,
      timingBaselineSha256: record.timingBaselineSha256 ?? null,
      journeyGroupsSha256: record.journeyGroupsSha256 ?? null,
      record,
    },
    problems,
  };
}

/**
 * seed-preflight's staging release verification, as observed. Pure. Keeps
 * only the identity fields (surface name, HTTP status, served sha); judging
 * them against the candidate is the validator's job. A document that is not
 * the verifier's schema is a named problem, never silently dropped.
 */
export function normalizeServedRelease(doc) {
  if (doc == null) return { servedRelease: null, problems: [] };
  if (!isObject(doc) || doc.schema !== SERVED_RELEASE_SCHEMA || !Array.isArray(doc.surfaces)) {
    return { servedRelease: null, problems: [`served-release record is not a ${SERVED_RELEASE_SCHEMA} document`] };
  }
  return {
    servedRelease: {
      schema: SERVED_RELEASE_SCHEMA,
      mode: doc.mode ?? null,
      expectedSha: doc.expectedSha ?? null,
      verified: doc.verified === true,
      observedAt: doc.observedAt ?? null,
      surfaces: doc.surfaces.map((s) => ({
        name: String(s?.name ?? ""),
        status: Number.isInteger(s?.status) ? s.status : null,
        sha: typeof s?.sha === "string" && s.sha ? s.sha.toLowerCase() : null,
      })),
    },
    problems: [],
  };
}

/** Parse every journal*.jsonl in a directory into one record list. */
export function readJournals(dir) {
  const entries = [];
  for (const f of readdirSync(dir).filter((f) => /^journal.*\.jsonl$/.test(f)).sort()) {
    for (const line of readFileSync(join(dir, f), "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        entries.push({ ...JSON.parse(line), _journal: f });
      } catch {
        entries.push({ kind: "corrupt-line", _journal: f, raw: line.slice(0, 200) });
      }
    }
  }
  return entries;
}

/**
 * Fold journal entries + the planned flow list into the certification core.
 * Pure — unit-tested directly.
 */
export function buildCertification({ journalEntries, plannedFlows, meta, binding = null }) {
  const finals = journalEntries.filter((e) => e.kind === "flow-final");
  const byFlow = new Map();
  const problems = [...(binding?.problems ?? [])];
  for (const f of finals) {
    if (byFlow.has(f.flow)) problems.push(`duplicate final record for ${f.flow} (journals ${byFlow.get(f.flow)._journal} and ${f._journal})`);
    byFlow.set(f.flow, f);
  }
  for (const e of journalEntries) {
    if (e.kind === "corrupt-line") problems.push(`corrupt journal line in ${e._journal}`);
  }

  const flows = plannedFlows.map((flow) => {
    const rec = byFlow.get(flow);
    if (!rec) {
      problems.push(`planned flow never recorded a verdict: ${flow}`);
      return { flow, status: "missing", classification: "missing", attempts: 0 };
    }
    if (rec.status !== "passed") {
      problems.push(`${flow}: ${rec.status} (${rec.classification ?? "unclassified"})`);
    }
    return {
      flow: rec.flow,
      status: rec.status,
      classification: rec.classification ?? null,
      attempts: rec.attempts ?? null,
      startedAt: rec.startedAt ?? null,
      finishedAt: rec.finishedAt ?? null,
      durationMs: rec.durationMs ?? null,
      failureMessage: rec.failureMessage ?? null,
    };
  });
  for (const [flow] of byFlow) {
    if (!plannedFlows.includes(flow)) problems.push(`executed flow was not in the plan: ${flow}`);
  }

  // P04: a lesson-completion flow that PASSED on the device certifies only
  // with a passed SERVER ledger check (scripts/e2e/verify-lesson-completion-
  // ledger.mjs): the parent sees the lesson and every completion effect
  // landed exactly once. A missing or failed check is a named problem.
  const ledgerChecks = journalEntries.filter((e) => e.kind === "ledger-check");
  for (const f of flows) {
    if (f.status !== "passed" || !LEDGER_CHECK_FLOWS.includes(f.flow)) continue;
    const checks = ledgerChecks.filter((c) => c.flow === f.flow);
    const ok = checks.some((c) => c.status === "passed") && !checks.some((c) => c.status === "failed");
    f.ledgerCheck = checks.length === 0 ? "missing" : ok ? "passed" : "failed";
    if (!ok) {
      const why = checks.flatMap((c) => c.problems ?? []).join(", ") || "no ledger-check record";
      problems.push(`${f.flow}: passed on the device but its server ledger check did not pass (${why})`);
    }
  }

  const started = flows.map((f) => f.startedAt).filter(Boolean).sort()[0] ?? null;
  const finished = flows.map((f) => f.finishedAt).filter(Boolean).sort().at(-1) ?? null;
  const counts = {
    planned: plannedFlows.length,
    passed: flows.filter((f) => f.status === "passed").length,
    failed: flows.filter((f) => f.status === "failed").length,
    notExecuted: flows.filter((f) => f.status === "not-executed").length,
    missing: flows.filter((f) => f.status === "missing").length,
  };

  return {
    e2eCertificationVersion: E2E_CERTIFICATION_VERSION,
    ...meta,
    startedAt: started,
    finishedAt: finished,
    counts,
    complete: problems.length === 0 && counts.passed === counts.planned && counts.planned > 0,
    problems,
    flows,
    // Release binding (see the header): null = not recorded, never assumed.
    testPlan: binding?.testPlan ?? null,
    servedRelease: binding?.servedRelease ?? null,
    // Recorded at generation; the release workflow appends the store
    // submission id to ITS copy once one exists (WS6 "when applicable").
    storeSubmissionId: null,
  };
}

export function sha256Of(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const required = (name) => {
    const v = arg(name);
    if (v == null || v === "") {
      console.error(`::error title=generate-e2e-certification::--${name} is required (fail closed — an unbound manifest certifies nothing).`);
      process.exit(1);
    }
    return v;
  };

  const sha = required("sha").toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(sha)) {
    console.error(`::error title=generate-e2e-certification::--sha '${sha}' is not a full 40-hex commit SHA.`);
    process.exit(1);
  }
  const artifactPath = required("artifact");
  if (!existsSync(artifactPath)) {
    console.error(`::error title=generate-e2e-certification::artifact ${artifactPath} does not exist — the manifest must hash the exact binary the flows ran.`);
    process.exit(1);
  }
  const plannedFlows = required("planned-flows").split(/[\s,]+/).filter(Boolean);
  const journalDir = required("journals");
  const fixtureManifestPath = arg("fixture-manifest", "");
  const toolchainPath = arg("toolchain", "");
  const platform = required("platform");

  // Release binding: the executed test plan and the served-service SHAs.
  const readJsonOrProblem = (path, what, problems) => {
    if (!path || !existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    } catch {
      problems.push(`${what} ${path.split("/").at(-1)} is not parseable JSON`);
      return null;
    }
  };
  const bindingProblems = [];
  const planRecord = readJsonOrProblem(arg("test-plan", ""), "test-plan record", bindingProblems);
  const planBinding = buildTestPlanBinding({
    record: planRecord,
    expectedDigest: arg("plan-digest", ""),
    lane: arg("plan-lane", "") || platform,
    plannedFlows,
    sha,
  });
  const served = normalizeServedRelease(readJsonOrProblem(arg("served-release", ""), "served-release record", bindingProblems));
  const binding = {
    testPlan: planBinding.testPlan,
    servedRelease: served.servedRelease,
    problems: [...bindingProblems, ...planBinding.problems, ...served.problems],
  };

  // The mandatory-journey register rides in every manifest (validated here —
  // a certification with a broken register fails closed).
  const { MANDATORY_JOURNEYS, validateJourneyCoverage } = await import(
    new URL("../../apps/mobile/scripts/e2e-journey-coverage.mjs", import.meta.url)
  );
  const journeyProblems = validateJourneyCoverage();
  if (journeyProblems.length) {
    for (const p of journeyProblems) console.error(`::error title=journey coverage::${p}`);
    process.exit(1);
  }

  const cert = buildCertification({
    journalEntries: readJournals(journalDir),
    plannedFlows,
    binding,
    meta: {
      sha,
      workflow: "mobile-e2e.yml",
      runId: required("run-id"),
      runAttempt: required("run-attempt"),
      platform,
      suite: required("suite"),
      appVersion: required("app-version"),
      buildNumber: required("build-number"),
      artifact: { name: artifactPath.split("/").at(-1), sha256: sha256Of(artifactPath) },
      device: JSON.parse(required("device-json")),
      fixtures: fixtureManifestPath && existsSync(fixtureManifestPath)
        ? { manifest: fixtureManifestPath.split("/").at(-1), sha256: sha256Of(fixtureManifestPath) }
        : null,
      toolchain: toolchainPath && existsSync(toolchainPath) ? readFileSync(toolchainPath, "utf8").trim() : null,
    },
  });
  cert.journeyCoverage = MANDATORY_JOURNEYS;

  writeFileSync(required("out"), `${JSON.stringify(cert, null, 2)}\n`);
  console.log(
    `certification written: platform=${cert.platform} suite=${cert.suite} sha=${sha} complete=${cert.complete} ` +
      `(${cert.counts.passed}/${cert.counts.planned} passed, ${cert.counts.failed} failed, ${cert.counts.notExecuted} not-executed, ${cert.counts.missing} missing) ` +
      `testPlan=${cert.testPlan ? `${cert.testPlan.digest.slice(0, 16)}… lane ${cert.testPlan.lane}` : "unrecorded"} ` +
      `servedRelease=${cert.servedRelease ? cert.servedRelease.surfaces.map((s) => `${s.name}@${(s.sha ?? "—").slice(0, 12)}`).join(",") : "unrecorded"}`,
  );
  if (!cert.complete) {
    for (const p of cert.problems.slice(0, 20)) console.error(`::error title=E2E certification incomplete::${p}`);
    process.exit(2);
  }
}
