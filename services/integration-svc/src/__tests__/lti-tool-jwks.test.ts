/**
 * IX04 — the tool JWKS AIVO advertises to LMS platforms.
 *
 * Both registration paths (IMS Dynamic Registration `jwks_uri`, the manual
 * form's `jwksUrl`) advertise GET /api/lti/jwks. A platform verifies every
 * JWT AIVO signs against that URL: the deep-linking response, the AGS client
 * assertion, the bearers POST /api/lti/token mints. Before this fix the
 * secured registrar claimed the path first in buildApp and served only the
 * oidc_signing_keys set (empty unless identity-svc minted one), so a
 * dynamically registered LMS could verify nothing AIVO signed.
 *
 * Pinned here: the path serves the LTI_PRIVATE_KEY kid (current + previous
 * during rotation) unioned with the DB keys, de-duplicated by kid, public
 * members only, identically at /.well-known/jwks.json, and whichever order
 * the registrars run in — including buildApp on its normal defaults.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import * as jose from "jose";
import { oidcSigningKeys } from "@aivo/db";
import { buildApp } from "../server.js";
import { registerLtiOidcRoutes, registerLtiRoutes } from "../routes/lti.js";
import { _resetLtiKeyCache, getCurrentLtiSigningKey, mintLtiAccessToken, ltiToolIssuer } from "../lti/keys.js";
import { mintAgsAccessToken } from "../lti/ags-token.js";
import { ROTATION_GRACE_MS } from "../lti/signing-keys.js";
import { toPublicToolJwk } from "../lti/tool-jwks.js";

/** JWK members that carry private or symmetric key material (RFC 7518 §6). */
const PRIVATE_MEMBERS = ["d", "p", "q", "dp", "dq", "qi", "oth", "k"];
const ENV_KEYS = ["LTI_PRIVATE_KEY", "LTI_KID", "LTI_PRIVATE_KEY_PREVIOUS", "LTI_KID_PREVIOUS"] as const;
const saved: Record<string, string | undefined> = {};

interface KeyPair {
  pem: string;
  publicJwk: jose.JWK;
  privateJwk: jose.JWK;
}

async function keyPair(): Promise<KeyPair> {
  const { privateKey, publicKey } = await jose.generateKeyPair("RS256", { extractable: true });
  return {
    pem: await jose.exportPKCS8(privateKey),
    publicJwk: await jose.exportJWK(publicKey),
    privateJwk: await jose.exportJWK(privateKey),
  };
}

/** The oidc_signing_keys read listPublicSigningJwks issues — nothing else is touched. */
function fakeDb(rows: Array<Record<string, unknown>> | (() => never)) {
  return {
    select: () => ({
      from: (table: unknown) => {
        if (table !== oidcSigningKeys) throw new Error("unexpected table");
        return {
          orderBy: async () => {
            if (typeof rows === "function") rows();
            return [...(rows as Array<Record<string, unknown>>)];
          },
        };
      },
    }),
  };
}

function dbRow(publicJwk: Record<string, unknown> | null, extra: Record<string, unknown> = {}) {
  return { publicJwk, active: true, rotatedAt: null, createdAt: new Date(), ...extra };
}

let current: KeyPair;
let previous: KeyPair;
let app: FastifyInstance | null = null;

beforeEach(async () => {
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  current ??= await keyPair();
  previous ??= await keyPair();
  process.env.LTI_PRIVATE_KEY = current.pem;
  delete process.env.LTI_KID;
  delete process.env.LTI_PRIVATE_KEY_PREVIOUS;
  delete process.env.LTI_KID_PREVIOUS;
  _resetLtiKeyCache();
});

afterEach(async () => {
  if (app) await app.close();
  app = null;
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  _resetLtiKeyCache();
});

/** The production composition: the secured scope (registerLtiRoutes) registers FIRST. */
async function productionApp(db: unknown): Promise<FastifyInstance> {
  app = await buildApp({ db: db as never });
  await app.ready();
  return app;
}

async function served(a: FastifyInstance, url = "/api/lti/jwks") {
  const res = await a.inject({ method: "GET", url });
  expect(res.statusCode, url).toBe(200);
  return { res, keys: (res.json() as { keys: Array<Record<string, unknown>> }).keys };
}

function expectPublicOnly(keys: Array<Record<string, unknown>>, body: string, secrets: string[] = []) {
  for (const key of keys) {
    for (const m of PRIVATE_MEMBERS) expect(key[m], `${String(key.kid)}.${m}`).toBeUndefined();
  }
  for (const secret of secrets) expect(body).not.toContain(secret);
}

describe("GET /api/lti/jwks — the jwks_uri AIVO registers", () => {
  it("serves the LTI_PRIVATE_KEY kid through buildApp on its normal defaults (no auth header needed)", async () => {
    const a = await productionApp(fakeDb([]));
    const { res, keys } = await served(a);
    expect(keys.map((k) => k.kid)).toEqual(["aivo-lti-key-1"]);
    expect(keys[0]).toEqual({ kty: "RSA", kid: "aivo-lti-key-1", use: "sig", alg: "RS256", n: current.publicJwk.n, e: current.publicJwk.e });
    expect(res.headers["cache-control"]).toBe("public, max-age=300");
    expectPublicOnly(keys, res.body, [String(current.privateJwk.d)]);
  });

  it("serves the env keys with no database handle (was a 503 from the DB-only handler)", async () => {
    const a = await productionApp(null);
    const { keys } = await served(a);
    expect(keys.map((k) => k.kid)).toEqual(["aivo-lti-key-1"]);
  });

  it("serves the current AND previous LTI keys during a rotation overlap", async () => {
    process.env.LTI_KID = "aivo-lti-key-2";
    process.env.LTI_PRIVATE_KEY_PREVIOUS = previous.pem;
    process.env.LTI_KID_PREVIOUS = "aivo-lti-key-1";
    const a = await productionApp(fakeDb([]));
    const { res, keys } = await served(a);
    expect(keys.map((k) => k.kid)).toEqual(["aivo-lti-key-2", "aivo-lti-key-1"]);
    expect(keys[1].n).toBe(previous.publicJwk.n);
    expectPublicOnly(keys, res.body, [String(current.privateJwk.d), String(previous.privateJwk.d)]);

    // A message signed just before the rotation (previous key) still verifies.
    const before = await new jose.SignJWT({})
      .setProtectedHeader({ alg: "RS256", kid: "aivo-lti-key-1" })
      .setIssuer("aivo-client")
      .setExpirationTime("5m")
      .sign(await jose.importPKCS8(previous.pem, "RS256"));
    await expect(jose.jwtVerify(before, jose.createLocalJWKSet({ keys: keys as jose.JWK[] }))).resolves.toBeTruthy();
  });

  it("unions the DB keys (active + grace window), de-duplicated by kid with the env key winning", async () => {
    const now = Date.now();
    const imposter = await keyPair();
    const a = await productionApp(
      fakeDb([
        // Same kid as the env key, different material: must not shadow it.
        dbRow({ ...imposter.publicJwk, kid: "aivo-lti-key-1", alg: "RS256", use: "sig" }),
        dbRow({ kty: "RSA", kid: "oidc-active", use: "sig", alg: "RS256", n: "pub-n", e: "AQAB" }),
        dbRow(
          { kty: "RSA", kid: "oidc-graced", use: "sig", alg: "RS256", n: "pub-n2", e: "AQAB" },
          { active: false, rotatedAt: new Date(now - ROTATION_GRACE_MS / 2) },
        ),
        dbRow(
          { kty: "RSA", kid: "oidc-expired", use: "sig", alg: "RS256", n: "pub-n3", e: "AQAB" },
          { active: false, rotatedAt: new Date(now - ROTATION_GRACE_MS - 60_000) },
        ),
        // The same DB kid twice is served once.
        dbRow({ kty: "RSA", kid: "oidc-active", use: "sig", alg: "RS256", n: "pub-n4", e: "AQAB" }),
      ]),
    );
    const { keys } = await served(a);
    expect(keys.map((k) => k.kid)).toEqual(["aivo-lti-key-1", "oidc-active", "oidc-graced"]);
    expect(keys[0].n).toBe(current.publicJwk.n);
    expect(keys[1].n).toBe("pub-n");

    // What AIVO signs with still verifies against the advertised set.
    const signing = (await getCurrentLtiSigningKey())!;
    const jwt = await new jose.SignJWT({}).setProtectedHeader({ alg: "RS256", kid: signing.kid }).sign(signing.key);
    await expect(jose.jwtVerify(jwt, jose.createLocalJWKSet({ keys: keys as jose.JWK[] }))).resolves.toBeTruthy();
  });

  it("never serves private or symmetric key material, even from a malformed DB row", async () => {
    const leaked = await keyPair();
    const a = await productionApp(
      fakeDb([
        // A full private JWK written into public_jwk by mistake.
        dbRow({ ...leaked.privateJwk, kid: "oidc-leaky", alg: "RS256", use: "sig" }),
        dbRow({ kty: "oct", kid: "oidc-hmac", k: "c3ltbWV0cmljLXNlY3JldA" }),
        dbRow({ kty: "RSA", use: "sig", alg: "RS256", n: "no-kid", e: "AQAB" }),
        dbRow(null),
      ]),
    );
    for (const url of ["/api/lti/jwks", "/.well-known/jwks.json"]) {
      const { res, keys } = await served(a, url);
      expect(keys.map((k) => k.kid)).toEqual(["aivo-lti-key-1", "oidc-leaky"]);
      expect(Object.keys(keys[1]).sort()).toEqual(["alg", "e", "kid", "kty", "n", "use"]);
      expectPublicOnly(keys, res.body, [
        String(current.privateJwk.d),
        String(leaked.privateJwk.d),
        String(leaked.privateJwk.p),
        String(leaked.privateJwk.q),
        String(leaked.privateJwk.dp),
        String(leaked.privateJwk.dq),
        String(leaked.privateJwk.qi),
        "c3ltbWV0cmljLXNlY3JldA",
      ]);
    }
  });

  it("serves the identical set and cache policy at /.well-known/jwks.json", async () => {
    const a = await productionApp(fakeDb([dbRow({ kty: "RSA", kid: "oidc-active", use: "sig", alg: "RS256", n: "pub-n", e: "AQAB" })]));
    const registered = await served(a, "/api/lti/jwks");
    const wellKnown = await served(a, "/.well-known/jwks.json");
    expect(wellKnown.res.body).toBe(registered.res.body);
    expect(wellKnown.res.headers["cache-control"]).toBe(registered.res.headers["cache-control"]);
  });

  it("a failed DB read still serves the LTI keys, uncached", async () => {
    const a = await productionApp(
      fakeDb(() => {
        throw new Error("relation \"oidc_signing_keys\" does not exist");
      }),
    );
    const { res, keys } = await served(a);
    expect(keys.map((k) => k.kid)).toEqual(["aivo-lti-key-1"]);
    expect(res.headers["cache-control"]).toBe("no-store");
  });
});

describe("one owner for the JWKS paths, whatever the registration order", () => {
  const DB_KEY = { kty: "RSA", kid: "oidc-active", use: "sig", alg: "RS256", n: "pub-n", e: "AQAB" };
  const compositions: Array<[string, (a: FastifyInstance, db: never) => Promise<void>]> = [
    [
      "secured scope first (server.ts order)",
      async (a, db) => {
        await a.register(async (secured) => registerLtiRoutes(secured, db));
        registerLtiOidcRoutes(a, db);
      },
    ],
    [
      "secured scope last",
      async (a, db) => {
        registerLtiOidcRoutes(a, db);
        await a.register(async (secured) => registerLtiRoutes(secured, db));
      },
    ],
    ["both at the root, LTI routes first", async (a, db) => { registerLtiRoutes(a, db); registerLtiOidcRoutes(a, db); }],
    ["both at the root, OIDC routes first", async (a, db) => { registerLtiOidcRoutes(a, db); registerLtiRoutes(a, db); }],
  ];

  for (const [name, compose] of compositions) {
    it(name, async () => {
      app = Fastify({ logger: false });
      await compose(app, fakeDb([dbRow(DB_KEY)]) as never);
      await app.ready();
      for (const url of ["/api/lti/jwks", "/.well-known/jwks.json"]) {
        const { keys } = await served(app, url);
        expect(keys.map((k) => k.kid), url).toEqual(["aivo-lti-key-1", "oidc-active"]);
      }
    });
  }

  it("registerLtiRoutes on its own registers no JWKS path", async () => {
    app = Fastify({ logger: false });
    registerLtiRoutes(app, fakeDb([dbRow(DB_KEY)]) as never);
    await app.ready();
    expect(app.hasRoute({ method: "GET", url: "/api/lti/jwks" })).toBe(false);
    expect(app.hasRoute({ method: "GET", url: "/.well-known/jwks.json" })).toBe(false);
  });
});

describe("every key AIVO signs with is in the advertised set", () => {
  async function advertised(): Promise<{ keys: jose.JWK[] }> {
    const a = await productionApp(fakeDb([]));
    return { keys: (await served(a)).keys as jose.JWK[] };
  }

  /** Mint an AGS bearer against a stub token endpoint and return AIVO's client assertion. */
  async function agsClientAssertion(opts: { privateKeyPem?: string; kid?: string } = {}): Promise<string> {
    let assertion = "";
    await mintAgsAccessToken(
      { platformId: "p-1", issuer: "https://lms.example", clientId: "aivo-client", authTokenUrl: "https://lms.example/token" },
      {
        ...opts,
        fetchImpl: async (_url, init) => {
          assertion = new URLSearchParams(String(init?.body)).get("client_assertion") ?? "";
          return new Response(JSON.stringify({ access_token: "platform-bearer" }), { status: 200 });
        },
      },
    );
    return assertion;
  }

  for (const kid of [undefined, "district-kid-7"]) {
    it(`AGS client assertion (LTI_KID ${kid ?? "unset"}) — its header kid is served and its signature verifies`, async () => {
      if (kid) process.env.LTI_KID = kid;
      const set = await advertised();
      const assertion = await agsClientAssertion();
      const header = jose.decodeProtectedHeader(assertion);
      expect(header.kid).toBe(kid ?? "aivo-lti-key-1");
      expect(set.keys.map((k) => k.kid)).toContain(header.kid);
      const { payload } = await jose.jwtVerify(assertion, jose.createLocalJWKSet(set), {
        issuer: "aivo-client",
        audience: "https://lms.example/token",
      });
      expect(payload.sub).toBe("aivo-client");
    });
  }

  for (const blank of ["", "   "]) {
    it(`a blank LTI_KID (${JSON.stringify(blank)}) counts as unset — every signing kid is served, never kid ""`, async () => {
      process.env.LTI_KID = blank;
      process.env.LTI_PRIVATE_KEY_PREVIOUS = previous.pem;
      process.env.LTI_KID_PREVIOUS = blank;
      const set = await advertised();
      expect(set.keys.map((k) => k.kid)).toEqual(["aivo-lti-key-1", "aivo-lti-key-0"]);
      const signing = (await getCurrentLtiSigningKey())!;
      const bearer = await mintLtiAccessToken({ clientId: "aivo-client", scopes: ["s"], platformId: "p-1" });
      const assertion = await agsClientAssertion();
      for (const kid of [signing.kid, jose.decodeProtectedHeader(bearer).kid, jose.decodeProtectedHeader(assertion).kid]) {
        expect(kid).toBe("aivo-lti-key-1");
      }
      await expect(
        jose.jwtVerify(assertion, jose.createLocalJWKSet(set), { issuer: "aivo-client", audience: "https://lms.example/token" }),
      ).resolves.toBeTruthy();
      await expect(
        jose.jwtVerify(bearer, jose.createLocalJWKSet(set), { issuer: ltiToolIssuer(), audience: ltiToolIssuer() }),
      ).resolves.toBeTruthy();
    });
  }

  it("deep-linking response key (getCurrentLtiSigningKey) and minted access tokens — kid served, signature verifies", async () => {
    process.env.LTI_KID = "aivo-lti-key-2";
    process.env.LTI_PRIVATE_KEY_PREVIOUS = previous.pem;
    const set = await advertised();
    // POST /api/lti/deeplinking/select signs with exactly this key/kid
    // (the full launch → select → verify flow: __tests__/lti-services.test.ts,
    // __tests__/lti-deep-linking.test.ts, ix04-journey-lti.test.ts step 3).
    const signing = (await getCurrentLtiSigningKey())!;
    expect(set.keys.map((k) => k.kid)).toContain(signing.kid);
    const bearer = await mintLtiAccessToken({ clientId: "aivo-client", scopes: ["s"], platformId: "p-1" });
    expect(jose.decodeProtectedHeader(bearer).kid).toBe("aivo-lti-key-2");
    await expect(
      jose.jwtVerify(bearer, jose.createLocalJWKSet(set), { issuer: ltiToolIssuer(), audience: ltiToolIssuer() }),
    ).resolves.toBeTruthy();
  });
});

describe("toPublicToolJwk", () => {
  it("keeps only the public members of RSA / EC / OKP keys", async () => {
    const ec = await jose.generateKeyPair("ES256", { extractable: true });
    const ecPrivate = { ...(await jose.exportJWK(ec.privateKey)), kid: "ec-1" };
    expect(Object.keys(toPublicToolJwk(ecPrivate)!).sort()).toEqual(["crv", "kid", "kty", "x", "y"]);
    const ed = await jose.generateKeyPair("EdDSA", { extractable: true });
    const edPrivate = { ...(await jose.exportJWK(ed.privateKey)), kid: "ed-1" };
    expect(Object.keys(toPublicToolJwk(edPrivate)!).sort()).toEqual(["crv", "kid", "kty", "x"]);
  });

  it("drops symmetric, unknown, kid-less and incomplete keys", () => {
    expect(toPublicToolJwk({ kty: "oct", kid: "h", k: "secret" })).toBeNull();
    expect(toPublicToolJwk({ kty: "XYZ", kid: "x" })).toBeNull();
    expect(toPublicToolJwk({ kty: "RSA", n: "n", e: "AQAB" })).toBeNull();
    expect(toPublicToolJwk({ kty: "RSA", kid: "r", n: "n" })).toBeNull();
    expect(toPublicToolJwk(null)).toBeNull();
    expect(toPublicToolJwk("RSA")).toBeNull();
  });
});
