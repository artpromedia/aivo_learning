#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { DIMENSIONS, resolveEvaluation, validateLaunchMatrix } from "./launch-coverage-core.mjs";

const list = (value) => Array.isArray(value) ? value : value ? [value] : [];

export function expandCoverageDimensions(dimensions) {
  return DIMENSIONS.reduce((rows, key) => rows.flatMap((row) => list(dimensions[key]).map((value) => ({ ...row, [key]: value }))), [{}]);
}

export function buildCoverageReview(matrix, servingMatrix, { candidate, sources = [], fileExists = () => true, journeyIds = null } = {}) {
  const validation = validateLaunchMatrix(matrix, { servingMatrix, fileExists, journeyIds });
  const results = new Map(validation.slices.map((slice) => [slice.id, slice]));
  return {
    schema: "aivo.launch-coverage-review/v1",
    candidate,
    staticOnly: true,
    launchDecision: "HOLD",
    authority: "Read-only preparation, not signed serving, legal approval, learner journey or P11/P01 release authority.",
    problems: validation.problems,
    sources,
    claims: validation.claims,
    slices: matrix.slices.map((slice) => ({
      id: slice.id,
      advertised: slice.advertised,
      dimensions: slice.dimensions,
      combinations: expandCoverageDimensions(slice.dimensions),
      implementedSupport: { classification: "BLOCKED", note: "Routing/content entry points exist, but exact-slice runtime support is not attested by this static review." },
      contentAvailability: { classification: "BLOCKED", note: "Catalogue and pack sources are inventory only; per-slice served-content attestation is required.", sources: list(matrix.dimensions.curriculum).filter((c) => slice.dimensions.curriculum.includes(c.id)) },
      reviewedSuitability: { classification: "BLOCKED", note: "Require authorized educator/content-owner approval for the exact content versions and learner profile; do not infer it from pack counts." },
      rights: list(slice.links.rights).map((id) => ({ id, ...matrix.rights[id], approvalIdentity: null, note: "Recorded provenance is not a new legal approval; actual served-version rights need content-owner confirmation." })),
      serving: list(slice.links.evaluation).map((id) => {
        const evaluation = matrix.evaluations[id];
        const { covers, ...result } = resolveEvaluation(evaluation, servingMatrix);
        return { id, scope: evaluation, ...result, classification: "BLOCKED" };
      }),
      journey: { id: slice.links.journey, classification: "BLOCKED", status: "NOT_EVALUATED", note: "No exact-candidate executed-journey evidence is supplied to a static review." },
      measuredQualification: { classification: "BLOCKED", ...results.get(slice.id) },
    })),
  };
}

export function coverageReviewAtRoot(root) {
  const fileAtRoot = (path) => {
    const absolute = resolve(root, path);
    if (!absolute.startsWith(resolve(root) + sep)) throw new Error("review source must be inside the candidate root");
    return absolute;
  };
  const read = (path) => JSON.parse(readFileSync(fileAtRoot(path), "utf8"));
  const matrixPath = "docs/release/launch-coverage-matrix.json";
  const matrix = read(matrixPath);
  const serving = read(matrix.servingMatrix);
  const requirementPath = "docs/release/production-certificate-requirements.json";
  const requirements = read(requirementPath);
  const candidate = {
    sha: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
    trackedTreeClean: !execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: root, encoding: "utf8" }).trim(),
  };
  const paths = [...new Set([
    matrixPath, matrix.servingMatrix, requirementPath,
    ...matrix.dimensions.curriculum.map((c) => c.catalogue).filter(Boolean),
    ...Object.values(matrix.rights).flatMap((r) => list(r.evidence)),
    ...list(serving.evidence).map((e) => e.path),
  ])].sort();
  const fileExists = (path) => {
    const absolute = resolve(root, path);
    return absolute.startsWith(resolve(root) + sep) && existsSync(absolute) && statSync(absolute).isFile();
  };
  const sources = paths.map((path) => ({ path, sha256: fileExists(path) ? createHash("sha256").update(readFileSync(fileAtRoot(path))).digest("hex") : null }));
  return buildCoverageReview(matrix, serving, { candidate, sources, fileExists, journeyIds: new Set(requirements.journeys.map((j) => j.id)) });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const index = process.argv.indexOf("--root");
    const root = index >= 0 ? resolve(process.argv[index + 1]) : resolve(dirname(fileURLToPath(import.meta.url)), "../..");
    const report = coverageReviewAtRoot(root);
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    process.exitCode = report.problems.length ? 1 : 0;
  } catch (error) {
    process.stderr.write(`coverage review failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
