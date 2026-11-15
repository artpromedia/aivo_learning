#!/usr/bin/env node
/**
 * Authenticated district overview probe — staging release certification
 * (district dashboard outage class, WS-C).
 *
 * The unauthenticated in-cluster probe (smoke-all.sh) proves the route
 * EXISTS (401/403, never 404). This probe proves the capability actually
 * SERVES: signed in as the staging district-admin fixture it expects 200
 * and a CONTRACT-VALID DistrictOverview payload (the same zod contract the
 * web console enforces before rendering — @aivo/admin-contracts).
 *
 * The bearer is minted HERE, at run time (O34). identity-svc access tokens
 * live 15 minutes, so a stored bearer is already dead at the next deploy.
 * The probe signs the fixture in through identity-svc's district door the
 * way the console does (password, then the TOTP second factor: DISTRICT_ADMIN
 * is MFA-forced), keeps the access token in memory only, and signs the
 * session out when it is done, so no fixture session outlives the run. The
 * token is never printed: under GitHub Actions it is registered as a mask
 * (::add-mask::) the moment it exists, so even an accidental echo is
 * redacted.
 *
 * Reach: identity-svc and admin-svc are cluster-internal, so the probe
 * port-forwards both deployments via kubectl (the runner already holds the
 * staging kubeconfig for smoke).
 *
 * Env:
 *   PLATFORM_GATE_DISTRICT_EMAIL        The staging DISTRICT_ADMIN fixture's
 *                                       sign-in email (the same fixture the
 *                                       platform login gate uses as its
 *                                       wrong-surface control).
 *   PLATFORM_GATE_DISTRICT_PASSWORD     Its password.
 *   PLATFORM_GATE_DISTRICT_TOTP_SECRET  Its TOTP (authenticator) secret, base32.
 *   STAGING_DISTRICT_TENANT_ID          The fixture's tenant UUID. The signed-in
 *                                       account must belong to it.
 *   PROBE_NAMESPACE                     k8s namespace (default aivo-staging).
 *   PROBE_DEPLOYMENT / PROBE_PORT       admin-svc deployment + port (default admin-svc:3000).
 *   PROBE_IDENTITY_DEPLOYMENT /         identity-svc deployment + port
 *   PROBE_IDENTITY_PORT                 (default identity-svc:3000).
 *   PROBE_BASE_URL / PROBE_IDENTITY_BASE_URL
 *                                       Skip port-forward and hit these base URLs
 *                                       directly (local/dev certification runs).
 *
 * Exit: 0 only when the payload is contract-valid with every expected
 * source envelope present. Anything else, including a missing credential,
 * is a loud failure; waivers live in the CALLING workflow where they are
 * visible, never in here. Never prints the password, the TOTP secret or
 * code, a token, a cookie or the fixture's email.
 */
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { totp } from "./platform-login-gate.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..");

export const EXPECTED_SOURCE_ENVELOPES = [
  "organizationSummary",
  "schools",
  "learners",
  "seats",
  "participationTrend",
  "districtSped",
  "auditActivity",
  "compliance",
  "learnersBySchool",
  "setupSignals",
  "rosterHealth",
];

/** The probe inputs the workflow must provide (names only; see deploy-staging.yml). */
export const PROBE_INPUTS = [
  "PLATFORM_GATE_DISTRICT_EMAIL",
  "PLATFORM_GATE_DISTRICT_PASSWORD",
  "PLATFORM_GATE_DISTRICT_TOTP_SECRET",
  "STAGING_DISTRICT_TENANT_ID",
];

export class ProbeFailure extends Error {}

/** Required probe inputs, and the names of the missing ones (never values). */
export function readProbeEnv(env) {
  return {
    missing: PROBE_INPUTS.filter((n) => !env[n]),
    email: env.PLATFORM_GATE_DISTRICT_EMAIL ?? "",
    password: env.PLATFORM_GATE_DISTRICT_PASSWORD ?? "",
    totpSecret: env.PLATFORM_GATE_DISTRICT_TOTP_SECRET ?? "",
    tenantId: env.STAGING_DISTRICT_TENANT_ID ?? "",
  };
}

/** Status and identity-svc's error string only, never another body value. */
function describe(res, json) {
  const err = json && typeof json.error === "string" ? ` error=${json.error.slice(0, 80)}` : "";
  return `${res.status}${err}`;
}

async function postJson(fetchImpl, url, body) {
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  let json;
  try {
    json = await res.json();
  } catch {
    json = undefined;
  }
  return { res, json };
}

function refreshCookieFrom(res) {
  const lines =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie") ?? ""];
  for (const line of lines) {
    const m = /(?:^|,\s*)refreshToken=([^;]+)/.exec(line);
    if (m) return m[1];
  }
  return "";
}

/**
 * Sign the district-admin fixture in through identity-svc's district door
 * (password, then TOTP) and return the in-memory access token plus the
 * refresh cookie that names its session (for the sign-out).
 */
export async function mintDistrictAdminToken(ctx, creds) {
  const fetchImpl = ctx.fetch ?? fetch;
  const now = ctx.now ?? (() => Date.now());
  const login = await postJson(fetchImpl, `${ctx.identityBase}/api/auth/district-login`, {
    email: creds.email,
    password: creds.password,
  });
  if (login.res.status !== 200) {
    throw new ProbeFailure(`district sign-in refused (${describe(login.res, login.json)}): check the fixture credentials, role and tenant state`);
  }
  if (login.json?.accessToken && login.json?.mfaPending !== true) {
    throw new ProbeFailure("district sign-in returned a session without MFA; DISTRICT_ADMIN is MFA-forced, so this is a regression, not a fixture problem");
  }
  if (login.json?.mfaPending !== true || typeof login.json?.mfaToken !== "string") {
    throw new ProbeFailure(`district sign-in did not open an MFA challenge (${describe(login.res, login.json)})`);
  }
  if (login.json.mfaMethod !== "totp") {
    throw new ProbeFailure(`the fixture's MFA method is ${String(login.json.mfaMethod)}, not totp: enrol an authenticator on the fixture account and store its secret as STAGING_PLATFORM_GATE_DISTRICT_TOTP_SECRET`);
  }
  const verify = await postJson(fetchImpl, `${ctx.identityBase}/api/auth/verify-mfa`, {
    mfaToken: login.json.mfaToken,
    code: totp(creds.totpSecret, now()),
  });
  if (verify.res.status !== 200 || typeof verify.json?.accessToken !== "string" || !verify.json.accessToken) {
    throw new ProbeFailure(`MFA verification refused (${describe(verify.res, verify.json)}): check STAGING_PLATFORM_GATE_DISTRICT_TOTP_SECRET`);
  }
  const accessToken = verify.json.accessToken;
  ctx.mask?.(accessToken);
  const refreshCookie = refreshCookieFrom(verify.res);
  if (refreshCookie) ctx.mask?.(refreshCookie);
  const user = verify.json.user ?? {};
  return { accessToken, refreshCookie, role: user.role, tenantId: user.tenantId };
}

/** Best-effort sign-out: deletes the fixture session the mint opened. */
export async function signOut(ctx, refreshCookie) {
  if (!refreshCookie) return false;
  const fetchImpl = ctx.fetch ?? fetch;
  try {
    const res = await fetchImpl(`${ctx.identityBase}/api/auth/logout`, {
      method: "POST",
      headers: { cookie: `refreshToken=${refreshCookie}`, accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    return res.status === 200;
  } catch {
    return false;
  }
}

/**
 * The whole probe against already-reachable bases. Returns the PASS line;
 * throws ProbeFailure with a value-free reason otherwise.
 */
export async function runProbe(ctx, env) {
  const creds = readProbeEnv(env);
  if (creds.missing.length) {
    throw new ProbeFailure(`not provisioned: ${creds.missing.join(", ")} (no silent waiver here; the workflow decides visibility)`);
  }
  const fetchImpl = ctx.fetch ?? fetch;
  const minted = await mintDistrictAdminToken(ctx, creds);
  try {
    if (minted.role !== "DISTRICT_ADMIN") {
      throw new ProbeFailure(`the fixture signed in as ${String(minted.role)}, not DISTRICT_ADMIN`);
    }
    if (minted.tenantId !== creds.tenantId) {
      throw new ProbeFailure("the fixture account does not belong to STAGING_DISTRICT_TENANT_ID");
    }
    const url = `${ctx.adminBase}/admin/districts/${encodeURIComponent(creds.tenantId)}/overview?period=7d`;
    let res;
    try {
      res = await fetchImpl(url, {
        headers: { authorization: `Bearer ${minted.accessToken}`, accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err) {
      throw new ProbeFailure(`overview request failed: ${err instanceof Error ? err.message : "error"}`);
    }
    if (res.status !== 200) {
      const text = await res.text().catch(() => "");
      throw new ProbeFailure(`overview returned ${res.status} (want 200): ${text.replaceAll(minted.accessToken, "***").slice(0, 300)}`);
    }
    const body = await res.json();
    const verdict = ctx.validate(body);
    if (!verdict.ok) {
      throw new ProbeFailure(`payload violates the DistrictOverview contract: ${JSON.stringify(verdict.mismatches.slice(0, 10))}`);
    }
    const sources = body?.sources ?? {};
    const missingEnvelopes = EXPECTED_SOURCE_ENVELOPES.filter(
      (key) => !sources[key] || typeof sources[key].state !== "string",
    );
    if (missingEnvelopes.length > 0) {
      throw new ProbeFailure(`per-source envelopes missing: ${missingEnvelopes.join(", ")}`);
    }
    const requestId = res.headers.get("x-request-id");
    return (
      `PASS district-staging-probe: 200 contract-valid overview for staging fixture tenant ` +
      `(sources=${Object.keys(sources).length}, windowDays=${body.windowDays}, x-request-id=${requestId ?? "absent"}; ` +
      `bearer minted at run time)`
    );
  } finally {
    if (!(await signOut(ctx, minted.refreshCookie))) {
      console.error("WARN district-staging-probe: the fixture session could not be signed out; it expires on its own");
    }
  }
}

function startPortForward(namespace, deployment, localPort, remotePort) {
  const child = spawn(
    "kubectl",
    ["-n", namespace, "port-forward", `deploy/${deployment}`, `${localPort}:${remotePort}`],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let up = false;
  child.stdout.on("data", (chunk) => {
    if (String(chunk).includes("Forwarding from")) up = true;
  });
  const stderrChunks = [];
  child.stderr.on("data", (chunk) => stderrChunks.push(String(chunk)));
  const ready = (async () => {
    for (let i = 0; i < 50 && !up; i++) {
      if (child.exitCode !== null) {
        throw new ProbeFailure(`kubectl port-forward to ${deployment} exited (${child.exitCode}): ${stderrChunks.join("").slice(0, 400)}`);
      }
      await sleep(200);
    }
    if (!up) throw new ProbeFailure(`kubectl port-forward to ${deployment} did not become ready within 10s`);
    return `http://127.0.0.1:${localPort}`;
  })();
  return { child, ready };
}

async function main() {
  const env = process.env;
  const namespace = env.PROBE_NAMESPACE ?? "aivo-staging";
  const forwards = [];
  const mask = env.GITHUB_ACTIONS === "true" ? (value) => console.log(`::add-mask::${value}`) : undefined;
  try {
    const { missing } = readProbeEnv(env);
    if (missing.length) {
      throw new ProbeFailure(`not provisioned: ${missing.join(", ")} (no silent waiver here; the workflow decides visibility)`);
    }
    let adminBase = env.PROBE_BASE_URL ?? "";
    let identityBase = env.PROBE_IDENTITY_BASE_URL ?? "";
    if (!adminBase) {
      const pf = startPortForward(namespace, env.PROBE_DEPLOYMENT ?? "admin-svc", 18080, Number(env.PROBE_PORT ?? 3000));
      forwards.push(pf.child);
      adminBase = await pf.ready;
    }
    if (!identityBase) {
      const pf = startPortForward(namespace, env.PROBE_IDENTITY_DEPLOYMENT ?? "identity-svc", 18081, Number(env.PROBE_IDENTITY_PORT ?? 3000));
      forwards.push(pf.child);
      identityBase = await pf.ready;
    }
    // By path, not by package name: scripts/ is not a workspace package, so
    // a bare `@aivo/admin-contracts` specifier does not resolve from here.
    const { validateDistrictOverview } = await import(
      pathToFileURL(path.join(REPO_ROOT, "packages", "admin-contracts", "dist", "index.js")).href
    );
    console.log(await runProbe({ adminBase, identityBase, validate: validateDistrictOverview, mask }, env));
    process.exitCode = 0;
  } catch (err) {
    const reason = err instanceof ProbeFailure ? err.message : `unexpected ${err instanceof Error ? `${err.name}: ${err.message}` : "error"}`;
    console.error(`FAIL district-staging-probe: ${reason}`);
    process.exitCode = 1;
  } finally {
    for (const child of forwards) if (child.exitCode === null) child.kill("SIGTERM");
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await main();
}
