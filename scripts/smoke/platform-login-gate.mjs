#!/usr/bin/env node
/**
 * Platform operator sign-in release gate (admin sign-in outage, 2026-09).
 *
 * The existing smoke proves admin /api/health and host routing answer 200 —
 * neither proves an operator can sign in (production shipped green while
 * every POST /api/auth/login returned an edge 502). This gate drives the
 * REAL BFF on the deployed image, end to end:
 *
 *   for each authorized platform operator fixture (PLATFORM_ADMIN + SUPPORT):
 *     POST /api/auth/login  → 200 JSON {next:"/login/mfa"}, no-store,
 *                             x-request-id, MFA challenge cookie set
 *     POST /api/auth/mfa    → 200 JSON {next:"/platform"} with a TOTP code,
 *                             platform session cookie set
 *     GET  /platform        → 200 HTML with that session (no /login redirect)
 *     POST /api/auth/logout → session revoked (best effort)
 *   district-admin control:
 *     POST /api/auth/login  → 403 JSON ROLE_NOT_AUTHORIZED, no cookies
 *
 * /api/health is fetched only to record the deployment marker; it NEVER
 * counts toward a pass.
 *
 * Reach (one of):
 *   PLATFORM_LOGIN_GATE_BASE_URL   Public/base URL (e.g. https://admin.aivolearning.com).
 *   PROBE_NAMESPACE + kubectl      Otherwise port-forward deploy/${PROBE_DEPLOYMENT}
 *                                  (default web-platform-admin:3000) to
 *                                  127.0.0.1:3200 — a default allowlisted host.
 * Optional:
 *   PLATFORM_LOGIN_GATE_HOST       Host header override (must be allowlisted).
 *   PLATFORM_LOGIN_GATE_LABEL      Environment label for the report (staging|production).
 *   CF_ACCESS_CLIENT_ID/SECRET     Cloudflare Access service token for the public host
 *                                  (deploy-production.yml maps the GitHub secrets
 *                                  PLATFORM_GATE_CF_ACCESS_CLIENT_ID/SECRET). Sent as
 *                                  cf-access-client-id/-secret only when BOTH are set;
 *                                  setting only one is a failure.
 *   PLATFORM_LOGIN_GATE_REQUIRE_CF_ACCESS
 *                                  "true" when the target host sits behind Cloudflare
 *                                  Access (production admin host). The gate then fails
 *                                  before any request unless both service-token values
 *                                  are set, naming the missing GitHub secrets.
 *
 * Cloudflare Access: an unauthenticated runner is stopped at the Access login
 * (a redirect to <team>.cloudflareaccess.com or /cdn-cgi/access/). The gate
 * detects that shape and fails with a message that says so, instead of an
 * opaque "expected 200, got 302". The service token must be listed in a
 * Service Auth policy on the admin Access application; see
 * infra/cloudflare/README.md.
 * Fixtures (dedicated synthetic accounts, TOTP-enrolled; never real people):
 *   PLATFORM_GATE_ADMIN_EMAIL / _PASSWORD / _TOTP_SECRET     role PLATFORM_ADMIN
 *   PLATFORM_GATE_SUPPORT_EMAIL / _PASSWORD / _TOTP_SECRET   role SUPPORT
 *   PLATFORM_GATE_DISTRICT_EMAIL / _PASSWORD                 role DISTRICT_ADMIN
 *
 * Exit 0 only when every check passes. A missing fixture is a failure —
 * waivers live in the calling workflow where they are visible.
 * Never prints passwords, TOTP secrets/codes, cookies or tokens.
 */
import crypto from "node:crypto";
import http from "node:http";
import https from "node:https";
import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const REQUEST_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;
const MFA_CHALLENGE_COOKIE = "aivo_platform_mfa_challenge";
const SESSION_COOKIE = "aivo_platform_session";

// ── TOTP (RFC 6238, SHA-1, 6 digits, 30 s) — no dependency ─────────────────
export function base32Decode(input) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = input.replace(/[\s=-]/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) throw new Error("TOTP secret is not base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function totp(secret, nowMs = Date.now(), { digits = 6, period = 30 } = {}) {
  const key = Buffer.isBuffer(secret) ? secret : base32Decode(secret);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(nowMs / 1000 / period)));
  const mac = crypto.createHmac("sha1", key).update(counter).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const bin = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return String(bin).padStart(digits, "0");
}

// ── HTTP (node:http so a Host override is honoured) ────────────────────────
function request(base, { method, path, body, cookies = {}, hostHeader, extraHeaders = {} }) {
  const url = new URL(path, base);
  const lib = url.protocol === "https:" ? https : http;
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const cookieHeader = Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
  const headers = {
    accept: "application/json",
    ...(payload ? { "content-type": "application/json", "content-length": Buffer.byteLength(payload) } : {}),
    ...(cookieHeader ? { cookie: cookieHeader } : {}),
    ...(hostHeader ? { host: hostHeader } : {}),
    ...extraHeaders,
  };
  return new Promise((resolve, reject) => {
    const req = lib.request(url, { method, headers, timeout: 20_000 }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        const setCookies = {};
        for (const line of res.headers["set-cookie"] ?? []) {
          const [pair] = line.split(";");
          const eq = pair.indexOf("=");
          if (eq > 0) setCookies[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
        }
        let json;
        if (/^application\/json/i.test(res.headers["content-type"] ?? "")) {
          try {
            json = JSON.parse(text);
          } catch {
            json = undefined;
          }
        }
        resolve({ status: res.statusCode ?? 0, headers: res.headers, json, text, setCookies });
      });
    });
    req.on("timeout", () => req.destroy(new Error("request timed out")));
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

/** Status/content-type/request-id summary — never a body or cookie value. */
function shape(res) {
  return `${res.status} ${String(res.headers["content-type"] ?? "-").split(";")[0]} rid=${res.headers["x-request-id"] ?? "-"}` +
    (res.json && typeof res.json.error === "string" ? ` error=${res.json.error}` : "") +
    (res.json && typeof res.json.code === "string" ? ` code=${res.json.code}` : "");
}

function envelopeProblems(res) {
  const p = [];
  if (!/^application\/json/i.test(String(res.headers["content-type"] ?? ""))) p.push("not JSON (edge/HTML response?)");
  if (res.json === undefined) p.push("unparseable JSON");
  if (res.headers["cache-control"] !== "no-store") p.push("missing Cache-Control: no-store");
  const rid = res.headers["x-request-id"];
  if (typeof rid !== "string" || !REQUEST_ID_RE.test(rid)) p.push("missing/invalid x-request-id");
  else if (res.json && res.json.requestId !== rid) p.push("body requestId ≠ x-request-id");
  return p;
}

// ── Cloudflare Access ──────────────────────────────────────────────────────
export const CF_ACCESS_GITHUB_SECRETS = {
  id: "PLATFORM_GATE_CF_ACCESS_CLIENT_ID",
  secret: "PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET",
};

/**
 * Service-token headers for a host behind Cloudflare Access. Returns
 * `{ headers }` or `{ error }`; never echoes a token value.
 */
export function cfAccessHeaders(env) {
  const id = env.CF_ACCESS_CLIENT_ID || "";
  const secret = env.CF_ACCESS_CLIENT_SECRET || "";
  const required = env.PLATFORM_LOGIN_GATE_REQUIRE_CF_ACCESS === "true";
  const missing = [];
  if (!id) missing.push(`CF_ACCESS_CLIENT_ID (GitHub secret ${CF_ACCESS_GITHUB_SECRETS.id})`);
  if (!secret) missing.push(`CF_ACCESS_CLIENT_SECRET (GitHub secret ${CF_ACCESS_GITHUB_SECRETS.secret})`);
  if (missing.length === 0) return { headers: { "cf-access-client-id": id, "cf-access-client-secret": secret } };
  if (missing.length === 1 || required) {
    return {
      error:
        `Cloudflare Access service token not configured: missing ${missing.join(" and ")}. ` +
        "The admin host is behind Cloudflare Access, so an unauthenticated runner stops at the Access login. " +
        "Create a service token (Zero Trust > Access controls > Service credentials), add a Service Auth policy " +
        "that includes it to the admin.aivolearning.com application, and store its Client ID and Client Secret " +
        "in those secrets.",
    };
  }
  return { headers: {} };
}

/** True when the response is Cloudflare Access refusing or redirecting to its login. */
export function isCloudflareAccessBlock(res) {
  const location = String(res.headers?.location ?? "");
  if (res.status >= 300 && res.status < 400 && /\.cloudflareaccess\.com|\/cdn-cgi\/access\//i.test(location)) return true;
  if ((res.status === 401 || res.status === 403) && res.json === undefined) {
    return /cloudflareaccess\.com|\/cdn-cgi\/access\/|Cloudflare Access/i.test(String(res.text ?? ""));
  }
  return false;
}

const ACCESS_BLOCK_MESSAGE =
  "stopped at the Cloudflare Access login: the service token is missing, wrong, revoked, or not included in a " +
  "Service Auth policy on the admin.aivolearning.com Access application";

// ── checks ─────────────────────────────────────────────────────────────────
export async function checkOperator(ctx, label, { email, password, totpSecret }) {
  const steps = [];
  const fail = (step, why, res) => {
    steps.push({ step, ok: false, detail: `${why}${res ? ` [${shape(res)}]` : ""}` });
    return { label, ok: false, steps };
  };
  const call = (opts) => request(ctx.base, { hostHeader: ctx.hostHeader, extraHeaders: ctx.extraHeaders, ...opts });

  const login = await call({ method: "POST", path: "/api/auth/login", body: { email, password } });
  const loginProblems = envelopeProblems(login);
  if (isCloudflareAccessBlock(login)) return fail("password", ACCESS_BLOCK_MESSAGE, login);
  if (login.status !== 200) return fail("password", `expected 200, got ${login.status}`, login);
  if (loginProblems.length) return fail("password", loginProblems.join("; "), login);
  if (login.json.next !== "/login/mfa") return fail("password", "platform operators must be sent to MFA (next=/login/mfa)", login);
  const challenge = login.setCookies[MFA_CHALLENGE_COOKIE];
  if (!challenge) return fail("password", "no MFA challenge cookie issued", login);
  steps.push({ step: "password", ok: true, detail: shape(login) });

  const mfa = await call({
    method: "POST",
    path: "/api/auth/mfa",
    body: { code: totp(totpSecret, ctx.now()) },
    cookies: { [MFA_CHALLENGE_COOKIE]: challenge },
  });
  if (mfa.status !== 200 || mfa.json?.next !== "/platform") return fail("mfa", "expected 200 {next:/platform}", mfa);
  const session = mfa.setCookies[SESSION_COOKIE];
  if (!session) return fail("mfa", "no platform session cookie issued", mfa);
  steps.push({ step: "mfa", ok: true, detail: shape(mfa) });

  const page = await call({ method: "GET", path: "/platform", cookies: { [SESSION_COOKIE]: session }, extraHeaders: { ...ctx.extraHeaders, accept: "text/html" } });
  if (page.status !== 200 || !/^text\/html/i.test(String(page.headers["content-type"] ?? ""))) {
    return fail("session", `GET /platform must render 200 HTML with the session (got ${page.status}${page.headers.location ? ` → ${page.headers.location}` : ""})`, page);
  }
  steps.push({ step: "session", ok: true, detail: `${page.status} /platform rendered` });

  await call({ method: "POST", path: "/api/auth/logout", cookies: { [SESSION_COOKIE]: session } }).catch(() => undefined);
  return { label, ok: true, steps };
}

export async function checkWrongSurface(ctx, label, { email, password }) {
  const res = await request(ctx.base, {
    method: "POST",
    path: "/api/auth/login",
    body: { email, password },
    hostHeader: ctx.hostHeader,
    extraHeaders: ctx.extraHeaders,
  });
  const problems = envelopeProblems(res);
  const issued = [MFA_CHALLENGE_COOKIE, SESSION_COOKIE].filter((c) => res.setCookies[c]);
  const ok = res.status === 403 && res.json?.error === "ROLE_NOT_AUTHORIZED" && problems.length === 0 && issued.length === 0;
  const detail = ok
    ? shape(res)
    : `expected 403 ROLE_NOT_AUTHORIZED with no cookies${problems.length ? `; ${problems.join("; ")}` : ""}${issued.length ? `; issued ${issued.join(",")}` : ""} [${shape(res)}]`;
  return { label, ok, steps: [{ step: "wrong-surface", ok, detail }] };
}

export function readFixtures(env) {
  const missing = [];
  const need = (k) => {
    const v = env[k];
    if (!v) missing.push(k);
    return v ?? "";
  };
  const operators = [
    ["PLATFORM_ADMIN", "PLATFORM_GATE_ADMIN"],
    ["SUPPORT", "PLATFORM_GATE_SUPPORT"],
  ].map(([label, p]) => ({
    label,
    creds: { email: need(`${p}_EMAIL`), password: need(`${p}_PASSWORD`), totpSecret: need(`${p}_TOTP_SECRET`) },
  }));
  const district = { email: need("PLATFORM_GATE_DISTRICT_EMAIL"), password: need("PLATFORM_GATE_DISTRICT_PASSWORD") };
  return { operators, district, missing };
}

export async function runGate(ctx, env) {
  const { operators, district, missing } = readFixtures(env);
  if (missing.length) {
    return { ok: false, results: [], error: `fixtures not provisioned: ${missing.join(", ")}` };
  }
  let marker = "unknown";
  try {
    const health = await request(ctx.base, { method: "GET", path: "/api/health", hostHeader: ctx.hostHeader, extraHeaders: ctx.extraHeaders });
    // A health 200 never counts, but an Access login wall here means no
    // check can reach the app: stop with a message that names the cause.
    if (isCloudflareAccessBlock(health)) {
      return { ok: false, results: [], marker, error: `GET /api/health ${ACCESS_BLOCK_MESSAGE} [${shape(health)}]` };
    }
    if (health.json && typeof health.json.marker === "string") marker = health.json.marker;
  } catch {
    // informational only
  }
  const results = [];
  for (const op of operators) {
    try {
      results.push(await checkOperator(ctx, op.label, op.creds));
    } catch (err) {
      results.push({ label: op.label, ok: false, steps: [{ step: "transport", ok: false, detail: err instanceof Error ? err.message : "error" }] });
    }
  }
  try {
    results.push(await checkWrongSurface(ctx, "DISTRICT_ADMIN (control)", district));
  } catch (err) {
    results.push({ label: "DISTRICT_ADMIN (control)", ok: false, steps: [{ step: "transport", ok: false, detail: err instanceof Error ? err.message : "error" }] });
  }
  return { ok: results.every((r) => r.ok), results, marker };
}

function report(label, base, outcome) {
  const lines = [
    `## Platform operator sign-in gate — ${label}`,
    `Target: ${base} · deployment marker: ${outcome.marker ?? "unknown"} · health 200 is NOT counted`,
    "",
    "| Account | Step | Result | Detail |",
    "|---|---|---|---|",
  ];
  for (const r of outcome.results) {
    for (const s of r.steps) lines.push(`| ${r.label} | ${s.step} | ${s.ok ? "PASS" : "FAIL"} | ${s.detail.replace(/\|/g, "\\|")} |`);
  }
  if (outcome.error) lines.push("", `**FAIL:** ${outcome.error}`);
  lines.push("", `**Verdict: ${outcome.ok ? "PASS" : "FAIL"}**`);
  const text = lines.join("\n");
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

async function main() {
  const label = process.env.PLATFORM_LOGIN_GATE_LABEL || "unlabelled";
  let base = process.env.PLATFORM_LOGIN_GATE_BASE_URL || "";
  const access = cfAccessHeaders(process.env);
  if (access.error) {
    report(label, base || "(port-forward)", { ok: false, results: [], error: access.error });
    process.exitCode = 1;
    return;
  }
  let portForward = null;
  if (!base) {
    const ns = process.env.PROBE_NAMESPACE;
    if (!ns) {
      console.error("FAIL platform-login-gate: set PLATFORM_LOGIN_GATE_BASE_URL or PROBE_NAMESPACE");
      process.exit(1);
    }
    const deployment = process.env.PROBE_DEPLOYMENT || "web-platform-admin";
    const port = process.env.PROBE_PORT || "3000";
    portForward = spawn("kubectl", ["-n", ns, "port-forward", `deploy/${deployment}`, `3200:${port}`], { stdio: ["ignore", "pipe", "pipe"] });
    base = "http://127.0.0.1:3200";
    for (let i = 0; i < 30; i++) {
      try {
        await request(base, { method: "GET", path: "/api/health", hostHeader: process.env.PLATFORM_LOGIN_GATE_HOST });
        break;
      } catch {
        await sleep(1000);
      }
    }
  }
  const extraHeaders = access.headers;
  const ctx = { base, hostHeader: process.env.PLATFORM_LOGIN_GATE_HOST || undefined, extraHeaders, now: () => Date.now() };
  try {
    const outcome = await runGate(ctx, process.env);
    report(label, base, outcome);
    process.exitCode = outcome.ok ? 0 : 1;
  } finally {
    portForward?.kill();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
