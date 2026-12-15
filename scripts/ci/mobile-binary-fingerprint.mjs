#!/usr/bin/env node
/**
 * Fingerprint of everything the Mobile E2E binary is built from.
 *
 * mobile-e2e.yml builds a release APK and an iOS simulator app on every run:
 * 29 and 37 minutes (medians, 10 green runs), the Android one on the
 * critical path of every device lane. The binary is a pure function of its
 * inputs, and most runs do not change them: the nightly certifies the commit
 * an exact-release lane already built, a re-run repeats a commit, and a
 * change to a flow, a service or a document touches nothing the build reads.
 * The build jobs restore a binary from the Actions cache under this
 * fingerprint and build only when there is none.
 *
 * A wrong hit would certify a binary that is not this commit's, so the
 * fingerprint is built to miss rather than to hit:
 *
 *   - EXCLUDE list, not include list. Every tracked file is an input unless
 *     its path is under a prefix named here, so a new directory is an input
 *     until someone proves otherwise. Metro watches the whole workspace
 *     (apps/mobile/metro.config.js), and the bundle imports from packages/
 *     and apps/web/src as well as apps/mobile.
 *   - Blob ids, not timestamps: the listing is `git ls-tree -r` of the
 *     checked-out commit, so identical content gives an identical line.
 *   - The workflow file and mobile-imported tutor service are inputs even
 *     though .github/ and other backend services are otherwise excluded.
 *   - Everything the build bakes in from the environment is an input: every
 *     EXPO_PUBLIC_* variable, the native prebuild switches (NATIVE_SWITCHES), the
 *     runner image and its version, and the
 *     platform. CACHE_EPOCH retires every stored binary at once.
 *
 * scripts/ci/__tests__/mobile-binary-fingerprint.test.mjs proves the
 * exclusions against the repository: no excluded directory holds a package
 * the app can import, and no excluded file is named by the build.
 *
 * Usage:  node scripts/ci/mobile-binary-fingerprint.mjs --platform android|ios [--rev HEAD] [--repo .]
 * Prints `key=<hex>` and `inputs=<count>` (GITHUB_OUTPUT format).
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

/** Bump to retire every stored binary (for example after a toolchain change this file cannot see). */
export const CACHE_EPOCH = "1";

export const WORKFLOW_PATH = ".github/workflows/mobile-e2e.yml";

/**
 * Path prefixes that are NOT inputs of the binary, except for the explicit
 * input exceptions below. Each entry says why.
 * A prefix ending in "/" is a directory; anything else is matched as a
 * path prefix (so "apps/mobile/scripts/e2e-" covers the e2e-*.mjs family).
 */
export const NON_INPUT_PREFIXES = [
  // The device flows and the harness that plans, runs and audits them. They
  // drive the binary; they are not in it.
  ["apps/mobile/.maestro/", "Maestro flows and helpers"],
  ["apps/mobile/src/__tests__/", "unit and contract tests (Metro bundles only what index.js reaches)"],
  ["apps/mobile/scripts/e2e-", "E2E planning, journey registers and timing baseline"],
  ["apps/mobile/scripts/run-maestro-flows.mjs", "per-flow Maestro runner"],
  ["apps/mobile/scripts/maestro-fixture-manifest.mjs", "fixture manifest for flows"],
  ["apps/mobile/scripts/audit-", "source audits run by CI"],
  ["apps/mobile/scripts/lint-", "source lints run by CI"],
  // Run with `npm run export:store`: it opens a browser on the store
  // templates and calls the claims check in scripts/ci/. Nothing index.js
  // reaches imports it.
  ["apps/mobile/scripts/export-store-assets.mjs", "store artwork exporter, run by hand or by a release job"],
  ["apps/mobile/scripts/ios-driver-warmup.sh", "simulator driver warm-up used by the device jobs"],
  // Backend, infrastructure, documentation and tooling outside the app.
  ["services/", "backend services except the mobile-imported tutor service"],
  ["docs/", "documentation"],
  ["ml/", "model training"],
  ["e2e/", "web end-to-end suite"],
  ["infra/", "deployment manifests"],
  ["scripts/", "repository tooling and CI scripts"],
  ["load-tests/", "load tests"],
  ["docker/", "service images"],
  ["os/", "AivoOS device image"],
  ["ops/", "operations runbooks and tools"],
  ["ci/", "CI support files"],
  ["audit/", "audit records"],
  ["design/", "design sources"],
  ["design_handoff_", "design hand-off bundles"],
  [".github/", "workflows and repository settings (this workflow is added back explicitly)"],
  [".husky/", "git hooks"],
];

const INPUT_EXCEPTIONS = ["services/tutor-svc/"];

export const isNonInput = (file) =>
  file !== WORKFLOW_PATH &&
  !INPUT_EXCEPTIONS.some((prefix) => file.startsWith(prefix)) &&
  NON_INPUT_PREFIXES.some(([prefix]) => file.startsWith(prefix));

/** `git ls-tree -r` lines ("<mode> blob <sha>\t<path>") of the inputs at `rev`, sorted by path. */
export function inputListing({ repo = ".", rev = "HEAD" } = {}) {
  const out = execFileSync("git", ["-C", repo, "ls-tree", "-r", "--full-tree", "-z", rev], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  const lines = [];
  for (const entry of out.split("\0")) {
    if (!entry) continue;
    const tab = entry.indexOf("\t");
    const file = entry.slice(tab + 1);
    if (!isNonInput(file)) lines.push(entry);
  }
  return lines.sort((a, b) => {
    const pa = a.slice(a.indexOf("\t") + 1);
    const pb = b.slice(b.indexOf("\t") + 1);
    return pa < pb ? -1 : pa > pb ? 1 : 0;
  });
}

/** The environment the build bakes in or depends on, as sorted "NAME=value" lines. */
/** Prebuild switches that change the native project without an EXPO_PUBLIC_ prefix (app plugins). */
export const NATIVE_SWITCHES = ["AIVO_FOCUS_IOS", "AIVO_LESSON_LOCK_ANDROID", "AIVO_SPEECH_CAPTURE_BUILD"];

export function environmentInputs(env = process.env) {
  const lines = Object.keys(env)
    .filter((name) => name.startsWith("EXPO_PUBLIC_") || NATIVE_SWITCHES.includes(name))
    .sort()
    .map((name) => `${name}=${env[name]}`);
  // GitHub-hosted runners publish their image and its version; a new image
  // can change the JDK, the Android SDK or Xcode under the same label.
  lines.push(`ImageOS=${env.ImageOS ?? ""}`, `ImageVersion=${env.ImageVersion ?? ""}`);
  return lines;
}

export function fingerprint({ platform, repo = ".", rev = "HEAD", env = process.env } = {}) {
  if (platform !== "android" && platform !== "ios") throw new Error(`--platform must be android or ios, got ${platform}`);
  const listing = inputListing({ repo, rev });
  if (!listing.some((line) => line.endsWith(`\t${WORKFLOW_PATH}`))) {
    throw new Error(`${WORKFLOW_PATH} is not in the tree at ${rev}: refusing to fingerprint without the build's own definition`);
  }
  const hash = createHash("sha256");
  hash.update(`mobile-e2e-binary\0epoch=${CACHE_EPOCH}\0platform=${platform}\0`);
  for (const line of environmentInputs(env)) hash.update(`env\0${line}\0`);
  for (const line of listing) hash.update(`file\0${line}\0`);
  return { key: hash.digest("hex").slice(0, 40), inputs: listing.length };
}

function arg(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && at + 1 < process.argv.length ? process.argv[at + 1] : fallback;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = fingerprint({ platform: arg("platform"), repo: arg("repo", "."), rev: arg("rev", "HEAD") });
    process.stdout.write(`key=${result.key}\ninputs=${result.inputs}\n`);
  } catch (error) {
    console.error(`mobile-binary-fingerprint: ${error.message}`);
    process.exit(1);
  }
}
