/**
 * Full-stack release-certification launcher (Prompt 6, items 3/4/8).
 *
 * Boots the SAME topology the release candidate ships — real Postgres, the
 * release migration journal, four real services as separate processes
 * (identity, admin, billing, comms), and the PRODUCTION build of apps/web
 * (`next start`) wired to them through the BFF — then materializes the
 * fixed identity matrix (@aivo/db release-certification-fixture) and
 * pre-mints its credentials:
 *
 *   - an RS256 service bearer per principal (the repo's committed dev
 *     keypair — the same keys every service verifies with);
 *   - a sealed web session cookie per customer-admin principal (the same
 *     HMAC seal apps/web verifies in production mode).
 *
 * A small SIDECAR (never part of the product surface) gives journeys
 * deterministic control over genuinely asynchronous machinery:
 *   POST /comms-mode {mode: "ok"|"fail"}   comms outage lever — the proxy
 *                                           in front of comms-svc answers
 *                                           503 in "fail" mode (a REAL
 *                                           refused delivery, not a mocked
 *                                           success)
 *   ALL  /comms-proxy/*                     identity-svc's COMMS_SVC_URL
 *   POST /drain-identity-outbox             runs the production outbox
 *                                           drain (drainAdaptiveOutboxOnce
 *                                           with backoffBaseMs:1) once, so
 *                                           retry/dead-letter state
 *                                           advances on demand instead of
 *                                           on the 60s cron
 *   POST /workforce-sign-in {principal}     opens a fresh workforce login
 *                                           (workforce-sso session, workforce
 *                                           access token, passkey step-up
 *                                           proof) for a staff principal
 *                                           enrolled on a support case
 *   POST /step-up-proof {principal, scope}  a fresh single-use step-up proof
 *                                           for a platform principal, signed
 *                                           by identity-svc's own issuer and
 *                                           bound to that principal's login
 *                                           session; only the pairs listed
 *                                           in STEP_UP_GRANTS are issued
 *
 * Everything the specs need lands in e2e/.fullstack/runtime.json; the
 * launcher prints FULLSTACK_STACK_READY and waits for SIGTERM.
 *
 * Run via e2e/fullstack/run.sh (which owns web build, Playwright, the
 * anti-skip gate and teardown).
 */
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
// Workspace modules arrive via RELATIVE imports so their bare dependencies
// resolve through each package's own node_modules (e2e/ sits outside the
// pnpm workspace on purpose).
import { ensureDatabase } from "../../packages/db/src/cert-stack-helpers.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const RUNTIME_DIR = path.join(ROOT, "e2e", ".fullstack");
const EVIDENCE_DIR = path.join(RUNTIME_DIR, "evidence");

const PG_BASE = process.env.CERT_PG_BASE ?? "postgresql://postgres:test@localhost:55432";
const SERVICES_DB = process.env.CERT_SERVICES_DB ?? "aivo_cert_services";
const WEB_DB = process.env.CERT_WEB_DB ?? "aivo_cert_web";

const PORTS = {
  web: Number(process.env.CERT_WEB_PORT ?? 3400),
  identity: Number(process.env.CERT_IDENTITY_PORT ?? 3401),
  admin: Number(process.env.CERT_ADMIN_PORT ?? 3405),
  billing: Number(process.env.CERT_BILLING_PORT ?? 3407),
  comms: Number(process.env.CERT_COMMS_PORT ?? 3410),
  governance: Number(process.env.CERT_GOVERNANCE_PORT ?? 3470),
  sidecar: Number(process.env.CERT_SIDECAR_PORT ?? 3499),
};

const JWT_KEY_DIR = path.join(ROOT, ".local", "jwt-keys");
const INTERNAL_TOKEN = "cert-internal-service-token-0000000000000000";
const AUTH_SECRET = "cert-auth-secret-................................";
const COOKIE_SECRET = "cert-cookie-secret-for-release-certification-01";

const children: ChildProcess[] = [];
function killAll(signal: NodeJS.Signals) {
  for (const c of children) {
    // Children are spawned detached (their own process group) so the WHOLE
    // tree dies — a stale half-stack answering health checks is exactly the
    // failure mode that once served an unconfigured admin-svc.
    try {
      if (c.pid) process.kill(-c.pid, signal);
    } catch {
      c.kill(signal);
    }
  }
}
function bail(err: unknown): never {
  console.error("[fullstack] FATAL:", err);
  killAll("SIGKILL");
  process.exit(1);
}
process.on("SIGTERM", () => {
  killAll("SIGKILL");
  process.exit(0);
});
process.on("SIGINT", () => {
  killAll("SIGKILL");
  process.exit(0);
});

function run(cmd: string, args: string[], opts: { cwd?: string; env?: Record<string, string> }) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd ?? ROOT,
      env: { ...process.env, ...opts.env },
      stdio: ["ignore", "inherit", "inherit"],
    });
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(" ")} exited ${code}`)),
    );
  });
}

function spawnService(
  label: string,
  entry: string,
  env: Record<string, string>,
): ChildProcess {
  const tsx = path.join(ROOT, "packages", "db", "node_modules", ".bin", "tsx");
  const child = spawn(tsx, [entry], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  child.stdout?.on("data", (d) => process.stdout.write(`[${label}] ${d}`));
  child.stderr?.on("data", (d) => process.stderr.write(`[${label}] ${d}`));
  child.on("exit", (code) => {
    if (code !== null && code !== 0) console.error(`[fullstack] ${label} exited ${code}`);
  });
  children.push(child);
  return child;
}

async function waitHttp(url: string, label: string, timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  bail(new Error(`${label} did not answer at ${url} within ${timeoutMs}ms`));
}

async function main() {
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

  // Preflight: every certification port must be FREE. A stale stack that
  // still answers health checks would silently serve this run with the
  // WRONG configuration — fail loud instead.
  for (const [name, port] of Object.entries(PORTS)) {
    let taken = false;
    try {
      await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(750) });
      taken = true;
    } catch {
      /* connection refused = free */
    }
    if (taken) {
      bail(new Error(`port ${port} (${name}) is already serving — kill the stale stack first`));
    }
  }

  // ── databases + migrations + seed ────────────────────────────────────────
  await ensureDatabase(PG_BASE, SERVICES_DB);
  await ensureDatabase(PG_BASE, WEB_DB);
  const servicesDbUrl = `${PG_BASE}/${SERVICES_DB}`;
  const webDbUrl = `${PG_BASE}/${WEB_DB}`;
  const tsx = path.join(ROOT, "packages", "db", "node_modules", ".bin", "tsx");
  await run(tsx, [path.join(ROOT, "packages", "db", "src", "migrate.ts")], {
    cwd: path.join(ROOT, "packages", "db"),
    env: { DATABASE_URL: servicesDbUrl },
  });
  await run(tsx, [path.join(ROOT, "packages", "db", "src", "seed-release-certification.ts")], {
    cwd: path.join(ROOT, "packages", "db"),
    env: { DATABASE_URL: servicesDbUrl },
  });

  // ── sidecar (comms outage lever + deterministic outbox drain) ────────────
  let commsMode: "ok" | "fail" = "ok";
  // Installed once the credentials below exist (see "workforce staff authority").
  let workforceSignIn:
    | ((principal: string) => Promise<Record<string, string> | null>)
    | null = null;
  // Installed with it: a single-use step-up proof for a platform principal.
  let issueStepUpProof: ((principal: string, scope: string) => Promise<string | null>) | null = null;
  const dbmod = await import("../../packages/db/src/index.js");
  const sidecarDb = dbmod.createDb(servicesDbUrl);
  const sidecar = http.createServer(async (req, res) => {
    const send = (code: number, body: unknown) => {
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    try {
      const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORTS.sidecar}`);
      if (url.pathname === "/health") return send(200, { ok: true, commsMode });
      if (url.pathname === "/comms-mode" && req.method === "POST") {
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const mode = (JSON.parse(raw || "{}") as { mode?: string }).mode;
        if (mode !== "ok" && mode !== "fail") return send(400, { error: "mode must be ok|fail" });
        commsMode = mode;
        return send(200, { ok: true, commsMode });
      }
      if (url.pathname === "/drain-identity-outbox" && req.method === "POST") {
        const { drainAdaptiveOutboxOnce, requeueStaleDeliveries } = dbmod;
        const { createIdentityOutboxDeliver, IDENTITY_SOURCE } = await import(
          "../../services/identity-svc/src/lib/staff-invite-operations.js"
        );
        const log = { info: () => {}, warn: () => {} };
        // The service's own cron may have claimed the row first and applied
        // the production 30s backoff. The sidecar controls TIMING only —
        // pull already-FAILED rows due now so the journey can walk the
        // retry ladder deterministically (attempt outcomes stay real).
        const { forceFailedIdentityOutboxDue } = await import(
          "../../packages/db/src/cert-stack-helpers.js"
        );
        await forceFailedIdentityOutboxDue(servicesDbUrl);
        const deliver = createIdentityOutboxDeliver({
          commsBaseUrl: `http://127.0.0.1:${PORTS.sidecar}/comms-proxy`,
          internalKey: INTERNAL_TOKEN,
          log,
        });
        await requeueStaleDeliveries(sidecarDb, IDENTITY_SOURCE, { log });
        const stats = await drainAdaptiveOutboxOnce(sidecarDb, {
          sourceService: IDENTITY_SOURCE,
          claimLeaseMs: 60_000,
          // Production API parameter: retries become due immediately so a
          // journey can walk attempt→…→dead_letter deterministically.
          backoffBaseMs: 1,
          deliver,
          log,
        });
        return send(200, stats);
      }
      if (url.pathname === "/workforce-sign-in" && req.method === "POST") {
        if (!workforceSignIn) return send(503, { error: "stack not ready" });
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const principal = (JSON.parse(raw || "{}") as { principal?: string }).principal;
        const login = typeof principal === "string" ? await workforceSignIn(principal) : null;
        if (!login) return send(404, { error: "principal has no workforce enrolment" });
        return send(200, login);
      }
      if (url.pathname === "/step-up-proof" && req.method === "POST") {
        if (!issueStepUpProof) return send(503, { error: "stack not ready" });
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const { principal, scope } = JSON.parse(raw || "{}") as { principal?: string; scope?: string };
        const stepUp =
          typeof principal === "string" && typeof scope === "string"
            ? await issueStepUpProof(principal, scope)
            : null;
        if (!stepUp) return send(404, { error: "principal has no step-up grant for that scope" });
        return send(200, { stepUp });
      }
      if (url.pathname.startsWith("/comms-proxy/")) {
        if (commsMode === "fail") return send(503, { error: "comms outage (certification lever)" });
        const target = `http://127.0.0.1:${PORTS.comms}${url.pathname.replace("/comms-proxy", "")}${url.search}`;
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const upstream = await fetch(target, {
          method: req.method,
          headers: {
            "content-type": req.headers["content-type"] ?? "application/json",
            "x-internal-key": String(req.headers["x-internal-key"] ?? ""),
          },
          body: req.method === "GET" || req.method === "HEAD" ? undefined : raw,
        });
        const body = await upstream.text();
        res.writeHead(upstream.status, { "content-type": "application/json" });
        return res.end(body);
      }
      return send(404, { error: "unknown sidecar path" });
    } catch (err) {
      return send(500, { error: String(err) });
    }
  });
  await new Promise<void>((r) => sidecar.listen(PORTS.sidecar, "127.0.0.1", r));

  // ── real services, separate processes ───────────────────────────────────
  const common = {
    DATABASE_URL: servicesDbUrl,
    JWT_KEY_DIR,
    INTERNAL_SERVICE_TOKEN: INTERNAL_TOKEN,
    INTERNAL_SERVICE_KEY: INTERNAL_TOKEN,
    AUTH_SECRET,
    COOKIE_SECRET,
  };
  spawnService("identity", path.join(ROOT, "services", "identity-svc", "src", "index.ts"), {
    ...common,
    PORT: String(PORTS.identity),
    COMMS_SVC_URL: `http://127.0.0.1:${PORTS.sidecar}/comms-proxy`,
    WEB_BASE_URL: `http://127.0.0.1:${PORTS.web}`,
  });
  spawnService("admin", path.join(ROOT, "services", "admin-svc", "src", "index.ts"), {
    ...common,
    PORT: String(PORTS.admin),
    IDENTITY_SVC_URL: `http://127.0.0.1:${PORTS.identity}`,
    BILLING_SVC_URL: `http://127.0.0.1:${PORTS.billing}`,
    COMMS_SVC_URL: `http://127.0.0.1:${PORTS.comms}`,
  });
  spawnService("billing", path.join(ROOT, "services", "billing-svc", "src", "index.ts"), {
    ...common,
    PORT: String(PORTS.billing),
    // billing-svc has identity-svc verify and consume a step-up proof before
    // a coupon or price-campaign write (lib/step-up-internal.ts). Without
    // this it asks the development default port and refuses every such
    // write as "verifier_unreachable".
    IDENTITY_SVC_URL: `http://127.0.0.1:${PORTS.identity}`,
  });
  spawnService("comms", path.join(ROOT, "services", "comms-svc", "src", "index.ts"), {
    ...common,
    PORT: String(PORTS.comms),
    EMAIL_OUTBOX_WORKER_DISABLED: "1",
  });
  spawnService("governance", path.join(ROOT, "services", "data-governance-svc", "src", "index.ts"), {
    ...common,
    PORT: String(PORTS.governance),
  });

  await waitHttp(`http://127.0.0.1:${PORTS.identity}/health`, "identity-svc");
  await waitHttp(`http://127.0.0.1:${PORTS.admin}/health`, "admin-svc");
  await waitHttp(`http://127.0.0.1:${PORTS.billing}/health`, "billing-svc");
  await waitHttp(`http://127.0.0.1:${PORTS.comms}/health`, "comms-svc");
  await waitHttp(`http://127.0.0.1:${PORTS.governance}/health`, "data-governance-svc");

  // ── the deployable web build (`next start` from the app dir) ────────────
  const privateKey = fs.readFileSync(path.join(JWT_KEY_DIR, "private.pem"), "utf8");
  if (process.env.CERT_SKIP_WEB === "1") {
    // Launcher-debug escape hatch only — the certification lane always
    // boots the deployed web build (run.sh never sets this).
    console.warn("[fullstack] CERT_SKIP_WEB=1 — services-only boot (debug)");
  } else {
  // Resolve the next binary through apps/web's own module graph — pnpm
  // keeps it inside the store, not in a root .bin.
  const { createRequire } = await import("node:module");
  const webRequire = createRequire(path.join(ROOT, "apps", "web", "package.json"));
  const nextBin = webRequire.resolve("next/dist/bin/next");
  const webProc = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(PORTS.web)],
    {
      cwd: path.join(ROOT, "apps", "web"),
      env: {
        ...process.env,
        DATABASE_URL: webDbUrl,
        NODE_ENV: "production",
        COOKIE_SECRET,
        AUTH_SECRET: COOKIE_SECRET,
        JWT_PRIVATE_KEY: privateKey,
        IDENTITY_SVC_URL: `http://127.0.0.1:${PORTS.identity}`,
        ADMIN_SVC_URL: `http://127.0.0.1:${PORTS.admin}`,
        BILLING_SVC_URL: `http://127.0.0.1:${PORTS.billing}`,
        COMMS_SVC_URL: `http://127.0.0.1:${PORTS.comms}`,
        DATA_GOVERNANCE_SVC_URL: `http://127.0.0.1:${PORTS.governance}`,
      },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    },
  );
  webProc.stdout?.on("data", (d) => process.stdout.write(`[web] ${d}`));
  webProc.stderr?.on("data", (d) => process.stderr.write(`[web] ${d}`));
  children.push(webProc);
  await waitHttp(`http://127.0.0.1:${PORTS.web}/api/health`, "apps/web (production build)", 180_000);
  }

  // ── credentials for every certification principal ───────────────────────
  process.env.JWT_KEY_DIR = JWT_KEY_DIR;
  const { signJWT } = await import("../../packages/security/src/index.js");
  const { CERT_USERS, CERT_TENANTS, CERT_SCHOOLS, CERT_ASSIGNMENTS, CERT_PASSWORD } = await import(
    "../../packages/db/src/release-certification-fixture.js"
  );

  const sealCookie = (claims: Record<string, unknown>) => {
    const b64 = (b: Buffer) => b.toString("base64url");
    const header = b64(Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })));
    const body = b64(
      Buffer.from(JSON.stringify({ s: claims, iat: Math.floor(Date.now() / 1000) })),
    );
    const sig = crypto
      .createHmac("sha256", COOKIE_SECRET)
      .update(`${header}.${body}`)
      .digest("base64url");
    return `${header}.${body}.${sig}`;
  };

  const activeCampuses = (userId: string) =>
    CERT_ASSIGNMENTS.filter((a) => a.userId === userId && !a.revoked).map((a) => a.schoolId);

  // Every principal signs in for real: identity-svc, admin-svc and
  // billing-svc recheck each access token against the identity store
  // (docs/security/access-token-authority.md), which refuses a platform-role
  // token without a live session. Each bearer therefore names a sessions row
  // owned by its user, exactly like a login. The web cookies stay
  // session-less customer sessions: the BFF stand-in they produce passes the
  // account check because each seeded users row carries the claimed role
  // and tenant.
  const signInSession = async (userId: string): Promise<string> => {
    const sid = crypto.randomUUID();
    await sidecarDb.insert(dbmod.sessions).values({
      id: sid,
      userId,
      refreshToken: crypto.createHash("sha256").update(crypto.randomUUID()).digest("hex"),
      expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      provider: "e2e-fixture",
      authenticatedAt: new Date(),
    });
    return sid;
  };

  const users: Record<string, unknown> = {};
  // Each principal's login session: a step-up proof is bound to it.
  const principalSessions: Record<string, string> = {};
  for (const [key, u] of Object.entries(CERT_USERS)) {
    const available = activeCampuses(u.id);
    const sid = await signInSession(u.id);
    principalSessions[key] = sid;
    const bearer = await signJWT(
      {
        sub: u.id,
        sid,
        token_use: "access",
        role: u.role,
        email: u.email,
        name: u.name,
        tenantId: u.tenantId,
        ...(u.schoolId ? { schoolId: u.schoolId } : {}),
        ...(available.length > 0 ? { availableSchoolIds: available } : {}),
      } as any,
      "4h",
    );
    const webRole = u.role.toLowerCase();
    const cookie = sealCookie({
      userId: u.id,
      role: webRole,
      tenantId: u.tenantId,
      ...(u.schoolId ? { schoolId: u.schoolId } : {}),
      ...(available.length > 0 ? { availableSchoolIds: available } : {}),
      email: u.email,
    });
    users[key] = { ...u, bearer, cookie };
  }

  // ── workforce staff authority (support view sessions) ───────────────────
  // Staff act on customer accounts only inside a workforce case session:
  // an enrolled workforce identity, an assignment scoped to ONE open support
  // case, a `workforce-sso` login and a workforce access token (the shape
  // identity-svc's exchangeWorkforceSso mints). The OIDC round trip itself
  // needs the workforce IdP, so the harness enrols the identity and case
  // here, and the sidecar's /workforce-sign-in opens a fresh login on demand
  // (the 15-minute workforce idle window starts when a journey signs in,
  // not at boot). Every later decision (case scope, viewAs ability, consent,
  // step-up binding, read-only verification) is identity-svc's own.
  const { enrolWorkforceCase, openWorkforceLogin } = await import(
    "../../packages/db/src/cert-stack-helpers.js"
  );
  // Customer Care maps to the workforce `support` role WITHOUT viewAs
  // (packages/security staff-migration); the support operator holds it.
  const WORKFORCE_GRANTS: Record<string, { permissions: string[]; caseSubject: string }> = {
    support: { permissions: ["supportCases.view", "viewAs.create", "viewAs.delete"], caseSubject: "teacherNorth" },
    customerCare: { permissions: ["supportCases.view"], caseSubject: "teacherNorth" },
  };
  const certUsers = CERT_USERS as Record<string, { id: string; email: string; name: string; role: string; tenantId: string }>;
  const workforceCases: Record<string, { caseId: string; assignmentId: string }> = {};
  for (const [key, grant] of Object.entries(WORKFORCE_GRANTS)) {
    const subject = certUsers[grant.caseSubject];
    workforceCases[key] = await enrolWorkforceCase(servicesDbUrl, {
      staffId: certUsers[key].id,
      issuer: "https://workforce.cert.aivo.invalid",
      workforceSubject: `cert-${key}`,
      subjectId: subject.id,
      tenantId: subject.tenantId,
      permissions: grant.permissions,
      caseTitle: "Cert: teacher cannot see a class roster",
    });
  }
  const { issueStepUpToken } = await import(
    "../../services/identity-svc/src/services/step-up.js"
  );
  // A platform operator completes a passkey challenge before a high-risk
  // write. The stand-in is the one the workforce login below uses:
  // identity-svc's own issuer signs a single-use proof bound to the
  // principal's login session, and the service that receives it has
  // identity-svc verify and consume it. Nothing outside this list is issued.
  const STEP_UP_GRANTS: Record<string, string[]> = {
    // Coupon create and bulk create (billing-svc, D18 T14).
    finance: ["config:update"],
  };
  issueStepUpProof = async (key: string, scope: string) => {
    const principal = certUsers[key];
    const sid = principalSessions[key];
    if (!principal || !sid || !STEP_UP_GRANTS[key]?.includes(scope)) return null;
    return issueStepUpToken(
      { sub: principal.id, tenantId: principal.tenantId, role: principal.role },
      scope as Parameters<typeof issueStepUpToken>[1],
      "webauthn",
      sid,
    );
  };
  workforceSignIn = async (key: string) => {
    const staff = certUsers[key];
    const enrolled = workforceCases[key];
    if (!staff || !enrolled) return null;
    const sid = await openWorkforceLogin(servicesDbUrl, {
      staffId: staff.id,
      assignmentId: enrolled.assignmentId,
      refreshTokenHash: crypto.createHash("sha256").update(crypto.randomUUID()).digest("hex"),
    });
    const bearer = await signJWT(
      {
        sub: staff.id,
        sid,
        token_use: "access",
        role: staff.role,
        email: staff.email,
        name: staff.name,
        tenantId: staff.tenantId,
        aud: "aivo:workforce",
        workforceRealm: "workforce.v1",
      } as any,
      "15m",
    );
    // The passkey step-up proof for this login (identity-svc's own issuer;
    // the route verifies signature, scope, role/tenant context, sid binding
    // and single use).
    const stepUp = await issueStepUpToken(
      { sub: staff.id, tenantId: staff.tenantId, role: staff.role },
      "user:impersonate",
      "webauthn",
      sid,
    );
    return { staffId: staff.id, sessionId: sid, caseId: enrolled.caseId, bearer, stepUp };
  };

  const runtime = {
    startedAt: new Date().toISOString(),
    password: CERT_PASSWORD,
    baseUrls: {
      web: `http://127.0.0.1:${PORTS.web}`,
      identity: `http://127.0.0.1:${PORTS.identity}`,
      admin: `http://127.0.0.1:${PORTS.admin}`,
      billing: `http://127.0.0.1:${PORTS.billing}`,
      comms: `http://127.0.0.1:${PORTS.comms}`,
      governance: `http://127.0.0.1:${PORTS.governance}`,
      sidecar: `http://127.0.0.1:${PORTS.sidecar}`,
    },
    databases: { services: servicesDbUrl, web: webDbUrl },
    tenants: CERT_TENANTS,
    schools: CERT_SCHOOLS,
    users,
    evidenceDir: EVIDENCE_DIR,
    internalToken: INTERNAL_TOKEN,
  };
  fs.writeFileSync(path.join(RUNTIME_DIR, "runtime.json"), JSON.stringify(runtime, null, 2));
  // Deterministic teardown: run.sh SIGKILLs every recorded pid (and its
  // process group) even when signal forwarding through tsx fails.
  fs.writeFileSync(
    path.join(RUNTIME_DIR, "pids"),
    [process.pid, ...children.map((c) => c.pid).filter(Boolean)].join("\n") + "\n",
  );

  console.log("FULLSTACK_STACK_READY");
}

main().catch(bail);
