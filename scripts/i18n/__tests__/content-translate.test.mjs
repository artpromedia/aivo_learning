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
import { after, before as beforeAll, describe, it } from "node:test";
import { REPO_ROOT, parseArgs, runContentTranslate } from "../content-translate-lib.mjs";
import { collectEnglishUnits, importBuilt, runContentVariantsCheck } from "../content-variants-lib.mjs";

const cv = await importBuilt(REPO_ROOT, "packages/content-variants/dist/server/index.js");
const { TARGET_LOCALES } = await importBuilt(REPO_ROOT, "packages/content-variants/dist/index.js");
const { LOCALES } = await importBuilt(REPO_ROOT, "packages/i18n-contract/dist/index.js");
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
const LIVE_ENV = { AI_SVC_URL: "https://ai-svc.internal.test", INTERNAL_AI_TOKEN: "synthetic-token", AIVO_CONTENT_TRANSLATE_BUDGET_TENANT: "content-pipeline-budget" };

/**
 * A stub of ai-svc's brain-generate route (a fake `fetch`; nothing leaves the
 * process). It answers per the aivo.brain-generate.v1 contract with the fake
 * provider's pseudo-localization, so the live path runs end to end.
 */
function stubGateway() {
  const names = Object.values(LOCALES)
    .filter((l) => l.id !== "en")
    .map((l) => [`${l.englishName} (${l.nativeName})`, l.id]);
  const calls = [];
  const impl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, headers: init.headers, body });
    const firstLine = body.prompt.split("\n")[0];
    const locale = names.find(([name]) => firstLine.includes(name))[1];
    const payload = JSON.parse(body.prompt.slice(body.prompt.lastIndexOf("\n") + 1));
    const texts = {};
    for (const f of payload.fields) {
      texts[f.path] = body.prompt_version === "content-translate/v1" ? cv.fakeDraft(f.text, locale, f.keep) : cv.fakeBackTranslation(f.text, locale);
    }
    return new Response(
      JSON.stringify({
        schema_version: body.schema_version,
        request_id: body.request_id,
        text: JSON.stringify(texts),
        attribution: { receipt_id: `rcpt-${calls.length}`, route: "self-hosted", model_family: "aivo-stub-1", model_version_hash: "hmac-sha256:stub" },
        usage: { prompt_tokens: 100, completion_tokens: 40, cost_cents: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  return { impl, calls };
}
function allVariants(dataDir) {
  return cv.readAllLocales(dataDir).flatMap((d) => d.files.map((f) => f.parsed.file));
}

// First, while this process has not loaded the content yet: the --plan child
// holds a full copy of the English units, and a CI runner cannot fit two.
describe("content translate CLI", () => {
  it("CLI exits 0 on --plan, 1 on a refused --live (no configuration), 2 on a usage error", () => {
    const script = join(REPO_ROOT, "scripts/i18n/content-translate.mjs");
    const env = { ...process.env, AI_SVC_URL: "", INTERNAL_AI_TOKEN: "", AI_SVC_TOKEN: "" };
    // --plan loads the English units; give it the heap the K-T1 gate script runs with.
    const plan = spawnSync(process.execPath, ["--max-old-space-size=4096", script, "--plan"], { encoding: "utf8", env });
    assert.equal(plan.status, 0, plan.stderr);
    assert.match(plan.stdout, /queue: \d+ unit/);
    const live = spawnSync(process.execPath, [script, "--live"], { encoding: "utf8", env });
    assert.equal(live.status, 1);
    assert.match(live.stderr, /refused/);
    assert.equal(spawnSync(process.execPath, [script, "--nope"], { encoding: "utf8", env }).status, 2);
  });
});

describe("--plan over the real content", () => {
  let result;
  let units;
  beforeAll(async () => {
    result = await runContentTranslate({ options: options(["--plan"]) });
    ({ units } = await collectEnglishUnits(REPO_ROOT));
  });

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

describe("a dry run into a copy of the data", () => {
  const dataDir = dataCopy();
  const out1 = tempDir("kt2-out-");
  let first;
  beforeAll(async () => {
    first = await runContentTranslate({ options: options(["--limit", "4", "--data-dir", dataDir, "--write", "--out", out1]) });
  });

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
    for (const want of [/AI_SVC_URL/, /INTERNAL_AI_TOKEN/, /AIVO_CONTENT_TRANSLATE_BUDGET_TENANT/, /--limit/]) {
      assert.ok(bare.reasons.some((r) => want.test(r)), String(want));
    }
    // The surface is admitted now (decision 8): the contract is no longer a reason.
    assert.equal(bare.reasons.some((r) => /surface/.test(r)), false);
    const noLimit = await runContentTranslate({ options: options(["--live"]), env: LIVE_ENV, fetchImpl });
    assert.deepEqual(noLimit.reasons, ["--limit <units> is required for a live run"]);
    assert.equal(calls, 0);
  });

  it("--live passes its preflight and drafts through the gateway contract (stub transport, no network, a copy of the data)", async () => {
    const before = listFiles(DATA);
    const dataDir = dataCopy();
    const out = tempDir("kt2-out-");
    const gateway = stubGateway();
    const result = await runContentTranslate({ options: options(["--live", "--limit", "2", "--data-dir", dataDir, "--out", out]), env: LIVE_ENV, fetchImpl: gateway.impl });
    assert.equal(result.ok, true, JSON.stringify(result.reasons));
    assert.equal(result.mode, "live");
    assert.ok(gateway.calls.length > 0);
    for (const call of gateway.calls) {
      assert.equal(call.url, `${LIVE_ENV.AI_SVC_URL}/api/ai/brain/generate`);
      assert.equal(call.headers["x-tenant-id"], LIVE_ENV.AIVO_CONTENT_TRANSLATE_BUDGET_TENANT);
      assert.equal(call.body.surface, "content-pipeline");
      assert.equal(call.body.purpose, "brain_generic");
      assert.equal(call.body.learner_id, null);
      assert.equal(call.body.governed_context, null);
      assert.equal(call.body.model_family, null);
      assert.equal(call.body.third_party_ai_consent, false);
    }
    const variants = allVariants(dataDir).flatMap((f) => Object.values(f.units).flatMap((u) => Object.values(u.fields)));
    assert.equal(variants.length, result.summary.totals.passed);
    assert.ok(variants.length > 0);
    for (const v of variants) {
      assert.deepEqual([v.status, v.provider, v.model, v.reviewer, v.reviewedAt], ["machine_draft", "ai-svc:self-hosted", "aivo-stub-1", null, null]);
    }
    const check = await runContentVariantsCheck({ dataDir, strict: true });
    assert.deepEqual(check.errors, []);
    // A live run records its cost and volume in the data, where K-T0 reads it.
    const { runs, issues } = cv.readTranslationRuns(dataDir);
    assert.deepEqual(issues, []);
    assert.equal(runs.length, 1);
    assert.equal(runs[0].mode, "live");
    assert.equal(runs[0].totals.costCents, gateway.calls.length);
    assert.equal(cv.summarizeTranslationRuns(runs).totals.costCents, gateway.calls.length);
    // The package's own data was not touched.
    assert.deepEqual(listFiles(DATA), before);
  });

  it("rejects bad arguments", () => {
    assert.match(parseArgs(["--nope"]).error, /unknown option/);
    assert.match(parseArgs(["--limit", "0"]).error, /at least 1/);
    assert.match(parseArgs(["--live", "--dry-run"]).error, /cannot be combined/);
    assert.match(parseArgs(["--limit"]).error, /needs a value/);
  });
});
