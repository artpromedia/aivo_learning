#!/usr/bin/env node
import fs from "node:fs";
import { launchMatrixCoverage } from "../dist/launchMatrix.js";

// Produces a block for P01's verified artifact path, never standalone GO.
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("usage: produce-launch-matrix.mjs <observations.json> <launch-ledger.json>");
const doc = JSON.parse(fs.readFileSync(input, "utf8"));
if (!Array.isArray(doc.observations) || !Array.isArray(doc.legacyRows)) throw new Error("observation and legacy row arrays required");
const release = doc.release;
if (!/^[0-9a-f]{40}$/.test(release?.gitSha ?? "") || !/^[0-9a-f]{64}$/.test(release?.manifestSha256 ?? "")) throw new Error("full frozen candidate/manifest binding required");
for (const key of ["images", "opsImages", "schemaJournals"]) if (!release[key] || typeof release[key] !== "object" || Array.isArray(release[key])) throw new Error(`${key} binding required`);
const now = new Date().toISOString();
const report = launchMatrixCoverage(release.gitSha, release.manifestSha256, now, doc.observations, doc.legacyRows);
const id = Number(process.env.GITHUB_RUN_ID), attempt = Number(process.env.GITHUB_RUN_ATTEMPT);
const workflowPath = process.env.GITHUB_WORKFLOW_REF?.split("@")[0]?.replace(/^[^/]+\/[^/]+\//, "");
if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(attempt) || attempt <= 0 || !workflowPath?.startsWith(".github/workflows/")) throw new Error("actual Actions run/attempt/path required; no invented attribution");
if (!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/.test(doc.reviewer ?? "") || !Number.isFinite(Date.parse(doc.reviewedAt)) || Date.parse(doc.reviewedAt) > Date.now()) throw new Error("actual human reviewer and review time required");
fs.writeFileSync(output, JSON.stringify({
  schema: "aivo.launch-ledger/v1", release, observedAt: now,
  workflowRun: { id, attempt, path: workflowPath },
  accessibilityMatrix: { ...report, evidenceRef: doc.evidenceRef ?? null, reviewer: doc.reviewer, reviewedAt: doc.reviewedAt },
  validationOnly: "Artifact provenance/latest attempt and real observations still require P01/P11 verification; this file is not GO.",
}, null, 2) + "\n");
process.exitCode = report.complete && doc.evidenceRef ? 0 : 3;
