#!/usr/bin/env node --experimental-strip-types
/**
 * Device-job fixture adoption (mobile E2E delta gap D; hardened to the
 * FAIL-CLOSED leased-manifest contract by the fixture-authority response).
 *
 * The controller's journey-fixture manifest is the ONE canonical fixture
 * authority for EVERY protected lane — post-deploy, nightly, dispatch, and
 * trusted same-repo PRs alike. Each device job downloads the manifest
 * artifact INDEPENDENTLY and runs this script to:
 *
 *   1. verify the manifest's INTEGRITY AND OWNERSHIP, fail-closed:
 *        - schemaVersion must be the vocabulary this checkout speaks;
 *        - fixtureRevision must equal this checkout's required-state.yaml
 *          revision (evidence against a stale contract is void);
 *        - releaseSha must equal the release under test (--expect-release-sha);
 *        - owner must be THIS run (--expect-owner) — a manifest produced by
 *          any other run is another generation's lease, never adoptable;
 *        - the run lease must not be expired;
 *        - checksums.resolvedEnv must match the manifest's own content
 *          (a tampered or truncated env bridge is refused);
 *   2. re-verify that every alias its suite/platform selects is `verified`;
 *   3. export the manifest's safe resolvedEnv values into GITHUB_ENV, plus
 *      MANIFEST_DIGEST (sha256 of the artifact file) and MANIFEST_GENERATION
 *      so the lane result records exactly which generation it executed
 *      against.
 *
 * There is NO static-ID fallback on this path, on any lane: a resolvable name
 * the suite requires but the manifest does not carry is an ERROR. The
 * repo-variable path is retired; only fork PRs (which run no device jobs and
 * receive no secrets) are outside this contract.
 *
 * Usage:
 *   node --experimental-strip-types scripts/e2e/adopt-fixture-manifest.mts \
 *     --manifest <path> --suite auth,deeplink --platform android \
 *     [--expect-release-sha <40-hex>] [--expect-owner <repo/runId/attempt>]
 */
import { createHash } from "node:crypto";
import { readFileSync, appendFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALIAS_ENV_BRIDGE,
  FIXTURE_SCHEMA_VERSION,
  BRIDGE_PLATFORMS,
  isSecretEnvName,
  platformEnvName,
  resolvedEnvChecksum,
  type BridgePlatform,
  type FixtureAlias,
} from "../../e2e/fixtures/schema.ts";
import { selectedAliases } from "../../apps/mobile/scripts/e2e-fixture-aliases.mts";
import { manifest as flowManifest } from "../../apps/mobile/scripts/maestro-fixture-manifest.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const manifestPath = arg("manifest");
const suite = arg("suite") ?? "";
const platform = arg("platform") ?? "";
const expectReleaseSha = (arg("expect-release-sha") ?? "").toLowerCase();
const expectOwner = arg("expect-owner") ?? "";
const flowNames = (arg("flows") ?? "").split(/\s+/).filter(Boolean);
if (!manifestPath || !suite || !platform) {
  console.error(
    "usage: adopt-fixture-manifest.mts --manifest <path> --suite <suite> --platform <android|ios> [--expect-release-sha <sha>] [--expect-owner <repo/runId/attempt>]",
  );
  process.exit(2);
}

interface ManifestShape {
  schemaVersion?: number;
  fixtureRevision?: string;
  releaseSha?: string;
  generation?: number;
  owner?: string;
  lease?: { expiresAt?: string; leaseId?: string; leaseOwner?: string };
  checksums?: { requiredState?: string; resolvedEnv?: string };
  entries?: Array<{ alias: string; verification?: { status?: string; detail?: string; reason?: string } }>;
  resolvedEnv?: Record<string, unknown>;
  readiness?: { status?: string; failedAliases?: string[]; failedPostconditions?: string[] };
}
let raw: string;
let doc: ManifestShape;
try {
  raw = readFileSync(path.resolve(manifestPath), "utf8");
  doc = JSON.parse(raw) as ManifestShape;
} catch (err) {
  console.error(`::error title=Fixture manifest unreadable::${manifestPath}: ${err instanceof Error ? err.message : String(err)} — the device job cannot run without the canonical fixture authority.`);
  process.exit(1);
}

// ── 1. Integrity + ownership, fail-closed ────────────────────────────────────
const refusals: string[] = [];
if (doc.schemaVersion !== FIXTURE_SCHEMA_VERSION) {
  refusals.push(`schemaVersion ${doc.schemaVersion ?? "(absent)"} ≠ ${FIXTURE_SCHEMA_VERSION} — the manifest speaks a different contract vocabulary than this checkout`);
}
const requiredStateText = readFileSync(path.resolve(HERE, "../../e2e/fixtures/required-state.yaml"), "utf8");
const localRevision = /^revision:\s*(\S+)\s*$/m.exec(requiredStateText)?.[1] ?? "";
if (!doc.fixtureRevision || doc.fixtureRevision !== localRevision) {
  refusals.push(`fixtureRevision ${doc.fixtureRevision ?? "(absent)"} ≠ required-state.yaml revision ${localRevision} — evidence against a stale contract is void`);
}
if (expectReleaseSha) {
  if (!/^[0-9a-f]{40}$/.test(expectReleaseSha)) {
    refusals.push(`--expect-release-sha "${expectReleaseSha}" is not a 40-hex SHA`);
  } else if ((doc.releaseSha ?? "").toLowerCase() !== expectReleaseSha) {
    refusals.push(`manifest releaseSha ${doc.releaseSha ?? "(absent)"} ≠ release under test ${expectReleaseSha} — a wrong-release manifest is never adopted`);
  }
} else if (!/^[0-9a-f]{40}$/.test(doc.releaseSha ?? "")) {
  refusals.push("manifest carries no valid releaseSha and no --expect-release-sha was given to compare against");
}
if (expectOwner) {
  if ((doc.owner ?? "") !== expectOwner) {
    refusals.push(`manifest owner "${doc.owner ?? "(absent)"}" ≠ this run "${expectOwner}" — another run's lease generation is never adopted`);
  }
}
const expiresAt = Date.parse(doc.lease?.expiresAt ?? "");
if (!Number.isFinite(expiresAt)) {
  refusals.push("lease.expiresAt is absent or unparseable — an unbounded manifest cannot be adopted");
} else if (expiresAt <= Date.now()) {
  refusals.push(`lease expired at ${doc.lease?.expiresAt} — reconverge instead of adopting stale state`);
}
// The producer's own aggregate verdict: a manifest whose run did not reach
// readiness (a required alias or a blocking postcondition failed) is never
// adopted, even for a lane whose own aliases happen to be verified.
if (doc.readiness?.status !== "ready") {
  const why = [
    ...(doc.readiness?.failedAliases ?? []).map((a) => `alias ${a}`),
    ...(doc.readiness?.failedPostconditions ?? []).map((p) => `postcondition ${p}`),
  ];
  refusals.push(
    `readiness is ${doc.readiness?.status ?? "(absent)"}${why.length > 0 ? ` (failed: ${why.join(", ")})` : ""} — the producing converge did not establish the fixture contract`,
  );
}
if (!Number.isFinite(doc.generation) || (doc.generation as number) <= 0) {
  refusals.push("generation is absent — consumers must be able to fence on the fixture generation");
}
const declaredEnvChecksum = doc.checksums?.resolvedEnv ?? "";
if (!/^sha256:[0-9a-f]{16}$/.test(declaredEnvChecksum)) {
  refusals.push("checksums.resolvedEnv is absent or malformed");
} else if (declaredEnvChecksum !== resolvedEnvChecksum(doc.resolvedEnv as Record<string, string> | undefined)) {
  refusals.push("checksums.resolvedEnv does not match the manifest's resolvedEnv content — tampered or truncated artifact");
}
if (refusals.length > 0) {
  for (const r of refusals) console.error(`::error title=Fixture manifest refused (fail closed)::${r}`);
  console.error(`✗ manifest adoption refused with ${refusals.length} integrity/ownership violation(s) — device execution is blocked.`);
  process.exit(1);
}

// ── 2. Every selected alias must be verified ────────────────────────────────
const selected = selectedAliases({
  suite,
  platforms: [platform],
  ...(flowNames.length ? { flowsByPlatform: { [platform]: flowNames } } : {}),
});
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

// ── 3. Export safe resolvedEnv → GITHUB_ENV (same filter as the controller's
//    own write path, re-applied here so a tampered artifact cannot smuggle a
//    credential-shaped name into the job env). ─────────────────────────────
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
// A perPlatform bridge name (a fixture the flows CONSUME, one per device
// platform — e.g. each teacher-curriculum flow's own draft) travels as
// <env>_ANDROID / <env>_IOS; THIS lane's flows read the plain <env>, which is
// only ever this platform's value — never the other platform's, never a
// manifest-supplied plain value that could shadow it.
const lanePlatform = (BRIDGE_PLATFORMS as readonly string[]).includes(platform) ? (platform as BridgePlatform) : null;
for (const alias of selected) {
  for (const bridge of ALIAS_ENV_BRIDGE[alias as FixtureAlias] ?? []) {
    if (!bridge.perPlatform || bridge.secret) continue;
    delete out[bridge.env];
    const value = lanePlatform ? out[platformEnvName(bridge.env, lanePlatform)] : undefined;
    if (value) out[bridge.env] = value;
  }
}

// Names the suite's flows read AND the controller can resolve must be
// present — an absent one means the authority is incomplete for this suite.
const required = new Set(flowManifest({ suite, platform, ...(flowNames.length ? { flowNames } : {}) }).required as string[]);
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
// The artifact digest + generation travel to the lane result, so every lane's
// evidence names the exact manifest generation it executed against.
const digest = createHash("sha256").update(raw, "utf8").digest("hex");
appendFileSync(
  githubEnv,
  Object.entries(out).map(([k, v]) => `${k}=${v}\n`).join("") +
    `MANIFEST_DIGEST=sha256:${digest}\n` +
    `MANIFEST_GENERATION=${doc.generation}\n`,
);
console.log(
  `fixture manifest adopted (revision ${doc.fixtureRevision}, release ${String(doc.releaseSha).slice(0, 12)}…, generation ${doc.generation}, ` +
    `digest sha256:${digest.slice(0, 16)}…): ${selected.length} selected aliases verified; ` +
    `exported ${Object.keys(out).length} resolved env name(s): ${Object.keys(out).sort().join(", ") || "(none)"}`,
);
