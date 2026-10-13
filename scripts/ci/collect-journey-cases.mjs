import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, relative } from "node:path";
import { pathToFileURL } from "node:url";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const positiveId = (value) => /^[1-9]\d*$/.test(String(value ?? ""));

/** Local collection is not producer provenance. P01 must independently retrieve and verify the artifact. */
export function collectJourneyCases({ reportBytes, requirementsBytes, manifestBytes, checkId, identity, repoRoot }) {
  if (!/^[a-f0-9]{40}$/.test(identity?.sha ?? "") || !positiveId(identity?.runId) || !positiveId(identity?.attempt) || !/^\.github\/workflows\/[\w.-]+\.ya?ml$/.test(identity?.workflowPath ?? "")) throw new Error("candidate/run/attempt/workflow identity required");
  const requirements = JSON.parse(String(requirementsBytes));
  const checks = requirements.journeys.flatMap((journey) => journey.checks).filter((check) => check.id === checkId);
  if (checks.length !== 1) throw new Error("exactly one canonical check required");
  const entries = checks[0].evidence.filter((entry) => ["real-service-tests", "execution-record"].includes(entry.kind) && entry.source === identity.source);
  if (entries.length !== 1) throw new Error("exactly one declared real-service source required");
  const required = entries[0];
  const declared = JSON.parse(String(manifestBytes)).producers.filter((producer) => producer.checkId === checkId && producer.source === identity.source);
  if (declared.length !== 1 || declared[0].workflowPath !== identity.workflowPath || !declared[0].cases?.length) throw new Error("named-case producer declaration required");
  const canonicalSpecs = required.specs ?? required.suites ?? [];
  if (!canonicalSpecs.length || declared[0].cases.some((item) => !canonicalSpecs.includes(item.spec))) throw new Error("case declaration outside canonical specs");
  const report = JSON.parse(String(reportBytes));
  if (report.success !== true || report.numFailedTests > 0 || report.numPendingTests > 0 || report.numTodoTests > 0 || report.numRuntimeErrorTestSuites > 0 || report.numFailedTestSuites > 0) throw new Error("report failed, skipped, todo or incomplete");
  const specs = {}, cases = {};
  let count = 0;
  for (const file of report.testResults ?? []) {
    const name = String(file.name ?? "").replaceAll("\\", "/");
    const key = name.startsWith("/") ? relative(repoRoot, name).replaceAll("\\", "/") : name;
    if (!key || key.startsWith("../") || key.split("/").includes("..") || specs[key] || file.status !== "passed") throw new Error("invalid, duplicate or failed file");
    const assertions = file.assertionResults ?? [];
    if (!assertions.length) throw new Error("empty suite");
    specs[key] = { passed: assertions.length, failed: 0, skipped: 0 };
    cases[key] = {};
    for (const assertion of assertions) {
      const title = assertion.fullName ?? [...(assertion.ancestorTitles ?? []), assertion.title].join(" ");
      if (!title || cases[key][title] || assertion.status !== "passed" || (assertion.retryReasons?.length ?? 0) > 0) throw new Error("duplicate, retried or non-passing case");
      cases[key][title] = "passed";
      count++;
    }
  }
  if (!count || report.numTotalTests !== count || report.numPassedTests !== count) throw new Error("reported test totals do not match executed assertions");
  for (const spec of canonicalSpecs) if (!specs[spec]) throw new Error(`required spec absent: ${spec}`);
  for (const item of [...(required.cases ?? []), ...declared[0].cases]) {
    if (cases[item.spec]?.[item.title] !== "passed") throw new Error(`required named case absent: ${item.spec} / ${item.title}`);
  }
  const started = new Date(report.startTime).toISOString();
  if (!Number.isFinite(Date.parse(identity.observedAt)) || Date.parse(identity.observedAt) < Date.parse(started)) throw new Error("invalid observation time");
  return { schema: "aivo.journey-execution/v1", source: identity.source, sha: identity.sha, runId: String(identity.runId), workflowRun: { id: String(identity.runId), path: identity.workflowPath, attempt: Number(identity.attempt) }, observedAt: identity.observedAt, specs, cases, collection: { checkId, reportSha256: hash(reportBytes), requirementsSha256: hash(requirementsBytes), manifestSha256: hash(manifestBytes), startedAt: started, evidenceClass: required.class, provenance: "requires-independent-actions-verification" } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, index, all) => index % 2 ? pairs : [...pairs, [arg.replace(/^--/, ""), all[index + 1]]], []));
  try {
    const record = collectJourneyCases({ reportBytes: readFileSync(args.report), requirementsBytes: readFileSync(args.requirements), manifestBytes: readFileSync(args.manifest), checkId: args.check, repoRoot: resolve(args.root ?? "."), identity: { sha: process.env.GITHUB_SHA, runId: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT, workflowPath: args.workflow, source: args.source, observedAt: new Date().toISOString() } });
    writeFileSync(args.out, JSON.stringify(record, null, 2) + "\n");
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
