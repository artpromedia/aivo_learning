#!/usr/bin/env node
/**
 * Live runtime credential validation — actually CONNECTS to each configured
 * dependency (database, cache, broker, model provider, object storage) and
 * fails closed on any configured-but-unreachable/unauthorized probe. This is
 * the runtime-readiness proof the deploy DAG requires; existence+format
 * preflight (secret-preflight.sh) is NOT sufficient.
 *
 * A probe is:
 *   - REQUIRED (e.g. DATABASE_URL): must be present AND reachable, else fail.
 *   - CONFIGURED: present → must be reachable, else fail (a set-but-broken
 *     credential is worse than an unset one).
 *   - UNCONFIGURED optional: skipped with a note (never a fabricated pass).
 *
 * Usage: node scripts/ci/validate-runtime-credentials.mjs --env <staging|production>
 */
import net from "node:net";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The postgres driver is a dependency of @aivo/db, resolved through the
// packages/db workspace rather than a workspace-root dependency (a root dep on
// the db toolchain pulls its `prepare` build into unrelated filtered Docker
// installs). Same idiom as scripts/ops/provision-review-accounts.mts.
const repoRoot = path.resolve(fileURLToPath(import.meta.url), "..", "..", "..");
const requireFromDb = createRequire(path.join(repoRoot, "packages", "db", "package.json"));

const args = process.argv.slice(2);
const envIdx = args.indexOf("--env");
const ENV = envIdx >= 0 ? args[envIdx + 1] : process.env.ENVIRONMENT || "staging";

const results = [];
function record(name, status, detail = "") {
  results.push({ name, status, detail });
  const icon = status === "ok" ? "✓" : status === "skip" ? "•" : "✗";
  process.stdout.write(`${icon} ${name}: ${status}${detail ? ` — ${detail}` : ""}\n`);
}

async function withTimeout(promise, ms, label) {
  let t;
  const timeout = new Promise((_, rej) => {
    t = setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(t);
  }
}

/** Raw TCP connect probe (host:port reachable). */
function tcpProbe(host, port, ms = 5000) {
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host, port }, () => {
      sock.end();
      resolve(true);
    });
    sock.setTimeout(ms, () => {
      sock.destroy();
      reject(new Error("tcp timeout"));
    });
    sock.on("error", reject);
  });
}

function hostPort(url, defaultPort) {
  const u = new URL(url);
  return { host: u.hostname, port: Number(u.port) || defaultPort };
}

async function probePostgres() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    record("postgres", "fail", "DATABASE_URL is required but unset");
    return;
  }
  try {
    const postgres = requireFromDb("postgres");
    const sql = postgres(url, { max: 1, connect_timeout: 8 });
    try {
      const rows = await withTimeout(sql`SELECT 1 AS ok`, 8000, "postgres");
      record("postgres", rows?.[0]?.ok === 1 ? "ok" : "fail", "SELECT 1");
    } finally {
      await sql.end({ timeout: 4 });
    }
  } catch (e) {
    record("postgres", "fail", e.message);
  }
}

async function probeRedis() {
  const url = process.env.REDIS_URL;
  if (!url) {
    record("redis", ENV === "production" ? "fail" : "skip", url ? "" : "REDIS_URL unset");
    return;
  }
  try {
    const { host, port } = hostPort(url, 6379);
    await withTimeout(tcpProbe(host, port), 6000, "redis");
    record("redis", "ok", `${host}:${port} reachable`);
  } catch (e) {
    record("redis", "fail", e.message);
  }
}

async function probeNats() {
  const url = process.env.NATS_URL;
  if (!url) {
    record("nats", "skip", "NATS_URL unset");
    return;
  }
  try {
    const { host, port } = hostPort(url, 4222);
    await withTimeout(tcpProbe(host, port), 6000, "nats");
    record("nats", "ok", `${host}:${port} reachable`);
  } catch (e) {
    record("nats", "fail", e.message);
  }
}

async function probeAnthropic() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    record("anthropic", "skip", "ANTHROPIC_API_KEY unset");
    return;
  }
  try {
    const res = await withTimeout(
      fetch("https://api.anthropic.com/v1/models", {
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
      }),
      10000,
      "anthropic",
    );
    if (res.status === 200) record("anthropic", "ok", "authenticated");
    else record("anthropic", "fail", `models endpoint returned ${res.status}`);
  } catch (e) {
    record("anthropic", "fail", e.message);
  }
}

async function probeStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    record("stripe", "skip", "STRIPE_SECRET_KEY unset");
    return;
  }
  // Enforce mode-per-env: live in prod, test in staging.
  const expectedPrefix = ENV === "production" ? "sk_live_" : "sk_test_";
  if (!key.startsWith(expectedPrefix)) {
    record("stripe", "fail", `key must start with ${expectedPrefix} in ${ENV}`);
    return;
  }
  try {
    const res = await withTimeout(
      fetch("https://api.stripe.com/v1/balance", {
        headers: { Authorization: `Bearer ${key}` },
      }),
      10000,
      "stripe",
    );
    record("stripe", res.status === 200 ? "ok" : "fail", `balance endpoint ${res.status}`);
  } catch (e) {
    record("stripe", "fail", e.message);
  }
}

async function probeObjectStorage() {
  const bucket = process.env.EVIDENCE_S3_BUCKET || process.env.BACKUP_BUCKET;
  const ak = process.env.AWS_ACCESS_KEY_ID;
  if (!bucket || !ak) {
    record("object-storage", ENV === "production" ? "fail" : "skip", bucket ? "AWS creds unset" : "bucket unset");
    return;
  }
  try {
    const { S3Client, HeadBucketCommand } = await import("@aws-sdk/client-s3");
    const client = new S3Client({});
    await withTimeout(client.send(new HeadBucketCommand({ Bucket: bucket })), 10000, "s3");
    record("object-storage", "ok", `HEAD ${bucket}`);
  } catch (e) {
    // SDK may be absent in a minimal runner; distinguish "cannot probe" from "auth failed".
    if (String(e.message).includes("Cannot find package")) {
      record("object-storage", "fail", "@aws-sdk/client-s3 not installed — cannot validate storage");
    } else {
      record("object-storage", "fail", e.message);
    }
  }
}

async function main() {
  process.stdout.write(`Live runtime credential validation — env=${ENV}\n\n`);
  await probePostgres();
  await probeRedis();
  await probeNats();
  await probeAnthropic();
  await probeStripe();
  await probeObjectStorage();

  const failed = results.filter((r) => r.status === "fail");
  process.stdout.write(
    `\n${results.filter((r) => r.status === "ok").length} ok, ` +
      `${results.filter((r) => r.status === "skip").length} skipped, ${failed.length} failed\n`,
  );
  if (failed.length > 0) {
    process.stderr.write(
      `\nRuntime credential validation FAILED: ${failed.map((f) => f.name).join(", ")}. ` +
        `A configured-but-unreachable credential blocks the deploy.\n`,
    );
    process.exit(1);
  }
  process.stdout.write("\nAll configured runtime credentials validated live.\n");
}

main().catch((e) => {
  process.stderr.write(`validate-runtime-credentials crashed: ${e.stack || e.message}\n`);
  process.exit(1);
});
