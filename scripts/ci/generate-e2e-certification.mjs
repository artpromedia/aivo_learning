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
//     --out <cert.json>
//
// Unit tests: scripts/ci/__tests__/e2e-certification.test.mjs
// =============================================================================
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LEDGER_CHECK_FLOWS } from "../e2e/verify-lesson-completion-ledger.mjs";

export const E2E_CERTIFICATION_VERSION = 1;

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
export function buildCertification({ journalEntries, plannedFlows, meta }) {
  const finals = journalEntries.filter((e) => e.kind === "flow-final");
  const byFlow = new Map();
  const problems = [];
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
    meta: {
      sha,
      workflow: "mobile-e2e.yml",
      runId: required("run-id"),
      runAttempt: required("run-attempt"),
      platform: required("platform"),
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
      `(${cert.counts.passed}/${cert.counts.planned} passed, ${cert.counts.failed} failed, ${cert.counts.notExecuted} not-executed, ${cert.counts.missing} missing)`,
  );
  if (!cert.complete) {
    for (const p of cert.problems.slice(0, 20)) console.error(`::error title=E2E certification incomplete::${p}`);
    process.exit(2);
  }
}
