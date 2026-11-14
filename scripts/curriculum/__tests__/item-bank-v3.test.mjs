import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  BANK_V3_DIR,
  BANK_V3_LEGACY_FILE,
  bankV3Files,
  readBankV3,
  writeBankV3,
} from "../item-bank-v3.mjs";
import { MAX_BYTES } from "../../ci/check-no-large-weights.mjs";

const item = (subject, n) => ({ itemKey: `k12.v3.${subject}.${n}`, subject, prompt: `${subject} ${n}` });
const bank = () => ({
  bankId: "assessment-bank-v3",
  version: 3,
  status: "draft",
  provenance: "ai_drafted",
  reviewer: null,
  items: [item("math", 1), item("art", 1), item("math", 2), item("art", 2)],
});

function tempRoot(t) {
  const root = mkdtempSync(join(tmpdir(), "item-bank-v3-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const shard = (root, name) => join(root, BANK_V3_DIR, name);
const editJson = (path, edit) => {
  const value = JSON.parse(readFileSync(path, "utf8"));
  edit(value);
  writeFileSync(path, JSON.stringify(value));
};

test("round-trips bank fields and every item, grouped by sorted subject", (t) => {
  const root = tempRoot(t);
  writeBankV3(root, bank());
  const back = readBankV3(root);
  const { items, ...fields } = back;
  const { items: _items, ...original } = bank();
  assert.deepEqual(fields, original);
  assert.deepEqual(items.map((i) => i.itemKey), ["k12.v3.art.1", "k12.v3.art.2", "k12.v3.math.1", "k12.v3.math.2"]);
  assert.deepEqual(JSON.parse(readFileSync(shard(root, "bank.json"), "utf8")).subjects, ["art", "math"]);
});

test("an attestation is the one optional manifest field and round-trips unchanged", (t) => {
  const root = tempRoot(t);
  const attestation = { reviewer: "owner-attested:2026-11-14", items: 4, contentSha256: "0".repeat(64) };
  writeBankV3(root, { ...bank(), status: "reviewed", reviewer: "owner-attested:2026-11-06", attestation });
  const manifest = JSON.parse(readFileSync(shard(root, "bank.json"), "utf8"));
  assert.deepEqual(Object.keys(manifest), ["bankId", "version", "status", "provenance", "reviewer", "attestation", "subjects"]);
  assert.deepEqual(readBankV3(root).attestation, attestation);
  // No other field is let in beside it: approval and calibration metadata stay refused.
  editJson(shard(root, "bank.json"), (m) => { m.reviewedAt = "2026-11-14"; });
  assert.throws(() => readBankV3(root), /unexpected reviewedAt/);
});

test("serialization is deterministic", () => {
  assert.deepEqual(bankV3Files(bank()), bankV3Files(bank()));
});

test("no v3 bank reads as null; a re-added monolith is refused", (t) => {
  const root = tempRoot(t);
  assert.equal(readBankV3(root), null);
  writeBankV3(root, bank());
  writeFileSync(join(root, BANK_V3_LEGACY_FILE), JSON.stringify(bank()));
  assert.throws(() => readBankV3(root), /assessment-bank-v3\.json must not exist/);
});

test("planted layout defects fail closed", (t) => {
  const cases = [
    ["unlisted file", (root) => writeFileSync(shard(root, "music.json"), "{}"), /unlisted file\(s\) music\.json/],
    ["stray non-JSON file", (root) => writeFileSync(shard(root, "NOTES.md"), "x"), /unlisted file\(s\) NOTES\.md/],
    ["missing shard", (root) => rmSync(shard(root, "math.json")), /missing shard\(s\) math\.json/],
    ["missing manifest", (root) => rmSync(shard(root, "bank.json")), /ENOENT/],
    ["item in the wrong shard", (root) => editJson(shard(root, "art.json"), (s) => { s.items[0].subject = "math"; }), /belongs to subject math, not art/],
    ["shard subject mismatch", (root) => editJson(shard(root, "art.json"), (s) => { s.subject = "music"; }), /subject must be art/],
    ["shard bankId mismatch", (root) => editJson(shard(root, "art.json"), (s) => { s.bankId = "other"; }), /bankId must be assessment-bank-v3/],
    ["empty shard", (root) => editJson(shard(root, "art.json"), (s) => { s.items = []; }), /items must be a nonempty array/],
    ["extra shard field", (root) => editJson(shard(root, "art.json"), (s) => { s.review = "x"; }), /unexpected review/],
    ["extra manifest field", (root) => editJson(shard(root, "bank.json"), (m) => { m.reviewedAt = "2026-11-06"; }), /unexpected reviewedAt/],
    ["missing manifest field", (root) => editJson(shard(root, "bank.json"), (m) => { delete m.reviewer; }), /missing reviewer/],
    ["unsorted subjects", (root) => editJson(shard(root, "bank.json"), (m) => { m.subjects = ["math", "art"]; }), /unique and sorted/],
    ["duplicate subjects", (root) => editJson(shard(root, "bank.json"), (m) => { m.subjects = ["art", "art", "math"]; }), /unique and sorted/],
  ];
  for (const [name, plant, expected] of cases) {
    const root = tempRoot(t);
    writeBankV3(root, bank());
    assert.doesNotThrow(() => readBankV3(root), `${name}: control`);
    plant(root);
    assert.throws(() => readBankV3(root), expected, name);
  }
});

test("writing refuses an item without a subject", () => {
  assert.throws(() => bankV3Files({ ...bank(), items: [{ itemKey: "x" }] }), /subject must be a lowercase subject name/);
});

test("the repository's shards each stay under the tracked-file ceiling", () => {
  const root = join(import.meta.dirname, "..", "..", "..");
  const repoBank = readBankV3(root);
  assert.ok(repoBank && repoBank.items.length > 0, "the repository carries the v3 bank");
  const files = bankV3Files(repoBank);
  for (const [name, body] of Object.entries(files)) {
    assert.ok(Buffer.byteLength(body) < MAX_BYTES, `${name} is under the ${MAX_BYTES}-byte tracked-file ceiling`);
  }
});
