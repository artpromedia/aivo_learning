/**
 * Journey-fixture manifest consumption for Playwright suites
 * (AIVO-DR-0021-C · Prompt 2/4 — web and mobile consume the SAME fixture
 * revision).
 *
 * The deterministic staging fixture controller
 * (scripts/ops/staging-fixture-controller.mts) emits a manifest validated by
 * e2e/fixtures/journey-fixture.schema.json. A staging-lane Playwright run
 * receives its path through JOURNEY_FIXTURE_MANIFEST; hermetic lanes
 * (in-process PGlite) simply leave it unset.
 *
 * A manifest NEVER carries secrets — resolved IDs and sha256 fingerprints
 * only — so nothing read here can leak credentials into a report.
 */
import { readFileSync } from "node:fs";
import { FIXTURE_SCHEMA_VERSION } from "../fixtures/schema.ts";

export interface FixtureManifestEntry {
  alias: string;
  resolvedIds: Record<string, string>;
  expectedState: Record<string, string | number | boolean>;
  fingerprints: Record<string, string>;
  verification:
    | { status: "verified"; detail: string }
    | { status: "failed"; detail: string }
    | { status: "not-selected"; reason: string };
  action: "reused" | "created" | "repaired" | "reset" | "renewed";
}

export interface FixtureManifest {
  schemaVersion: typeof FIXTURE_SCHEMA_VERSION;
  fixtureRevision: string;
  environment: "staging" | "local" | "ci-ephemeral";
  lease: { namespace: string; platform: "android" | "ios" | "web" | "shared"; createdAt: string; expiresAt: string };
  owner: string;
  generatedAt: string;
  entries: FixtureManifestEntry[];
  readiness: { status: "ready" | "not-ready"; failedAliases: string[]; failedPostconditions: string[] };
  cleanup: { status: string; detail?: string };
}

/**
 * Parse and validate one manifest file.
 *
 * A manifest whose only failures are NAMED ALIASES is still loaded. Each
 * entry carries its own verification, and resolvedId() refuses an alias the
 * controller could not verify, so a journey that needs a failed alias fails
 * by name while the journeys that do not need it still produce evidence.
 * Refusing the whole manifest turned one refused lesson into twenty journeys
 * with no report at all (Deploy — Staging #1262). The lane still cannot
 * pass: the dependent journeys fail, assert-journeys-ran.mjs fails a lane
 * whose fixture diagnostics are not ready, and the workflow fails the job on
 * a failed converge.
 *
 * Everything else that is not ready is refused outright: a failed
 * postcondition (roster, grants, a refused lease) says the fixture set as a
 * whole could not be established, and a manifest without a readiness verdict
 * or without a named failed alias says nothing a spec could act on.
 */
export function loadFixtureManifest(path: string, now: number = Date.now()): FixtureManifest {
  const parsed = JSON.parse(readFileSync(path, "utf8")) as FixtureManifest;
  if (parsed.schemaVersion !== FIXTURE_SCHEMA_VERSION) {
    throw new Error(`journey-fixture manifest at ${path} has schemaVersion ${String(parsed.schemaVersion)}, expected ${FIXTURE_SCHEMA_VERSION}`);
  }
  const readiness = parsed.readiness;
  if (readiness?.status !== "ready") {
    const failedAliases = Array.isArray(readiness?.failedAliases) ? readiness.failedAliases : [];
    const failedPostconditions = Array.isArray(readiness?.failedPostconditions) ? readiness.failedPostconditions : [];
    const aliasScoped = readiness?.status === "not-ready" && failedAliases.length > 0 && failedPostconditions.length === 0;
    if (!aliasScoped) {
      const why =
        failedPostconditions.length > 0
          ? `not-ready; failed postcondition(s): ${failedPostconditions.join(", ")}`
          : (readiness?.status ?? "no readiness verdict");
      throw new Error(`journey-fixture manifest at ${path} is not ready (${why}) — a suite never runs against a fixture set its controller could not establish`);
    }
  }
  if (Date.parse(parsed.lease.expiresAt) <= now) {
    throw new Error(
      `journey-fixture manifest lease ${parsed.lease.namespace} expired at ${parsed.lease.expiresAt} — renew fixtures before running (stale fixtures must fail, not silently run)`,
    );
  }
  return parsed;
}

let cached: FixtureManifest | null | undefined;

/** The manifest for this run, or null when the lane runs without one. */
export function fixtureManifest(): FixtureManifest | null {
  if (cached !== undefined) return cached;
  const path = process.env.JOURNEY_FIXTURE_MANIFEST;
  if (!path) {
    cached = null;
    return cached;
  }
  cached = loadFixtureManifest(path);
  return cached;
}

/**
 * Why `alias` cannot be used, or null when it can. An alias the manifest
 * does not list is not a failure here: the caller decides whether it needs
 * the entry (resolvedId does; the invitation lease only needs the namespace).
 */
export function aliasFailure(manifest: FixtureManifest, alias: string): string | null {
  const entry = manifest.entries.find((e) => e.alias === alias);
  if (!entry) return null;
  const verification = entry.verification;
  if (verification.status === "verified") return null;
  return verification.status === "failed" ? verification.detail : verification.reason;
}

/** The verified entry for `alias`; throws when it is missing or was not verified. */
export function verifiedEntry(manifest: FixtureManifest, alias: string): FixtureManifestEntry {
  const entry = manifest.entries.find((e) => e.alias === alias);
  if (!entry) throw new Error(`journey-fixture manifest has no entry for alias "${alias}"`);
  const why = aliasFailure(manifest, alias);
  if (why !== null) throw new Error(`fixture alias "${alias}" is not verified (${why}) — refusing to run against it`);
  return entry;
}

/**
 * A resolved id for `alias` (e.g. resolvedId("learner.beta", "learnerId")).
 * Throws when the manifest is present but the alias is missing or failed
 * verification — a suite must never run against a fixture the controller
 * could not verify.
 */
export function resolvedId(alias: string, key: string): string | null {
  const m = fixtureManifest();
  if (!m) return null;
  const value = verifiedEntry(m, alias).resolvedIds[key];
  if (!value) throw new Error(`fixture alias "${alias}" resolves no id named "${key}"`);
  return value;
}
