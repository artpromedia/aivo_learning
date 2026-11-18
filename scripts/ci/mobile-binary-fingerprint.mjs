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
 *   - The workflow file is always an input (the build steps live in it),
 *     although .github/ is otherwise excluded.
 *   - Everything the build bakes in from the environment is an input: every
 *     EXPO_PUBLIC_* variable, the runner image and its version, and the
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
 * Path prefixes that are NOT inputs of the binary. Each entry says why.
 * A prefix ending in "/" is a directory; anything else is matched as a
 * path prefix (so "apps/mobile/scripts/e2e-" covers the e2e-*.mjs family).
 */
export const NON_INPUT_PREFIXES = [
  // The device flows and the harness that plans, runs and audits them. They
  // drive the binary; they are not in it.
  ["apps/mobile/.maestro/", "Maestro flows and helpers"],
  ["apps/mobile/src/__tests__/", "unit and contract tests (Metro bundles only what index.js reaches)"],
  ["apps/mobile/store/", "App Store and Play Store listing metadata"],
  ["apps/mobile/scripts/e2e-", "E2E planning, journey registers and timing baseline"],
  ["apps/mobile/scripts/run-maestro-flows.mjs", "per-flow Maestro runner"],
  ["apps/mobile/scripts/maestro-fixture-manifest.mjs", "fixture manifest for flows"],
  ["apps/mobile/scripts/audit-", "source audits run by CI"],
  ["apps/mobile/scripts/lint-", "source lints run by CI"],
  ["apps/mobile/scripts/ios-driver-warmup.sh", "simulator driver warm-up used by the device jobs"],
  // Sibling web applications and server-only web subtrees (no workspace package
  // or module the mobile bundle reaches lives here: proven by unit tests).
  ["apps/help-center/", "help-center web app (no workspace package the app imports lives here: tested)"],
  ["apps/platform-admin/", "platform-admin web app (no workspace package the app imports lives here: tested)"],
  ["apps/shop/", "shop web app (no workspace package the app imports lives here: tested)"],
  ["apps/web/src/app/api/", "Next.js server route handlers (mobile calls HTTP endpoints, never route modules: tested)"],
  ["apps/web/scripts/", "web developer and CI scripts"],
  ["apps/web/src/test/", "web unit-test helpers"],
  // Backend, infrastructure, documentation and tooling outside the app.
  ["services/", "backend services (no workspace package the app imports lives here: tested)"],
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
  [".github/", "workflows and repository settings (this workflow's build definition is added back explicitly)"],
  [".husky/", "git hooks"],
];

const NON_BUILD_WORKFLOW_TOP_KEYS = new Set(["name", "run-name", "on", "concurrency", "permissions"]);

/**
 * Extract only the top-level build-affecting blocks (`defaults`, `env`, and any
 * future unknown top-level key) plus `jobs.<platform>-build` from
 * `.github/workflows/mobile-e2e.yml`, so edits to E2E shard/device/verdict jobs
 * or the other platform's build job do not invalidate cached native binaries.
 * Fails closed to the full workflow text if `jobs.<platform>-build` is absent.
 */
export function workflowBuildSlice(content, platform) {
  const normalized = content.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const sections = [];
  let current = null;
  for (const line of lines) {
    const top = /^(["']?[A-Za-z0-9_-]+["']?):(?:\s|$)/.exec(line);
    if (top) {
      current = { key: top[1].replace(/^["']|["']$/g, ""), lines: [line] };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    } else if (line.trim() !== "" && !line.trimStart().startsWith("#")) {
      return normalized;
    }
  }
  const jobsSection = sections.find((s) => s.key === "jobs");
  if (!jobsSection) return normalized;

  const targetJob = `${platform}-build`;
  let jobLines = null;
  let activeJob = null;
  for (const line of jobsSection.lines.slice(1)) {
    const jobMatch = /^  ([A-Za-z0-9_-]+):(?:\s*(?:#.*)?)?$/.exec(line);
    if (jobMatch) {
      activeJob = jobMatch[1];
      if (activeJob === targetJob) jobLines = [line];
    } else if (activeJob === targetJob && jobLines) {
      jobLines.push(line);
    }
  }
  if (!jobLines) return normalized;

  const kept = [];
  for (const section of sections) {
    if (section.key === "jobs") {
      kept.push("jobs:", ...jobLines);
    } else if (!NON_BUILD_WORKFLOW_TOP_KEYS.has(section.key)) {
      kept.push(...section.lines);
    }
  }
  return `${kept.join("\n").trimEnd()}\n`;
}

function workflowBuildDefinition({ repo = ".", rev = "HEAD", platform }) {
  const raw = execFileSync("git", ["-C", repo, "show", `${rev}:${WORKFLOW_PATH}`], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return workflowBuildSlice(raw, platform);
}

const isNonInput = (file) => NON_INPUT_PREFIXES.some(([prefix]) => file.startsWith(prefix));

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
    if (file === WORKFLOW_PATH || !isNonInput(file)) lines.push(entry);
  }
  return lines.sort((a, b) => {
    const pa = a.slice(a.indexOf("\t") + 1);
    const pb = b.slice(b.indexOf("\t") + 1);
    return pa < pb ? -1 : pa > pb ? 1 : 0;
  });
}

/** The environment the build bakes in or depends on, as sorted "NAME=value" lines. */
export function environmentInputs(env = process.env) {
  const lines = Object.keys(env)
    .filter((name) => name.startsWith("EXPO_PUBLIC_"))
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
  for (const line of listing) {
    if (line.endsWith(`\t${WORKFLOW_PATH}`)) {
      hash.update(`workflow\0${WORKFLOW_PATH}\0${workflowBuildDefinition({ repo, rev, platform })}\0`);
    } else {
      hash.update(`file\0${line}\0`);
    }
  }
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
