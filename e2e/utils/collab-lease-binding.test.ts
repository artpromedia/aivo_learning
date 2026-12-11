import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { FIXTURE_SCHEMA_VERSION } from "../fixtures/schema.ts";
import { leaseInvitation, type InvitationControllerRunner } from "./invitation-lease.ts";

describe("the renewed web invitation belongs to the converged Clerk test recipient", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "aivo-binding-"));
  const manifest = path.join(directory, "fixture.json");
  const environment = {
    JOURNEY_FIXTURE_MANIFEST: manifest,
    E2E_BASE_URL: "https://staging.example.test",
    FIXTURE_AUTH_TOKEN: "offline-only",
    E2E_STAGING_PARENT_EMAIL: "parent@example.test",
    E2E_STAGING_PARENT_PASSWORD: "offline-only",
    E2E_STAGING_COLLAB_CLERK_TEST: "1",
  };
  const previous = Object.fromEntries(Object.keys(environment).map((name) => [name, process.env[name]]));
  after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(directory, { recursive: true, force: true });
  });
  Object.assign(process.env, environment);
  const secret = "opaque-lease-material";
  const fingerprint = "sha256:" + createHash("sha256").update(secret).digest("hex").slice(0, 12);
  const expiresAt = new Date(Date.now() + 1_800_000).toISOString();
  const entry = {
    alias: "invite.collaboration_existing_account",
    verification: { status: "verified" },
    resolvedIds: {
      invitationId: "initial", learnerId: "dedicated", recipientUserId: "account",
      recipientEmail: "e2e-clerk-collab-example+clerk_test@example.test",
      recipientTenantDoor: "dual", recipientClerkTestAddress: "true",
    },
  };
  writeFileSync(manifest, JSON.stringify({
    schemaVersion: FIXTURE_SCHEMA_VERSION, fixtureRevision: "unit", environment: "staging",
    lease: { namespace: "unit", platform: "web", expiresAt }, readiness: { status: "ready" }, entries: [entry],
  }));

  async function exercise(overrides: Record<string, string>, status = "verified", digest = fingerprint) {
    const calls: string[] = [];
    const run: InvitationControllerRunner = async (args) => {
      calls.push(args[0]!);
      if (args[0] === "cleanup") return "ok";
      const flag = (key: string) => args[args.indexOf(key) + 1]!;
      writeFileSync(flag("--secrets-out"), "MAESTRO_COLLAB_INVITE_TOKEN=" + secret);
      writeFileSync(flag("--manifest-out"), JSON.stringify({
        lease: { namespace: flag("--namespace"), platform: "web", expiresAt },
        entries: [{ ...entry, verification: { status }, fingerprints: { MAESTRO_COLLAB_INVITE_TOKEN: digest },
          resolvedIds: { ...entry.resolvedIds, invitationId: "fresh", ...overrides } }],
      }));
      return "ok";
    };
    const attempt = leaseInvitation("collaboration", { consumer: "binding", attempt: 0, runId: "binding" }, { run });
    return { calls, attempt };
  }

  it("permits a fresh invitation to the same account and releases it once", async () => {
    const { calls, attempt } = await exercise({});
    const lease = await attempt;
    assert.equal(lease.recipientEmail, entry.resolvedIds.recipientEmail);
    await lease.release();
    assert.deepEqual(calls, ["renew", "cleanup"]);
  });

  for (const key of ["learnerId", "recipientUserId", "recipientEmail", "recipientTenantDoor", "recipientClerkTestAddress", "verification", "fingerprint"]) {
    it("refuses drift in " + key + " and releases without disclosing credentials", async () => {
      const { calls, attempt } = await exercise({ [key]: "other" }, key === "verification" ? "failed" : "verified",
        key === "fingerprint" ? "mismatch" : fingerprint);
      await assert.rejects(attempt, (error: Error) => error.message.includes("collab-lease-mismatch") &&
        !error.message.includes(secret) && !error.message.includes(entry.resolvedIds.recipientEmail));
      assert.deepEqual(calls, ["renew", "cleanup"]);
    });
  }
});
