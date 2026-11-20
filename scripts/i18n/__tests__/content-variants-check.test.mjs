/**
 * Node tests for the K-T1 content variants gate, over the REAL built
 * content. Requires: pnpm turbo build --filter=@aivo/content-variants... --filter=@aivo/lesson-shell...
 *
 *   node --test scripts/i18n/__tests__/content-variants-check.test.mjs
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { REPO_ROOT, importBuilt, loadItemBanks, runContentVariantsCheck } from "../content-variants-lib.mjs";
import { readBankV3, writeBankV3 } from "../../curriculum/item-bank-v3.mjs";

const cv = await importBuilt(REPO_ROOT, "packages/content-variants/dist/server/index.js");
const { TARGET_LOCALES, CONTENT_DOMAINS, CONTENT_VARIANTS_SCHEMA, initialPlacementState } = await importBuilt(
  REPO_ROOT,
  "packages/content-variants/dist/index.js",
);

const temps = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "kt1-check-"));
  temps.push(dir);
  return dir;
}

/** The v3 record fields the curriculum-branch validator allows (scripts/curriculum/k12-3-validate-bank.mjs). */
const V3_ITEM_FIELDS = ["itemKey", "skillId", "evidenceStatement", "difficulty", "gradeBand", "subject", "provenance", "reviewer", "prompt", "choices", "answerKey", "response"];

// First, while this process has not loaded the content yet: the CLI child
// holds a full copy of the English units, and a CI runner cannot fit two.
describe("content variants CLI", () => {
  it("CLI exits 0 and prints the summary", () => {
    // The heap ceiling the `i18n:content-variants` package script runs it with.
    const run = spawnSync(process.execPath, ["--max-old-space-size=4096", join(REPO_ROOT, "scripts/i18n/content-variants-check.mjs")], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /✓ content variants/);
  });
});

describe("content variants gate over the real content", () => {
  let result;
  before(async () => {
    result = await runContentVariantsCheck();
  });

  it("passes with no errors: every English string is classified and the scaffold is valid", () => {
    assert.deepEqual(result.errors, []);
    assert.equal(result.ok, true);
  });

  it("extracts units for every domain with unique ids", () => {
    for (const domain of CONTENT_DOMAINS) assert.ok(result.summary[domain].units > 0, domain);
    assert.equal(result.warnings.filter((w) => w.code === "duplicate_unit_source").length, 0);
    for (const domain of CONTENT_DOMAINS) assert.equal(result.summary[domain].roles.unclassified ?? 0, 0, domain);
  });

  it("ships an empty scaffold for the nine target locales", () => {
    assert.deepEqual(Object.keys(result.localeStats), [...TARGET_LOCALES]);
    for (const stats of Object.values(result.localeStats)) {
      for (const s of Object.values(stats)) assert.deepEqual(s, { units: 0, machine_draft: 0, reviewed: 0, stale: 0 });
    }
  });

  it("marks option A literacy text as English learning text in lessons, items and scenes", () => {
    for (const domain of ["lessons", "items", "scenes"]) {
      const learning = [...result.units.get(domain).values()].flatMap((u) => u.fields).filter((f) => f.role === "learning_text");
      assert.ok(learning.length > 0, domain);
      assert.ok(learning.some((f) => f.targetLanguage === "en"), domain);
    }
    const echo = result.units.get("lessons").get("echo.the-s-sound.v1");
    assert.equal(echo.scope, "literacy");
    assert.equal(echo.fields.find((f) => f.path === "lesson.steps[#e4].micSeed").role, "learning_text");
    assert.equal(echo.fields.find((f) => f.path === "lesson.steps[#e4].mouthCue.sound").targetLanguage, "en");
  });
});

describe("v3 forward compatibility", () => {
  it("picks up the v3 shard directory and extracts its records unchanged", () => {
    const root = tempDir();
    const data = join(root, "packages", "item-bank", "data");
    mkdirSync(data, { recursive: true });
    cpSync(join(REPO_ROOT, "packages/item-bank/data/assessment-bank-v2.json"), join(data, "assessment-bank-v2.json"));
    const record = {
      itemKey: "k12.v3.ccss.math.4.nbt.a.1.e0.easier",
      skillId: "ccss.math.4.nbt.a.1",
      evidenceStatement: 0,
      difficulty: "easier",
      gradeBand: "4",
      subject: "math",
      provenance: "ai_drafted",
      reviewer: null,
      prompt: "In 4,520 the digit 5 is in which place?",
      choices: [{ id: "a", label: "ones" }, { id: "b", label: "tens" }, { id: "c", label: "hundreds" }, { id: "d", label: "thousands" }],
      answerKey: "c",
    };
    assert.ok(Object.keys(record).every((k) => V3_ITEM_FIELDS.includes(k)));
    const bank = { bankId: "assessment-bank-v3", version: 3, status: "draft", provenance: "ai_drafted", reviewer: null, items: [record] };
    writeBankV3(root, bank);
    const banks = loadItemBanks(root).map((b) => `${b.bank.bankId}@${b.bank.version}`).sort();
    assert.deepEqual(banks, ["assessment-bank-v3@3", "baseline-core@v2.0.0"]);
    const unit = cv.extractItemUnit(record, "assessment-bank-v3", { glossaryTerms: [] });
    assert.equal(unit.unitId, "assessment-bank-v3/k12.v3.ccss.math.4.nbt.a.1.e0.easier");
    assert.deepEqual(unit.fields.filter((f) => f.role === "unclassified"), []);
    assert.deepEqual(
      unit.fields.filter((f) => f.role === "translatable").map((f) => f.path),
      ["prompt", "choices[#a].label", "choices[#b].label", "choices[#c].label", "choices[#d].label"],
    );
    assert.equal(readBankV3(root).items[0].prompt, record.prompt);
    // A re-added single-file v3 bank is refused, never read alongside the shards.
    writeFileSync(join(data, "assessment-bank-v3.json"), JSON.stringify(bank));
    assert.throws(() => loadItemBanks(root), /assessment-bank-v3\.json must not exist/);
  });
});

describe("--write-stale", () => {
  it("marks a variant made from older English stale and changes nothing else", async () => {
    const dataDir = tempDir();
    cpSync(join(REPO_ROOT, "packages/content-variants/data"), dataDir, { recursive: true });
    const before = await runContentVariantsCheck({ dataDir });
    const skill = [...before.units.get("skills").values()].find((u) => u.draftable && u.subject === "math");
    const variant = {
      text: "Contar (texto sintético)",
      sourceHash: cv.sourceHash("An older English title"),
      status: "machine_draft",
      origin: "machine",
      provider: "fake-gateway",
      model: "fake-model-1",
      draftedAt: "2026-11-06T10:00:00.000Z",
      reviewer: null,
      reviewedAt: null,
    };
    const locale = TARGET_LOCALES[0];
    mkdirSync(join(dataDir, "locales", locale, "skills"));
    const file = join(dataDir, "locales", locale, "skills", "math.json");
    writeFileSync(file, JSON.stringify({ schema: CONTENT_VARIANTS_SCHEMA, locale, domain: "skills", shard: "math", units: { [skill.unitId]: { fields: { title: variant } } } }));

    const checked = await runContentVariantsCheck({ dataDir });
    assert.equal(checked.ok, true);
    assert.deepEqual(checked.warnings.map((w) => w.code), ["stale_unmarked"]);
    assert.equal((await runContentVariantsCheck({ dataDir, strict: true })).ok, false);

    const fixed = await runContentVariantsCheck({ dataDir, writeStale: true });
    assert.deepEqual(fixed.staleWrites.map((w) => w.changes), [1]);
    const written = JSON.parse(readFileSync(file, "utf8")).units[skill.unitId].fields.title;
    assert.deepEqual(written, { ...variant, status: "stale" });
    assert.equal(written.reviewer, null);
    assert.deepEqual((await runContentVariantsCheck({ dataDir })).warnings, []);
  });

  it("fails on a reviewed variant without a reviewer", async () => {
    const dataDir = tempDir();
    cpSync(join(REPO_ROOT, "packages/content-variants/data"), dataDir, { recursive: true });
    const base = await runContentVariantsCheck({ dataDir });
    const skill = [...base.units.get("skills").values()].find((u) => u.draftable && u.subject === "math");
    const title = skill.fields.find((f) => f.path === "title");
    const locale = TARGET_LOCALES[1];
    mkdirSync(join(dataDir, "locales", locale, "skills"));
    writeFileSync(
      join(dataDir, "locales", locale, "skills", "math.json"),
      JSON.stringify({
        schema: CONTENT_VARIANTS_SCHEMA,
        locale,
        domain: "skills",
        shard: "math",
        units: {
          [skill.unitId]: {
            fields: {
              title: { text: "Synthetic", sourceHash: title.sourceHash, status: "reviewed", origin: "machine", provider: "fake", model: "fake", draftedAt: "2026-11-06T10:00:00Z", reviewer: null, reviewedAt: null },
            },
          },
        },
      }),
    );
    const result = await runContentVariantsCheck({ dataDir });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((e) => e.code === "variant_shape" && /reviewer/.test(e.detail)));
  });
});

// K-T4: a translated placement item carries its placement block — review
// state and a calibration in its own locale — from its first draft.
describe("placement items (K-T4)", () => {
  async function itemDraft(placement) {
    const dataDir = tempDir();
    cpSync(join(REPO_ROOT, "packages/content-variants/data"), dataDir, { recursive: true });
    const base = await runContentVariantsCheck({ dataDir });
    const unit = [...base.units.get("items").values()].find((u) => u.draftable && u.subject === "math");
    const field = unit.fields.find((f) => f.role === "translatable" && f.protected.length === 0);
    const locale = TARGET_LOCALES[2];
    mkdirSync(join(dataDir, "locales", locale, "items"));
    const entry = {
      fields: {
        [field.path]: {
          text: "Synthetic draft",
          sourceHash: field.sourceHash,
          status: "machine_draft",
          origin: "machine",
          provider: "fake-gateway",
          model: "fake-model-1",
          draftedAt: "2026-11-06T10:00:00Z",
          reviewer: null,
          reviewedAt: null,
        },
      },
      ...(placement === undefined ? {} : { placement: placement(locale) }),
    };
    writeFileSync(
      join(dataDir, "locales", locale, "items", "baseline-core.json"),
      JSON.stringify({ schema: CONTENT_VARIANTS_SCHEMA, locale, domain: "items", shard: "baseline-core", units: { [unit.unitId]: entry } }),
    );
    return runContentVariantsCheck({ dataDir });
  }

  it("passes a machine draft that starts draft and uncalibrated for its locale", async () => {
    const result = await itemDraft((locale) => initialPlacementState(locale));
    assert.deepEqual(result.errors, []);
    assert.equal(result.ok, true);
  });

  it("fails an item draft without its placement block, or with another language's calibration", async () => {
    const missing = await itemDraft(undefined);
    assert.equal(missing.ok, false);
    assert.ok(missing.errors.some((e) => e.code === "placement_missing"));
    const foreign = await itemDraft((locale) => ({ ...initialPlacementState(locale), calibration: initialPlacementState("en").calibration }));
    assert.equal(foreign.ok, false);
    assert.ok(foreign.errors.some((e) => e.code === "placement_shape" && /another language/.test(e.detail)));
  });
});
