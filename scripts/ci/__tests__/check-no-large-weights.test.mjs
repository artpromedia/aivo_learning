/**
 * check-no-large-weights.test.mjs — the no-large-weights gate must catch every
 * planted shape (large blob, weight extension anywhere in the suffix chain,
 * swapped allowlisted bytes, stale pin) and stay quiet on the healthy state —
 * including the real repository at HEAD.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALLOWLIST,
  MAX_BYTES,
  WEIGHT_EXTENSIONS,
  classifyFile,
  evaluateFiles,
  evaluateRepo,
  hasWeightExtension,
  isLfsPointer,
  runSelfTest,
  suffixChain,
  validateAllowlist,
} from "../check-no-large-weights.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

function tempRepo() {
  const dir = mkdtempSync(path.join(tmpdir(), "nlw-test-"));
  execFileSync("git", ["-C", dir, "init", "-q"]);
  execFileSync("git", ["-C", dir, "config", "user.email", "ci@example.invalid"]);
  execFileSync("git", ["-C", dir, "config", "user.name", "ci"]);
  return dir;
}

function track(dir, rel, content) {
  const abs = path.join(dir, rel);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, content);
  execFileSync("git", ["-C", dir, "add", "-f", rel]);
}

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const codes = (findings) => findings.map((f) => `${f.code}:${f.evidence}`).sort();

test("suffix chain and extension matching are case-insensitive and chain-aware", () => {
  assert.deepEqual(suffixChain("model.safetensors.zip"), [".safetensors", ".zip"]);
  assert.deepEqual(suffixChain("README"), []);
  assert.equal(hasWeightExtension("a/b/model.PT"), true);
  assert.equal(hasWeightExtension("a/b/model.safetensors.bak"), true);
  assert.equal(hasWeightExtension("a/b/pt-notes.txt"), false);
  for (const ext of [".safetensors", ".bin", ".pt", ".pth", ".ckpt", ".gguf"]) {
    assert.ok(WEIGHT_EXTENSIONS.includes(ext), `${ext} must be gated`);
  }
});

test("git-LFS pointers are recognised and not treated as weights", () => {
  const pointer = "version https://git-lfs.github.com/spec/v1\noid sha256:" + "0".repeat(64) + "\nsize 1\n";
  assert.equal(isLfsPointer(pointer), true);
  assert.equal(isLfsPointer("PK"), false);
  const findings = classifyFile({ path: "m/x.safetensors", bytes: 130, sha256: "", lfsPointer: true }, []);
  assert.deepEqual(findings, []);
});

test("classifyFile fires LARGE-FILE strictly above the threshold", () => {
  const at = classifyFile({ path: "a.blob", bytes: MAX_BYTES, sha256: "", lfsPointer: false }, []);
  const over = classifyFile({ path: "a.blob", bytes: MAX_BYTES + 1, sha256: "", lfsPointer: false }, []);
  assert.deepEqual(at, []);
  assert.deepEqual(codes(over), ["LARGE-FILE:a.blob"]);
});

test("an allowlisted path passes only with the exact pinned bytes", () => {
  const bytes = Buffer.from("toy artifact");
  const allowlist = [{ path: "ml/toy.pt", sha256: sha(bytes), reason: "toy artifact pinned for the test" }];
  assert.deepEqual(classifyFile({ path: "ml/toy.pt", bytes: 12, sha256: sha(bytes), lfsPointer: false }, allowlist), []);
  const swapped = classifyFile({ path: "ml/toy.pt", bytes: 12, sha256: sha(Buffer.from("other")), lfsPointer: false }, allowlist);
  assert.deepEqual(codes(swapped), ["ALLOWLIST-DIGEST-MISMATCH:ml/toy.pt"]);
  // A pinned path is exempt from LARGE-FILE only when the bytes match.
  const big = classifyFile({ path: "ml/toy.pt", bytes: MAX_BYTES * 3, sha256: sha(bytes), lfsPointer: false }, allowlist);
  assert.deepEqual(big, []);
});

test("evaluateFiles reports stale and malformed allowlist entries", () => {
  const allowlist = [
    { path: "gone.pt", sha256: "a".repeat(64), reason: "stale entry must be reported" },
    { path: "bad.pt", sha256: "nope", reason: "invalid sha must be reported" },
  ];
  const findings = evaluateFiles([{ path: "bad.pt", bytes: 1, sha256: "x", lfsPointer: false }], allowlist);
  // An invalid pin is reported AND, because no real digest can match it, the
  // tracked bytes at that path also mismatch — the entry never grants a pass.
  assert.deepEqual(codes(findings), [
    "ALLOWLIST-DIGEST-MISMATCH:bad.pt",
    "ALLOWLIST-INVALID:bad.pt",
    "ALLOWLIST-STALE:gone.pt",
  ]);
  assert.deepEqual(validateAllowlist(ALLOWLIST), []);
});

test("a planted repository trips every rule exactly once per shape", () => {
  const dir = tempRepo();
  try {
    const big = Buffer.alloc(70 * 1024, 1);
    const toy = Buffer.from("toy");
    track(dir, "src/ok.txt", "fine\n");
    track(dir, "blobs/big.dat", big);
    track(dir, "w/a.safetensors", Buffer.from("x"));
    track(dir, "w/b.safetensors.tar.gz", Buffer.from("x"));
    track(dir, "w/c.GGUF", Buffer.from("x"));
    track(dir, "w/toy.pt", toy);
    track(dir, "w/swapped.pt", Buffer.from("not toy"));
    const allowlist = [
      { path: "w/toy.pt", sha256: sha(toy), reason: "pinned toy artifact for the test" },
      { path: "w/swapped.pt", sha256: sha(toy), reason: "pinned toy artifact for the test" },
    ];
    const findings = evaluateRepo(dir, allowlist, { maxBytes: 64 * 1024 });
    assert.deepEqual(codes(findings), [
      "ALLOWLIST-DIGEST-MISMATCH:w/swapped.pt",
      "LARGE-FILE:blobs/big.dat",
      "WEIGHT-EXTENSION:w/a.safetensors",
      "WEIGHT-EXTENSION:w/b.safetensors.tar.gz",
      "WEIGHT-EXTENSION:w/c.GGUF",
    ]);
    for (const f of findings) assert.equal(f.severity, "P0");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("untracked files are ignored; tracked-but-deleted files do not crash the scan", () => {
  const dir = tempRepo();
  try {
    track(dir, "keep.txt", "x");
    track(dir, "gone.pt", "y");
    rmSync(path.join(dir, "gone.pt"));
    writeFileSync(path.join(dir, "untracked.safetensors"), "z");
    assert.deepEqual(evaluateRepo(dir, [], { maxBytes: 64 * 1024 }), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the built-in self-test passes (mutation-proof detector)", () => {
  const self = runSelfTest();
  assert.deepEqual(self.problems, []);
  assert.ok(self.ok);
});

test("the real repository at HEAD is clean and every allowlist pin matches its tracked bytes", () => {
  const findings = evaluateRepo(REPO_ROOT);
  assert.deepEqual(findings, [], JSON.stringify(findings, null, 2));
});
