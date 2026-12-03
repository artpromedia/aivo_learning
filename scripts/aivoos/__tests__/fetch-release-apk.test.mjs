// scripts/aivoos/fetch-release-apk.sh, the parts that need no Android build
// tools: the archive shape check, and the string-pool probe that runs when
// aapt2, aapt and apkanalyzer are all missing.
//
// Both read an archive listing or a string dump that can run to hundreds of
// kilobytes. Piped into `grep -q` under `set -o pipefail`, that writer was cut
// off at grep's first hit and died of SIGPIPE. A real APK, whose
// AndroidManifest.xml is an early entry, was then refused as "not an APK",
// and the probe reported "no" for a package that was there. Each archive
// below puts the match near the start of output larger than a pipe's 64 KiB
// buffer, which made the old script give the wrong answer on every run.
//
// Needs unzip, python3 (its zipfile module builds the archives), and for the
// probe openssl and strings (binutils). The ubuntu-latest runner has all
// four; a missing one fails the test rather than skipping it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "aivoos", "fetch-release-apk.sh");
const PKG = "com.aivo.mobile";
const PIPE_BUFFER = 64 * 1024;

// Writes the entries, in order, as a stored (uncompressed) zip.
const ZIP_WRITER = `
import base64, json, sys, zipfile
spec = json.load(sys.stdin)
with zipfile.ZipFile(spec["path"], "w", zipfile.ZIP_STORED) as archive:
    for name, data in spec["entries"]:
        archive.writestr(name, base64.b64decode(data))
`;

function writeZip(file, entries) {
  const spec = { path: file, entries: entries.map(([name, data]) => [name, Buffer.from(data).toString("base64")]) };
  execFileSync("python3", ["-I", "-c", ZIP_WRITER], { input: JSON.stringify(spec) });
}

/** `count` one-byte entries, enough to make the archive's listing long. */
const fillerEntries = (count) =>
  Array.from({ length: count }, (_, i) => [`res/raw/entry_${String(i).padStart(5, "0")}.bin`, "x"]);

/**
 * A binary-XML-like blob: a 4-byte header, then each string in UTF-16LE
 * followed by a UTF-16 NUL, the way a manifest's or a resource table's string
 * pool stores them.
 */
const utf16Pool = (strings) =>
  Buffer.concat([Buffer.from([3, 0, 8, 0]), ...strings.map((s) => Buffer.from(`${s}\0`, "utf16le"))]);

const ANDROID_TOOLS = ["apksigner", "aapt", "aapt2", "apkanalyzer"];

/**
 * The script's environment: no ANDROID_HOME or ANDROID_SDK_ROOT, and no PATH
 * directory that holds an Android build tool, so the run takes the same
 * branches on a runner with the SDK as on one without it.
 */
function scriptEnv(extra = {}) {
  const dirs = (process.env.PATH ?? "")
    .split(path.delimiter)
    .filter((dir) => dir && !ANDROID_TOOLS.some((tool) => fs.existsSync(path.join(dir, tool))));
  return { PATH: dirs.join(path.delimiter), HOME: os.tmpdir(), TMPDIR: os.tmpdir(), ...extra };
}

function requireTools(tools) {
  const dirs = scriptEnv().PATH.split(path.delimiter);
  for (const tool of tools) {
    assert.ok(
      dirs.some((dir) => fs.existsSync(path.join(dir, tool))),
      `${tool} is needed by this test and is not on PATH (directories that hold Android build tools are left out)`,
    );
  }
}

function runScript(dir, apk, extra) {
  const result = spawnSync("bash", [SCRIPT, path.join(dir, "installed", "AivoLearning.apk")], {
    env: scriptEnv({ AIVO_PAD_APK_FILE: apk, ...extra }),
    encoding: "utf8",
    timeout: 120000,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, output: `${result.stdout}${result.stderr}` };
}

function withTempDir(body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fetch-release-apk-"));
  try {
    return body(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// A wrong whole-file pin stops the script straight after the shape check,
// before anything that needs Android build tools or a real signature.
const STOP_AFTER_SHAPE = { AIVO_PAD_APK_CERT_SHA256: "a".repeat(64), AIVO_PAD_APK_SHA256: "0".repeat(64) };

test("an APK of 6,001 entries whose first entry is AndroidManifest.xml passes the shape check", () => {
  requireTools(["unzip", "python3"]);
  withTempDir((dir) => {
    const apk = path.join(dir, "big.apk");
    writeZip(apk, [["AndroidManifest.xml", utf16Pool([PKG])], ...fillerEntries(6000)]);
    const listing = execFileSync("unzip", ["-l", apk], { maxBuffer: 64 * 1024 * 1024 });
    assert.ok(listing.length > PIPE_BUFFER, `the listing is ${listing.length} bytes and must outgrow a pipe's buffer`);
    const sha = createHash("sha256").update(fs.readFileSync(apk)).digest("hex");

    const run = runScript(dir, apk, STOP_AFTER_SHAPE);
    assert.equal(run.status, 1, run.output);
    assert.doesNotMatch(run.output, /not an APK|bad magic|corrupt/);
    assert.match(run.stdout, new RegExp(`candidate sha256=${sha}`));
    assert.match(run.stderr, /whole-file sha256 mismatch/);
  });
});

test("the shape check still refuses a file that is not a zip, a damaged zip and a zip with no AndroidManifest.xml", () => {
  requireTools(["unzip", "python3"]);
  withTempDir((dir) => {
    const text = path.join(dir, "text.apk");
    fs.writeFileSync(text, "not an archive\n");
    assert.match(runScript(dir, text, STOP_AFTER_SHAPE).stderr, /FAIL: not a zip\/APK \(bad magic\)/);

    const damaged = path.join(dir, "damaged.apk");
    fs.writeFileSync(damaged, Buffer.concat([Buffer.from("PK\x03\x04"), Buffer.alloc(512, 0x41)]));
    assert.match(runScript(dir, damaged, STOP_AFTER_SHAPE).stderr, /FAIL: corrupt zip\/APK/);

    const noManifest = path.join(dir, "no-manifest.apk");
    writeZip(noManifest, [["classes.dex", "dex\n035\0"], ...fillerEntries(6000)]);
    assert.match(runScript(dir, noManifest, STOP_AFTER_SHAPE).stderr, /FAIL: no AndroidManifest\.xml/);
  });
});

/** A self-signed certificate in a v1 (JAR) signature block, and its SHA-256 fingerprint. */
function signatureBlock(dir) {
  const key = path.join(dir, "key.pem");
  const cert = path.join(dir, "cert.pem");
  const block = path.join(dir, "CERT.RSA");
  execFileSync(
    "openssl",
    ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes"]
      .concat(["-keyout", key, "-out", cert, "-subj", "/CN=fetch-release-apk test", "-days", "1"]),
    { stdio: "pipe" },
  );
  execFileSync("openssl", ["crl2pkcs7", "-nocrl", "-certfile", cert, "-outform", "DER", "-out", block], { stdio: "pipe" });
  const fingerprint = execFileSync("openssl", ["x509", "-in", cert, "-noout", "-fingerprint", "-sha256"], { encoding: "utf8" })
    .replace(/^.*=/, "")
    .replace(/[:\s]/g, "")
    .toLowerCase();
  return { block: fs.readFileSync(block), fingerprint };
}

test("without aapt2, aapt or apkanalyzer, the probe finds the package early in large string pools and the script still refuses", () => {
  requireTools(["unzip", "python3", "openssl", "strings"]);
  withTempDir((dir) => {
    const { block, fingerprint } = signatureBlock(dir);
    // 8,000 more strings after the package name: about 290 KB of
    // `strings -e l` output from each pool.
    const others = Array.from({ length: 8000 }, (_, i) => `android.permission.EXAMPLE_${String(i).padStart(5, "0")}`);
    const probe = (pool) =>
      withTempDir((apkDir) => {
        const apk = path.join(apkDir, "probe.apk");
        writeZip(apk, [
          ["AndroidManifest.xml", utf16Pool(pool)],
          ["resources.arsc", utf16Pool(pool)],
          ["META-INF/CERT.RSA", block],
        ]);
        return runScript(apkDir, apk, { AIVO_PAD_APK_CERT_SHA256: fingerprint });
      });

    const strings = execFileSync("strings", ["-e", "l"], { input: utf16Pool([PKG, ...others]), maxBuffer: 64 * 1024 * 1024 });
    assert.ok(strings.length > PIPE_BUFFER, `the string dump is ${strings.length} bytes and must outgrow a pipe's buffer`);

    const present = probe([PKG, ...others]);
    assert.equal(present.status, 1, present.output);
    assert.match(present.stdout, /signature cert OK \(v1 fallback/);
    assert.match(present.stderr, /Weak string-pool probe: manifest=yes resources=yes/);
    assert.match(present.stderr, /Refusing to install an APK whose package identity is unproven/);

    // The probe matches whole strings: a pool that holds only longer names
    // that contain the package name is "no".
    const lookalikes = probe([`${PKG}.debug`, `x${PKG}`, ...others]);
    assert.equal(lookalikes.status, 1, lookalikes.output);
    assert.match(lookalikes.stderr, /Weak string-pool probe: manifest=no resources=no/);
  });
});
