#!/usr/bin/env node
/**
 * observe-learner-analytics.mjs — Deployed learner-analytics health, whole-batch
 * rejection, and deduplication observer for P11 launch ledger (`analytics` block).
 *
 * Drives the REAL deployed web routes over HTTP(S):
 *   1. GET  /api/health                        -> asserts sha === candidateSha
 *   2. Authenticates a learner session cookie  (via --learner-cookie / env, or
 *      parent POST /api/auth/login + GET /api/parent/learners + triple-gated
 *      POST /api/__test__/analytics-probe { action: "learner_session" })
 *   3. POST /api/learner-analytics (valid v1)  -> asserts 200, accepted === 1, deduplicated === 0
 *      + GET /api/__test__/analytics-probe     -> asserts matchedRows === 1 & schemaVersion "1"
 *   4. POST /api/learner-analytics (mixed batch with prohibited key `studentName`)
 *      -> asserts 400 BAD_BATCH AND GET /api/__test__/analytics-probe matchedRows === 0
 *   5. POST /api/learner-analytics (exact replay of valid v1 batch)
 *      -> asserts 200, accepted === 0, deduplicated === 1
 *      + GET /api/__test__/analytics-probe     -> asserts matchedRows === 1
 *   6. Cleans up synthetic probe rows via POST /api/__test__/analytics-probe { action: "cleanup" }
 *   7. Writes canonical `aivo.protected-launch-observation/v1` (`kind: "analytics-health"`) JSON.
 */
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const fail = (msg) => {
  throw new Error(msg);
};

export function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith("--")) {
      args[key.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function mergeCookies(jar, setCookieHeaders) {
  for (const header of setCookieHeaders ?? []) {
    const first = String(header).split(";")[0]?.trim();
    if (!first) continue;
    const eq = first.indexOf("=");
    if (eq <= 0) continue;
    const name = first.slice(0, eq).trim();
    const val = first.slice(eq + 1).trim();
    if (val === "" || /max-age=0/i.test(header)) jar.delete(name);
    else jar.set(name, val);
  }
}

function cookieHeader(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function getSetCookies(headers) {
  if (typeof headers.getSetCookie === "function") return headers.getSetCookie();
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}

async function jsonFetch(fetchImpl, url, { method = "GET", headers = {}, body = null, jar = null } = {}) {
  const reqHeaders = { ...headers };
  if (jar && jar.size > 0) reqHeaders.cookie = cookieHeader(jar);
  let payload;
  if (body !== null) {
    payload = typeof body === "string" ? body : JSON.stringify(body);
    reqHeaders["content-type"] = "application/json";
    reqHeaders["content-length"] = String(Buffer.byteLength(payload, "utf8"));
  }
  const res = await fetchImpl(url, { method, headers: reqHeaders, body: payload });
  if (jar) mergeCookies(jar, getSetCookies(res.headers));
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, ok: res.ok, json, text, headers: res.headers };
}

export async function observeLearnerAnalytics({
  baseUrl,
  sha,
  manifestSha256,
  targetEnvironment,
  fixtureAuthToken,
  email,
  password,
  learnerId,
  learnerCookie,
  out,
  fetchImpl = fetch,
  now = () => new Date(),
  runId = randomUUID().replaceAll("-", "").slice(0, 12),
}) {
  if (!baseUrl) fail("baseUrl (--base-url or E2E_BASE_URL) is required");
  if (!/^[a-f0-9]{40}$/.test(sha ?? "")) fail("sha (--sha) must be a 40-hex commit SHA");
  if (!/^[a-f0-9]{64}$/.test(manifestSha256 ?? "")) fail("manifestSha256 must be a 64-hex digest");
  if (!targetEnvironment) fail("targetEnvironment (--environment) is required");
  if (!fixtureAuthToken) fail("fixtureAuthToken (--fixture-token or FIXTURE_AUTH_TOKEN) is required");

  const origin = baseUrl.replace(/\/+$/, "");
  const probeKeyPrefix = `probe-analytics-${runId}`;
  const validKey = `${probeKeyPrefix}-valid-1`;
  const rejectedValidHalfKey = `${probeKeyPrefix}-bad-validhalf`;
  const authHeaders = { "x-fixture-auth": fixtureAuthToken };

  // 1. Verify /api/health SHA identity.
  const health = await jsonFetch(fetchImpl, `${origin}/api/health`);
  if (!health.ok || health.json?.status !== "ok") {
    fail(`health check failed (${health.status}): ${health.text.slice(0, 200)}`);
  }
  const healthSha = health.json?.data?.sha ?? health.json?.sha ?? null;
  if (healthSha !== sha) {
    fail(`/api/health sha mismatch: expected ${sha}, got ${String(healthSha)}`);
  }

  // 2. Establish authenticated adult + learner sessions.
  const adultJar = new Map();
  const learnerJar = new Map();
  if (learnerCookie) {
    mergeCookies(learnerJar, String(learnerCookie).split(/;\s*/));
    if (email && password) {
      await jsonFetch(fetchImpl, `${origin}/api/auth/login`, {
        method: "POST",
        body: { email, password },
        jar: adultJar,
      });
    }
  } else {
    if (!email || !password) {
      fail("Either --learner-cookie or (--email and --password) must be supplied");
    }
    const loginRes = await jsonFetch(fetchImpl, `${origin}/api/auth/login`, {
      method: "POST",
      body: { email, password },
      jar: adultJar,
    });
    if (!loginRes.ok) {
      fail(`Parent login failed (${loginRes.status}): ${loginRes.text.slice(0, 200)}`);
    }
    let resolvedLearnerId = learnerId;
    if (!resolvedLearnerId) {
      const roster = await jsonFetch(fetchImpl, `${origin}/api/parent/learners`, { jar: adultJar });
      const list = Array.isArray(roster.json?.data) ? roster.json.data : Array.isArray(roster.json) ? roster.json : [];
      resolvedLearnerId = list[0]?.id ?? "";
      if (!resolvedLearnerId) fail("No learner found on parent roster; pass --learner-id");
    }
    // Copy adult session into learnerJar and promote to learner session via triple-gated probe.
    for (const [k, v] of adultJar.entries()) learnerJar.set(k, v);
    const sess = await jsonFetch(fetchImpl, `${origin}/api/__test__/analytics-probe`, {
      method: "POST",
      headers: authHeaders,
      body: { action: "learner_session", learnerId: resolvedLearnerId },
      jar: learnerJar,
    });
    if (!sess.ok || !sess.json?.ok) {
      fail(`Analytics probe learner session exchange failed (${sess.status}): ${sess.text.slice(0, 200)}`);
    }
  }

  let persistedCount = 0;
  let persistedAfterReplay = 0;
  let rejectedPartialPersistedCount = -1;
  let deduplicated = 0;
  let rejectedStatus = 0;
  let distinctSchemaVersions = [];

  try {
    const occurredAt = now().toISOString();
    const validBatch = {
      schemaVersion: 1,
      surface: "web",
      events: [
        {
          name: "lesson_started",
          at: occurredAt,
          idempotencyKey: validKey,
          props: { mode: "standard", band: "g35" },
        },
      ],
    };

    // 3. Valid batch -> 200 accepted === 1 + DB readback matchedRows === 1.
    const validRes = await jsonFetch(fetchImpl, `${origin}/api/learner-analytics`, {
      method: "POST",
      body: validBatch,
      jar: learnerJar,
    });
    if (
      validRes.status !== 200 ||
      validRes.json?.data?.accepted !== 1 ||
      validRes.json?.data?.deduplicated !== 0
    ) {
      fail(`Valid analytics batch was not accepted cleanly (${validRes.status}): ${validRes.text.slice(0, 200)}`);
    }

    const validProbe = await jsonFetch(
      fetchImpl,
      `${origin}/api/__test__/analytics-probe?keyPrefix=${encodeURIComponent(`${probeKeyPrefix}-valid`)}`,
      { headers: authHeaders },
    );
    if (!validProbe.ok) {
      fail(`Analytics probe DB readback failed (${validProbe.status})`);
    }
    persistedCount = validProbe.json?.matchedRows ?? 0;
    distinctSchemaVersions = validProbe.json?.distinctSchemaVersions ?? [];
    if (persistedCount !== 1 || !distinctSchemaVersions.includes("1")) {
      fail(`Expected 1 persisted v1 row after valid batch, got ${JSON.stringify(validProbe.json)}`);
    }

    // 4. Mixed batch (1 compliant + 1 prohibited key) -> 400 BAD_BATCH + 0 persisted rows.
    const mixedBatch = {
      schemaVersion: 1,
      surface: "web",
      events: [
        {
          name: "lesson_started",
          at: occurredAt,
          idempotencyKey: rejectedValidHalfKey,
          props: { mode: "standard" },
        },
        {
          name: "lesson_started",
          at: occurredAt,
          idempotencyKey: `${probeKeyPrefix}-bad-leakhalf`,
          props: { studentName: "leak" },
        },
      ],
    };
    const badRes = await jsonFetch(fetchImpl, `${origin}/api/learner-analytics`, {
      method: "POST",
      body: mixedBatch,
      jar: learnerJar,
    });
    rejectedStatus = badRes.status;
    if (badRes.status !== 400 || badRes.json?.error?.code !== "BAD_BATCH") {
      fail(`Mixed batch was not rejected atomically with 400 BAD_BATCH (got ${badRes.status}): ${badRes.text.slice(0, 200)}`);
    }

    const badProbe = await jsonFetch(
      fetchImpl,
      `${origin}/api/__test__/analytics-probe?keyPrefix=${encodeURIComponent(`${probeKeyPrefix}-bad`)}`,
      { headers: authHeaders },
    );
    if (!badProbe.ok) fail(`Mixed-batch DB readback failed (${badProbe.status})`);
    rejectedPartialPersistedCount = badProbe.json?.matchedRows ?? -1;
    if (rejectedPartialPersistedCount !== 0) {
      fail(`Whole-batch rejection invariant breached: ${rejectedPartialPersistedCount} rows persisted`);
    }

    // 5. Replay exact valid batch -> 200 accepted === 0, deduplicated === 1 + DB still matchedRows === 1.
    const replayRes = await jsonFetch(fetchImpl, `${origin}/api/learner-analytics`, {
      method: "POST",
      body: validBatch,
      jar: learnerJar,
    });
    if (
      replayRes.status !== 200 ||
      replayRes.json?.data?.accepted !== 0 ||
      replayRes.json?.data?.deduplicated !== 1
    ) {
      fail(`Deduplication replay failed (${replayRes.status}): ${replayRes.text.slice(0, 200)}`);
    }
    deduplicated = replayRes.json.data.deduplicated;

    const replayProbe = await jsonFetch(
      fetchImpl,
      `${origin}/api/__test__/analytics-probe?keyPrefix=${encodeURIComponent(`${probeKeyPrefix}-valid`)}`,
      { headers: authHeaders },
    );
    if (!replayProbe.ok) fail(`Replay DB readback failed (${replayProbe.status})`);
    persistedAfterReplay = replayProbe.json?.matchedRows ?? -1;
    if (persistedAfterReplay !== persistedCount) {
      fail(`Dedup DB count drifted: before=${persistedCount}, after=${persistedAfterReplay}`);
    }
  } finally {
    const cleanupJar = adultJar.size > 0 ? adultJar : learnerJar;
    if (cleanupJar.size > 0) {
      await jsonFetch(fetchImpl, `${origin}/api/__test__/analytics-probe`, {
        method: "POST",
        headers: authHeaders,
        body: { action: "cleanup", keyPrefix: probeKeyPrefix },
        jar: cleanupJar,
      }).catch(() => {});
    }
  }

  const observation = {
    schema: "aivo.protected-launch-observation/v1",
    kind: "analytics-health",
    candidateSha: sha,
    manifestSha256,
    observedAt: now().toISOString(),
    payload: {
      targetEnvironment,
      healthSha,
      schemaVersion: 1,
      intakeReachable: true,
      validBatchAccepted: true,
      persistedCount,
      distinctSchemaVersions,
      wholeBatchRejectionVerified: true,
      rejectedStatus,
      rejectedPartialPersistedCount,
      dedupVerified: true,
      deduplicated,
      persistedAfterReplay,
      evidenceRef: `${origin}/api/learner-analytics#${probeKeyPrefix}`,
    },
  };

  if (out) {
    const outPath = resolve(out);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, `${JSON.stringify(observation, null, 2)}\n`);
  }
  return observation;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = parseArgs(process.argv.slice(2));
  const manifestPath = args.manifest ? resolve(args.manifest) : null;
  const manifestSha256 =
    args["manifest-sha256"] ??
    (manifestPath ? createHash("sha256").update(readFileSync(manifestPath)).digest("hex") : process.env.AIVO_MANIFEST_SHA256);

  observeLearnerAnalytics({
    baseUrl: args["base-url"] ?? process.env.E2E_BASE_URL,
    sha: args.sha ?? process.env.CANDIDATE_SHA,
    manifestSha256,
    targetEnvironment: args.environment ?? process.env.AIVO_TARGET_ENVIRONMENT ?? "staging",
    fixtureAuthToken: args["fixture-token"] ?? process.env.FIXTURE_AUTH_TOKEN,
    email: args.email ?? process.env.E2E_PARENT_EMAIL,
    password: args.password ?? process.env.E2E_PARENT_PASSWORD,
    learnerId: args["learner-id"] ?? process.env.E2E_LEARNER_ID,
    learnerCookie: args["learner-cookie"] ?? process.env.AIVO_LEARNER_SESSION_COOKIE,
    out: args.out ?? "observations/analytics-health.json",
  }).catch((err) => {
    process.stderr.write(`${err?.message ?? err}\n`);
    process.exitCode = 1;
  });
}
