import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  SEEDED_PACKS,
  validateAuthoredPackFloor,
  validateContentPack,
} from "../../../packages/content-pack/dist/index.js";
import {
  packDescriptorFor,
  shardNameFor,
} from "../k12-9-wave4-lesson-packs.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const MANIFEST = JSON.parse(
  readFileSync(join(REPO_ROOT, "scripts/curriculum/w4-lessons/manifest.json"), "utf8"),
);
const VERIFY_NOW = new Date("2026-11-16T23:59:59Z");
const RECOGNITION_SUBJECTS = new Set([
  "writing",
  "speech",
  "pe_health",
  "world_languages",
  "creative_arts",
  "music",
  "sel",
]);

test("K12-9 Wave 4: all 56 exact-grade packs (Grades 9–12) are registered, pass structural + floor gates, and carry the owner attestation as their review of record", () => {
  const expectedPacks = new Map();
  for (const entry of MANIFEST) {
    const desc = packDescriptorFor(entry);
    if (!expectedPacks.has(desc.packId)) expectedPacks.set(desc.packId, { desc, entries: [] });
    expectedPacks.get(desc.packId).entries.push(entry);
  }
  assert.equal(expectedPacks.size, 56, "56 exact-grade Wave 4 Grades 9–12 packs");

  let totalSkills = 0;
  let totalActivities = 0;
  for (const [packId, { desc, entries }] of expectedPacks) {
    const pack = SEEDED_PACKS[packId];
    assert.ok(pack, `missing Wave 4 pack in SEEDED_PACKS: ${packId}`);
    assert.equal(pack.gradeBand, desc.gradeBand, `${packId} must carry exact gradeBand`);
    assert.equal(pack.subject, desc.packSubject, `${packId} subject`);
    assert.deepEqual(
      validateContentPack(pack),
      [],
      `${packId}: validateContentPack must return 0 issues`,
    );
    assert.deepEqual(
      validateAuthoredPackFloor(pack, { now: VERIFY_NOW }),
      [],
      `${packId}: validateAuthoredPackFloor must return 0 issues`,
    );

    // R9 review provenance: the human review of record is the owner's dated
    // attestation (2026-11-20), in the one owner form the attestation rule
    // accepts. It names no individual reviewer, and no pending wording remains.
    const notes = String(pack.review?.releaseNotes ?? "");
    assert.deepEqual(
      [...notes.matchAll(/owner-attested:\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]),
      ["owner-attested:2026-11-20"],
      `${packId}: release notes must carry exactly the owner attestation of 2026-11-20`,
    );
    assert.doesNotMatch(notes, /pending/i, `${packId}: no pending-review wording may remain`);
    assert.doesNotMatch(notes, /reviewer:[^;]*;\s?role:/i, `${packId}: no individual reviewer is named`);
    assert.match(
      notes,
      /names no individual reviewer, and no reviewer record is stored in this repository/,
      `${packId}: the notes must say that no reviewer record is on file`,
    );

    const requiresRecognition =
      RECOGNITION_SUBJECTS.has(pack.subject) || packId.startsWith("writing-");

    // Every skill in manifest is taught across all 7 instructional phases.
    const phasesBySkill = new Map();
    const keyCounts = new Map();
    for (const act of pack.activities) {
      if (!phasesBySkill.has(act.skillId)) phasesBySkill.set(act.skillId, new Set());
      phasesBySkill.get(act.skillId).add(act.phase);

      // R14: NON_VERBAL always supports selection + aac_symbol + switch_scan.
      const nv = act.adaptations?.variants?.NON_VERBAL;
      assert.ok(nv, `${act.id}: missing NON_VERBAL variant`);
      assert.equal(nv.responseMode, "selection", `${act.id}: NON_VERBAL responseMode`);
      assert.ok(
        nv.responseModes?.includes("aac_symbol"),
        `${act.id}: NON_VERBAL must include aac_symbol`,
      );
      assert.ok(
        nv.responseModes?.includes("switch_scan"),
        `${act.id}: NON_VERBAL must include switch_scan`,
      );

      // R12: performance/writing/speaking/motor/SLP/SEL scored items carry recognition evidenceClaim.
      if (
        requiresRecognition &&
        ["independent_practice", "formative_check", "transfer", "summative"].includes(act.phase)
      ) {
        assert.equal(
          act.evidenceClaim?.demand,
          "recognition",
          `${act.id}: must declare honest recognition evidenceClaim`,
        );
      }

      if (act.type === "multiple_choice" || act.type === "tap") {
        const idx = (act.choices ?? []).findIndex((c) => c.correct);
        assert.ok(idx >= 0, `${act.id}: must have a correct choice`);
        keyCounts.set(idx, (keyCounts.get(idx) ?? 0) + 1);
      }
    }

    assert.ok(
      keyCounts.size >= 3,
      `${packId}: correct choice indices must vary across 0, 1, and 2`,
    );
    for (const entry of entries) {
      const phases = phasesBySkill.get(entry.originalSkillId);
      assert.ok(phases, `${packId}: missing skill ${entry.originalSkillId}`);
      for (const req of [
        "instruction",
        "guided_practice",
        "independent_practice",
        "formative_check",
        "reteach",
        "transfer",
        "summative",
      ]) {
        assert.ok(phases.has(req), `${packId} ${entry.originalSkillId}: missing phase ${req}`);
      }
    }

    // R15: speech sorting uses interactive drag_drop.
    if (pack.subject === "speech") {
      const dragDrops = pack.activities.filter((a) => a.type === "drag_drop");
      assert.equal(
        dragDrops.length,
        entries.length,
        `${packId}: every speech skill has a drag_drop bin-sort`,
      );
    }

    totalSkills += entries.length;
    totalActivities += pack.activities.length;
  }

  assert.equal(totalSkills, 1130, "1,130 unique skills closing remaining Wave 4 Grades 9–12 objectives");
  assert.equal(totalActivities, 9040, "9,040 authored Wave 4 activities");
  const shards = new Set(MANIFEST.map(shardNameFor));
  assert.equal(shards.size, 36);
});
