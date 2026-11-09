/**
 * g5 — `/internal/jobs/:jobName/run-now` fails closed, production/staging
 * refuse to boot without AIVO_INTERNAL_SECRET, and "Run now" reports what
 * the owning service's tick actually did.
 *
 * Before: the route read the secret once and, when it was unset, skipped
 * authentication entirely, so any caller that could reach the pod could fire
 * admin jobs; admin-svc had no boot contract at all; and the Background Jobs
 * requester sent no secret, sent an empty JSON body, and answered "queued"
 * whatever the tick did (a not-leader skip included).
 *
 * No database needed: the route, the requester and the boot contract are
 * exercised directly, and the boot refusal against the real entrypoint.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { BootEnvError, assertBootEnv } from "@aivo/security";
import type { SafeCronHandle } from "@aivo/scheduling";
import { bootEnvContract } from "../src/boot-env.js";
import { internalSecretMatches, registerAdminInternalJobRoutes } from "../src/routes/internal-jobs.js";
import { defaultRunNowRequester } from "../src/routes/jobs.js";

const HEADER = "x-aivo-internal-secret";
// Generated per run: never a literal secret in the repository.
const SECRET = crypto.randomBytes(24).toString("hex");
const SVC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

type TickResult = Awaited<ReturnType<SafeCronHandle["triggerOnce"]>>;

function stubHandle(result: TickResult) {
  const calls = { n: 0 };
  const handle: SafeCronHandle = {
    stop() {},
    async triggerOnce() {
      calls.n++;
      return result;
    },
  };
  return { calls, handle };
}

async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const saved: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

async function appWith(handles: Record<string, SafeCronHandle>) {
  const app = Fastify({ logger: false });
  registerAdminInternalJobRoutes(app, handles);
  await app.ready();
  return app;
}

const post = (app: Awaited<ReturnType<typeof appWith>>, job: string, headers: Record<string, string> = {}) =>
  app.inject({ method: "POST", url: `/internal/jobs/${job}/run-now`, headers });

test("secret unset: every run-now call is refused (503) and no job fires — auth is never skipped", async () => {
  const { calls, handle } = stubHandle({ ran: true, outcome: { status: "ok" } });
  await withEnv({ AIVO_INTERNAL_SECRET: undefined }, async () => {
    const app = await appWith({ "admin.audit-retention": handle });
    try {
      for (const headers of [{}, { [HEADER]: "" }, { [HEADER]: "anything" }]) {
        const res = await post(app, "admin.audit-retention", headers);
        assert.equal(res.statusCode, 503);
        assert.deepEqual(res.json(), { error: "internal_secret_unconfigured" });
      }
      assert.equal(calls.n, 0);
    } finally {
      await app.close();
    }
  });
});

test("secret set: a missing or wrong secret is 401 (before any job lookup) and fires nothing", async () => {
  const { calls, handle } = stubHandle({ ran: true, outcome: { status: "ok" } });
  await withEnv({ AIVO_INTERNAL_SECRET: SECRET }, async () => {
    const app = await appWith({ "admin.audit-retention": handle });
    try {
      const wrong = [{}, { [HEADER]: "" }, { [HEADER]: SECRET.slice(1) }, { [HEADER]: `${SECRET}x` }, { [HEADER]: SECRET.toUpperCase() }];
      for (const headers of wrong) {
        const res = await post(app, "admin.audit-retention", headers);
        assert.equal(res.statusCode, 401, JSON.stringify(Object.keys(headers)));
        assert.deepEqual(res.json(), { error: "internal_secret_required" });
      }
      // An unknown job name is not disclosed to an unauthenticated caller.
      assert.equal((await post(app, "no.such-job")).statusCode, 401);
      assert.equal(calls.n, 0);
    } finally {
      await app.close();
    }
  });
});

test("secret set: the right secret runs one tick and reports it truthfully (not-leader is not a success)", async () => {
  const skipped = stubHandle({ ran: false, reason: "not-leader" });
  const ran = stubHandle({ ran: true, outcome: { status: "ok", sent: 3 } });
  const lost = stubHandle({ ran: true, reason: "lock-lost", outcome: { status: "ok" } });
  await withEnv({ AIVO_INTERNAL_SECRET: SECRET }, async () => {
    const app = await appWith({ "admin.outbox-drain": skipped.handle, "admin.audit-retention": ran.handle, "tutor.memory-expiry": lost.handle });
    try {
      const a = await post(app, "admin.outbox-drain", { [HEADER]: SECRET });
      assert.equal(a.statusCode, 200);
      assert.deepEqual(a.json(), { ok: true, ran: false, reason: "not-leader", outcome: null });
      const b = await post(app, "admin.audit-retention", { [HEADER]: SECRET });
      assert.deepEqual(b.json(), { ok: true, ran: true, reason: null, outcome: { status: "ok", sent: 3 } });
      const c = await post(app, "tutor.memory-expiry", { [HEADER]: SECRET });
      assert.deepEqual(c.json(), { ok: true, ran: true, reason: "lock-lost", outcome: { status: "ok" } });
      assert.equal((await post(app, "no.such-job", { [HEADER]: SECRET })).statusCode, 404);
      assert.deepEqual([skipped.calls.n, ran.calls.n, lost.calls.n], [1, 1, 1]);
    } finally {
      await app.close();
    }
  });
});

test("internalSecretMatches: exact match only, any length, never throws", () => {
  assert.equal(internalSecretMatches(SECRET, SECRET), true);
  for (const bad of [undefined, null, 42, ["x"], "", SECRET.slice(0, -1), `${SECRET} `, "a".repeat(10_000)]) {
    assert.equal(internalSecretMatches(bad, SECRET), false);
  }
});

test("Run now round trip: the requester authenticates and maps the tick to ran / skipped", async () => {
  const skipped = stubHandle({ ran: false, reason: "not-leader" });
  const ran = stubHandle({ ran: true, outcome: { status: "ok" } });
  await withEnv({ AIVO_INTERNAL_SECRET: SECRET }, async () => {
    const svc = Fastify({ logger: false });
    registerAdminInternalJobRoutes(svc, { "admin.outbox-drain": skipped.handle, "admin.audit-retention": ran.handle });
    const base = await svc.listen({ host: "127.0.0.1", port: 0 });
    const owner = { jobName: "admin.outbox-drain", service: "admin-svc", description: "", periodMs: 60_000 };
    try {
      await withEnv({ ADMIN_SVC_URL: base }, async () => {
        assert.deepEqual(await defaultRunNowRequester.request("admin.outbox-drain", owner), {
          ok: true,
          ran: false,
          reason: "not-leader",
          status: "skipped",
        });
        assert.deepEqual(await defaultRunNowRequester.request("admin.audit-retention", owner), {
          ok: true,
          ran: true,
          reason: undefined,
          status: "ran",
          // Addendum C6: the job's own outcome is kept for the run lifecycle.
          jobOutcome: "ok",
        });
        // Without the secret the requester does not send an unauthenticated call.
        await withEnv({ AIVO_INTERNAL_SECRET: undefined }, async () => {
          const r = await defaultRunNowRequester.request("admin.outbox-drain", owner);
          assert.deepEqual(r, { ok: false, error: "AIVO_INTERNAL_SECRET is not configured" });
        });
      });
      assert.deepEqual([skipped.calls.n, ran.calls.n], [1, 1]);
    } finally {
      await svc.close();
    }
  });
});

test("Run now: a refused call or an answer without a run outcome is a failure, never a success", async () => {
  // Stand-ins for an owning service that holds a different secret, and for
  // an older build whose route answers without `ran`.
  const refusing = Fastify({ logger: false });
  refusing.post("/internal/jobs/:jobName/run-now", async (_req, reply) => reply.code(401).send({ error: "internal_secret_required" }));
  const vague = Fastify({ logger: false });
  vague.post("/internal/jobs/:jobName/run-now", async () => ({ ok: true }));
  const owner = { jobName: "billing.daily-expiry-reminders", service: "billing-svc", description: "", periodMs: 86_400_000 };
  try {
    const refusingUrl = await refusing.listen({ host: "127.0.0.1", port: 0 });
    const vagueUrl = await vague.listen({ host: "127.0.0.1", port: 0 });
    await withEnv({ AIVO_INTERNAL_SECRET: SECRET, BILLING_SVC_URL: refusingUrl }, async () => {
      assert.deepEqual(await defaultRunNowRequester.request(owner.jobName, owner), {
        ok: false,
        error: "service returned 401",
      });
    });
    await withEnv({ AIVO_INTERNAL_SECRET: SECRET, BILLING_SVC_URL: vagueUrl }, async () => {
      assert.deepEqual(await defaultRunNowRequester.request(owner.jobName, owner), {
        ok: false,
        error: "service answered without a run outcome",
      });
    });
  } finally {
    await refusing.close();
    await vague.close();
  }
});

test("boot contract: production and staging require a real AIVO_INTERNAL_SECRET", () => {
  const db = { DATABASE_URL: "postgres://aivo@db.internal:5432/aivo" };
  for (const nodeEnv of ["production", "staging"]) {
    assert.deepEqual(
      assertBootEnv(bootEnvContract, { env: { ...db } as NodeJS.ProcessEnv, nodeEnv, collect: true }),
      ["AIVO_INTERNAL_SECRET is required but unset"],
    );
    assert.deepEqual(
      assertBootEnv(bootEnvContract, {
        env: { ...db, AIVO_INTERNAL_SECRET: "dev-internal-secret-change-me" } as NodeJS.ProcessEnv,
        nodeEnv,
        collect: true,
      }),
      ["AIVO_INTERNAL_SECRET looks like a placeholder/default value — set a real secret"],
    );
    assert.deepEqual(
      assertBootEnv(bootEnvContract, { env: { ...db, AIVO_INTERNAL_SECRET: "short" } as NodeJS.ProcessEnv, nodeEnv, collect: true }),
      ["AIVO_INTERNAL_SECRET is shorter than 16 chars — weak secret"],
    );
    assert.throws(
      () => assertBootEnv(bootEnvContract, { env: { ...db } as NodeJS.ProcessEnv, nodeEnv }),
      (e: unknown) => e instanceof BootEnvError && e.problems.includes("AIVO_INTERNAL_SECRET is required but unset"),
    );
    assert.deepEqual(
      assertBootEnv(bootEnvContract, { env: { ...db, AIVO_INTERNAL_SECRET: SECRET } as NodeJS.ProcessEnv, nodeEnv, collect: true }),
      [],
    );
  }
  assert.deepEqual(
    assertBootEnv(bootEnvContract, { env: {} as NodeJS.ProcessEnv, nodeEnv: "production", collect: true }),
    ["DATABASE_URL is required but unset", "AIVO_INTERNAL_SECRET is required but unset"],
  );
  // Development only logs; the route itself still refuses without the secret.
  assert.deepEqual(assertBootEnv(bootEnvContract, { env: {} as NodeJS.ProcessEnv, nodeEnv: "development", collect: true }), []);
});

test("the real entrypoint refuses to boot in production without AIVO_INTERNAL_SECRET", { timeout: 120_000 }, async () => {
  const child = spawn(process.execPath, ["--import", "tsx", path.join(SVC_DIR, "src/index.ts")], {
    cwd: SVC_DIR,
    // A clean environment: nothing inherited can supply the secret.
    env: {
      PATH: process.env.PATH ?? "",
      HOME: process.env.HOME ?? "",
      NODE_ENV: "production",
      // Never contacted: the contract fails before any connection is made.
      DATABASE_URL: "postgres://aivo:unused@127.0.0.1:9/admin_boot_probe",
      PORT: "0",
      // Peer URLs some route modules require at import in production, so the
      // process reaches start() and the boot contract is what refuses it.
      ...Object.fromEntries(
        ["IDENTITY_SVC_URL", "AI_SVC_URL", "BRAIN_SVC_URL", "BILLING_SVC_URL", "COMMS_SVC_URL", "CURRICULUM_SVC_URL"].map(
          (k) => [k, "http://127.0.0.1:9"],
        ),
      ),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));
  const code = await new Promise<number | null>((resolve) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(null);
    }, 90_000);
    child.on("exit", (c) => {
      clearTimeout(timer);
      resolve(c);
    });
  });
  assert.equal(code, 1, `admin-svc must exit 1, got ${code}:\n${output.slice(-2000)}`);
  assert.match(output, /AIVO_INTERNAL_SECRET is required but unset/);
  assert.doesNotMatch(output, /listening on port/);
});
