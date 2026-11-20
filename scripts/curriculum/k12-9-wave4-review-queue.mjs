#!/usr/bin/env node
/**
 * Generate (or drift-check with --check) the review queue for all 56 K12-9
 * Wave 4 packs (`docs/curriculum/k12-9/wave4-review-queue.json`).
 *
 * Every record pins the pack's exact sealed `contentDigest` and file SHA-256.
 * Its status is computed from the pack's own release notes
 * (`k12-9-review-queue-lib.mjs`): `owner_attested` when they carry the
 * owner's dated attestation, `pending_human_review` otherwise. No reviewer is
 * named and no approval is fabricated.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SEEDED_PACKS } from "../../packages/content-pack/dist/index.js";
import { packDescriptorFor } from "./k12-9-wave4-lesson-packs.mjs";
import { reviewCountsLine, reviewCountsOf, reviewFieldsOf } from "./k12-9-review-queue-lib.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MANIFEST_PATH = join(REPO_ROOT, "scripts/curriculum/w4-lessons/manifest.json");
const OUT_PATH = join(REPO_ROOT, "docs/curriculum/k12-9/wave4-review-queue.json");

function sha256File(absPath) {
  return `sha256:${createHash("sha256").update(readFileSync(absPath)).digest("hex")}`;
}

function buildQueue() {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const grouped = new Map();
  for (const entry of manifest) {
    const desc = packDescriptorFor(entry);
    if (!grouped.has(desc.packId)) grouped.set(desc.packId, { desc, entries: [] });
    grouped.get(desc.packId).entries.push(entry);
  }

  const records = [];
  for (const [packId, { desc, entries }] of [...grouped.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const pack = SEEDED_PACKS[packId];
    if (!pack) throw new Error(`Missing pack in SEEDED_PACKS: ${packId}`);
    const relPath = `packages/content-pack/src/seeds/${packId}.ts`;
    const objectiveIds = [...new Set(entries.flatMap((e) => e.objectiveIds))].sort();
    records.push({
      recordId: `REV-W4-${packId}`,
      artifactKind: "k12_9_wave4_content_pack",
      packId,
      title: desc.title,
      subject: desc.packSubject,
      gradeBand: desc.gradeBand,
      tutor: desc.tutor.toLowerCase(),
      sourcePath: relPath,
      fileSha256: sha256File(join(REPO_ROOT, relPath)),
      contentDigest: pack.review?.contentDigest ?? null,
      skillCount: entries.length,
      objectiveCount: objectiveIds.length,
      activityCount: pack.activities.length,
      requiredReviewers: [
        `subject_specialist_${packId.startsWith("writing-") ? "writing" : desc.packSubject}`,
        "accessibility_aac_switch_specialist",
      ],
      ...reviewFieldsOf(pack),
    });
  }

  return {
    schema: "aivo.k12-9-wave4-review-queue/v2",
    generatedBy: "scripts/curriculum/k12-9-wave4-review-queue.mjs",
    note: "Review queue for all 56 K12-9 Wave 4 Grades 9–12 packs. Status is computed from each pack's release notes: owner_attested means the project owner's dated attestation that human educator and accessibility reviews are complete. No individual reviewer is named and no reviewer record is stored in this repository; each record pins the exact sealed contentDigest and file SHA-256 the attestation covers.",
    summary: {
      packCount: records.length,
      uniqueSkillCount: records.reduce((a, r) => a + r.skillCount, 0),
      objectiveCount: records.reduce((a, r) => a + r.objectiveCount, 0),
      activityCount: records.reduce((a, r) => a + r.activityCount, 0),
      ...reviewCountsOf(records),
    },
    records,
  };
}

const check = process.argv.includes("--check");
const queue = buildQueue();
const serialized = `${JSON.stringify(queue, null, 2)}\n`;
if (check) {
  const cur = existsSync(OUT_PATH) ? readFileSync(OUT_PATH, "utf8") : null;
  if (cur !== serialized) {
    console.error(
      "k12-9-wave4-review-queue --check FAIL: docs/curriculum/k12-9/wave4-review-queue.json is stale.",
    );
    process.exit(1);
  }
  console.log(`k12-9-wave4-review-queue --check PASS (${reviewCountsLine(queue)}).`);
} else {
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, serialized);
  console.log(`Wrote ${OUT_PATH} (${reviewCountsLine(queue)}).`);
}
