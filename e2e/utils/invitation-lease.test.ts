import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import {
  CONTROLLER_TIMEOUT_MS,
  DEFAULT_INVITATION_LEASE_WAIT_SECONDS,
  WEB_INVITATION_LEASE_SCOPE,
  invitationControllerArgs,
  invitationLane,
  invitationLeaseWaitSeconds,
  invitationNamespace,
  leaseInvitation,
  maskToken,
  redactTokens,
  safeApiPathname,
  validateInvitationExpiry,
} from "./invitation-lease.ts";
import { FIXTURE_SCHEMA_VERSION } from "../fixtures/schema.ts";

// Runs from e2e/ or the repo root (no import.meta here: utils/ is Playwright-loaded CommonJS).
const REQUIRED_STATE = ["fixtures/required-state.yaml", "e2e/fixtures/required-state.yaml"]
  .map((rel) => path.resolve(rel))
  .find((abs) => existsSync(abs));

describe("invitation lease secrecy and isolation", () => {
  it("scopes the web cleanup to a lease resource required-state.yaml declares", () => {
    assert.ok(REQUIRED_STATE, "run from e2e/ or the repository root");
    const requiredState = readFileSync(REQUIRED_STATE, "utf8");
    const block = requiredState.slice(requiredState.indexOf("\nmutableLeases:"));
    const resources = block.match(/^\s{4}- (\S+)$/gm)?.map((line) => line.trim().slice(2)) ?? [];
    assert.ok(resources.includes(WEB_INVITATION_LEASE_SCOPE), `mutableLeases.resources must list ${WEB_INVITATION_LEASE_SCOPE} (the controller refuses an unknown --lease-resources)`);
  });

  it("bounds one controller run below the retry policy's per-request budget", () => {
    // A single rate-limit window (Retry-After ≤ 60 s) plus the run itself fits;
    // a second consecutive window does not and must fail with diagnostics.
    assert.ok(CONTROLLER_TIMEOUT_MS > 60_000 && CONTROLLER_TIMEOUT_MS < 180_000);
  });
  it("masks and redacts raw tokens", () => {
    assert.equal(maskToken("abcdefghijkl"), "abcd…12");
    assert.equal(redactTokens("before secret after", ["secret"]), "before [REDACTED] after");
  });

  it("reduces a request URL to a token-safe API pathname", () => {
    const token = "Zk9q3v8mX1pL7sT2wY5uB0nC4dF6gH8j";
    // Query strings are dropped whole — that is where invitation tokens travel.
    assert.equal(
      safeApiPathname(`https://staging.example/api/bff/family/api/access/invitations/resolve?token=${token}&email=a%40b`, [token]),
      "/api/bff/family/api/access/invitations/resolve",
    );
    // A registered token embedded in the path is redacted by value…
    assert.equal(
      safeApiPathname(`https://staging.example/api/bff/family/api/family/collaboration/invite/${token}`, [token]),
      "/api/bff/family/api/family/collaboration/invite/[REDACTED]",
    );
    // …and an unregistered long non-UUID segment is collapsed, while ids survive.
    const id = "5f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f";
    assert.equal(
      safeApiPathname(`https://staging.example/api/bff/family/api/access/invitations/${id}/accept`, []),
      `/api/bff/family/api/access/invitations/${id}/accept`,
    );
    assert.equal(
      safeApiPathname(`https://staging.example/api/bff/identity/api/invites/${token}/preview`, []),
      "/api/bff/identity/api/invites/[opaque]/preview",
    );
    // Non-API and unparsable URLs are not summarised at all.
    assert.equal(safeApiPathname("https://staging.example/_next/static/chunk.js", []), null);
    assert.equal(safeApiPathname("not a url", []), null);
  });

  it("isolates web consumers and attempts in the namespace", () => {
    const namespace = invitationNamespace("run-42", "identity acceptance", 3);
    assert.match(namespace, /-web-/);
    assert.match(namespace, /identity-acceptance/);
    assert.match(namespace, /-a3/);
  });

  it("rejects past and too-soon expiry", () => {
    assert.throws(() => validateInvitationExpiry(new Date(Date.now() - 1).toISOString()));
    assert.throws(() => validateInvitationExpiry(new Date(Date.now() + 119_000).toISOString()));
    assert.doesNotThrow(() => validateInvitationExpiry(new Date(Date.now() + 121_000).toISOString()));
  });
});

const flag = (args: string[], name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

describe("the web collaboration invitation holds invite.collaboration (round four)", () => {
  it("renews a collaboration invitation under its own lane, taking and waiting for the lease", () => {
    const namespace = invitationNamespace("web-run-7", "collaboration acceptance", 0);
    const renew = invitationControllerArgs("renew", "collaboration", { base: "https://staging.example", namespace, leaseWaitSeconds: 180 });
    assert.equal(renew[0], "renew");
    assert.equal(flag(renew, "--lane"), invitationLane(namespace));
    assert.equal(flag(renew, "--lease-resources"), WEB_INVITATION_LEASE_SCOPE);
    assert.equal(flag(renew, "--lease-wait-seconds"), "180");
    const cleanup = invitationControllerArgs("cleanup", "collaboration", { base: "https://staging.example", namespace });
    assert.equal(flag(cleanup, "--lane"), invitationLane(namespace), "the cleanup is the same owner, so it may release");
    assert.equal(flag(cleanup, "--lease-resources"), WEB_INVITATION_LEASE_SCOPE);
  });

  it("leaves the identity invitation lease-free (a fresh derived address no lane can consume)", () => {
    const renew = invitationControllerArgs("renew", "identity", { base: "https://staging.example", namespace: "ns", leaseWaitSeconds: 180 });
    assert.equal(flag(renew, "--lane"), undefined);
    assert.equal(flag(renew, "--lease-resources"), undefined);
    assert.equal(flag(renew, "--lease-wait-seconds"), undefined);
  });

  it("gives each run, consumer and attempt its own short, stable lane", () => {
    const a = invitationLane(invitationNamespace("run-1", "x".repeat(80) + "-one", 0));
    const b = invitationLane(invitationNamespace("run-1", "x".repeat(80) + "-two", 0));
    const retry = invitationLane(invitationNamespace("run-1", "x".repeat(80) + "-one", 1));
    assert.notEqual(a, b, "two long titles never share a lane");
    assert.notEqual(a, retry, "a retry is a new owner");
    assert.equal(a, invitationLane(invitationNamespace("run-1", "x".repeat(80) + "-one", 0)));
    assert.match(a, /^web-inv-[0-9a-f]{16}$/);
    assert.ok(a.length <= 64, "fits the controller's lane label");
  });

  it("bounds the lease wait", () => {
    assert.equal(invitationLeaseWaitSeconds({}), DEFAULT_INVITATION_LEASE_WAIT_SECONDS);
    assert.equal(invitationLeaseWaitSeconds({ E2E_INVITATION_LEASE_WAIT_SECONDS: "0" }), 0);
    assert.equal(invitationLeaseWaitSeconds({ E2E_INVITATION_LEASE_WAIT_SECONDS: "900" }), 900);
    for (const bad of ["901", "-1", "1.5", "soon"]) {
      assert.throws(() => invitationLeaseWaitSeconds({ E2E_INVITATION_LEASE_WAIT_SECONDS: bad }), /between 0 and 900/, bad);
    }
  });
});

describe("leaseInvitation releases the collaboration lease on every outcome", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "inv-lease-test-"));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const manifestPath = path.join(dir, "manifest.json");
  writeFileSync(
    manifestPath,
    JSON.stringify({
      schemaVersion: FIXTURE_SCHEMA_VERSION,
      fixtureRevision: "test",
      environment: "staging",
      lease: { namespace: "web-run-9", platform: "web", createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3_600_000).toISOString() },
      owner: "test",
      generatedAt: new Date().toISOString(),
      entries: [],
      readiness: { status: "ready", failedAliases: [], failedPostconditions: [] },
      cleanup: { status: "pending" },
    }),
  );
  const ENV = {
    JOURNEY_FIXTURE_MANIFEST: manifestPath,
    E2E_BASE_URL: "https://staging.example",
    FIXTURE_AUTH_TOKEN: "fixture-token",
    E2E_STAGING_PARENT_EMAIL: "parent@example.test",
    E2E_STAGING_PARENT_PASSWORD: "pw",
  };
  const withEnv = async (fn: () => Promise<void>) => {
    const saved = Object.fromEntries(Object.keys(ENV).map((k) => [k, process.env[k]]));
    Object.assign(process.env, ENV);
    try {
      await fn();
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  };
  const TOKEN = "collab-token-0123456789abcdef";
  /** A fake controller: renew writes the secrets/manifest files (or fails), cleanup is recorded. */
  const fakeController = (renew: "ok" | "lease-held" | "rotation-error" | "too-soon") => {
    const calls: Array<{ args: string[]; timeoutMs?: number }> = [];
    const run = async (args: string[], _env: NodeJS.ProcessEnv, _tokens?: readonly string[], timeoutMs?: number) => {
      calls.push({ args, timeoutMs });
      if (args[0] === "cleanup") return "cleanup ok";
      if (renew === "lease-held") {
        throw new Error("fixture controller renew exited 1 after 180s: [lease] invite.collaboration (exclusive) → REFUSED: lease-held: held by r/1/1#android-shard1");
      }
      if (renew === "rotation-error") throw new Error("fixture controller renew exited 1 after 4s: rotation failed");
      writeFileSync(flag(args, "--secrets-out")!, `MAESTRO_COLLAB_INVITE_TOKEN=${TOKEN}\n`);
      const expiresAt = new Date(Date.now() + (renew === "too-soon" ? 30_000 : 1_800_000)).toISOString();
      writeFileSync(flag(args, "--manifest-out")!, JSON.stringify({ lease: { expiresAt }, entries: [] }));
      return "renew ok";
    };
    return { calls, run };
  };
  const lease = (run: ReturnType<typeof fakeController>["run"]) =>
    leaseInvitation("collaboration", { consumer: "collab acceptance", attempt: 0, runId: "unit" }, { run });

  it("holds the lease from renew until release(), and release() runs the same lane's cleanup", async () => {
    await withEnv(async () => {
      const c = fakeController("ok");
      const leased = await lease(c.run);
      assert.equal(leased.token(), TOKEN);
      assert.deepEqual(c.calls.map((x) => x.args[0]), ["renew"], "nothing released while the journey runs");
      assert.equal(c.calls[0]!.timeoutMs, CONTROLLER_TIMEOUT_MS + DEFAULT_INVITATION_LEASE_WAIT_SECONDS * 1000, "the renew bound covers the lease wait");
      await leased.release();
      await leased.revoke();
      assert.deepEqual(c.calls.map((x) => x.args[0]), ["renew", "cleanup"], "one cleanup, idempotent");
      assert.equal(flag(c.calls[1]!.args, "--lane"), flag(c.calls[0]!.args, "--lane"));
    });
  });

  for (const outcome of ["lease-held", "rotation-error", "too-soon"] as const) {
    it(`releases the lease when the setup fails (${outcome})`, async () => {
      await withEnv(async () => {
        const c = fakeController(outcome);
        await assert.rejects(lease(c.run), outcome === "lease-held" ? /waited 180s for the invite\.collaboration lease .*still holds it/s : /./);
        assert.deepEqual(c.calls.map((x) => x.args[0]), ["renew", "cleanup"], "the failed setup gives the lease back");
        assert.equal(flag(c.calls[1]!.args, "--lane"), flag(c.calls[0]!.args, "--lane"));
      });
    });
  }
});
