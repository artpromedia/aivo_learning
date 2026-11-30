/**
 * X-08: Verify SBOM generator pinning and SHA-256 verification.
 *
 *   1. No workflow in `.github/workflows/` may execute Syft from a mutable
 *      branch (`anchore/syft/main/install.sh`).
 *   2. `scripts/ci/install-pinned-syft.sh` refuses a tarball whose SHA-256
 *      digest does not match and installs nothing.
 *   3. A matching digest installs the binary and records tool version,
 *      tarball digest, binary digest, and candidate SHA in provenance JSON.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const INSTALLER = path.join(REPO_ROOT, "scripts/ci/install-pinned-syft.sh");

function makeMockTarball(dir) {
  const binPath = path.join(dir, "syft");
  writeFileSync(binPath, "#!/usr/bin/env bash\necho 'syft 1.51.1'\n", { mode: 0o755 });
  const tarball = path.join(dir, "syft_1.51.1_linux_amd64.tar.gz");
  execFileSync("tar", ["-czf", tarball, "-C", dir, "syft"]);
  const sha256 = createHash("sha256").update(readFileSync(tarball)).digest("hex");
  const binSha256 = createHash("sha256").update(readFileSync(binPath)).digest("hex");
  return { tarball, sha256, binSha256 };
}

test("X-08: no workflow installs Syft from a mutable branch install.sh", () => {
  const wfDir = path.join(REPO_ROOT, ".github/workflows");
  for (const name of readdirSync(wfDir).filter((f) => /\.ya?ml$/.test(f))) {
    const text = readFileSync(path.join(wfDir, name), "utf8");
    assert.doesNotMatch(
      text,
      /raw\.githubusercontent\.com\/anchore\/syft\/[^/]+\/install\.sh/i,
      `${name} must not pipe anchore/syft install.sh from a mutable branch`,
    );
  }
  const sbomSign = readFileSync(path.join(wfDir, "sbom-sign.yml"), "utf8");
  assert.match(sbomSign, /scripts\/ci\/install-pinned-syft\.sh/);
  assert.match(sbomSign, /sigstore\/cosign-installer@[0-9a-f]{40}/);
  const security = readFileSync(path.join(wfDir, "security.yml"), "utf8");
  assert.match(security, /scripts\/ci\/install-pinned-syft\.sh/);
});

test("X-08: digest mismatch stops installation and writes no binary or provenance", () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "x08-syft-mismatch-"));
  try {
    const { tarball } = makeMockTarball(tmp);
    const dest = path.join(tmp, "bin");
    const prov = path.join(tmp, "prov.json");
    const res = spawnSync(
      "bash",
      [
        INSTALLER,
        "--tarball",
        tarball,
        "--expected-sha256",
        "0".repeat(64),
        "--dest",
        dest,
        "--provenance-out",
        prov,
        "--candidate-sha",
        "a".repeat(40),
      ],
      { encoding: "utf8" },
    );
    assert.notEqual(res.status, 0, "digest mismatch must fail closed");
    assert.match(res.stderr, /digest mismatch/i);
    assert.equal(existsSync(path.join(dest, "syft")), false);
    assert.equal(existsSync(prov), false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("X-08: verified digest installs syft and records tool, digest, and candidate provenance", () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "x08-syft-ok-"));
  try {
    const { tarball, sha256, binSha256 } = makeMockTarball(tmp);
    const dest = path.join(tmp, "bin");
    const prov = path.join(tmp, "prov.json");
    const candidateSha = "b".repeat(40);
    const res = spawnSync(
      "bash",
      [
        INSTALLER,
        "--tarball",
        tarball,
        "--expected-sha256",
        sha256,
        "--dest",
        dest,
        "--provenance-out",
        prov,
        "--candidate-sha",
        candidateSha,
        "--target",
        "monorepo",
      ],
      { encoding: "utf8" },
    );
    assert.equal(res.status, 0, res.stderr);
    assert.equal(existsSync(path.join(dest, "syft")), true);
    const doc = JSON.parse(readFileSync(prov, "utf8"));
    assert.equal(doc.schema, "aivo.sbom-tool-provenance/v1");
    assert.equal(doc.tool, "syft");
    assert.equal(doc.version, "1.51.1");
    assert.equal(doc.tarballSha256, sha256);
    assert.equal(doc.binarySha256, binSha256);
    assert.equal(doc.candidateSha, candidateSha);
    assert.equal(doc.target, "monorepo");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
