#!/usr/bin/env node
/**
 * check-no-large-weights.mjs — CI gate: no large binaries / model weights in Git
 * (CC-10, ledger P2-NO-LARGE-WEIGHTS-GATE).
 *
 * WHY: model weights belong in the content-addressed artifact store (and, if a
 * repository copy is ever unavoidable, in git-LFS) — never as plain tracked
 * blobs. A weight file in Git bypasses the acquisition/approval chain, bloats
 * every clone forever, and is exactly how an unreviewed pickle lands on a Pod.
 *
 * RULES (over `git ls-files`, i.e. TRACKED files only; the working tree is the
 * source of bytes, symlinks are skipped):
 *
 *   LARGE-FILE               tracked file larger than MAX_BYTES (5 MiB) that is
 *                            not pinned in the allowlist                  → P0
 *   WEIGHT-EXTENSION         a weight/pickle/archive-of-weights extension
 *                            ANYWHERE in the suffix chain (model.pt,
 *                            model.safetensors.zip, x.bin.bak) that is not a
 *                            git-LFS pointer and not pinned                → P0
 *   ALLOWLIST-DIGEST-MISMATCH an allowlisted path whose bytes differ from the
 *                            pinned sha256 — the allowlist pins EXACT bytes,
 *                            so a swapped "toy" artifact is caught         → P0
 *   ALLOWLIST-STALE          an allowlisted path that is no longer tracked
 *                            (dead pins must not accumulate)               → P2
 *   ALLOWLIST-INVALID        an allowlist entry without a 64-hex sha256    → P0
 *
 * The allowlist is a closed literal in this file: exactly the committed toy
 * artifact (`ml/artifacts/aivo-educore-v0.1.0/*\/model.pt`, pinned by the
 * model-program truth file) plus the non-weight large media / build-cache
 * bookkeeping already in history, each pinned by digest. Adding an entry is a
 * reviewed change with a stated reason; there is no pattern allowlist.
 *
 * MODES
 *   (default)        scan the repository; write .sweep/findings-check-no-large-weights.json
 *                    (house findings shape); exit 1 on any finding.
 *   --self-test      build throw-away git repos with planted violations and
 *                    controls; every rule must fire exactly where expected and
 *                    stay silent on the controls (mutation-proof); exit 1 on
 *                    any miss. The default mode ALSO runs the self-test first
 *                    and fails closed if a detector is broken.
 *   --json / --quiet output controls; --repo <dir> scans another checkout.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..", "..");
export const SCRIPT_NAME = "check-no-large-weights";
const FINDINGS_REL = path.join(".sweep", "findings-check-no-large-weights.json");

export const MAX_BYTES = 5 * 1024 * 1024;

/** Weight / pickle / serialized-tensor containers. Matched on EVERY suffix in the chain. */
export const WEIGHT_EXTENSIONS = Object.freeze([
  ".safetensors",
  ".bin",
  ".pt",
  ".pth",
  ".ckpt",
  ".gguf",
  ".ggml",
  ".pkl",
  ".pickle",
  ".h5",
  ".hdf5",
  ".msgpack",
  ".onnx",
  ".joblib",
  ".npy",
  ".npz",
  ".tflite",
  ".pb",
]);

/**
 * Exact-bytes allowlist. Each entry: repo-relative path, sha256 of the tracked
 * bytes, and the reason it may exist. Anything else at these paths fails.
 */
export const ALLOWLIST = Object.freeze([
  {
    path: "ml/artifacts/aivo-educore-v0.1.0/pretrain/model.pt",
    sha256: "c6adc2f0a0a52eccb0a07c0fc5148fdc02107e5eb853188533e1681df401b97b",
    reason:
      "committed TOY artifact (aivo-educore v0.1.0 pretrain stage); pinned by docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json; never a serving candidate",
  },
  {
    path: "ml/artifacts/aivo-educore-v0.1.0/sft/model.pt",
    sha256: "9bd3b1c7bded0d67f6dae3925a3a9938884f98ab2bfa537fd43dd2293524c666",
    reason:
      "committed TOY artifact (aivo-educore v0.1.0 sft stage); pinned by docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json; never a serving candidate",
  },
  {
    path: "apps/web/public/demo/aivo-onboarding-demo.mp4",
    sha256: "72a0b7a0c06c17c60fb1ba206109039d7fc21e1a6ece564999b899c31791caa0",
    reason: "non-weight demo media (10.7 MB) already in history; pinned so a swap for a weight blob is detected",
  },
  {
    path: "apps/mobile/modules/lesson-lock/android/.gradle/9.2.0/fileHashes/fileHashes.bin",
    sha256: "452c734d4ca79fe27f137310f0b8bebf4d4e2c0b87eb3483460a8b6481f84775",
    reason: "gradle build-cache bookkeeping (18 KB), not a weight; should be untracked in a follow-up",
  },
  {
    path: "apps/mobile/modules/lesson-lock/android/.gradle/8.9/fileChanges/last-build.bin",
    sha256: "6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d",
    reason: "gradle build-cache marker (1 byte), not a weight; should be untracked in a follow-up",
  },
  {
    path: "apps/mobile/modules/lesson-lock/android/.gradle/9.2.0/fileChanges/last-build.bin",
    sha256: "6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d",
    reason: "gradle build-cache marker (1 byte), not a weight; should be untracked in a follow-up",
  },
]);

const LFS_POINTER_PREFIX = "version https://git-lfs.github.com/spec/v1";
const SHA256_RE = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------
// Pure detectors (drive with synthetic entries in the self-test / node:test).
// ---------------------------------------------------------------------------

/** Every suffix in the chain of a file name: "a.safetensors.zip" → [".safetensors", ".zip"]. */
export function suffixChain(fileName) {
  const base = fileName.split("/").pop() ?? fileName;
  const parts = base.split(".");
  if (parts.length < 2) return [];
  return parts.slice(1).map((p) => "." + p.toLowerCase());
}

export function hasWeightExtension(relPath) {
  const chain = suffixChain(relPath);
  return chain.some((suffix) => WEIGHT_EXTENSIONS.includes(suffix));
}

export function isLfsPointer(firstBytes) {
  return typeof firstBytes === "string" && firstBytes.startsWith(LFS_POINTER_PREFIX);
}

export function validateAllowlist(allowlist) {
  const findings = [];
  const seen = new Set();
  for (const entry of allowlist) {
    if (!entry || typeof entry.path !== "string" || !entry.path || entry.path.startsWith("/") || entry.path.includes("..")) {
      findings.push({ code: "ALLOWLIST-INVALID", severity: "P0", message: "allowlist entry has an invalid path", evidence: JSON.stringify(entry) });
      continue;
    }
    if (!SHA256_RE.test(entry.sha256 ?? "")) {
      findings.push({ code: "ALLOWLIST-INVALID", severity: "P0", message: `allowlist entry ${entry.path} has no 64-hex sha256 pin`, evidence: entry.path });
    }
    if (typeof entry.reason !== "string" || entry.reason.trim().length < 20) {
      findings.push({ code: "ALLOWLIST-INVALID", severity: "P0", message: `allowlist entry ${entry.path} has no stated reason (>= 20 chars)`, evidence: entry.path });
    }
    if (seen.has(entry.path)) {
      findings.push({ code: "ALLOWLIST-INVALID", severity: "P0", message: `allowlist entry ${entry.path} is duplicated`, evidence: entry.path });
    }
    seen.add(entry.path);
  }
  return findings;
}

/**
 * Classify one tracked file. `file` = { path, bytes, sha256 (lazy fn or string), lfsPointer }.
 * Returns findings (possibly empty). Pure.
 */
export function classifyFile(file, allowlist = ALLOWLIST, opts = {}) {
  const maxBytes = opts.maxBytes ?? MAX_BYTES;
  const findings = [];
  const pinned = allowlist.find((e) => e.path === file.path);
  const large = file.bytes > maxBytes;
  const weightExt = hasWeightExtension(file.path);
  if (pinned) {
    const actual = typeof file.sha256 === "function" ? file.sha256() : file.sha256;
    if (actual !== pinned.sha256) {
      findings.push({
        code: "ALLOWLIST-DIGEST-MISMATCH",
        severity: "P0",
        message: `${file.path} is allowlisted only for sha256 ${pinned.sha256.slice(0, 12)}…; tracked bytes hash to ${String(actual).slice(0, 12)}…`,
        evidence: file.path,
      });
    }
    return findings;
  }
  if (large) {
    findings.push({
      code: "LARGE-FILE",
      severity: "P0",
      message: `${file.path} is ${file.bytes} bytes (> ${maxBytes}); large binaries belong in the artifact store or git-LFS, not tracked in Git`,
      evidence: file.path,
    });
  }
  if (weightExt && !file.lfsPointer) {
    findings.push({
      code: "WEIGHT-EXTENSION",
      severity: "P0",
      message: `${file.path} carries a weight/pickle extension (${suffixChain(file.path).join("")}); model weights are never tracked in Git outside git-LFS/the artifact store`,
      evidence: file.path,
    });
  }
  return findings;
}

export function evaluateFiles(files, allowlist = ALLOWLIST, opts = {}) {
  const findings = validateAllowlist(allowlist);
  const tracked = new Set(files.map((f) => f.path));
  for (const file of files) findings.push(...classifyFile(file, allowlist, opts));
  for (const entry of allowlist) {
    if (entry && typeof entry.path === "string" && !tracked.has(entry.path)) {
      findings.push({
        code: "ALLOWLIST-STALE",
        severity: "P2",
        message: `allowlist entry ${entry.path} is not a tracked file; remove the dead pin`,
        evidence: entry.path,
      });
    }
  }
  return findings.sort((a, b) => (a.code + a.evidence < b.code + b.evidence ? -1 : 1));
}

// ---------------------------------------------------------------------------
// Repository scan.
// ---------------------------------------------------------------------------

function sha256Of(absPath) {
  const hash = createHash("sha256");
  const fd = fs.openSync(absPath, "r");
  try {
    const buf = Buffer.alloc(1 << 20);
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) hash.update(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest("hex");
}

function headOf(absPath, n = 64) {
  const fd = fs.openSync(absPath, "r");
  try {
    const buf = Buffer.alloc(n);
    const got = fs.readSync(fd, buf, 0, n, 0);
    return buf.subarray(0, got).toString("latin1");
  } finally {
    fs.closeSync(fd);
  }
}

export function listTrackedFiles(repoRoot) {
  const out = execFileSync("git", ["-C", repoRoot, "ls-files", "-z"], { encoding: "buffer", maxBuffer: 1 << 28 });
  return out
    .toString("utf8")
    .split("\0")
    .filter((p) => p.length > 0);
}

/** Collect { path, bytes, sha256(), lfsPointer } for every tracked regular file. */
export function collectRepoFiles(repoRoot, allowlist = ALLOWLIST, opts = {}) {
  const maxBytes = opts.maxBytes ?? MAX_BYTES;
  const pinnedPaths = new Set(allowlist.map((e) => e.path));
  const files = [];
  for (const rel of listTrackedFiles(repoRoot)) {
    const abs = path.join(repoRoot, rel);
    let st;
    try {
      st = fs.lstatSync(abs);
    } catch {
      continue; // deleted in the working tree — nothing to hash
    }
    if (!st.isFile()) continue; // symlinks / submodule gitlinks
    const interesting = st.size > maxBytes || hasWeightExtension(rel) || pinnedPaths.has(rel);
    if (!interesting) continue;
    const lfsPointer = st.size < 1024 && isLfsPointer(headOf(abs));
    files.push({ path: rel, bytes: st.size, lfsPointer, sha256: () => sha256Of(abs) });
  }
  // Paths never examined are still "tracked" for the staleness rule.
  const tracked = new Set(listTrackedFiles(repoRoot));
  for (const p of pinnedPaths) {
    if (tracked.has(p) && !files.some((f) => f.path === p)) files.push({ path: p, bytes: 0, lfsPointer: false, sha256: () => "" });
  }
  return files;
}

export function evaluateRepo(repoRoot, allowlist = ALLOWLIST, opts = {}) {
  return evaluateFiles(collectRepoFiles(repoRoot, allowlist, opts), allowlist, opts);
}

// ---------------------------------------------------------------------------
// Self-test: planted violations + controls in throw-away git repos.
// ---------------------------------------------------------------------------

function gitInit(dir) {
  execFileSync("git", ["-C", dir, "init", "-q"]);
  execFileSync("git", ["-C", dir, "config", "user.email", "ci@example.invalid"]);
  execFileSync("git", ["-C", dir, "config", "user.name", "ci"]);
}

function writeTracked(dir, rel, content) {
  const abs = path.join(dir, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
  execFileSync("git", ["-C", dir, "add", "-f", rel]);
}

export function runSelfTest({ maxBytes = 64 * 1024 } = {}) {
  const problems = [];
  const detail = [];
  const expect = (label, actualFindings, expectedCodes) => {
    const got = actualFindings.map((f) => `${f.code}:${f.evidence}`).sort();
    const want = [...expectedCodes].sort();
    const ok = JSON.stringify(got) === JSON.stringify(want);
    detail.push(`${ok ? "ok " : "MISS"} ${label} → ${got.join(", ") || "(clean)"}`);
    if (!ok) problems.push(`${label}: expected [${want.join(", ")}] got [${got.join(", ")}]`);
  };

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "no-large-weights-"));
  try {
    gitInit(dir);
    const bigBytes = Buffer.alloc(maxBytes + 1, 7);
    const okPt = Buffer.from("toy-weights-bytes-pinned-by-digest");
    const okPtSha = createHash("sha256").update(okPt).digest("hex");
    writeTracked(dir, "src/clean.txt", "hello\n");
    writeTracked(dir, "assets/big.blob", bigBytes); // LARGE-FILE
    writeTracked(dir, "models/x.safetensors", Buffer.from("not really weights")); // WEIGHT-EXTENSION
    writeTracked(dir, "models/y.safetensors.zip", Buffer.from("zip")); // WEIGHT-EXTENSION (chain)
    writeTracked(dir, "models/UPPER.PT", Buffer.from("case")); // WEIGHT-EXTENSION (case-insensitive)
    writeTracked(dir, "models/pinned.pt", okPt); // pinned, exact bytes → clean
    writeTracked(dir, "models/swapped.pt", Buffer.from("different bytes")); // ALLOWLIST-DIGEST-MISMATCH
    writeTracked(dir, "models/big-and-weight.bin", bigBytes); // both rules
    writeTracked(
      dir,
      "models/pointer.safetensors",
      `${LFS_POINTER_PREFIX}\noid sha256:${"0".repeat(64)}\nsize 123456789\n`,
    ); // LFS pointer → clean
    fs.mkdirSync(path.join(dir, "untracked"), { recursive: true });
    fs.writeFileSync(path.join(dir, "untracked", "huge.pt"), bigBytes); // untracked → ignored
    const allowlist = [
      { path: "models/pinned.pt", sha256: okPtSha, reason: "self-test control: exact bytes pinned" },
      { path: "models/swapped.pt", sha256: "a".repeat(64), reason: "self-test: digest mismatch must fire" },
      { path: "models/gone.pt", sha256: "b".repeat(64), reason: "self-test: stale pin must fire" },
    ];
    const findings = evaluateRepo(dir, allowlist, { maxBytes });
    expect("planted repo", findings, [
      "LARGE-FILE:assets/big.blob",
      "WEIGHT-EXTENSION:models/x.safetensors",
      "WEIGHT-EXTENSION:models/y.safetensors.zip",
      "WEIGHT-EXTENSION:models/UPPER.PT",
      "ALLOWLIST-DIGEST-MISMATCH:models/swapped.pt",
      "LARGE-FILE:models/big-and-weight.bin",
      "WEIGHT-EXTENSION:models/big-and-weight.bin",
      "ALLOWLIST-STALE:models/gone.pt",
    ]);

    // Controls: a clean repo with only the pinned artifact stays silent.
    const clean = fs.mkdtempSync(path.join(os.tmpdir(), "no-large-weights-clean-"));
    try {
      gitInit(clean);
      writeTracked(clean, "README.md", "# clean\n");
      writeTracked(clean, "models/pinned.pt", okPt);
      expect("clean control", evaluateRepo(clean, [allowlist[0]], { maxBytes }), []);
    } finally {
      fs.rmSync(clean, { recursive: true, force: true });
    }

    // Mutation checks on the pure detector: each rule must depend on its input.
    expect("threshold boundary (== max is clean)", classifyFile({ path: "a.blob", bytes: maxBytes, sha256: "", lfsPointer: false }, [], { maxBytes }), []);
    expect("threshold boundary (max+1 fires)", classifyFile({ path: "a.blob", bytes: maxBytes + 1, sha256: "", lfsPointer: false }, [], { maxBytes }), ["LARGE-FILE:a.blob"]);
    expect("extension only on the chain", classifyFile({ path: "notes/pt-and-bin-in-name.txt", bytes: 1, sha256: "", lfsPointer: false }, [], { maxBytes }), []);
    expect("gguf fires", classifyFile({ path: "q/m.gguf", bytes: 1, sha256: "", lfsPointer: false }, [], { maxBytes }), ["WEIGHT-EXTENSION:q/m.gguf"]);
    expect("allowlist without sha is invalid", validateAllowlist([{ path: "x.pt", sha256: "nope", reason: "a long enough reason string" }]), ["ALLOWLIST-INVALID:x.pt"]);
    expect("allowlist without reason is invalid", validateAllowlist([{ path: "x.pt", sha256: "c".repeat(64), reason: "short" }]), ["ALLOWLIST-INVALID:x.pt"]);
    expect("real allowlist is well-formed", validateAllowlist(ALLOWLIST), []);
  } catch (e) {
    problems.push(`self-test crashed: ${e?.stack || e}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------

function writeFindings(repoRoot, findings) {
  const doc = {
    script: SCRIPT_NAME,
    ran_at: new Date().toISOString(),
    max_bytes: MAX_BYTES,
    weight_extensions: [...WEIGHT_EXTENSIONS],
    allowlist: ALLOWLIST.map((e) => ({ path: e.path, sha256: e.sha256 })),
    findings: findings.map((f) => ({ severity: "P0", ...f })),
    summary: { total: findings.length },
  };
  const file = path.join(repoRoot, FINDINGS_REL);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

export function main(argv = process.argv.slice(2)) {
  const args = new Set(argv);
  const repoIdx = argv.indexOf("--repo");
  const repoRoot = repoIdx >= 0 ? path.resolve(argv[repoIdx + 1]) : ROOT;
  const self = runSelfTest();
  if (args.has("--self-test")) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(self.ok ? "self-test PASS" : `self-test FAIL: ${self.problems.length} problem(s)`);
    return self.ok ? 0 : 1;
  }
  const findings = [];
  if (!self.ok) {
    for (const p of self.problems) {
      findings.push({
        code: "SELF-TEST",
        severity: "P0",
        message: `no-large-weights self-test failed — detector broken, gate fails closed: ${p}`,
        evidence: "run `node scripts/ci/check-no-large-weights.mjs --self-test`",
      });
    }
  }
  findings.push(...evaluateRepo(repoRoot));
  const doc = writeFindings(repoRoot, findings);
  if (args.has("--json")) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  } else if (!args.has("--quiet")) {
    console.log(`${SCRIPT_NAME} — self-test ${self.ok ? "passed" : "FAILED"}`);
    for (const f of doc.findings) {
      console.log(`[${f.severity}] ${f.code}: ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    console.log(`${doc.findings.length === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total}`);
  }
  return doc.findings.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main());
}
