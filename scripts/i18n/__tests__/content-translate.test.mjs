/**
 * Node tests for the K-T2 translation pipeline script, over the REAL built
 * content, with the fake provider (no network, no provider call).
 * Requires: pnpm turbo build --filter=@aivo/content-variants... --filter=@aivo/lesson-shell...
 *
 *   node --test scripts/i18n/__tests__/content-translate.test.mjs
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { REPO_ROOT, parseArgs, runContentTranslate } from "../content-translate-lib.mjs";
import { collectEnglishUnits, importBuilt, runContentVariantsCheck } from "../content-variants-lib.mjs";

const cv = await importBuilt(REPO_ROOT, "packages/content-variants/dist/server/index.js");
const { TARGET_LOCALES } = await importBuilt(REPO_ROOT, "packages/content-variants/dist/index.js");
const DATA = join(REPO_ROOT, "packages/content-variants/data");

const temps = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});
function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
}
function dataCopy() {
  const dir = tempDir("kt2-data-");
  cpSync(DATA, dir, { recursive: true });
  return dir;
}
function listFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d, { withFileTypes: true })) {
      if (name.isDirectory()) walk(join(d, name.name));
      else out.push(join(d, name.name).slice(dir.length));
    }
  };
  walk(dir);
  return out.sort();
}
function options(extra) {
  const parsed = parseArgs(extra);
  assert.equal(parsed.error, undefined);
  return parsed.options;
}
function allVariants(dataDir) {
  return cv.readAllLocales(dataDir).flatMap((d) => d.files.map((f) => f.parsed.file));
}

describe("--plan over the real content", async () => {
  const result = await runContentTranslate({ options: options(["--plan"]) });
  const { units } = await collectEnglishUnits(REPO_ROOT);

  it("skips lessons and scenes: their English review is not recorded", () => {
    assert.equal(result.ok, true);
    assert.equal(result.plan.skippedByDomain["lessons:english_review_unrecorded"], units.get("lessons").size);
    assert.equal(result.plan.skippedByDomain["scenes:english_review_unrecorded"], units.get("scenes").size);
    assert.deepEqual(Object.keys(result.plan.queuedByDomain).sort(), ["items", "packs", "skills"]);
  });

  it("skips units whose marking a person has not confirmed", () => {
    for (const domain of ["skills", "items", "packs"]) {
      const skippedForMarking = result.plan.skippedByDomain[`${domain}:marking_incomplete`] ?? 0;
      assert.ok(skippedForMarking > 0, domain);
    }
    assert.equal(result.plan.skipped.marking_incomplete, Object.entries(result.plan.skippedByDomain).filter(([k]) => k.endsWith(":marking_incomplete")).reduce((n, [, v]) => n + v, 0));
  });

  it("queues reviewed English wave by wave, oldest review first, with all nine locales of work", () => {
    const waves = result.plan.waves.map((w) => w.wave);
    assert.deepEqual([...waves].sort(), waves);
    assert.equal(result.plan.waves.reduce((n, w) => n + w.units, 0), result.plan.queued);
    assert.deepEqual(Object.keys(result.plan.fieldsByLocale).sort(), [...TARGET_LOCALES].sort());
  });
});

describe("a dry run into a copy of the data", async () => {
  const dataDir = dataCopy();
  const out1 = tempDir("kt2-out-");
  const first = await runContentTranslate({ options: options(["--limit", "4", "--data-dir", dataDir, "--write", "--out", out1]) });

  it("writes machine drafts that pass the K-T1 gate, with no reviewer", async () => {
    assert.equal(first.ok, true, JSON.stringify(first.reasons));
    assert.ok(first.written.length > 0);
    const check = await runContentVariantsCheck({ dataDir, strict: true });
    assert.deepEqual(check.errors, []);
    assert.equal(check.ok, true);
    const variants = allVariants(dataDir).flatMap((f) => Object.values(f.units).flatMap((u) => Object.values(u.fields)));
    assert.equal(variants.length, first.summary.totals.passed);
    for (const v of variants) {
      assert.equal(v.status, "machine_draft");
      assert.equal(v.reviewer, null);
      assert.equal(v.reviewedAt, null);
      assert.equal(v.provider, "fake");
    }
    assert.deepEqual(cv.reviewWrites([], allVariants(dataDir)), []);
  });

  it("writes the reports, and no run summary into the data (dry runs are not cost records)", () => {
    const summary = JSON.parse(readFileSync(join(out1, "run-summary.json"), "utf8"));
    assert.equal(summary.mode, "dry-run");
    assert.equal(summary.totals.reviewWrites, 0);
    assert.equal(summary.totals.units, 4);
    assert.deepEqual(cv.parseTranslationRunSummary(summary, "run-summary.json").issues, []);
    assert.equal(JSON.parse(readFileSync(join(out1, "failures.json"), "utf8")).schema, cv.TRANSLATION_FAILURES_SCHEMA);
    assert.equal(JSON.parse(readFileSync(join(out1, "drafts.json"), "utf8")).drafts.length, summary.totals.passed);
    assert.equal(existsSync(join(dataDir, "translation-runs")), false);
  });

  it("a second run does not touch what the first run drafted", async () => {
    const out2 = tempDir("kt2-out-");
    const second = await runContentTranslate({ options: options(["--limit", "4", "--data-dir", dataDir, "--write", "--out", out2]) });
    assert.equal(second.ok, true);
    const key = (d) => `${d.locale}\u0000${d.unitId}\u0000${d.path}`;
    const firstDrafts = new Set(JSON.parse(readFileSync(join(out1, "drafts.json"), "utf8")).drafts.map(key));
    const secondDrafts = JSON.parse(readFileSync(join(out2, "drafts.json"), "utf8")).drafts;
    assert.ok(secondDrafts.length > 0);
    assert.equal(secondDrafts.filter((d) => firstDrafts.has(key(d))).length, 0);
    assert.equal(second.plan.queued, first.plan.queued - 4);
  });
});

describe("refusals", () => {
  it("never writes fake drafts into the package's own data", async () => {
    const before = listFiles(DATA);
    const result = await runContentTranslate({ options: options(["--limit", "1", "--write"]) });
    assert.equal(result.ok, false);
    assert.match(result.reasons[0], /never writes fake drafts into the package's own data/);
    assert.deepEqual(listFiles(DATA), before);
  });

  it("refuses --live without its configuration, and never calls the gateway", async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      throw new Error("no network in tests");
    };
    const bare = await runContentTranslate({ options: options(["--live"]), env: {}, fetchImpl });
    assert.equal(bare.ok, false);
    assert.ok(bare.reasons.some((r) => /AI_SVC_URL/.test(r)));
    assert.ok(bare.reasons.some((r) => /--limit/.test(r)));
    const env = { AI_SVC_URL: "https://ai-svc.internal.test", INTERNAL_AI_TOKEN: "synthetic", AIVO_CONTENT_TRANSLATE_BUDGET_TENANT: "content-pipeline-budget" };
    const configured = await runContentTranslate({ options: options(["--live", "--limit", "1"]), env, fetchImpl });
    assert.equal(configured.ok, false);
    assert.deepEqual(configured.reasons.length, 1);
    assert.match(configured.reasons[0], /does not admit the surface "content-pipeline"/);
    assert.equal(calls, 0);
  });

  it("rejects bad arguments", () => {
    assert.match(parseArgs(["--nope"]).error, /unknown option/);
    assert.match(parseArgs(["--limit", "0"]).error, /at least 1/);
    assert.match(parseArgs(["--live", "--dry-run"]).error, /cannot be combined/);
    assert.match(parseArgs(["--limit"]).error, /needs a value/);
  });

  it("CLI exits 0 on --plan, 1 on a refused --live, 2 on a usage error", () => {
    const script = join(REPO_ROOT, "scripts/i18n/content-translate.mjs");
    const env = { ...process.env, AI_SVC_URL: "", INTERNAL_AI_TOKEN: "", AI_SVC_TOKEN: "" };
    const plan = spawnSync(process.execPath, [script, "--plan"], { encoding: "utf8", env });
    assert.equal(plan.status, 0, plan.stderr);
    assert.match(plan.stdout, /queue: \d+ unit/);
    const live = spawnSync(process.execPath, [script, "--live"], { encoding: "utf8", env });
    assert.equal(live.status, 1);
    assert.match(live.stderr, /refused/);
    assert.equal(spawnSync(process.execPath, [script, "--nope"], { encoding: "utf8", env }).status, 2);
  });
});
