#!/usr/bin/env node
/**
 * assert-access-token-authority.mjs — proves, against a BOOTED stack, that
 * the per-request access-token authority check (R7,
 * docs/security/access-token-authority.md) is ON in identity-svc, admin-svc
 * and billing-svc: a signature-valid bearer is only honoured while the
 * identity store still backs it.
 *
 * For one platform principal of the stack it signs three bearers with the
 * stack's own RS256 key (the same key every service verifies with):
 *
 *   live       names a sessions row this script inserts       -> must NOT be 401
 *   revoked    the same bearer after that row is deleted      -> must be 401
 *   sessionless a platform-role bearer with no sid at all     -> must be 401
 *
 * and calls one authenticated GET per service with each. A service that
 * only checked signatures would answer the revoked and session-less bearers
 * exactly like the live one, so this fails unless the check runs.
 *
 * Usage (the fullstack launcher's runtime.json, after FULLSTACK_STACK_READY):
 *   node scripts/e2e/assert-access-token-authority.mjs [e2e/.fullstack/runtime.json]
 * Env: JWT_KEY_DIR (default .local/jwt-keys), AUTHORITY_PRINCIPAL (default platformAdmin).
 *
 * Prints a status table (never a token). Exit 0 only when every row holds.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");

/** One authenticated GET per service that installs the authority check. */
export const AUTHORITY_TARGETS = [
  { service: "identity-svc", base: "identity", path: "/api/auth/platform/session" },
  { service: "admin-svc", base: "admin", path: "/api/admin/brain/master" },
  { service: "billing-svc", base: "billing", path: "/api/billing/admin/coupons" },
];

export function signAccessToken(privateKeyPem, claims, nowSec = Math.floor(Date.now() / 1000)) {
  const b64 = (v) => Buffer.from(JSON.stringify(v), "utf8").toString("base64url");
  const input = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: "aivo:identity-svc", iat: nowSec, exp: nowSec + 15 * 60, ...claims })}`;
  const sig = crypto.sign("sha256", Buffer.from(input), crypto.createPrivateKey(privateKeyPem)).toString("base64url");
  return `${input}.${sig}`;
}

/**
 * The verdict for one service's three statuses: live must be served (2xx),
 * revoked and session-less must be 401.
 *
 * "Served" is 2xx, not merely "anything but 401": a 403 or 404 on the live
 * bearer would mean the route refused it for scope or no longer exists, and
 * the revoked and session-less 401s would then prove nothing about the
 * authority check on a route that serves. All three routes answered 200 on
 * the hosted runner (e2e.yml run 43708297835, job authority-stacks).
 */
export function judge({ live, revoked, sessionless }) {
  const problems = [];
  if (live === 401) problems.push("live bearer refused (401)");
  else if (!(live >= 200 && live < 300)) problems.push(`live bearer got ${live}, want 2xx (the route must serve the live bearer)`);
  if (revoked !== 401) problems.push(`revoked bearer got ${revoked}, want 401 (authority check not on?)`);
  if (sessionless !== 401) problems.push(`session-less platform bearer got ${sessionless}, want 401 (authority check not on?)`);
  return problems;
}

async function status(url, token) {
  try {
    const res = await fetch(url, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    await res.arrayBuffer().catch(() => undefined);
    return res.status;
  } catch {
    return 0;
  }
}

async function main() {
  const runtimePath = path.resolve(process.argv[2] ?? path.join(ROOT, "e2e", ".fullstack", "runtime.json"));
  const runtime = JSON.parse(fs.readFileSync(runtimePath, "utf8"));
  const key = fs.readFileSync(path.join(process.env.JWT_KEY_DIR ?? path.join(ROOT, ".local", "jwt-keys"), "private.pem"), "utf8");
  const principalKey = process.env.AUTHORITY_PRINCIPAL ?? "platformAdmin";
  const user = runtime.users?.[principalKey];
  if (!user) throw new Error(`runtime.json has no ${principalKey} principal`);

  // The workspace's postgres driver (scripts/ is not a workspace package).
  const postgres = createRequire(path.join(ROOT, "packages", "db", "package.json"))("postgres");
  const sql = postgres(runtime.databases.services, { max: 1, onnotice: () => {} });
  const sid = crypto.randomUUID();
  const base = { sub: user.id, token_use: "access", role: user.role, email: user.email, name: user.name, tenantId: user.tenantId ?? null };
  const live = signAccessToken(key, { ...base, sid });
  const sessionless = signAccessToken(key, base);
  const results = Object.fromEntries(AUTHORITY_TARGETS.map((t) => [t.service, {}]));
  try {
    await sql`INSERT INTO sessions (id, user_id, refresh_token, expires_at, provider, authenticated_at)
              VALUES (${sid}, ${user.id}, ${crypto.createHash("sha256").update(crypto.randomUUID()).digest("hex")},
                      now() + interval '1 hour', 'e2e-fixture', now())`;
    for (const t of AUTHORITY_TARGETS) {
      results[t.service].live = await status(`${runtime.baseUrls[t.base]}${t.path}`, live);
      results[t.service].sessionless = await status(`${runtime.baseUrls[t.base]}${t.path}`, sessionless);
    }
    await sql`DELETE FROM sessions WHERE id = ${sid}`;
    for (const t of AUTHORITY_TARGETS) {
      results[t.service].revoked = await status(`${runtime.baseUrls[t.base]}${t.path}`, live);
    }
  } finally {
    await sql`DELETE FROM sessions WHERE id = ${sid}`.catch(() => undefined);
    await sql.end({ timeout: 5 });
  }

  let bad = 0;
  const lines = [
    `## Per-request access-token authority (principal ${principalKey}, role ${user.role})`,
    "",
    "| service | route | live | revoked | session-less | verdict |",
    "|---|---|---|---|---|---|",
  ];
  for (const t of AUTHORITY_TARGETS) {
    const r = results[t.service];
    const problems = judge(r);
    if (problems.length) bad++;
    lines.push(`| ${t.service} | GET ${t.path} | ${r.live} | ${r.revoked} | ${r.sessionless} | ${problems.length ? `FAIL: ${problems.join("; ")}` : "PASS"} |`);
  }
  lines.push("", `**Authority check: ${bad === 0 ? "ON in every service (PASS)" : "FAIL"}**`);
  const text = lines.join("\n");
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  process.exitCode = bad === 0 ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(`FAIL assert-access-token-authority: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  });
}
