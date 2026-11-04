/**
 * Access-token audience (red team 2026-11-04, SEC-2).
 *
 * identity-svc stamps `aud` on every access token it mints: the web app plus
 * every service that verifies user bearers (platform operators also get
 * aivo:platform-admin). Purpose-carrying exchange tokens get none. And
 * identity-svc's own bearer checks pass `aivo:identity-svc`, so a token
 * minted for another audience is refused here.
 *
 * Runs without a database (fake db for the claim builder, in-memory
 * impersonation store).
 */
import { after, afterEach, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import {
  CUSTOMER_ACCESS_AUDIENCES,
  PLATFORM_ACCESS_AUDIENCES,
  initKeys,
  serviceAudience,
  signJWT,
  verifyJWT,
  type JWTPayload,
} from "@aivo/security";
import { accessTokenAudience, signAccessToken } from "../src/lib/jwt.js";
import { buildImpersonationClaims } from "../src/lib/impersonation.js";
import { buildAccessTokenClaims, mintAccessToken } from "../src/routes/auth.js";
import { BEARER_AUDIENCE } from "../src/lib/bearer-audience.js";
import {
  registerImpersonationRoutes,
  type ImpersonationDeps,
} from "../src/routes/impersonation.js";
import { createInMemoryImpersonationStore } from "../src/lib/impersonation-store.js";

const prevMode = process.env.AIVO_JWT_AUDIENCE_MODE;

before(async () => {
  await initKeys();
});

afterEach(() => {
  if (prevMode === undefined) delete process.env.AIVO_JWT_AUDIENCE_MODE;
  else process.env.AIVO_JWT_AUDIENCE_MODE = prevMode;
});

/** A db whose every query fails: the claim builder falls back to the base role. */
const noDb = {
  select() {
    throw new Error("no database in this test");
  },
};

function decode(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
}

describe("identity-svc bearer audience", () => {
  it("is aivo:identity-svc", () => {
    assert.equal(BEARER_AUDIENCE, "aivo:identity-svc");
  });
});

describe("access tokens carry aud", () => {
  it("customer access tokens (signAccessToken) carry the customer audiences", async () => {
    const token = await signAccessToken({ sub: "u1", tenantId: "t1", role: "TEACHER" });
    assert.deepEqual(decode(token).aud, [...CUSTOMER_ACCESS_AUDIENCES]);
    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    for (const svc of ["tutor-svc", "identity-svc", "admin-svc", "learning-svc"]) {
      const claims = await verifyJWT<JWTPayload>(token, { audience: serviceAudience(svc) });
      assert.equal(claims.sub, "u1");
    }
    await assert.rejects(verifyJWT(token, { audience: "aivo:platform-admin" }), /does not include/);
  });

  it("platform operator tokens carry the platform audiences", async () => {
    const token = await signAccessToken({ sub: "op1", tenantId: "", role: "PLATFORM_ADMIN" });
    assert.deepEqual(decode(token).aud, [...PLATFORM_ACCESS_AUDIENCES]);
    assert.ok((decode(token).aud as string[]).includes("aivo:platform-admin"));
    assert.deepEqual(accessTokenAudience("SUPPORT"), [...PLATFORM_ACCESS_AUDIENCES]);
    assert.deepEqual(accessTokenAudience("PARENT"), [...CUSTOMER_ACCESS_AUDIENCES]);
  });

  it("a caller-supplied aud cannot replace the stamped audience", async () => {
    const token = await signAccessToken({
      sub: "u2",
      tenantId: "t1",
      role: "TEACHER",
      aud: "aivo:somewhere-else",
    });
    assert.deepEqual(decode(token).aud, [...CUSTOMER_ACCESS_AUDIENCES]);
  });

  it("buildAccessTokenClaims / mintAccessToken stamp aud by plane", async () => {
    const parent = await buildAccessTokenClaims(noDb, {
      id: "p1",
      tenantId: "t1",
      role: "PARENT",
      email: "p@example.test",
    } as never);
    assert.deepEqual(parent.aud, [...CUSTOMER_ACCESS_AUDIENCES]);
    assert.equal(parent.token_use, "access");

    const operator = await buildAccessTokenClaims(noDb, {
      id: "op1",
      tenantId: null,
      role: "PLATFORM_ADMIN",
    } as never);
    assert.deepEqual(operator.aud, [...PLATFORM_ACCESS_AUDIENCES]);

    const minted = await mintAccessToken(noDb, { id: "p1", tenantId: "t1", role: "PARENT" } as never);
    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    const claims = await verifyJWT<JWTPayload>(minted, { audience: serviceAudience("family-svc") });
    assert.equal(claims.sub, "p1");
  });

  it("impersonation claims carry the customer audiences", () => {
    const claims = buildImpersonationClaims({
      actorId: "admin-1",
      subject: { userId: "u2", role: "learner", tenantId: "t1" },
      reason: "support",
      ttlSeconds: 600,
      allowWrites: false,
      sessionId: "imp_1",
    });
    assert.deepEqual(claims.aud, [...CUSTOMER_ACCESS_AUDIENCES]);
  });
});

// ── Impersonation route: mint carries aud; actor bearer audience checked ──

function makeDeps(): ImpersonationDeps {
  return {
    store: createInMemoryImpersonationStore(),
    resolveSubject: async (id) =>
      id === "learner-1"
        ? { userId: "learner-1", role: "learner", tenantId: "t1", ageYears: 9 }
        : null,
    resolveConsent: async (_a, _s, body) => ({
      hasSubjectConsent: !!body.subject_consent,
      hasGuardianConsent: !!body.guardian_consent,
      justificationTicketId: body.justification_ticket_id ?? null,
      platformOverride: !!body.platform_override,
      breakGlassCode: body.break_glass_code ?? null,
      hasOpenIncident: !!body.open_incident,
    }),
    resolveTenantSettings: async () => ({ enabled: true }),
    audit: () => {},
  };
}

async function startImpersonation(actorAud?: unknown) {
  const app = Fastify();
  registerImpersonationRoutes(app, makeDeps());
  const actor = await signJWT(
    {
      sub: "admin-1",
      tenantId: "t1",
      role: "PLATFORM_ADMIN",
      ...(actorAud !== undefined ? { aud: actorAud } : {}),
    } as unknown as JWTPayload,
    "15m",
  );
  const res = await app.inject({
    method: "POST",
    url: "/api/impersonation/start",
    headers: { authorization: `Bearer ${actor}`, "x-step-up-token": "ok" },
    payload: {
      subject_user_id: "learner-1",
      reason: "help with login",
      ttl_seconds: 600,
      guardian_consent: true,
    },
  });
  await app.close();
  return res;
}

describe("POST /api/impersonation/start audience", () => {
  after(() => {
    delete process.env.AIVO_JWT_AUDIENCE_MODE;
  });

  it("the minted impersonation token carries the customer audiences", async () => {
    const res = await startImpersonation([...PLATFORM_ACCESS_AUDIENCES]);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(decode(res.json().token).aud, [...CUSTOMER_ACCESS_AUDIENCES]);
  });

  it("refuses an actor bearer minted for another audience", async () => {
    const res = await startImpersonation(["aivo:web", "aivo:tutor-svc"]);
    assert.equal(res.statusCode, 401);
  });

  it("accepts an actor bearer without aud in accept mode and refuses it in enforce mode", async () => {
    delete process.env.AIVO_JWT_AUDIENCE_MODE;
    assert.equal((await startImpersonation()).statusCode, 201);
    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    assert.equal((await startImpersonation()).statusCode, 401);
  });
});
