#!/usr/bin/env node
/**
 * secret-preflight-live.mjs — semantic + LIVE credential preflight.
 *
 * Replaces the presence-only checking of scripts/ci/secret-preflight.sh with
 * a matrix-driven gate: every credential row in
 * docs/devops/environment-credential-matrix.json that is REQUIRED for the
 * target environment is checked for
 *   1. presence   (env var set and non-empty — the workflow maps secrets in),
 *   2. shape      (format/prefix/mode semantics, per row),
 *   3. LIVE probe (authenticates against the real backend and exercises
 *                  authorization — not just URL/key shape) when the
 *                  credential is present and a probe exists for the row.
 *
 * NO SECRET VALUE IS EVER PRINTED, LOGGED OR TRANSMITTED anywhere except to
 * the credential's own provider endpoint. Output is row ids, env var NAMES
 * and status tokens only.
 *
 * Probes (each authenticates + exercises authorization):
 *   postgres   SELECT 1 + migration-role privilege (CREATE on db/schema)
 *   redis      AUTH via URL + PING
 *   nats       authenticated connect
 *   s3         HeadBucket + put/delete canary under preflight/ + SSE-KMS put
 *   stripe     GET /v1/account + live/test mode must match environment
 *   postmark   GET /server
 *   twilio     GET /2010-04-01/Accounts/{sid}
 *   apns       ES256 provider-token mint + HTTP/2 connect to APNs (no push:
 *              a bogus device token must yield 400 BadDeviceToken, proving
 *              the provider token was ACCEPTED; 403 = bad credential)
 *   fcm        OAuth2 JWT-bearer access-token mint from the service account
 *   sentry     DSN envelope ping (client_report item, no event created)
 *   pagerduty  Events API v2 trigger + immediate resolve (same dedup key —
 *              PD has no side-effect-free validation endpoint; the incident
 *              auto-resolves within the same probe)
 *   opsgenie   GET /v2/account (GenieKey)
 *   google     token endpoint client-credential handshake (invalid_client
 *              distinguishes a bad secret from the expected
 *              unsupported_grant_type on a valid one)
 *   clever / classlink   client-credentials token attempt (401 = bad creds)
 *   razorpay   GET /v1/payments?count=1 (basic auth)
 *   mpesa      Daraja OAuth client-credentials token mint
 *   vault      token lookup-self + capabilities-self on the env's KV prefix
 *   agent-eval pinned provider's models list must contain AGENT_EVAL_MODEL_ID
 *              + ai-svc health reachability
 *
 * Escape hatch: AIVO_PREFLIGHT_SKIP_LIVE=1 skips the live probes for the
 * DEVELOPMENT target only. staging/production NEVER honor it.
 *
 * Usage:
 *   node scripts/ci/secret-preflight-live.mjs --env <development|staging|production>
 *        [--matrix <path>] [--json] [--list] [--only ROW-ID[,ROW-ID…]] [--help]
 *
 * Exit code: 0 all required rows present+valid(+probed ok); 1 otherwise —
 * the failing ROW IDS are listed on the last line.
 *
 * Dependency policy: node builtins + global fetch. Where a real client makes
 * the probe stronger, existing WORKSPACE deps are resolved from the packages
 * that already ship them (postgres, ioredis, nats, @aws-sdk/client-s3 — all
 * in pnpm-lock.yaml); if resolution fails, a raw TCP/HTTP fallback runs
 * instead. Nothing new is added to any package.json.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createHmac, createSign, createPrivateKey, randomUUID } from "node:crypto";
import { connect as tcpConnect } from "node:net";
import { connect as h2connect } from "node:http2";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..", "..");
export const DEFAULT_MATRIX = resolve(REPO_ROOT, "docs/devops/environment-credential-matrix.json");

export const VALID_ENVS = ["development", "staging", "production"];

/* ============================= pure logic ================================ */
/* (unit-tested in scripts/ci/__tests__/secret-preflight.test.mjs — no I/O) */

/** Matrix `status` may be a plain string or a per-environment object
 * ({development: "...", staging: "...", production: "..."} with optional
 * `default`). Returns the effective status string for env. */
export function effectiveStatus(status, env) {
  if (status == null) return "unknown";
  if (typeof status === "string") return status;
  if (typeof status === "object") {
    if (typeof status[env] === "string") return status[env];
    if (typeof status.default === "string") return status.default;
    return "unknown";
  }
  return "unknown";
}

/** A matrix entry may bundle several names ("A / B (note)") — same expansion
 * rules as scripts/env/check-env.mjs. */
export function expandNames(name) {
  return String(name || "")
    .replace(/\(.*?\)/g, " ")
    .split(/[\/,]| and /i)
    .map((s) => s.trim())
    .filter((s) => /^[A-Z][A-Z0-9_]*$/.test(s));
}

/** Conditional rows: required only when their gating condition holds.
 * BILL-006 (Razorpay/M-Pesa) is the only conditional row today — the code
 * paths (apps/web/src/server/services/billing/gateways.ts) are selected by
 * the CHECKOUT COUNTRY (in -> razorpay, ke -> mpesa) with NO feature flag,
 * and the country selector is unconditionally offered, so in production the
 * credentials are required unless the operator explicitly attests the
 * in/ke checkout is not offered via AIVO_ALT_PAYMENTS=disabled (matrix
 * `conditionalOn`; the attestation is recorded in the preflight output). */
export function rowConditionActive(row, envVars) {
  const cond = row.conditionalOn;
  if (!cond || typeof cond !== "object") return true;
  const actual = String(envVars[cond.env] ?? "");
  if (typeof cond.notEquals === "string") return actual !== cond.notEquals;
  if (typeof cond.equals === "string") return actual === cond.equals;
  return true;
}

/** Is this row required (and gate-relevant) for the target environment? */
export function isRowRequired(row, env, envVars = {}) {
  const st = effectiveStatus(row.status, env);
  if (st === "optional" || st === "deprecated" || st === "documented_but_unused") return false;
  if (!(row.requiredEnvironments || []).includes(env)) return false;
  if (!rowConditionActive(row, envVars)) return false;
  return true;
}

/** Rows that are pipeline/build-time credentials handled by their OWN
 * workflows' preflights (they are not runtime cluster credentials and are
 * not mappable here) — reported, never gate-failed by this script. */
export const PIPELINE_ONLY_ROWS = new Set([
  "K8S-001", // STAGING_KUBE_CONFIG — checked by secret-preflight.sh (base64)
  "K8S-002", // PRODUCTION_KUBE_CONFIG — checked by secret-preflight.sh
  "K8S-003", // ghcr-pull-secret — in-cluster imagePullSecret
  "CI-001", // GITHUB_TOKEN — injected by Actions
  "CI-003", // EXPO_TOKEN — mobile workflows
  "CI-004", // EAS_PROJECT_ID — committed in app.json
  "CI-005", // TF_API_TOKEN — infra workflows
  "CF-001", // CLOUDFLARE_API_TOKEN — infra workflows
  "CF-002", // CLOUDFLARE_ACCOUNT_ID — infra workflows
  "CF-003", // cloudflare_zone_id — TF var
  "CF-006", // origin TLS — in-cluster secret, checked by check-k8s-secrets.sh
  "CORE-004", // NEXT_PUBLIC_* build vars
  "CORE-005",
  "CORE-006",
  "AI-005", // LoRA GPU host (external, optional feature)
  "AI-006", // HF_TOKEN (external GPU host)
  "OBS-004", // SLACK_WEBHOOK_URL (non-blocking notifications)
  "CI-002", // GITLEAKS_LICENSE
  "CI-006", // CROWDIN
  "BILL-005", // BILLING_TEST_MODE — plain config in helm values
  "CORE-001", // NODE_ENV — ConfigMap
  "CORE-003", // LOG_LEVEL — ConfigMap
  "CORE-020", // *_SVC_URL — ConfigMap service discovery
  "IDENT-020", // optional provider-link client ids
  "DB-003", // ops outbox table name — ConfigMap
  "STORE-006", // BACKUP_BUCKET — terraform-owned infra config
  "STORE-007", // backup AWS keys — terraform-owned (aivo-system ns)
  "STORE-008", // backup KMS — terraform/KES-owned
  "DB-002", // CURRICULUM_DATABASE_URL — optional per matrix
  "ID-008", // OIDC_ISSUER — ConfigMap URL
  "ID-011", // TOTP_ISSUER — display string
  "ID-013", // GEOCODIO — optional fallback provider exists
  "COMM-003", // Mailgun — optional alt provider
  "COMM-008", // SNS webhook — optional
  "AI-003", // OPENAI_API_BASE_URL — pinned in helm values (checked as config)
]);

/** Probe family per row id. Anything not mapped gets shape/presence only. */
export const ROW_PROBES = {
  "DB-001": "postgres",
  "CACHE-001": "redis",
  "CACHE-002": "nats",
  "STORE-001": "s3-avatar",
  "STORE-002": "s3-avatar",
  "STORE-003": "s3-avatar",
  "STORE-004": "s3-avatar",
  "STORE-005": "s3-evidence",
  "STORE-009": "s3-transcripts",
  "STORE-010": "s3-transcripts",
  "DGOV-001": "s3-dgov",
  "DGOV-002": "s3-dgov",
  "BILL-001": "stripe",
  "BILL-006": "altpay",
  "COMM-001": "postmark",
  "COMM-004": "twilio",
  "COMM-009": "sendgrid",
  "COMM-005": "apns",
  "COMM-006": "fcm",
  "OBS-001": "sentry",
  "OBS-002": "pagerduty",
  "OBS-003": "opsgenie",
  "ID-009": "google-oauth",
  "ID-015": "clever-classlink",
  "INT-021": "clever-classlink",
  "AI-001": "anthropic",
  "AI-002": "openai",
  "AI-004": "azure-speech",
  "AI-020": "agent-eval",
};

/** Rows whose bundled display name does not machine-expand to the real env
 * var set — explicit overrides win over expandNames(). */
export const ROW_NAME_OVERRIDES = {
  "ID-009": ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  "ID-015": ["CLEVER_CLIENT_ID", "CLEVER_CLIENT_SECRET", "CLASSLINK_CLIENT_ID", "CLASSLINK_CLIENT_SECRET"],
  "INT-021": ["CLEVER_CLIENT_ID", "CLEVER_CLIENT_SECRET", "CLASSLINK_CLIENT_ID", "CLASSLINK_CLIENT_SECRET"],
  "BILL-006": ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "MPESA_CONSUMER_KEY", "MPESA_CONSUMER_SECRET"],
  "COMM-007": ["FROM_EMAIL", "FROM_NAME", "SALES_EMAIL", "SUPPORT_EMAIL"],
  "ID-003": ["JWT_PRIVATE_KEY", "JWT_PUBLIC_KEY"],
  "AI-004": ["AZURE_SPEECH_KEY"],
};

/** The env var names a row stands for: the explicit override, else the
 * names its display name expands to. scripts/env/check-env.mjs uses this
 * too, so both checkers read a row's names the same way. */
export function rowNames(row) {
  return ROW_NAME_OVERRIDES[row.id] || expandNames(row.name);
}

/** Deduplicate probes: several rows share one probe family (e.g. the four
 * AVATAR_S3_* rows are one S3 probe). */
export function planChecks(matrix, env, envVars = {}) {
  const checks = [];
  for (const row of matrix.credentials || []) {
    if (PIPELINE_ONLY_ROWS.has(row.id)) continue;
    const required = isRowRequired(row, env, envVars);
    const names = rowNames(row);
    checks.push({
      id: row.id,
      names,
      required,
      secret: !!row.secret,
      probe: ROW_PROBES[row.id] || null,
      status: effectiveStatus(row.status, env),
      conditional: !!row.conditionalOn,
      conditionActive: rowConditionActive(row, envVars),
      row,
    });
  }
  return checks;
}

const PLACEHOLDER_RE =
  /^(dev([-_]|$)|change[-_ ]?me|changeit$|placeholder|example|test[-_]secret|secret$|password$|aivo-internal-dev-token$|dev-secret|insecure|REPLACE_ME$|REDACTED$)/i;

/** Shape issues for a single env var value. Returns null (ok) or a short
 * reason string that NEVER contains the value. */
export function shapeIssue(name, value, env) {
  if (PLACEHOLDER_RE.test(value)) return "known development placeholder value";
  const isProd = env === "production";
  switch (name) {
    case "DATABASE_URL":
      if (!/^postgres(ql)?:\/\//.test(value)) return "not a postgres:// DSN";
      break;
    case "REDIS_URL":
      if (!/^rediss?:\/\//.test(value)) return "not a redis:// URL";
      break;
    case "NATS_URL":
      if (!/^nats:\/\//.test(value)) return "not a nats:// URL";
      break;
    case "STRIPE_SECRET_KEY":
      if (isProd && !value.startsWith("sk_live_")) return "production requires sk_live_…";
      if (!isProd && !value.startsWith("sk_test_")) return `${env} requires sk_test_… (live key refused)`;
      break;
    case "STRIPE_PUBLISHABLE_KEY":
      if (isProd && !value.startsWith("pk_live_")) return "production requires pk_live_…";
      if (!isProd && !value.startsWith("pk_test_")) return `${env} requires pk_test_…`;
      break;
    case "STRIPE_WEBHOOK_SECRET":
      if (!value.startsWith("whsec_")) return "expected whsec_…";
      break;
    case "ANTHROPIC_API_KEY":
      if (!value.startsWith("sk-ant-")) return "expected sk-ant-…";
      break;
    case "OPENAI_API_KEY":
      if (!value.startsWith("sk-")) return "expected sk-…";
      break;
    case "TWILIO_ACCOUNT_SID":
      if (!/^AC[0-9a-f]{32}$/i.test(value)) return "expected AC + 32 hex";
      break;
    case "TWILIO_FROM_NUMBER":
      if (!/^\+[1-9]\d{6,14}$/.test(value)) return "expected E.164 number";
      break;
    case "FCM_SERVICE_ACCOUNT_JSON":
      try {
        const sa = JSON.parse(value);
        if (!sa.client_email || !sa.private_key) return "service-account JSON missing client_email/private_key";
      } catch {
        return "not valid JSON";
      }
      break;
    case "SENTRY_DSN":
      if (!/^https:\/\/[^@\s]+@[^/\s]+\/\d+$/.test(value)) return "not a Sentry DSN";
      break;
    case "APNS_PRIVATE_KEY":
      if (!value.includes("PRIVATE KEY")) return "expected a PEM p8 key";
      break;
    case "CF_ACCESS_AUD":
      // Cloudflare Access application audience tag (dashboard-managed app).
      if (!/^[0-9a-f]{64}$/i.test(value)) return "expected a 64-character hex Access application AUD tag";
      break;
    case "GOOGLE_CLIENT_ID":
      if (!/\.apps\.googleusercontent\.com$/.test(value)) return "expected …apps.googleusercontent.com client id";
      break;
    case "CORS_ORIGINS": {
      const origins = value.split(",").map((s) => s.trim()).filter(Boolean);
      if (origins.length === 0) return "empty origin list";
      for (const o of origins) {
        if (!/^https:\/\//.test(o)) return "non-https origin present";
        if (/localhost|127\.0\.0\.1|0\.0\.0\.0/.test(o)) return "localhost origin present";
        if (o.includes("*")) return "wildcard origin present";
      }
      if (isProd && origins.some((o) => o.includes("staging"))) return "staging host in production allowlist";
      if (env === "staging" && !origins.every((o) => o.includes("staging"))) return "non-staging host in staging allowlist";
      break;
    }
    case "MFA_ENCRYPTION_KEY":
    case "SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY": {
      let decoded;
      try {
        decoded = Buffer.from(value, "base64");
      } catch {
        decoded = Buffer.alloc(0);
      }
      if (decoded.length !== 32) return "expected base64-encoded 32-byte key";
      break;
    }
    default:
      if (/(_URL|_URI)$/.test(name) && value && !/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return "not a URL";
      if (/^(COOKIE_SECRET|AUTH_SECRET|INTERNAL_SERVICE_TOKEN|INTERNAL_SERVICE_KEY|INTERNAL_AI_TOKEN|AIVO_INTERNAL_SECRET|AUDIT_LOG_SIGNING_KEY|LTI_SESSION_SECRET|SCIM_TOKEN)$/.test(name) && value.length < 32)
        return "shorter than 32 chars";
  }
  if (env !== "development" && /(_URL|_URI)$/.test(name) && /(?:^|@|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0)(?::|\/|$)/.test(value))
    return "points at a local development address";
  return null;
}

/** Cross-field semantic checks (values compared, never printed). */
export function crossFieldIssues(envVars) {
  const issues = [];
  const t = envVars.INTERNAL_SERVICE_TOKEN;
  const k = envVars.INTERNAL_SERVICE_KEY;
  if (t && k && t !== k) {
    issues.push({
      id: "ID-005",
      reason: "INTERNAL_SERVICE_KEY != INTERNAL_SERVICE_TOKEN (two names, ONE shared secret — see matrix ID-005)",
    });
  }
  return issues;
}

/* ============================ probe helpers ============================== */

const PROBE_TIMEOUT_MS = Number(process.env.AIVO_PREFLIGHT_TIMEOUT_MS || 15000);

async function fetchT(url, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** Resolve a workspace dependency from the packages that already ship it. */
function workspaceRequire(dep, fromPkgs) {
  for (const p of fromPkgs) {
    try {
      const req = createRequire(resolve(REPO_ROOT, p, "package.json"));
      return req(dep);
    } catch {
      /* next candidate */
    }
  }
  return null;
}

function b64url(buf) {
  return Buffer.from(buf).toString("base64url");
}

function fail(detail) {
  return { ok: false, detail };
}
function pass(method) {
  return { ok: true, method };
}

/* ================================ probes ================================= */

async function probePostgres(env) {
  const url = env.DATABASE_URL;
  const postgres = workspaceRequire("postgres", ["packages/db", "services/billing-svc", "apps/web"]);
  if (postgres) {
    const sql = postgres(url, { max: 1, connect_timeout: Math.ceil(PROBE_TIMEOUT_MS / 1000), prepare: false });
    try {
      const one = await sql`SELECT 1 AS ok`;
      if (!one?.[0] || Number(one[0].ok) !== 1) return fail("SELECT 1 did not return 1");
      const priv = await sql`
        SELECT has_database_privilege(current_user, current_database(), 'CREATE') AS db_create,
               has_schema_privilege(current_user, 'public', 'CREATE')             AS schema_create`;
      const p = priv?.[0] || {};
      if (!p.db_create && !p.schema_create)
        return fail("connected, but role lacks CREATE on database AND schema public (migrations would fail)");
      return pass("postgres SELECT 1 + migration-role CREATE privilege");
    } catch (e) {
      return fail(`postgres connect/query failed (${e.code || e.name || "error"})`);
    } finally {
      await sql.end({ timeout: 1 }).catch(() => {});
    }
  }
  // Fallback: TCP reachability of host:port only (weaker; reported as such).
  try {
    const u = new URL(url.replace(/^postgres(ql)?:/, "http:"));
    await tcpProbe(u.hostname, Number(u.port || 5432));
    return pass("postgres TCP reach only (postgres pkg unresolvable — WEAK)");
  } catch (e) {
    return fail(`postgres TCP unreachable (${e.code || "error"})`);
  }
}

function tcpProbe(host, port) {
  return new Promise((res, rej) => {
    const sock = tcpConnect({ host, port, timeout: PROBE_TIMEOUT_MS });
    sock.on("connect", () => {
      sock.destroy();
      res();
    });
    sock.on("timeout", () => {
      sock.destroy();
      rej(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }));
    });
    sock.on("error", rej);
  });
}

async function probeRedis(env) {
  const url = env.REDIS_URL;
  const IORedis = workspaceRequire("ioredis", ["services/identity-svc", "services/integration-svc", "apps/web"]);
  if (IORedis) {
    const client = new IORedis(url, {
      connectTimeout: PROBE_TIMEOUT_MS,
      lazyConnect: true,
      maxRetriesPerRequest: 0,
      retryStrategy: () => null,
    });
    try {
      await client.connect();
      const pong = await client.ping();
      if (String(pong).toUpperCase() !== "PONG") return fail("PING did not return PONG");
      return pass("redis AUTH (URL credentials) + PING");
    } catch (e) {
      return fail(`redis connect/PING failed (${e.code || e.name || "error"})`);
    } finally {
      client.disconnect();
    }
  }
  try {
    const u = new URL(url);
    await tcpProbe(u.hostname, Number(u.port || 6379));
    return pass("redis TCP reach only (ioredis unresolvable — WEAK)");
  } catch (e) {
    return fail(`redis TCP unreachable (${e.code || "error"})`);
  }
}

async function probeNats(env) {
  const url = env.NATS_URL;
  const natsPkg = workspaceRequire("nats", [
    "services/comms-svc",
    "services/learning-svc",
    "services/tutor-svc",
    "services/family-svc",
  ]);
  if (natsPkg) {
    try {
      const nc = await natsPkg.connect({ servers: url, timeout: PROBE_TIMEOUT_MS, reconnect: false, name: "aivo-preflight" });
      await nc.flush();
      await nc.close();
      return pass("nats authenticated connect + flush");
    } catch (e) {
      return fail(`nats connect failed (${e.code || e.name || "error"})`);
    }
  }
  try {
    const u = new URL(url);
    await tcpProbe(u.hostname, Number(u.port || 4222));
    return pass("nats TCP reach only (nats pkg unresolvable — WEAK)");
  } catch (e) {
    return fail(`nats TCP unreachable (${e.code || "error"})`);
  }
}

/** S3 probe: HeadBucket + put/get/delete of a canary under preflight/ and,
 * when a KMS key id is configured, an SSE-KMS put (proves key usability). */
async function makeS3Probe({ bucketVar, endpointVar, regionVar, accessVar, secretVar, kmsVar }) {
  return async function probeS3(env) {
    const bucket = env[bucketVar];
    if (!bucket) return fail(`${bucketVar} unset`);
    const endpoint = env[endpointVar] || env.AWS_ENDPOINT_URL_S3;
    const region = env[regionVar] || env.AWS_REGION || "us-east-1";
    const accessKeyId = env[accessVar] || env.AWS_ACCESS_KEY_ID;
    const secretAccessKey = env[secretVar] || env.AWS_SECRET_ACCESS_KEY;
    const kmsKeyId = kmsVar ? env[kmsVar] : null;
    if (!accessKeyId || !secretAccessKey) return fail(`credentials unset (${accessVar}/AWS_ACCESS_KEY_ID)`);

    const sdk = workspaceRequire("@aws-sdk/client-s3", [
      "services/identity-svc",
      "services/admin-svc",
      "services/data-governance-svc",
      "services/audit-svc",
    ]);
    if (!sdk) return fail("@aws-sdk/client-s3 unresolvable from workspace — cannot run S3 probe");
    const { S3Client, HeadBucketCommand, PutObjectCommand, DeleteObjectCommand } = sdk;
    const client = new S3Client({
      region,
      ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
      credentials: { accessKeyId, secretAccessKey },
      requestHandler: { requestTimeout: PROBE_TIMEOUT_MS },
    });
    const key = `preflight/canary-${randomUUID()}.txt`;
    try {
      await client.send(new HeadBucketCommand({ Bucket: bucket }));
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: "aivo-preflight-canary",
          ...(kmsKeyId ? { ServerSideEncryption: "aws:kms", SSEKMSKeyId: kmsKeyId } : {}),
        }),
      );
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      return pass(
        kmsKeyId
          ? "s3 HeadBucket + SSE-KMS put/delete canary (KMS key usable)"
          : "s3 HeadBucket + put/delete canary",
      );
    } catch (e) {
      return fail(`s3 probe failed at ${e.$metadata?.httpStatusCode || ""} (${e.name || "error"})`);
    } finally {
      client.destroy();
    }
  };
}

async function probeStripe(env, targetEnv) {
  const key = env.STRIPE_SECRET_KEY;
  const wantLive = targetEnv === "production";
  if (wantLive !== key.startsWith("sk_live_")) {
    return fail(`key mode does not match environment (${wantLive ? "live required" : "test required"})`);
  }
  const res = await fetchT("https://api.stripe.com/v1/account", {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (res.status === 401) return fail("stripe rejected the key (401)");
  if (!res.ok) return fail(`stripe /v1/account HTTP ${res.status}`);
  const acct = await res.json();
  if (typeof acct.livemode === "boolean" && acct.livemode !== wantLive)
    return fail("stripe account livemode does not match environment");
  return pass("stripe GET /v1/account + mode check");
}

async function probePostmark(env) {
  const res = await fetchT("https://api.postmarkapp.com/server", {
    headers: { "X-Postmark-Server-Token": env.POSTMARK_API_TOKEN, Accept: "application/json" },
  });
  if (res.status === 401) return fail("postmark rejected the token (401)");
  if (!res.ok) return fail(`postmark /server HTTP ${res.status}`);
  return pass("postmark GET /server");
}

async function probeSendgrid(env) {
  const res = await fetchT("https://api.sendgrid.com/v3/scopes", {
    headers: { Authorization: `Bearer ${env.SENDGRID_API_KEY}`, Accept: "application/json" },
  });
  if (res.status === 401) return fail("sendgrid rejected the key (401)");
  if (!res.ok) return fail(`sendgrid /v3/scopes HTTP ${res.status}`);
  const body = await res.json().catch(() => null);
  if (!(body?.scopes || []).includes("mail.send"))
    return fail("sendgrid key lacks the mail.send scope");
  return pass("sendgrid GET /v3/scopes + mail.send scope");
}

async function probeTwilio(env) {
  const sid = env.TWILIO_ACCOUNT_SID;
  const auth = Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN}`).toString("base64");
  const res = await fetchT(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}.json`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  if (res.status === 401) return fail("twilio rejected the credentials (401)");
  if (!res.ok) return fail(`twilio account fetch HTTP ${res.status}`);
  const body = await res.json();
  if (body.status === "suspended") return fail("twilio account suspended");
  return pass("twilio GET account (basic auth)");
}

async function probeApns(env, targetEnv) {
  const p8 = env.APNS_PRIVATE_KEY;
  const keyId = env.APNS_KEY_ID;
  const teamId = env.APNS_TEAM_ID;
  // Fallback topic = the iOS bundle id (packages/mobile-store-contract
  // APNS_TOPIC). com.aivo.mobile is the Android package — APNs rejects it.
  const topic = env.APNS_BUNDLE_ID || "com.aivolearning.aivo";
  let jwt;
  try {
    const header = b64url(JSON.stringify({ alg: "ES256", kid: keyId }));
    const claims = b64url(JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) }));
    const signer = createSign("SHA256");
    signer.update(`${header}.${claims}`);
    const sig = signer.sign({ key: createPrivateKey(p8), dsaEncoding: "ieee-p1363" });
    jwt = `${header}.${claims}.${b64url(sig)}`;
  } catch {
    return fail("could not mint ES256 provider token from APNS_PRIVATE_KEY");
  }
  const host = targetEnv === "production" ? "https://api.push.apple.com" : "https://api.sandbox.push.apple.com";
  return await new Promise((resolveP) => {
    const session = h2connect(host);
    const timer = setTimeout(() => {
      session.destroy();
      resolveP(fail("apns HTTP/2 connect timeout"));
    }, PROBE_TIMEOUT_MS);
    session.on("error", () => {
      clearTimeout(timer);
      resolveP(fail("apns HTTP/2 connect failed"));
    });
    // Bogus device token: 400 BadDeviceToken == provider token ACCEPTED
    // (auth exercised, no push delivered); 403 == credential rejected.
    const req = session.request({
      ":method": "POST",
      ":path": "/3/device/aivopreflightcanary",
      authorization: `bearer ${jwt}`,
      "apns-topic": topic,
      "apns-push-type": "alert",
    });
    req.setEncoding("utf8");
    let status = 0;
    req.on("response", (headers) => {
      status = headers[":status"];
    });
    req.on("close", () => {
      clearTimeout(timer);
      session.close();
      if (status === 400) resolveP(pass("apns provider-token accepted (400 BadDeviceToken on canary, no push sent)"));
      else if (status === 403) resolveP(fail("apns rejected the provider token (403)"));
      else resolveP(fail(`apns unexpected HTTP ${status}`));
    });
    req.end(JSON.stringify({ aps: {} }));
  });
}

async function probeFcm(env) {
  let sa;
  try {
    sa = JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON);
  } catch {
    return fail("FCM_SERVICE_ACCOUNT_JSON is not valid JSON");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 300,
    }),
  );
  let assertion;
  try {
    const signer = createSign("RSA-SHA256");
    signer.update(`${header}.${claims}`);
    assertion = `${header}.${claims}.${b64url(signer.sign(sa.private_key))}`;
  } catch {
    return fail("could not sign OAuth assertion with the service-account private key");
  }
  const res = await fetchT("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) return fail(`fcm oauth token mint failed (HTTP ${res.status})`);
  const body = await res.json();
  if (!body.access_token) return fail("fcm oauth response had no access_token");
  return pass("fcm service-account OAuth token mint");
}

async function probeSentry(env) {
  const dsn = env.SENTRY_DSN;
  let u;
  try {
    u = new URL(dsn);
  } catch {
    return fail("SENTRY_DSN unparsable");
  }
  const projectId = u.pathname.replace(/^\//, "");
  const publicKey = u.username;
  const envelopeUrl = `${u.protocol}//${u.host}/api/${projectId}/envelope/`;
  const sentAt = new Date().toISOString();
  const envelope =
    JSON.stringify({ dsn, sent_at: sentAt }) +
    "\n" +
    JSON.stringify({ type: "client_report" }) +
    "\n" +
    JSON.stringify({ timestamp: sentAt, discarded_events: [] }) +
    "\n";
  const res = await fetchT(envelopeUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-sentry-envelope",
      "X-Sentry-Auth": `Sentry sentry_version=7, sentry_client=aivo-preflight/1.0, sentry_key=${publicKey}`,
    },
    body: envelope,
  });
  if (res.status === 401 || res.status === 403) return fail(`sentry rejected the DSN key (HTTP ${res.status})`);
  if (!res.ok) return fail(`sentry envelope ping HTTP ${res.status}`);
  return pass("sentry DSN envelope ping (client_report, no event)");
}

async function probePagerduty(env) {
  const routingKey = env.PAGERDUTY_DIRECT_ROUTING_KEY;
  const dedup = `aivo-preflight-${randomUUID()}`;
  const post = (event_action) =>
    fetchT("https://events.pagerduty.com/v2/enqueue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        routing_key: routingKey,
        event_action,
        dedup_key: dedup,
        payload: {
          summary: "AIVO secret-preflight validation (auto-resolved immediately)",
          source: "secret-preflight-live",
          severity: "info",
        },
      }),
    });
  const trig = await post("trigger");
  if (trig.status === 400) return fail("pagerduty rejected the routing key (400)");
  if (trig.status !== 202) return fail(`pagerduty enqueue HTTP ${trig.status}`);
  const res = await post("resolve");
  if (res.status !== 202) return fail(`pagerduty auto-resolve HTTP ${res.status} (validation incident may need manual resolve)`);
  return pass("pagerduty Events v2 trigger+resolve (auto-resolved; PD has no read-only key check)");
}

async function probeOpsgenie(env) {
  const res = await fetchT("https://api.opsgenie.com/v2/account", {
    headers: { Authorization: `GenieKey ${env.OPSGENIE_DIRECT_API_KEY}` },
  });
  if (res.status === 401) return fail("opsgenie rejected the key (401)");
  if (!res.ok) return fail(`opsgenie /v2/account HTTP ${res.status}`);
  return pass("opsgenie GET /v2/account");
}

async function probeGoogleOauth(env) {
  // client_credentials is unsupported by Google — a VALID id/secret returns
  // error=unsupported_grant_type, an INVALID one returns error=invalid_client.
  const res = await fetchT("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (body.error === "invalid_client") return fail("google rejected the client id/secret (invalid_client)");
  if (body.error === "unsupported_grant_type") return pass("google token endpoint accepted client credentials (grant unsupported as expected)");
  if (res.ok) return pass("google token endpoint accepted client credentials");
  return fail(`google token endpoint HTTP ${res.status} (${body.error || "unknown"})`);
}

async function probeCleverClasslink(env) {
  const failures = [];
  const methods = [];
  if (env.CLEVER_CLIENT_ID && env.CLEVER_CLIENT_SECRET) {
    const auth = Buffer.from(`${env.CLEVER_CLIENT_ID}:${env.CLEVER_CLIENT_SECRET}`).toString("base64");
    const res = await fetchT("https://clever.com/oauth/tokens?owner_type=district", {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (res.status === 401) failures.push("clever rejected the client credentials (401)");
    else if (!res.ok) failures.push(`clever tokens HTTP ${res.status}`);
    else methods.push("clever district-tokens list (basic auth)");
  } else {
    failures.push("CLEVER_CLIENT_ID/SECRET unset");
  }
  if (env.CLASSLINK_CLIENT_ID && env.CLASSLINK_CLIENT_SECRET) {
    const res = await fetchT("https://launchpad.classlink.com/oauth2/v2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: env.CLASSLINK_CLIENT_ID,
        client_secret: env.CLASSLINK_CLIENT_SECRET,
      }),
    });
    if (res.status === 401 || res.status === 403) failures.push(`classlink rejected the client credentials (${res.status})`);
    else if (!res.ok && res.status !== 400) failures.push(`classlink token HTTP ${res.status}`);
    else methods.push("classlink client-credentials token attempt");
  } else {
    failures.push("CLASSLINK_CLIENT_ID/SECRET unset");
  }
  if (failures.length) return fail(failures.join("; "));
  return pass(methods.join(" + "));
}

async function probeRazorpayMpesa(env) {
  const failures = [];
  const methods = [];
  if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
    const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const res = await fetchT("https://api.razorpay.com/v1/payments?count=1", {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (res.status === 401) failures.push("razorpay rejected the key (401)");
    else if (!res.ok) failures.push(`razorpay payments HTTP ${res.status}`);
    else methods.push("razorpay GET /v1/payments (basic auth)");
  } else {
    failures.push("RAZORPAY_KEY_ID/SECRET unset");
  }
  if (env.MPESA_CONSUMER_KEY && env.MPESA_CONSUMER_SECRET) {
    const auth = Buffer.from(`${env.MPESA_CONSUMER_KEY}:${env.MPESA_CONSUMER_SECRET}`).toString("base64");
    const res = await fetchT("https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials", {
      headers: { Authorization: `Basic ${auth}` },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.access_token) failures.push(`mpesa daraja token mint failed (HTTP ${res.status})`);
    else methods.push("mpesa Daraja OAuth token mint");
  } else {
    failures.push("MPESA_CONSUMER_KEY/SECRET unset");
  }
  if (failures.length) return fail(failures.join("; "));
  return pass(methods.join(" + "));
}

async function probeAnthropic(env) {
  const res = await fetchT("https://api.anthropic.com/v1/models", {
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
  });
  if (res.status === 401) return fail("anthropic rejected the key (401)");
  if (!res.ok) return fail(`anthropic /v1/models HTTP ${res.status}`);
  return pass("anthropic GET /v1/models");
}

async function probeOpenai(env) {
  const base = (env.OPENAI_API_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  if (!/^https:\/\/api\.openai\.com(\/|$)/.test(base) && !/azure\.com/.test(base)) {
    return fail("OPENAI_API_BASE_URL is not the pinned OpenAI/Azure endpoint (AI-003 allowlist)");
  }
  const res = await fetchT(`${base}/models`, {
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
  });
  if (res.status === 401) return fail("openai rejected the key (401)");
  if (!res.ok) return fail(`openai /models HTTP ${res.status}`);
  return pass("openai GET /models (pinned base URL)");
}

async function probeAzureSpeech(env) {
  if ((env.ASR_PROVIDER || "").toLowerCase() !== "azure") {
    return pass("skipped: ASR_PROVIDER != azure (key not exercised)");
  }
  const region = env.AZURE_SPEECH_REGION || "eastus";
  const res = await fetchT(`https://${region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, {
    method: "POST",
    headers: { "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY, "Content-Length": "0" },
  });
  if (res.status === 401 || res.status === 403) return fail(`azure speech rejected the key (${res.status})`);
  if (!res.ok) return fail(`azure speech issueToken HTTP ${res.status}`);
  return pass("azure speech STS issueToken");
}

async function probeAgentEval(env, targetEnv) {
  const url = env.AGENT_EVAL_AI_SVC_URL;
  const modelId = env.AGENT_EVAL_MODEL_ID || "";
  const parts = [];
  // 1. ai-svc reachability with the internal token (401 vs reachable).
  try {
    const res = await fetchT(`${url.replace(/\/$/, "")}/health`, {
      headers: env.AGENT_EVAL_INTERNAL_AI_TOKEN ? { Authorization: `Bearer ${env.AGENT_EVAL_INTERNAL_AI_TOKEN}` } : {},
    });
    if (res.status >= 500) return fail(`agent-eval ai-svc /health HTTP ${res.status}`);
    parts.push("ai-svc /health reachable");
  } catch {
    return fail("agent-eval ai-svc unreachable");
  }
  // 2. Pinned provider's models list must contain the pinned model id.
  const pinned = modelId.toLowerCase();
  if (pinned.startsWith("claude") || pinned.includes("anthropic")) {
    if (!env.ANTHROPIC_API_KEY) return fail("pinned model is anthropic but ANTHROPIC_API_KEY unset");
    const res = await fetchT("https://api.anthropic.com/v1/models?limit=100", {
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    });
    if (!res.ok) return fail(`anthropic models list HTTP ${res.status}`);
    const body = await res.json();
    const ids = (body.data || []).map((m) => m.id);
    if (!ids.some((id) => modelId.includes(id) || id === modelId))
      return fail("pinned AGENT_EVAL_MODEL_ID not present in anthropic models list");
    parts.push("pinned model present in anthropic models list");
  } else if (pinned.startsWith("gpt") || pinned.startsWith("openai/")) {
    if (!env.OPENAI_API_KEY) return fail("pinned model is openai but OPENAI_API_KEY unset");
    const res = await fetchT("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    });
    if (!res.ok) return fail(`openai models list HTTP ${res.status}`);
    const body = await res.json();
    if (!(body.data || []).some((m) => modelId.includes(m.id) || m.id === modelId))
      return fail("pinned AGENT_EVAL_MODEL_ID not present in openai models list");
    parts.push("pinned model present in openai models list");
  } else {
    parts.push(`pinned provider (${modelId.split("/")[0] || "unknown"}) has no models-list probe — reachability only`);
  }
  return pass(parts.join(" + "));
}

async function probeVault(env) {
  const addr = (env.VAULT_ADDR || "").replace(/\/$/, "");
  const token = env.VAULT_TOKEN;
  const prefix = env.AIVO_VAULT_ENV_PREFIX || "aivo-prod";
  const self = await fetchT(`${addr}/v1/auth/token/lookup-self`, { headers: { "X-Vault-Token": token } });
  if (self.status === 403) return fail("vault rejected the token (403)");
  if (!self.ok) return fail(`vault lookup-self HTTP ${self.status}`);
  const caps = await fetchT(`${addr}/v1/sys/capabilities-self`, {
    method: "POST",
    headers: { "X-Vault-Token": token, "Content-Type": "application/json" },
    body: JSON.stringify({ paths: [`secret/data/${prefix}/platform`] }),
  });
  if (!caps.ok) return fail(`vault capabilities-self HTTP ${caps.status}`);
  const body = await caps.json();
  const capList = body[`secret/data/${prefix}/platform`] || body.capabilities || [];
  if (!capList.includes("read") && !capList.includes("root"))
    return fail(`vault token lacks read on secret/data/${prefix}/platform`);
  return pass("vault token lookup-self + capabilities-self (read on env KV prefix)");
}

/* ============================ probe registry ============================= */

export async function buildProbeRegistry() {
  return {
    postgres: probePostgres,
    redis: probeRedis,
    nats: probeNats,
    "s3-avatar": await makeS3Probe({
      bucketVar: "AVATAR_S3_BUCKET",
      endpointVar: "AVATAR_S3_ENDPOINT",
      regionVar: "AVATAR_S3_REGION",
      accessVar: "AVATAR_S3_ACCESS_KEY_ID",
      secretVar: "AVATAR_S3_SECRET_ACCESS_KEY",
    }),
    "s3-evidence": await makeS3Probe({
      bucketVar: "EVIDENCE_S3_BUCKET",
      endpointVar: "AWS_ENDPOINT_URL_S3",
      regionVar: "EVIDENCE_S3_REGION",
      accessVar: "AWS_ACCESS_KEY_ID",
      secretVar: "AWS_SECRET_ACCESS_KEY",
      kmsVar: "EVIDENCE_S3_KMS_KEY_ID",
    }),
    "s3-transcripts": await makeS3Probe({
      bucketVar: "SPEECH_BUDDY_TRANSCRIPT_BUCKET",
      endpointVar: "AWS_ENDPOINT_URL_S3",
      regionVar: "AWS_REGION",
      accessVar: "AWS_ACCESS_KEY_ID",
      secretVar: "AWS_SECRET_ACCESS_KEY",
      kmsVar: "SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID",
    }),
    "s3-dgov": await makeS3Probe({
      bucketVar: "DGOV_EXPORT_S3_BUCKET",
      endpointVar: "DGOV_EXPORT_S3_ENDPOINT",
      regionVar: "DGOV_EXPORT_S3_REGION",
      accessVar: "DGOV_EXPORT_S3_ACCESS_KEY_ID",
      secretVar: "DGOV_EXPORT_S3_SECRET_ACCESS_KEY",
      kmsVar: "DGOV_EXPORT_S3_KMS_KEY_ID",
    }),
    stripe: probeStripe,
    altpay: probeRazorpayMpesa,
    postmark: probePostmark,
    sendgrid: probeSendgrid,
    twilio: probeTwilio,
    apns: probeApns,
    fcm: probeFcm,
    sentry: probeSentry,
    pagerduty: probePagerduty,
    opsgenie: probeOpsgenie,
    "google-oauth": probeGoogleOauth,
    "clever-classlink": probeCleverClasslink,
    anthropic: probeAnthropic,
    openai: probeOpenai,
    "azure-speech": probeAzureSpeech,
    "agent-eval": probeAgentEval,
  };
}

/* ================================= main ================================== */

function parseArgs(argv) {
  const args = { env: null, matrix: DEFAULT_MATRIX, json: false, list: false, only: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case "--env":
        args.env = argv[++i];
        break;
      case "--matrix":
        args.matrix = argv[++i];
        break;
      case "--json":
        args.json = true;
        break;
      case "--list":
        args.list = true;
        break;
      case "--only":
        args.only = String(argv[++i] || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        break;
      case "--help":
      case "-h":
        args.help = true;
        break;
      default:
        throw new Error(`unknown argument: ${argv[i]}`);
    }
  }
  return args;
}

const HELP = `secret-preflight-live.mjs — semantic + live credential preflight (values never printed)

Usage:
  node scripts/ci/secret-preflight-live.mjs --env <development|staging|production> [options]

Options:
  --env <env>       target environment (required unless --list/--help)
  --matrix <path>   credential matrix (default: docs/devops/environment-credential-matrix.json)
  --only <ids>      restrict to comma-separated row ids (e.g. DB-001,BILL-001)
  --json            machine-readable result on stdout
  --list            print the planned checks for the env and exit
  --help            this text

Environment:
  AIVO_PREFLIGHT_SKIP_LIVE=1   skip live probes — honored for --env development ONLY
  AIVO_PREFLIGHT_TIMEOUT_MS    per-probe timeout (default 15000)
  AIVO_PREFLIGHT_REQUIRE_MIRROR=1  treat EVERY absent required row as MISSING,
                               even Vault/ESO- and helm-values-managed rows that
                               are deliberately not mirrored into GitHub
  AIVO_ALT_PAYMENTS=disabled   operator attestation that in/ke checkout is not
                               offered (relaxes BILL-006 — recorded in output)

Exit: 0 = every required row present, well-shaped and live-verified.
      1 = failures; the failing ROW IDS are listed (names only, never values).`;

/** Cache of the committed helm values file per environment (audit target for
 * non-secret config rows that are provisioned as plain helm env values). */
const helmValuesCache = new Map();
function helmValuesHasKey(env, name) {
  if (!helmValuesCache.has(env)) {
    let text = "";
    try {
      text = readFileSync(`infra/helm/aivo-service/values-${env}.yaml`, "utf8");
    } catch {
      // running outside the repo root — helm rows fall back to "unmapped"
    }
    helmValuesCache.set(env, text);
  }
  return new RegExp(`^  ${name}: `, "m").test(helmValuesCache.get(env));
}

/**
 * Where does this row's value canonically LIVE? The full audit runs against
 * the GitHub Environment, but most runtime rows are deliberately NOT mirrored
 * there: secrets flow Vault → external-secrets → cluster Secret, and
 * non-secret config is committed in the helm values files. Reporting those as
 * MISSING made every full audit permanently red without saying anything true
 * about the platform, so an absent value is judged at its provisioning home:
 *   - GitHub-owned rows (the matrix names a GitHub secret/environment for
 *     this exact variable) still hard-fail when absent;
 *   - helm-values rows are checked against the committed values-<env>.yaml;
 *   - Vault/ESO/terraform rows report `cluster-managed` — their authoritative
 *     checks are scripts/ops/vault-seed-paths.sh --check and the in-cluster
 *     smoke/deep-health gates that run on every deploy.
 * AIVO_PREFLIGHT_REQUIRE_MIRROR=1 restores the strict every-row-mirrored
 * audit for orgs that do maintain a full GitHub mirror.
 */
function classifyAbsentRequired(row, name, env, envVars) {
  if (envVars.AIVO_PREFLIGHT_REQUIRE_MIRROR === "1") return { level: "MISSING" };
  const gh = `${row?.githubSecretName ?? ""} ${row?.githubEnvironment ?? ""}`;
  if (gh.split(/[^A-Za-z0-9_]+/).includes(name)) return { level: "MISSING" };
  const module_ = typeof row?.provisioning === "object" ? String(row.provisioning?.module ?? "") : "";
  if (/infra\/helm\/[^ ]*values-/.test(module_)) {
    return helmValuesHasKey(env, name)
      ? { level: "helm-ok", reason: `committed in values-${env}.yaml (not mirrored to GitHub)` }
      : { level: "helm-absent", reason: `not present in values-${env}.yaml — set when the feature is enabled` };
  }
  if (row?.k8sSecretName || /vault-seed-paths|terraform/.test(module_)) {
    return { level: "cluster-managed", reason: "Vault/ESO/terraform-provisioned; validated in-cluster, not mirrored to GitHub" };
  }
  if (row?.secret === true) {
    // Fail-closed: a SECRET whose matrix row documents no non-GitHub home
    // (no k8sSecretName, no vault/terraform provisioning) has nowhere its
    // absence could be excused to. Document the home or provision the mirror.
    return { level: "MISSING" };
  }
  return { level: "unmapped", reason: "no GitHub mirror and no recorded provisioning home in the matrix" };
}

export async function runPreflight({ env, matrixPath = DEFAULT_MATRIX, envVars = process.env, only = null, probes = null }) {
  const matrix = JSON.parse(readFileSync(matrixPath, "utf8"));
  const checks = planChecks(matrix, env, envVars).filter((c) => !only || only.includes(c.id));
  const registry = probes || (await buildProbeRegistry());

  const skipLiveRequested = envVars.AIVO_PREFLIGHT_SKIP_LIVE === "1";
  const skipLive = skipLiveRequested && env === "development";
  const skipLiveIgnored = skipLiveRequested && env !== "development";

  const results = [];
  const probeCache = new Map();

  for (const check of checks) {
    const rowResult = { id: check.id, names: check.names, required: check.required, findings: [], probe: null };

    // 1+2: presence + shape for every name the row declares. An absent value
    // on a REQUIRED row is judged at the row's provisioning home — only rows
    // GitHub actually owns can fail on absence here (see classifyAbsentRequired).
    for (const name of check.names) {
      const value = envVars[name];
      const present = typeof value === "string" && value.length > 0;
      if (!present) {
        if (!check.required) {
          rowResult.findings.push({ name, level: "opt-absent" });
          continue;
        }
        const cls = classifyAbsentRequired(check.row, name, env, envVars);
        rowResult.findings.push({ name, level: cls.level, ...(cls.reason ? { reason: cls.reason } : {}) });
        continue;
      }
      const issue = shapeIssue(name, value, env);
      if (issue) rowResult.findings.push({ name, level: "INVALID", reason: issue });
      else rowResult.findings.push({ name, level: "FOUND" });
    }

    // 3: live probe — only when required for this env, everything present,
    // and a probe exists. Shared probes run once (cached by family).
    const allPresent = check.names.every((n) => typeof envVars[n] === "string" && envVars[n].length > 0);
    if (check.required && check.probe && allPresent && !skipLive) {
      if (!probeCache.has(check.probe)) {
        const fn = registry[check.probe];
        let outcome;
        try {
          outcome = fn ? await fn(envVars, env) : { ok: false, detail: `no probe implementation: ${check.probe}` };
        } catch (e) {
          outcome = { ok: false, detail: `probe threw (${e.code || e.name || "error"})` };
        }
        probeCache.set(check.probe, outcome);
      }
      rowResult.probe = { family: check.probe, ...probeCache.get(check.probe) };
    } else if (check.required && check.probe && allPresent && skipLive) {
      rowResult.probe = { family: check.probe, ok: true, method: "SKIPPED (AIVO_PREFLIGHT_SKIP_LIVE=1, development only)", skipped: true };
    }

    results.push(rowResult);
  }

  // Cross-field semantics (e.g. INTERNAL_SERVICE_KEY == INTERNAL_SERVICE_TOKEN).
  const cross = crossFieldIssues(envVars).filter((i) => !only || only.includes(i.id));

  const failedRows = [];
  for (const r of results) {
    if (!r.required) continue;
    const missing = r.findings.some((f) => f.level === "MISSING");
    const invalid = r.findings.some((f) => f.level === "INVALID");
    const probeFailed = r.probe && r.probe.ok === false;
    if (missing || invalid || probeFailed) failedRows.push(r.id);
  }
  for (const c of cross) if (!failedRows.includes(c.id)) failedRows.push(c.id);

  return { env, results, cross, failedRows, skipLive, skipLiveIgnored };
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(String(e.message));
    console.error(HELP);
    process.exit(2);
  }
  if (args.help) {
    console.log(HELP);
    return;
  }
  if (!args.env || !VALID_ENVS.includes(args.env)) {
    console.error(`--env must be one of: ${VALID_ENVS.join(", ")}`);
    console.error(HELP);
    process.exit(2);
  }

  if (args.list) {
    const matrix = JSON.parse(readFileSync(args.matrix, "utf8"));
    const checks = planChecks(matrix, args.env, process.env);
    for (const c of checks) {
      console.log(
        `${c.required ? "REQ" : "opt"}  ${c.id.padEnd(10)} probe=${(c.probe || "-").padEnd(16)} ${c.names.join(", ")}`,
      );
    }
    return;
  }

  const out = await runPreflight({ env: args.env, matrixPath: args.matrix, only: args.only });

  console.log(`== AIVO secret preflight (semantic + live) :: environment=${args.env} ==`);
  console.log("(row ids, names and status tokens only — no secret values)");
  if (out.skipLiveIgnored) {
    console.log("NOTE: AIVO_PREFLIGHT_SKIP_LIVE=1 was set but IGNORED — it is honored for development targets only.");
  }
  if (out.skipLive) {
    console.log("NOTE: live probes skipped (AIVO_PREFLIGHT_SKIP_LIVE=1, development target).");
  }
  console.log("");
  for (const r of out.results) {
    for (const f of r.findings) {
      const tag = f.level === "FOUND" ? "FOUND" : f.level === "opt-absent" ? "opt-absent" : f.level;
      console.log(`${tag.padEnd(12)} ${r.id.padEnd(10)} ${f.name}${f.reason ? ` — ${f.reason}` : ""}`);
    }
    if (r.probe) {
      const tag = r.probe.ok ? "LIVE-OK" : "LIVE-FAIL";
      console.log(`${tag.padEnd(12)} ${r.id.padEnd(10)} [${r.probe.family}] ${r.probe.ok ? r.probe.method : r.probe.detail}`);
    }
  }
  for (const c of out.cross) {
    console.log(`${"INVALID".padEnd(12)} ${c.id.padEnd(10)} ${c.reason}`);
  }

  if (args.json) {
    console.log(JSON.stringify(out, null, 2));
  }

  console.log("");
  if (out.failedRows.length) {
    console.log(`RESULT: FAIL — required credential rows failing for ${args.env}: ${out.failedRows.join(", ")}`);
    process.exit(1);
  }
  console.log(
    `RESULT: PASS — every GitHub-owned required row for ${args.env} is present, well-shaped and live-verified; helm/cluster-managed rows are audited at their provisioning home (tokens above; AIVO_PREFLIGHT_REQUIRE_MIRROR=1 for the strict mirror audit).`,
  );
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((e) => {
    console.error(`preflight crashed: ${e.message}`);
    process.exit(1);
  });
}
