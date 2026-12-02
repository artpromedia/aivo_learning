import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { aliasFailure, loadFixtureManifest, verifiedEntry } from "./fixture-manifest.ts";
import { FIXTURE_SCHEMA_VERSION } from "../fixtures/schema.ts";

const dir = mkdtempSync(path.join(tmpdir(), "fixture-manifest-test-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const GATE_DETAIL =
  "completed lesson-shell convergence errored: lesson-shell prepare failed: HTTP 503 lesson_gate_failed (failedGates: redteam-review)";

const entry = (alias: string, verification: object, resolvedIds: Record<string, string> = {}) => ({
  alias,
  resolvedIds,
  expectedState: {},
  fingerprints: {},
  verification,
  action: "reused",
});

let n = 0;
function write(over: Record<string, unknown> = {}): string {
  const file = path.join(dir, `manifest-${++n}.json`);
  writeFileSync(
    file,
    JSON.stringify({
      schemaVersion: FIXTURE_SCHEMA_VERSION,
      fixtureRevision: "test",
      environment: "staging",
      lease: {
        namespace: "web-run-1",
        platform: "web",
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      },
      owner: "test",
      generatedAt: new Date().toISOString(),
      entries: [
        entry("learner.alpha", { status: "verified", detail: "ok" }, { learnerId: "learner-1" }),
        entry("learner.collaboration", { status: "verified", detail: "ok" }, { learnerId: "learner-2" }),
        entry("session.completed_alpha", { status: "failed", detail: GATE_DETAIL }),
        entry("notification.destination_rows", { status: "failed", detail: "blocked: session.completed_alpha must verify before notification destinations" }),
        entry("brain.approved", { status: "not-selected", reason: "excluded by --only" }),
      ],
      readiness: {
        status: "not-ready",
        failedAliases: ["session.completed_alpha", "notification.destination_rows"],
        failedPostconditions: [],
      },
      cleanup: { status: "pending" },
      ...over,
    }),
  );
  return file;
}

describe("journey-fixture manifest loading (Deploy — Staging #1262)", () => {
  it("loads a manifest whose only failures are named aliases, so the other journeys can run", () => {
    const manifest = loadFixtureManifest(write());
    assert.equal(manifest.readiness.status, "not-ready");
    assert.equal(verifiedEntry(manifest, "learner.alpha").resolvedIds.learnerId, "learner-1");
    assert.equal(verifiedEntry(manifest, "learner.collaboration").resolvedIds.learnerId, "learner-2");
  });

  it("still refuses every alias that did not verify, by name and with the controller's reason", () => {
    const manifest = loadFixtureManifest(write());
    assert.throws(
      () => verifiedEntry(manifest, "session.completed_alpha"),
      /fixture alias "session\.completed_alpha" is not verified \(.*lesson_gate_failed.*\) — refusing to run against it/,
    );
    assert.throws(
      () => verifiedEntry(manifest, "notification.destination_rows"),
      /is not verified \(blocked: session\.completed_alpha/,
    );
    assert.throws(() => verifiedEntry(manifest, "brain.approved"), /is not verified \(excluded by --only\)/);
    assert.throws(() => verifiedEntry(manifest, "focus.entitlement"), /has no entry for alias "focus\.entitlement"/);
    assert.equal(aliasFailure(manifest, "learner.alpha"), null);
    assert.match(String(aliasFailure(manifest, "session.completed_alpha")), /lesson_gate_failed/);
    assert.equal(aliasFailure(manifest, "focus.entitlement"), null, "an unlisted alias is the caller's decision");
  });

  it("refuses the whole manifest when a postcondition failed: the fixture set as a whole was not established", () => {
    const file = write({
      readiness: { status: "not-ready", failedAliases: ["session.completed_alpha"], failedPostconditions: ["roster.exact_count"] },
    });
    assert.throws(() => loadFixtureManifest(file), /is not ready \(not-ready; failed postcondition\(s\): roster\.exact_count\)/);
  });

  it("refuses a not-ready manifest that names no failed alias, and one with no readiness verdict", () => {
    assert.throws(
      () => loadFixtureManifest(write({ readiness: { status: "not-ready", failedAliases: [], failedPostconditions: [] } })),
      /is not ready \(not-ready\)/,
    );
    assert.throws(() => loadFixtureManifest(write({ readiness: undefined })), /is not ready \(no readiness verdict\)/);
    assert.throws(
      () => loadFixtureManifest(write({ readiness: { status: "unknown", failedAliases: ["learner.alpha"], failedPostconditions: [] } })),
      /is not ready \(unknown\)/,
    );
  });

  it("keeps the schema-version and lease-expiry refusals", () => {
    assert.throws(() => loadFixtureManifest(write({ schemaVersion: "aivo.journey-fixture/v0" })), /has schemaVersion/);
    const file = write();
    assert.throws(() => loadFixtureManifest(file, Date.now() + 7_200_000), /expired at/);
  });

  it("loads a ready manifest as before", () => {
    const manifest = loadFixtureManifest(
      write({
        entries: [entry("learner.alpha", { status: "verified", detail: "ok" }, { learnerId: "learner-1" })],
        readiness: { status: "ready", failedAliases: [], failedPostconditions: [] },
      }),
    );
    assert.equal(manifest.readiness.status, "ready");
  });
});
