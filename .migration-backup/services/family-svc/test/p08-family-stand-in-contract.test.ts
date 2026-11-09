/**
 * P08 — the web's family-svc stand-in agrees with the REAL family-svc.
 *
 * apps/web's two-replica revocation proofs (p08-revocation-two-replicas
 * .pg.test.ts and the notice-page variant) revoke, suspend and reinstate a
 * guardian through a stateful stand-in for family-svc mounted on
 * globalThis.fetch (apps/web/src/server/services/safety/__tests__/helpers/
 * fake-family-svc.ts). If the stand-in's grant/seat rules drifted from this
 * service's, those proofs would keep passing against a family-svc that no
 * longer exists. This contract boots the REAL app (src/index.ts buildApp —
 * every route, the global rate limiter, real RS256 identity-token checks)
 * on its OWN migrated database, listening on a real port, seeds the SAME
 * learner and guardian grants in both, and sends every request of the P08
 * scenario to both, byte-for-byte the same, comparing what the web depends
 * on — the status and the JSON body:
 *
 *   GET  /api/family/internal/learners/:learnerId/guardians?tenantId=
 *        (the canonical roster every web guardian decision reads —
 *        apps/web/src/server/services/safety/authority.ts)
 *   POST /api/access/grants/:id/{suspend,restore,revoke}
 *        (the canonical family route a parent revokes through —
 *        apps/web/src/lib/api/wire/access.ts via the BFF)
 *
 * in the P08 order: prime → suspend → reinstate → revoke → revoke a
 * co-parent whose notice is still unacknowledged, plus every refusal the
 * two routes answer (key gate, unknown / other-tenant / malformed learner,
 * non-issuer, unauthenticated / invalid / non-access token, a transition
 * from a state it does not accept, unknown and malformed grant ids) and an
 * outage. Any difference fails, naming the step.
 *
 * DB-gated (skipped without DATABASE_URL, FAILS without it under
 * AIVO_REQUIRE_DB_CERTIFICATION=1); the db-certification-family leg runs it.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createSign, generateKeyPairSync, webcrypto } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { FakeFamilySvc } from "../../../apps/web/src/server/services/safety/__tests__/helpers/fake-family-svc.js";

const SKIP = dbSuiteSkip();
const KEY = "p08-contract-internal-key";
const FAKE_BASE = "https://family.internal.test";

type Observed =
  | { kind: "response"; status: number; body: unknown }
  | { kind: "rejected"; name: string };

interface Harness {
  app: any;
  realBase: string;
  fake: FakeFamilySvc;
  db: any;
  tenant: string;
  otherTenant: string;
  learner: string;
  owner: string;
  guardian: string;
  coparent: string;
  stranger: string;
  grant: string;
  coparentGrant: string;
  ownerToken: string;
  strangerToken: string;
  foreignKeyToken: string;
  stepUpToken: string;
  appClosed: boolean;
}

let H: Harness | null = null;
const closers: Array<() => Promise<void>> = [];

after(async () => {
  for (const c of closers.reverse()) await c().catch(() => undefined);
});

const b64url = (buf: Buffer | string) => Buffer.from(buf).toString("base64url");

/** An RS256 identity-shaped token signed with a key family-svc does NOT trust. */
function tokenSignedWith(privatePem: string, claims: Record<string, unknown>): string {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256" }));
  const body = b64url(JSON.stringify({ ...claims, iat: now, exp: now + 900, iss: "aivo:identity-svc" }));
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(privatePem);
  return `${head}.${body}.${b64url(sig)}`;
}

async function boot(): Promise<Harness> {
  if (H) return H;
  // The identity key pair both family-svc (initKeys reads the env) and the
  // stand-in verify against — nothing is written to the repo's key dir.
  const pair = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  process.env.JWT_PRIVATE_KEY = pair.privateKey;
  process.env.JWT_PUBLIC_KEY = pair.publicKey;
  process.env.INTERNAL_SERVICE_KEY = KEY;

  const { buildApp } = await import("../src/index.js");
  const app = await buildApp();
  const address = await app.listen({ host: "127.0.0.1", port: 0 });
  closers.push(async () => {
    if (!H?.appClosed) await app.close();
    await (app as any).db?.$client?.end?.({ timeout: 5 });
  });

  const { provisionTestDatabase, tenants, users, learners, learnerAccessGrants } = await import("@aivo/db");
  const { db, teardown } = await provisionTestDatabase();
  closers.push(teardown);
  const stamp = `${Date.now()}-${process.pid}`;
  const [t] = await db.insert(tenants).values({ name: `p08-contract-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [t2] = await db.insert(tenants).values({ name: `p08-contract-other-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const mkUser = async (name: string, role = "PARENT") => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: t.id, name, role, email: `${name}-${stamp}@test.local`, emailVerified: true } as any)
      .returning();
    return u.id as string;
  };
  const owner = await mkUser("p08c-owner");
  const guardian = await mkUser("p08c-guardian");
  const coparent = await mkUser("p08c-coparent");
  const stranger = await mkUser("p08c-stranger");
  const kid = await mkUser("p08c-kid", "LEARNER");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: kid, parentId: owner, name: "Contract Kid" } as any)
    .returning();
  const grantFor = async (userId: string) => {
    const [g] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId: t.id,
        learnerId: learner.id,
        grantedBy: owner,
        userId,
        relationship: "guardian",
        invitationSource: "parent_invited",
        status: "ACCEPTED",
      } as any)
      .returning();
    return g.id as string;
  };
  const grant = await grantFor(guardian);
  const coparentGrant = await grantFor(coparent);

  // The stand-in, seeded with exactly the same state.
  const spki = Buffer.from(pair.publicKey.replace(/-----[A-Z ]+-----|\s+/g, ""), "base64");
  const publicKey = await webcrypto.subtle.importKey("spki", spki, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, true, ["verify"]);
  const fake = new FakeFamilySvc(FAKE_BASE, KEY, publicKey as never);
  fake.addLearner({ tenantId: t.id, learnerId: learner.id, ownerId: owner });
  fake.addGrant({ id: grant, tenantId: t.id, learnerId: learner.id, userId: guardian, relationship: "guardian", grantedBy: owner });
  fake.addGrant({ id: coparentGrant, tenantId: t.id, learnerId: learner.id, userId: coparent, relationship: "guardian", grantedBy: owner });

  const { signJWT } = await import("@aivo/security");
  const foreign = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  H = {
    app,
    realBase: address,
    fake,
    db,
    tenant: t.id,
    otherTenant: t2.id,
    learner: learner.id,
    owner,
    guardian,
    coparent,
    stranger,
    grant,
    coparentGrant,
    ownerToken: await signJWT({ sub: owner, tenantId: t.id, role: "PARENT", token_use: "access" }, "15m"),
    strangerToken: await signJWT({ sub: stranger, tenantId: t.id, role: "PARENT", token_use: "access" }, "15m"),
    foreignKeyToken: tokenSignedWith(foreign.privateKey, { sub: owner, tenantId: t.id, role: "PARENT", token_use: "access" }),
    // A step-up grant is not an access token: the identity check refuses it as a bearer.
    stepUpToken: await signJWT({ sub: owner, tenantId: t.id, role: "PARENT", purpose: "step_up" }, "5m"),
    appClosed: false,
  };
  return H;
}

async function observe(send: () => Promise<Response>): Promise<Observed> {
  try {
    const res = await send();
    const text = await res.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* not JSON: compared as text */
    }
    return { kind: "response", status: res.status, body };
  } catch (err) {
    return { kind: "rejected", name: err instanceof Error ? err.name : typeof err };
  }
}

/** Send one request to the real app and to the stand-in; they must answer the same. */
async function both(step: string, pathAndQuery: string, init: RequestInit = {}): Promise<Observed> {
  const h = await boot();
  const real = await observe(() => fetch(`${h.realBase}${pathAndQuery}`, init));
  const fake = await observe(() => h.fake.fetch(`${FAKE_BASE}${pathAndQuery}`, init));
  assert.deepEqual(fake, real, `${step}: the stand-in answered ${JSON.stringify(fake)}, the real family-svc ${JSON.stringify(real)}`);
  return real;
}

const rosterPath = (learnerId: string, tenantId: string) =>
  `/api/family/internal/learners/${learnerId}/guardians?tenantId=${encodeURIComponent(tenantId)}`;

/** The roster read exactly as the web authority sends it (canonicalGuardianRoster). */
async function roster(step: string, opts: { learner?: string; tenant?: string; key?: string | null } = {}): Promise<Observed> {
  const h = await boot();
  const headers: Record<string, string> = { accept: "application/json" };
  const key = opts.key === undefined ? KEY : opts.key;
  if (key !== null) headers["x-internal-key"] = key;
  return both(step, rosterPath(opts.learner ?? h.learner, opts.tenant ?? h.tenant), { headers, cache: "no-store" });
}

/**
 * The roster decision exactly as the web reads it (authority.ts
 * fetchCanonicalGuardianRoster): a 200 whose body is a string array is the
 * canonical roster; anything else is `unavailable` (fail closed).
 */
function webRoster(o: Observed): string[] | "unavailable" {
  if (o.kind !== "response" || o.status < 200 || o.status > 299) return "unavailable";
  const b = o.body as { guardianIds?: unknown } | null;
  if (!b || !Array.isArray(b.guardianIds) || !b.guardianIds.every((id) => typeof id === "string")) return "unavailable";
  return (b.guardianIds as string[]).filter((id) => id.length > 0);
}

/** A grant transition exactly as the web client sends it through the BFF (wire/access.ts). */
async function transition(step: string, kind: "suspend" | "restore" | "revoke", grantId: string, token: string | null): Promise<Observed> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token !== null) headers.authorization = `Bearer ${token}`;
  const body = kind === "restore" ? "{}" : JSON.stringify({ reason: `p08 contract ${kind}` });
  return both(step, `/api/access/grants/${grantId}/${kind}`, { method: "POST", headers, body });
}

const ok = { kind: "response", status: 200, body: { ok: true } };

test("prime: the real app on its own migrated database and the stand-in answer the same current roster", { skip: SKIP }, async () => {
  const h = await boot();
  const r = await roster("prime roster");
  assert.deepEqual(webRoster(r), [h.owner, ...[h.guardian, h.coparent].sort()]);
});

test("the roster read gate: key and learner refusals are the same (401 / 404, never an empty roster)", { skip: SKIP }, async () => {
  const h = await boot();
  for (const [step, opts, status] of [
    ["no internal key", { key: null }, 401],
    ["wrong internal key", { key: "not-the-key" }, 401],
    ["unknown learner", { learner: "33333333-3333-4333-8333-333333333333" }, 404],
    ["learner of another tenant", { tenant: h.otherTenant }, 404],
    ["malformed learner id", { learner: "liam" }, 404],
    ["malformed tenant id", { tenant: "tenant-demo" }, 404],
  ] as const) {
    const r = await roster(step, opts);
    assert.equal(r.kind === "response" && r.status, status, step);
    assert.equal(webRoster(r), "unavailable", `${step}: the web fails closed`);
  }
});

test("suspend through the canonical route: both rosters drop the guardian; every refusal of the route is the same", { skip: SKIP }, async () => {
  const h = await boot();
  assert.deepEqual(await transition("suspend (issuer)", "suspend", h.grant, h.ownerToken), ok);
  assert.deepEqual(webRoster(await roster("roster after suspend")), [h.owner, h.coparent]);
  const refusals: Array<[string, "suspend" | "restore", string | null, number]> = [
    ["suspend twice", "suspend", h.ownerToken, 409],
    ["restore by a parent who did not issue the grant", "restore", h.strangerToken, 403],
    ["restore without a session", "restore", null, 401],
    ["restore with a token of another signer", "restore", h.foreignKeyToken, 401],
    ["restore with a step-up grant as the bearer", "restore", h.stepUpToken, 401],
  ];
  for (const [step, kind, token, status] of refusals) {
    const r = await transition(step, kind, h.grant, token);
    assert.equal(r.kind === "response" && r.status, status, step);
  }
  // No refusal changed anything: still suspended in both.
  assert.deepEqual(webRoster(await roster("roster after the refusals")), [h.owner, h.coparent]);
  assert.equal(h.fake.grantStatus(h.grant), "SUSPENDED");
});

test("reinstate through the canonical route: both rosters list the guardian again; a second restore is refused the same", { skip: SKIP }, async () => {
  const h = await boot();
  assert.deepEqual(await transition("restore (issuer)", "restore", h.grant, h.ownerToken), ok);
  assert.deepEqual(webRoster(await roster("roster after restore")), [h.owner, ...[h.guardian, h.coparent].sort()]);
  const again = await transition("restore twice", "restore", h.grant, h.ownerToken);
  assert.equal(again.kind === "response" && again.status, 409);
});

test("revoke through the canonical route: both rosters drop the guardian for good; no transition leaves REVOKED", { skip: SKIP }, async () => {
  const h = await boot();
  assert.deepEqual(await transition("revoke (issuer)", "revoke", h.grant, h.ownerToken), ok);
  assert.deepEqual(webRoster(await roster("roster after revoke")), [h.owner, h.coparent]);
  for (const kind of ["restore", "suspend", "revoke"] as const) {
    const r = await transition(`${kind} a revoked grant`, kind, h.grant, h.ownerToken);
    assert.equal(r.kind === "response" && r.status, 409, kind);
  }
  assert.deepEqual(webRoster(await roster("roster after the refused transitions")), [h.owner, h.coparent]);
});

test("revoke a co-parent whose notice is still unacknowledged: both rosters are the owner alone", { skip: SKIP }, async () => {
  const h = await boot();
  assert.deepEqual(webRoster(await roster("prime co-parent")), [h.owner, h.coparent]);
  assert.deepEqual(await transition("revoke co-parent", "revoke", h.coparentGrant, h.ownerToken), ok);
  assert.deepEqual(webRoster(await roster("roster after the co-parent revoke")), [h.owner]);
});

test("grant ids: an unknown grant is 404, a malformed or non-v4 id is 400 — the same in both", { skip: SKIP }, async () => {
  const h = await boot();
  for (const [step, id, status] of [
    ["unknown grant", "44444444-4444-4444-8444-444444444444", 404],
    ["malformed grant id", "not-a-grant", 400],
    ["nil-shaped (non-v4) grant id", "00000000-0000-0000-0000-000000000000", 400],
  ] as const) {
    const r = await transition(step, "revoke", id, h.ownerToken);
    assert.equal(r.kind === "response" && r.status, status, step);
  }
  // The id is validated before the caller is authenticated.
  const unauthenticated = await transition("malformed grant id without a session", "revoke", "not-a-grant", null);
  assert.equal(unauthenticated.kind === "response" && unauthenticated.status, 400);
});

test("family-svc down: both reject the request, which the web reads as unavailable (fail closed)", { skip: SKIP }, async () => {
  const h = await boot();
  await h.app.close();
  h.appClosed = true;
  h.fake.outage = "network";
  const r = await roster("roster during an outage");
  assert.equal(r.kind, "rejected");
  assert.equal(webRoster(r), "unavailable");
});
