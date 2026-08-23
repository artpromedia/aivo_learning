#!/usr/bin/env node --experimental-strip-types
/**
 * Device-job fixture adoption (mobile E2E delta, gap D).
 *
 * The controller's journey-fixture manifest is the ONE canonical fixture
 * authority for non-PR runs. Each device job downloads the manifest artifact
 * INDEPENDENTLY and runs this script to:
 *
 *   1. re-verify that every alias its suite/platform selects is `verified`
 *      in the manifest — a selected failed/unresolved alias blocks device
 *      execution here too, not just in seed-preflight;
 *   2. export the manifest's safe resolvedEnv values (MAESTRO_* ids, names,
 *      slug, subject/section — never credentials/tokens/PINs, re-filtered
 *      here belt-and-braces) into GITHUB_ENV for the Maestro step.
 *
 * resolved ids deliberately do NOT travel as job outputs: GitHub suppresses
 * outputs from secret-bearing jobs whenever a value happens to contain a
 * masked secret substring (the old one-character PIN secrets matched nearly
 * everything), and an output is one more place for precedence drift. The
 * artifact + this local export is the only bridge.
 *
 * There is NO static-ID fallback on this path: a resolvable name the suite
 * requires but the manifest does not carry is an ERROR (gap D / acceptance
 * #3) — the PR lane never runs this script and keeps its repo-var binary-
 * against-current-staging semantics.
 *
 * Usage:
 *   node --experimental-strip-types scripts/e2e/adopt-fixture-manifest.mts \
 *     --manifest <path> --suite auth,deeplink --platform android
 */
import { readFileSync, appendFileSync } from "node:fs";
import path from "node:path";
import { ALIAS_ENV_BRIDGE, isSecretEnvName, type FixtureAlias } from "../../e2e/fixtures/schema.ts";
import { selectedAliases } from "../../apps/mobile/scripts/e2e-fixture-aliases.mts";
import { manifest as flowManifest } from "../../apps/mobile/scripts/maestro-fixture-manifest.mjs";

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const manifestPath = arg("manifest");
const suite = arg("suite") ?? "";
const platform = arg("platform") ?? "";
if (!manifestPath || !suite || !platform) {
  console.error("usage: adopt-fixture-manifest.mts --manifest <path> --suite <suite> --platform <android|ios>");
  process.exit(2);
}

interface ManifestShape {
  fixtureRevision?: string;
  entries?: Array<{ alias: string; verification?: { status?: string; detail?: string; reason?: string } }>;
  resolvedEnv?: Record<string, unknown>;
}
let doc: ManifestShape;
try {
  doc = JSON.parse(readFileSync(path.resolve(manifestPath), "utf8")) as ManifestShape;
} catch (err) {
  console.error(`::error title=Fixture manifest unreadable::${manifestPath}: ${err instanceof Error ? err.message : String(err)} — the device job cannot run without the canonical fixture authority.`);
  process.exit(1);
}

// 1. Every selected alias must be verified.
const selected = selectedAliases({ suite, platforms: [platform] });
const byAlias = new Map((doc.entries ?? []).map((e) => [e.alias, e]));
const unverified = selected
  .map((alias) => ({ alias, entry: byAlias.get(alias) }))
  .filter(({ entry }) => entry?.verification?.status !== "verified");
if (unverified.length > 0) {
  for (const { alias, entry } of unverified) {
    const detail = entry ? (entry.verification?.detail ?? entry.verification?.reason ?? entry.verification?.status ?? "missing") : "absent from the manifest";
    console.error(`::error title=Selected fixture alias not verified::${alias}: ${detail}`);
  }
  console.error(`✗ ${unverified.length} selected alias(es) are not verified in the canonical manifest — device execution is blocked (never a silent fallback to static ids).`);
  process.exit(1);
}

// 2. Export safe resolvedEnv → GITHUB_ENV (same filter as the controller's
//    own write path, re-applied here so a tampered artifact cannot smuggle a
//    credential-shaped name into the job env).
const RESOLVABLE = new Set<string>();
for (const alias of selected) {
  for (const bridge of ALIAS_ENV_BRIDGE[alias as FixtureAlias] ?? []) {
    if (!bridge.secret) RESOLVABLE.add(bridge.env);
  }
}
const out: Record<string, string> = {};
for (const [k, v] of Object.entries(doc.resolvedEnv ?? {})) {
  if (!/^MAESTRO_[A-Z0-9_]+$/.test(k)) continue;
  if (isSecretEnvName(k)) continue;
  if (typeof v !== "string" || !v || /[\r\n]/.test(v)) continue;
  out[k] = v;
}

// Names the suite's flows read AND the controller can resolve must be
// present — an absent one means the authority is incomplete for this suite.
const required = new Set(flowManifest({ suite, platform }).required as string[]);
const missing = [...RESOLVABLE].filter((name) => required.has(name) && !(name in out));
if (missing.length > 0) {
  console.error(`::error title=Manifest resolvedEnv incomplete::suite=${suite} platform=${platform} needs [${missing.join(", ")}] but the canonical manifest does not resolve them — refusing the static-id fallback (gap D).`);
  process.exit(1);
}

const githubEnv = process.env.GITHUB_ENV;
if (!githubEnv) {
  console.error("::error title=GITHUB_ENV unset::this script only runs inside a workflow job.");
  process.exit(1);
}
appendFileSync(githubEnv, Object.entries(out).map(([k, v]) => `${k}=${v}\n`).join(""));
console.log(`fixture manifest adopted (revision ${doc.fixtureRevision ?? "?"}): ${selected.length} selected aliases verified; exported ${Object.keys(out).length} resolved env name(s): ${Object.keys(out).sort().join(", ") || "(none)"}`);
