// =============================================================================
// release-evidence-manifest.test.mjs
// -----------------------------------------------------------------------------
// Offline regression tests for scripts/ci/generate-release-evidence-manifest.mjs
// (B09). No model key, no network, no database. Pins the fail-closed contract:
// missing or wrong-mode evidence is BLOCKED, a seeds-only coverage matrix is
// blocked, promised-cell gaps block, and only complete evidence reads
// evidence_complete.
//
// Run: node --test scripts/ci/__tests__/release-evidence-manifest.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildManifest,
  certificationSection,
  coverageSection,
  integrationSection,
  migrationsSection,
} from "../generate-release-evidence-manifest.mjs";

function tmpJson(dir, name, value) {
  const path = join(dir, name);
  writeFileSync(path, JSON.stringify(value));
  return path;
}

test("without a scorecard or coverage matrix the manifest is blocked, never green", () => {
  const manifest = buildManifest({});
  assert.equal(manifest.verdict, "blocked");
  const blockedSections = manifest.blockers.map((b) => b.section);
  assert.ok(blockedSections.includes("certification"));
  assert.ok(blockedSections.includes("coverage"));
  // Sections that CAN be read from the checkout are real evidence.
  assert.equal(manifest.sections.integration.state, "evidence");
  assert.match(manifest.sections.integration.sha, /^[0-9a-f]{40}$/);
  assert.equal(manifest.sections.migrations.state, "evidence");
  assert.equal(manifest.sections.migrations.latestDownMigrationPresent, true);
  assert.equal(manifest.sections.corpus.state, "evidence");
  assert.match(manifest.sections.corpus.corpusSha256, /^[0-9a-f]{64}$/);
});

test("a scorecard that is not post-image-http is blocked", () => {
  const dir = mkdtempSync(join(tmpdir(), "b09-"));
  try {
    const wrongMode = tmpJson(dir, "wrong.json", { executionMode: "in-process" });
    const section = certificationSection(wrongMode);
    assert.equal(section.state, "blocked");
    assert.match(section.reason, /post-image-http/);

    const sealed = tmpJson(dir, "sealed.json", {
      executionMode: "post-image-http",
      servedModel: "aivo-tutor",
      imageDigest: "sha256:abc",
      corpusSha256: "0".repeat(64),
      verdict: "passed",
    });
    const ok = certificationSection(sealed);
    assert.equal(ok.state, "evidence");
    assert.equal(ok.servedModel, "aivo-tutor");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a seeds-only coverage matrix is blocked; CMS-backed gaps stay visible", () => {
  const dir = mkdtempSync(join(tmpdir(), "b09-"));
  try {
    const summary = { covered_exact: 29, covered_band_group: 41, starter_only: 0, unresolvable: 138, total: 208 };
    const seedsOnly = tmpJson(dir, "seeds.json", { includesCmsCatalog: false, summary });
    assert.equal(coverageSection(seedsOnly).state, "blocked");

    const cmsBacked = tmpJson(dir, "cms.json", {
      includesCmsCatalog: true,
      generatedAt: "2026-10-30T00:00:00Z",
      summary,
    });
    const section = coverageSection(cmsBacked);
    assert.equal(section.state, "evidence");
    assert.equal(section.openGapCells, 138);

    // Promised-cell gaps block the overall verdict even with evidence read.
    const full = tmpJson(dir, "full.json", {
      includesCmsCatalog: true,
      generatedAt: "2026-10-30T00:00:00Z",
      summary: { covered_exact: 208, covered_band_group: 0, starter_only: 0, unresolvable: 0, total: 208 },
    });
    const sealed = tmpJson(dir, "sealed.json", {
      executionMode: "post-image-http",
      verdict: "passed",
    });
    const gapManifest = buildManifest({ scorecard: sealed, coverage: cmsBacked });
    assert.equal(gapManifest.verdict, "blocked");
    assert.ok(gapManifest.blockers.some((b) => /promised cells/.test(b.reason)));

    const complete = buildManifest({ scorecard: sealed, coverage: full });
    assert.equal(complete.verdict, "evidence_complete");
    assert.equal(complete.blockers.length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("sections never silently pass on unreadable inputs", () => {
  assert.equal(certificationSection("/nonexistent/scorecard.json").state, "blocked");
  assert.equal(coverageSection("/nonexistent/coverage.json").state, "blocked");
  // Readable-checkout sections stay callable in isolation.
  assert.equal(integrationSection().state, "evidence");
  assert.equal(migrationsSection().state, "evidence");
});
