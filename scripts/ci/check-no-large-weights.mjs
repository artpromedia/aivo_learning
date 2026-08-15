#!/usr/bin/env node
/**
 * No-weights-in-Git gate (EduCore production program, rule 28/29;
 * GAP_LEDGER EP-45).
 *
 * Production model artifacts live in content-addressed object storage
 * (s3://aivo-<env>-models). Git may carry only metadata, digests,
 * receipts, model cards and manifests — plus deliberately tiny,
 * repo-owned TEST FIXTURES.
 *
 * This gate fails when a tracked weight-shaped file exceeds the fixture
 * budget outside the allowlisted locations. The pre-existing CPU
 * demonstration artifact (ml/artifacts/aivo-educore-v0.1.0, ~5.6 MB
 * model.pt files committed 2026-08-12) is grandfathered BY EXACT PATH so
 * history stays intact while any NEW weight commit is refused.
 */
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";

const WEIGHT_EXTENSIONS = [".pt", ".bin", ".safetensors", ".ckpt", ".gguf", ".onnx", ".pth"];
const MAX_FIXTURE_BYTES = 2 * 1024 * 1024; // 2 MiB — a real model cannot fit
const FIXTURE_PREFIXES = ["ml/tests/fixtures/"];
const GRANDFATHERED = new Set([
  // The 2026-08-12 CPU pipeline-proof artifact (see its CORRECTION.md).
  "ml/artifacts/aivo-educore-v0.1.0/pretrain/model.pt",
  "ml/artifacts/aivo-educore-v0.1.0/sft/model.pt",
]);

const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

const failures = [];
for (const file of tracked) {
  const lower = file.toLowerCase();
  if (!WEIGHT_EXTENSIONS.some((ext) => lower.endsWith(ext))) continue;
  if (GRANDFATHERED.has(file)) continue;
  let size;
  try {
    size = statSync(file).size;
  } catch {
    continue; // deleted in working tree; ls-files lag
  }
  const inFixtures = FIXTURE_PREFIXES.some((p) => file.startsWith(p));
  if (!inFixtures) {
    failures.push(`${file} (${size} bytes): weight files belong in object storage, not Git`);
  } else if (size > MAX_FIXTURE_BYTES) {
    failures.push(
      `${file} (${size} bytes): exceeds the ${MAX_FIXTURE_BYTES}-byte fixture budget — a fixture this large is not a fixture`,
    );
  }
}

if (failures.length > 0) {
  console.error("::error title=No-weights-in-Git gate::Tracked model-weight files violate rule 28/29:");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`no-large-weights gate: OK (${tracked.length} tracked files scanned)`);
