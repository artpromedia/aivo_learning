/**
 * Unit tests and tracked-artifact drift check for scripts/curriculum/k12-7-v3-cr-classification.mjs.
 */
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  CR_CLASSIFICATION_SCHEMA,
  buildCrClassification,
  checkCrClassification,
  classifyConstructedItem,
  generateCrClassification,
} from "../k12-7-v3-cr-classification.mjs";
import { bankV3Files, readBankV3 } from "../item-bank-v3.mjs";
import { bankContentDigest } from "../k12-3-validate-bank.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

test("CR classifier handles physical, oral/AAC, drawing, exact-key, and structured-rule cases without naive keyword errors", () => {
  // Ordering story pictures must NOT fall into composition just because the word "story" appears;
  // it is structured ordering (`rule_scorable`).
  const storyOrder = classifyConstructedItem({
    itemKey: "k12.v3.fx.order.e0.easier",
    prompt: "Here are three pictures from the story. A: planted seed. B: sprout. C: tall plant. Put them in order.",
    response: { kind: "constructed", exemplar: "A, B, C.", criteria: ["Puts the three pictures in order."] },
  });
  assert.equal(storyOrder.category, "rule_scorable");

  // Single atomic numeric computation without open explanation -> deterministic_exact_key
  const exactNum = classifyConstructedItem({
    itemKey: "k12.v3.fx.num.e0.easier",
    prompt: "Calculate the product 14 × 3.",
    response: { kind: "constructed", exemplar: "42", criteria: ["Computes the exact product."] },
  });
  assert.equal(exactNum.category, "deterministic_exact_key");

  // Oral/AAC or helper-mediated physical tasks -> rubric_needing_scorer
  const aac = classifyConstructedItem({
    itemKey: "k12.v3.fx.aac.e0.easier",
    prompt: "Pick the animal card and show a helper or say aloud why it belongs.",
    response: { kind: "constructed", exemplar: "Indicates dog on AAC.", criteria: ["Selects animal."] },
  });
  assert.equal(aac.category, "rubric_needing_scorer");
});

test("buildCrClassification totals reconcile MC + CR = bankItems and checks drift cleanly", () => {
  const items = [
    {
      itemKey: "k12.v3.fx.mc.e0.easier",
      skillId: "fx.1",
      evidenceStatement: 0,
      difficulty: "easier",
      gradeBand: "1",
      subject: "math",
      provenance: "ai_drafted",
      reviewer: "owner-attested:2026-11-06",
      prompt: "Which equals 2 + 2?",
      choices: [{ id: "a", label: "3" }, { id: "b", label: "4" }, { id: "c", label: "5" }, { id: "d", label: "6" }],
      answerKey: "b",
    },
    {
      itemKey: "k12.v3.fx.cr.e0.easier",
      skillId: "fx.2",
      evidenceStatement: 0,
      difficulty: "easier",
      gradeBand: "1",
      subject: "math",
      provenance: "ai_drafted",
      reviewer: "owner-attested:2026-11-06",
      prompt: "Explain why 2 + 2 equals 4.",
      response: { kind: "constructed", exemplar: "Two pairs combine to four.", criteria: ["States reasoning."] },
    },
  ];
  const bank = {
    bankId: "assessment-bank-v3",
    version: 3,
    status: "reviewed",
    provenance: "ai_drafted",
    reviewer: "owner-attested:2026-11-06",
    attestation: { reviewer: "owner-attested:2026-11-14", items: items.length, contentSha256: bankContentDigest(items) },
    items,
  };

  const summary = buildCrClassification(bank);
  assert.equal(summary.schema, CR_CLASSIFICATION_SCHEMA);
  assert.equal(summary.totals.multiple_choice, 1);
  assert.equal(summary.totals.constructed, 1);
  assert.equal(summary.totals.rubric_needing_scorer, 1);

  const dir = mkdtempSync(join(tmpdir(), "cr-cls-"));
  const bankDir = join(dir, "bank");
  const outFile = join(dir, "cr.json");
  mkdirSync(bankDir);
  for (const [name, text] of Object.entries(bankV3Files(bank))) writeFileSync(join(bankDir, name), text);

  generateCrClassification({ bankDir, outFile });
  assert.deepEqual(checkCrClassification({ bankDir, outFile }).problems, []);

  // Tamper with outFile -> checkCrClassification detects drift
  writeFileSync(outFile, JSON.stringify({ ...summary, totals: { ...summary.totals, constructed: 99 } }));
  assert.equal(checkCrClassification({ bankDir, outFile }).problems.length, 1);
});

test("tracked CR classification matches all 18,609 CR and 201 MC items in assessment-bank-v3", () => {
  const bank = readBankV3(ROOT);
  const { problems, report } = checkCrClassification({ root: ROOT });
  assert.deepEqual(problems, []);
  assert.equal(report.bankItems, bank.items.length);
  assert.equal(report.totals.constructed, 18609);
  assert.equal(report.totals.multiple_choice, 201);
  assert.equal(
    report.totals.deterministic_exact_key + report.totals.rule_scorable + report.totals.rubric_needing_scorer,
    18609,
  );
});
