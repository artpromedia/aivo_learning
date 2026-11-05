/**
 * Access-token audience (red team 2026-11-04, SEC-2).
 *
 * identity-svc stamps exactly one PLANE audience on every access token it
 * mints: `aivo:customer`, or `aivo:platform` for platform operators
 * (impersonation tokens are customer-plane). Purpose-carrying exchange tokens
 * get none. identity-svc's own bearer checks pass
 * `bearerAudiences("identity-svc")`, so a token minted for another audience
 * is refused here. One plane audience also keeps tokens small enough for the
 * web session cookie.
 *
 * Runs without a database (fake db for the claim builder, in-memory
 * impersonation store).
 */
import { afterEach, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import {
  CUSTOMER_PLANE_AUDIENCE,
  PLATFORM_PLANE_AUDIENCE,
  bearerAudiences,
  initKeys,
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
  it("accepts its own audience and both planes", () => {
    assert.deepEqual([...BEARER_AUDIENCE], [
      "aivo:identity-svc",
      CUSTOMER_PLANE_AUDIENCE,
      PLATFORM_PLANE_AUDIENCE,
    ]);
  });
});

describe("access tokens carry exactly one plane audience", () => {
  it("customer tokens (signAccessToken) carry aivo:customer", async () => {
    const token = await signAccessToken({ sub: "u1", tenantId: "t1", role: "TEACHER" });
    assert.equal(decode(token).aud, CUSTOMER_PLANE_AUDIENCE);
    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    for (const svc of ["tutor-svc", "identity-svc", "research-svc", "learning-svc"]) {
      const claims = await verifyJWT<JWTPayload>(token, { audience: bearerAudiences(svc) });
      assert.equal(claims.sub, "u1");
    }
  });

  it("platform operator tokens carry aivo:platform", async () => {
    const token = await signAccessToken({ sub: "op1", tenantId: "", role: "PLATFORM_ADMIN" });
    assert.equal(decode(token).aud, PLATFORM_PLANE_AUDIENCE);
    assert.equal(accessTokenAudience("SUPPORT"), PLATFORM_PLANE_AUDIENCE);
    assert.equal(accessTokenAudience("PARENT"), CUSTOMER_PLANE_AUDIENCE);
    assert.equal(accessTokenAudience("DISTRICT_ADMIN"), CUSTOMER_PLANE_AUDIENCE);
    // Refused by a service the platform console does not call.
    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    await assert.rejects(verifyJWT(token, { audience: bearerAudiences("research-svc") }), /includes none of/);
    assert.equal((await verifyJWT<JWTPayload>(token, { audience: BEARER_AUDIENCE })).sub, "op1");
  });

  it("a caller-supplied aud cannot replace the stamped audience", async () => {
    const token = await signAccessToken({
      sub: "u2",
      tenantId: "t1",
      role: "TEACHER",
      aud: ["aivo:somewhere-else", "aivo:platform"],
    });
    assert.equal(decode(token).aud, CUSTOMER_PLANE_AUDIENCE);
  });

  it("buildAccessTokenClaims / mintAccessToken stamp aud by plane", async () => {
    const parent = await buildAccessTokenClaims(noDb, {
      id: "p1",
      tenantId: "t1",
      role: "PARENT",
      email: "p@example.test",
    } as never);
    assert.equal(parent.aud, CUSTOMER_PLANE_AUDIENCE);
    assert.equal(parent.token_use, "access");

    const operator = await buildAccessTokenClaims(noDb, {
      id: "op1",
      tenantId: null,
      role: "PLATFORM_ADMIN",
    } as never);
    assert.equal(operator.aud, PLATFORM_PLANE_AUDIENCE);

    const minted = await mintAccessToken(noDb, { id: "p1", tenantId: "t1", role: "PARENT" } as never);
    assert.equal(decode(minted).aud, CUSTOMER_PLANE_AUDIENCE);
    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    const claims = await verifyJWT<JWTPayload>(minted, { audience: bearerAudiences("family-svc") });
    assert.equal(claims.sub, "p1");
  });

  it("impersonation claims carry the customer plane audience", () => {
    const claims = buildImpersonationClaims({
      actorId: "admin-1",
      subject: { userId: "u2", role: "learner", tenantId: "t1" },
      reason: "support",
      ttlSeconds: 600,
      allowWrites: false,
      sessionId: "imp_1",
    });
    assert.equal(claims.aud, CUSTOMER_PLANE_AUDIENCE);
  });

  // Budget check for the web session cookie (one plane aud instead of a
  // 30-entry list). A district-scoped admin with the full DISTRICT_ADMIN
  // permission set (11), MFA session context, a 48-character email, a name
  // and three school ids in availableSchoolIds. The RS256 signature alone is
  // 342 bytes; the payload is the rest.
  it("a district admin token with 11 permissions, a long email and 3 schoolIds stays under 1,400 bytes", async () => {
    const email = "alexandra.montgomery@springfield-usd.example.org";
    assert.equal(email.length, 48);
    const claims = await buildAccessTokenClaims(
      noDb,
      {
        id: crypto.randomUUID(),
        tenantId: crypto.randomUUID(),
        role: "DISTRICT_ADMIN",
        email,
        name: "Alexandra Montgomery",
      } as never,
      {
        sid: crypto.randomUUID(),
        amr: ["pwd", "mfa"],
        acr: "aal2",
        authTime: Date.now(),
      },
    );
    assert.equal((claims.permissions as string[]).length, 11);
    const token = await signJWT(
      {
        ...claims,
        availableSchoolIds: [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()],
      },
      "15m",
    );
    const bytes = Buffer.byteLength(token, "utf8");
    assert.equal(decode(token).aud, CUSTOMER_PLANE_AUDIENCE);
    assert.ok(bytes < 1400, `district admin access token is ${bytes} bytes`);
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
  it("the minted impersonation token carries the customer plane audience", async () => {
    const res = await startImpersonation(PLATFORM_PLANE_AUDIENCE);
    assert.equal(res.statusCode, 201);
    assert.equal(decode(res.json().token).aud, CUSTOMER_PLANE_AUDIENCE);
  });

  it("refuses an actor bearer minted for another service", async () => {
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
