/**
 * adopt-fixture-manifest.test.mjs — the FAIL-CLOSED integrity/ownership gate
 * (fixture-authority response). Every refusal here fires BEFORE any alias
 * verification or env export, so a tiny synthetic manifest exercises them.
 *
 * Pinned refusals: wrong schema vocabulary, stale required-state revision,
 * wrong release SHA, another run's owner, an expired run lease, a tampered
 * resolvedEnv checksum. A refused manifest must export NOTHING.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FIXTURE_SCHEMA_VERSION, resolvedEnvChecksum, contentChecksum } from "../../../e2e/fixtures/schema.ts";
import { selectedAliases } from "../../../apps/mobile/scripts/e2e-fixture-aliases.mts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const ADOPT = path.join(ROOT, "scripts/e2e/adopt-fixture-manifest.mts");
const LOCAL_REVISION = /^revision:\s*(\S+)\s*$/m.exec(
  readFileSync(path.join(ROOT, "e2e/fixtures/required-state.yaml"), "utf8"),
)[1];
const SHA = "74f74879fb77de2316f9446d614751b0090b1cbd";
const OWNER = "artpromedia/aivo_learning/424242/1";

function baseManifest(overrides = {}) {
  const resolvedEnv = {
    MAESTRO_LEARNER_ID: "5e4b6fd1-b51d-4462-b2c3-ac5f97964142",
    MAESTRO_IEP_LEARNER_ID_ANDROID: "8f0b2c6e-3d1a-4e7b-9c5f-2a6d4e8b1c3f",
    MAESTRO_IEP_LEARNER_ID_IOS: "2c4e6a8b-1d3f-4b5a-8c7e-9f0a1b2c3d4e",
  };
  return {
    schemaVersion: FIXTURE_SCHEMA_VERSION,
    fixtureRevision: LOCAL_REVISION,
    releaseSha: SHA,
    generation: Date.now(),
    environment: "staging",
    owner: OWNER,
    generatedAt: new Date().toISOString(),
    lease: {
      namespace: "shared-424242-1",
      platform: "shared",
      leaseId: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
      issuedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    },
    checksums: {
      requiredState: contentChecksum("irrelevant-for-adoption"),
      resolvedEnv: resolvedEnvChecksum(resolvedEnv),
    },
    entries: [],
    resolvedEnv,
    readiness: { status: "ready", required: [], failedAliases: [], failedPostconditions: [], notSelected: [] },
    cleanup: { status: "pending" },
    ...overrides,
  };
}

function runAdopt(manifest, extraArgs = [], platform = "android") {
  const dir = mkdtempSync(path.join(tmpdir(), "adopt-"));
  const manifestPath = path.join(dir, "journey-fixture-manifest.json");
  const githubEnv = path.join(dir, "github-env");
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  writeFileSync(githubEnv, "");
  const r = spawnSync(
    process.execPath,
    ["--experimental-strip-types", ADOPT, "--manifest", manifestPath, "--suite", "smoke", "--platform", platform,
      "--expect-release-sha", SHA, "--expect-owner", OWNER, ...extraArgs],
    { encoding: "utf8", cwd: ROOT, env: { ...process.env, GITHUB_ENV: githubEnv } },
  );
  const exported = readFileSync(githubEnv, "utf8");
  rmSync(dir, { recursive: true, force: true });
  return { ...r, exported };
}

const refusalCases = [
  ["wrong schema vocabulary", { schemaVersion: 1 }, /different contract vocabulary/],
  ["stale required-state revision", { fixtureRevision: "r2020-01-01.1" }, /evidence against a stale contract is void/],
  ["foreign never-existing revision", { fixtureRevision: "r2099-12-31.99" }, /evidence against a stale contract is void/],
  ["wrong release SHA", { releaseSha: "a".repeat(40) }, /wrong-release manifest is never adopted/],
  ["another run's owner", { owner: "artpromedia/aivo_learning/999/1" }, /another run's lease generation is never adopted/],
  ["missing generation", { generation: undefined }, /generation is absent/],
  // Mobile E2E #595: the converge FAILED (therapist.primary, roles.exact) — its
  // manifest must never be adopted, even by a lane whose own aliases verified.
  [
    "a not-ready manifest",
    { readiness: { status: "not-ready", required: ["therapist.primary"], failedAliases: ["therapist.primary"], failedPostconditions: ["roles.exact"], notSelected: [] } },
    /readiness is not-ready \(failed: alias therapist\.primary, postcondition roles\.exact\)/,
  ],
  ["a manifest with no readiness verdict", { readiness: undefined }, /readiness is \(absent\)/],
];

for (const [name, overrides, pattern] of refusalCases) {
  test(`fail-closed: ${name} is refused and exports nothing`, () => {
    const r = runAdopt(baseManifest(overrides));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, pattern);
    assert.equal(r.exported, "", "a refused manifest must export nothing");
  });
}

test("fail-closed: an expired run lease is refused", () => {
  const m = baseManifest();
  m.lease.expiresAt = new Date(Date.now() - 60_000).toISOString();
  const r = runAdopt(m);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /lease expired at/);
  assert.equal(r.exported, "");
});

test("fail-closed: a tampered resolvedEnv is refused by its checksum", () => {
  const m = baseManifest();
  m.resolvedEnv.MAESTRO_LEARNER_ID = "attacker-chosen-id";
  const r = runAdopt(m);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /tampered or truncated artifact/);
  assert.equal(r.exported, "");
});

test("an integrity-clean manifest proceeds to alias verification (and still refuses unverified aliases)", () => {
  // No fabricated 'verified' entries: the empty entries list must be refused
  // at step 2, PROVING the integrity gate passed and the alias gate still
  // holds behind it.
  const r = runAdopt(baseManifest());
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not verified in the canonical manifest/);
  assert.doesNotMatch(r.stderr, /fail closed\)::/);
  assert.equal(r.exported, "");
});

test("adoption verifies only aliases used by the explicitly selected flows", () => {
  const flows = ["iep-lifecycle.yaml"];
  const aliases = selectedAliases({
    suite: "smoke",
    platforms: ["android"],
    flowsByPlatform: { android: flows },
  });
  const manifest = baseManifest({
    entries: aliases.map((alias) => ({ alias, verification: { status: "verified" } })),
  });
  const r = runAdopt(manifest, ["--flows", flows.join(" ")]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.exported, /^MANIFEST_DIGEST=sha256:/m);
  assert.match(r.exported, /^MANIFEST_GENERATION=/m);
});

test("a per-platform bridge name exports ONLY the adopting lane's own value under the plain name its flow reads", () => {
  // One teacher-curriculum draft per flow AND platform: both platforms adopt
  // the SAME shared manifest, so the android lane must never open the iOS
  // draft (or the other way round) — and the manifest cannot supply the plain
  // name itself.
  const flowsByPlatform = {
    android: ["teacher-curriculum-dirty-publish-blocked.yaml", "teacher-curriculum-revision-publish.yaml", "teacher-curriculum-web-handoff.yaml"],
    ios: ["teacher-curriculum-dirty-publish-blocked.yaml", "teacher-curriculum-revision-publish.yaml"],
  };
  const slots = ["DIRTY", "PUBLISH", "HANDOFF"];
  const id = (slot, platform) => `00000000-0000-4000-8000-${(slots.indexOf(slot) + (platform === "ios" ? 3 : 0)).toString().padStart(12, "0")}`;
  const resolvedEnv = { MAESTRO_LEARNER_ID: "5e4b6fd1-b51d-4462-b2c3-ac5f97964142", MAESTRO_CURRICULUM_PUBLISH_VERSION_ID: "manifest-supplied-plain-value" };
  for (const slot of slots) {
    for (const platform of ["android", "ios"]) resolvedEnv[`MAESTRO_CURRICULUM_${slot}_VERSION_ID_${platform.toUpperCase()}`] = id(slot, platform);
  }
  for (const platform of ["android", "ios"]) {
    const flows = flowsByPlatform[platform];
    const aliases = selectedAliases({ suite: "smoke", platforms: [platform], flowsByPlatform: { [platform]: flows } });
    assert.ok(aliases.includes("curriculum.version_publishable"), `${platform}: the curriculum flows select the per-flow drafts`);
    const manifest = baseManifest({
      entries: aliases.map((alias) => ({ alias, verification: { status: "verified" } })),
      resolvedEnv,
      checksums: { requiredState: contentChecksum("irrelevant-for-adoption"), resolvedEnv: resolvedEnvChecksum(resolvedEnv) },
    });
    const r = runAdopt(manifest, ["--flows", flows.join(" ")], platform);
    assert.equal(r.status, 0, r.stderr);
    for (const slot of slots) {
      assert.match(r.exported, new RegExp(`^MAESTRO_CURRICULUM_${slot}_VERSION_ID=${id(slot, platform)}$`, "m"), `${platform} ${slot}: its own draft`);
      const other = platform === "ios" ? "android" : "ios";
      assert.doesNotMatch(r.exported, new RegExp(`^MAESTRO_CURRICULUM_${slot}_VERSION_ID=${id(slot, other)}$`, "m"));
    }
    assert.doesNotMatch(r.exported, /manifest-supplied-plain-value/, "a plain value in the manifest never shadows the lane's own");
  }

  // A lane whose flows read a per-platform name the manifest does not carry for ITS platform is refused.
  const androidOnly = Object.fromEntries(Object.entries(resolvedEnv).filter(([k]) => !k.endsWith("_IOS")));
  const flows = flowsByPlatform.ios;
  const aliases = selectedAliases({ suite: "smoke", platforms: ["ios"], flowsByPlatform: { ios: flows } });
  const r = runAdopt(baseManifest({
    entries: aliases.map((alias) => ({ alias, verification: { status: "verified" } })),
    resolvedEnv: androidOnly,
    checksums: { requiredState: contentChecksum("irrelevant-for-adoption"), resolvedEnv: resolvedEnvChecksum(androidOnly) },
  }), ["--flows", flows.join(" ")], "ios");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Manifest resolvedEnv incomplete.*MAESTRO_CURRICULUM_DIRTY_VERSION_ID/);
  assert.equal(r.exported, "");
});
