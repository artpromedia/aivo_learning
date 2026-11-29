#!/usr/bin/env node
/**
 * Derives, from the Maestro YAML itself, which MAESTRO_* fixtures each flow
 * needs — recursively following runFlow helpers — so the CI seed preflight can
 * validate exactly the variables the SELECTED flows will read and can never
 * drift from the flows (directive Phase 2.3: "prefer parsing selected flow
 * files… so the preflight cannot silently drift from the YAML").
 *
 * A variable is "required by a flow" when ${MAESTRO_X} appears in the flow's
 * own YAML, in any helper it runFlows (transitively), or in a helper's env
 * VALUES (env keys the caller sets with a ${MAESTRO_*} value count against the
 * CALLER; the helper's own internal ${EMAIL}-style params do not).
 *
 * Usage:
 *   node scripts/maestro-fixture-manifest.mjs                 # human summary
 *   node scripts/maestro-fixture-manifest.mjs --json          # machine output
 *   node scripts/maestro-fixture-manifest.mjs --suite full    # union for suite
 *   node scripts/maestro-fixture-manifest.mjs --suite auth --platform ios
 *
 * Suites (mirror .github/workflows/mobile-e2e.yml's tag selection):
 *   smoke            → flows tagged smoke (PR lane, Prompt 4 WS2 level A)
 *   release-critical → flows tagged release-critical (WS2 level B)
 *   auth     → flows tagged login or clerk
 *   deeplink → flows tagged deeplink
 *   full     → the standard device certification flows
 *   persona-acceptance → the seeded Studio persona flows
 * Platforms drop flows whose tags exclude them:
 *   ios      → drops android, android-only, universal-link (unsigned simulator
 *              cannot verify Associated Domains — the custom-scheme twins carry
 *              the destination coverage), real-device (AASA, notification
 *              taps, biometrics) and clerk-live-network (the runners' iOS
 *              stack reaches the Clerk Frontend API over QUIC only, with no
 *              TCP fallback — see the ios_tags plan in mobile-e2e.yml)
 *   android  → drops nothing today (kept explicit for future ios-only tags)
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FLOW_DIRS = ["flows", "acceptance"].map(dir => join(ROOT, ".maestro", dir));

function flowFiles() {
  const files = new Map();
  for (const dir of FLOW_DIRS) {
    for (const name of readdirSync(dir).filter(file => file.endsWith(".yaml")).sort()) {
      if (files.has(name)) throw new Error(`Duplicate Maestro flow filename: ${name}`);
      files.set(name, join(dir, name));
    }
  }
  return files;
}

const VAR_RE = /\$\{(MAESTRO_[A-Z0-9_]+)\}/g;
const RUNFLOW_FILE_RE = /file:\s*([^\s#]+\.ya?ml)/g;

/** Tags from a flow's config document (first YAML doc, `tags:` list). */
function tagsOf(text) {
  const m = text.split(/^---$/m)[0].match(/^tags:\s*\n((?:\s+-\s+.+\n?)+)/m);
  if (!m) return [];
  return [...m[1].matchAll(/-\s+(\S+)/g)].map((x) => x[1]);
}

/** MAESTRO_* vars referenced by this file + everything it runFlows. */
function varsOf(file, seen = new Set()) {
  if (seen.has(file)) return new Set();
  seen.add(file);
  const text = readFileSync(file, "utf8");
  const vars = new Set([...text.matchAll(VAR_RE)].map((m) => m[1]));
  for (const m of text.matchAll(RUNFLOW_FILE_RE)) {
    const target = resolve(dirname(file), m[1]);
    for (const v of varsOf(target, seen)) vars.add(v);
  }
  return vars;
}

// Mirror of mobile-e2e.yml's ios_tags --exclude-tags list — keep in lockstep.
// AIVO-DR-0021-C §08: the blanket `deeplink` exclusion is retired. iOS now
// excludes only what the simulator genuinely cannot run, each with its
// re-enable condition documented in mobile-e2e.yml:
//   universal-link      — unsigned simulator builds cannot verify Associated
//                         Domains (custom-scheme twins carry the coverage)
//   real-device         — AASA verification, notification taps, biometrics
//   clerk-live-network  — QUIC-only Clerk connections on the macOS runners
const IOS_EXCLUDED = new Set(["android", "android-only", "universal-link", "real-device", "clerk-live-network"]);
// Mirror of e2e-plan.mjs POST_V1_EXCLUDED_TAGS — keep in lockstep (asserted by
// src/__tests__/e2e-plan.test.ts). Flows for features outside the first store
// release are dropped on EVERY platform, not just iOS: the shipping binary
// does not expose those surfaces at all, so the flows cannot pass against it.
const POST_V1_EXCLUDED = new Set(["post-v1"]);
// Mirror of e2e-plan.mjs FLAG_GATED_TAGS — features dark behind a build
// flag; their flows run only on the flagged lane.
const FLAG_GATED = new Set(["flag-gated"]);
// Mirror of e2e-plan.mjs DEVICE_OWNER_EXCLUDED_TAGS — flows that need a
// device-owner enrolled AIVO Pad (Lock Task Mode). Neither the Android
// emulator nor the iOS simulator can enroll one, so they are dropped on
// EVERY platform (kept in-tree for the physical device lab).
const DEVICE_OWNER_EXCLUDED = new Set(["aivo-pad"]);
// Mirror of e2e-plan.mjs UNSCHEDULED_TAGS — written flows in no planned lane
// yet (never run on a device, no lane decided); dropped on EVERY platform and
// run by file by the lead.
const UNSCHEDULED = new Set(["unscheduled"]);
function inSuite(tags, suite) {
  // Comma-joined suites union their members (push runs auth,deeplink).
  if (suite.includes(",")) return suite.split(",").some((s) => inSuite(tags, s.trim()));
  const personaAcceptance = tags.includes("persona-acceptance");
  if (suite === "persona-acceptance") return personaAcceptance;
  if (personaAcceptance) return false;
  if (suite === "full") return true;
  if (suite === "auth") return tags.includes("login") || tags.includes("clerk");
  if (suite === "deeplink") return tags.includes("deeplink");
  // Prompt 4 WS2 suite levels: PR smoke (level A) and release-critical
  // (level B). Membership is a per-flow tag so the fixture preflight, the
  // plan and the shard packer all read the SAME selection.
  if (suite === "smoke") return tags.includes("smoke");
  if (suite === "release-critical") return tags.includes("release-critical");
  throw new Error(`unknown suite: ${suite}`);
}
function onPlatform(tags, platform) {
  if (tags.some((t) => POST_V1_EXCLUDED.has(t))) return false;
  if (tags.some((t) => FLAG_GATED.has(t))) return false;
  // Device-owner flows drop on BOTH platforms — no emulator/simulator can
  // enroll a device owner or engage real Lock Task Mode.
  if (tags.some((t) => DEVICE_OWNER_EXCLUDED.has(t))) return false;
  if (tags.some((t) => UNSCHEDULED.has(t))) return false;
  if (platform === "ios") return !tags.some((t) => IOS_EXCLUDED.has(t));
  return true; // android runs everything else today
}

/**
 * MAESTRO_* fixtures ONE flow reads (its own YAML plus every helper it
 * runFlows). The shard-scoped steps derive their fixture requirements from
 * this — an invite lease or a credential binding keyed on a flow FILENAME
 * drifts the moment a second flow starts reading the same fixture.
 * @param {string} flowFile flow file name, e.g. "push-deeplink-open.yaml"
 */
export function flowVars(flowFile) {
  const file = flowFiles().get(basename(flowFile));
  if (!file) throw new Error(`Unknown Maestro flow: ${flowFile}`);
  return [...varsOf(file)].sort();
}

export function manifest({ suite = "full", platform = "android", flowNames } = {}) {
  const flows = {};
  for (const [name, file] of flowFiles()) {
    const tags = tagsOf(readFileSync(file, "utf8"));
    flows[name] = { tags, vars: [...varsOf(file)].sort() };
  }
  const selected = Object.entries(flows).filter(
    ([name, f]) => (flowNames ? flowNames.includes(name) : inSuite(f.tags, suite)) && onPlatform(f.tags, platform),
  );
  const required = [...new Set(selected.flatMap(([, f]) => f.vars))].sort();
  return { suite, platform, flows: Object.fromEntries(selected), required };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const flowNames = arg("flows", "").split(/\s+/).filter(Boolean);
  const m = manifest({
    suite: arg("suite", "full"),
    platform: arg("platform", "android"),
    ...(flowNames.length ? { flowNames } : {}),
  });
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(m, null, 2));
  } else {
    console.log(`suite=${m.suite} platform=${m.platform}: ${Object.keys(m.flows).length} flows`);
    for (const [name, f] of Object.entries(m.flows)) {
      console.log(`  ${name} [${f.tags.join(",")}] → ${f.vars.join(", ") || "(none)"}`);
    }
    console.log(`required (${m.required.length}): ${m.required.join(" ")}`);
  }
}
