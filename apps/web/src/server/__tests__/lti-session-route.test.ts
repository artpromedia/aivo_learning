/**
 * LTI session exchange (/api/integrations/lti/session) — the web half of the
 * LTI 1.3 launch handoff.
 *
 * integration-svc signs a short-lived aivo_lti_session (HS256,
 * LTI_SESSION_SECRET) after validating a launch; this route must verify it,
 * write the SAME sealed aivo_session cookie the login route writes, and
 * forward into the role's surface. Drives the real handlers with a mocked
 * next/headers cookie jar and asserts fail-closed behaviour for tampered /
 * expired / absent tokens (no cookie is ever written on failure).
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import * as jose from "jose";

// Cookie jar behind the mocked next/headers — captures writeSession's set().
let jar: Record<string, string> = {};
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar[name] !== undefined ? { value: jar[name] } : undefined),
    set: (name: string, value: string) => {
      jar[name] = value;
    },
  }),
  headers: async () => ({ get: () => null }),
}));

const SECRET = "test-lti-session-secret";

interface TokenClaims {
  sub?: string;
  role?: string;
  email?: string;
  name?: string;
  tenantId?: string;
  lti?: Record<string, unknown>;
}

async function signLtiSession(
  claims: TokenClaims,
  { secret = SECRET, expiresIn = "5m" }: { secret?: string; expiresIn?: string } = {},
): Promise<string> {
  return new jose.SignJWT({ ...claims })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret));
}

const teacherClaims: TokenClaims = {
  sub: "lti-user-42",
  role: "TEACHER",
  email: "teacher@example.edu",
  name: "Terry Teacher",
  tenantId: "00000000-0000-0000-0000-0000000000aa",
  lti: { issuer: "https://canvas.instructure.com", contextId: "course-101" },
};

beforeAll(() => {
  process.env.LTI_SESSION_SECRET = SECRET;
});

beforeEach(() => {
  jar = {};
});

async function routeHandlers() {
  return import("../../app/api/integrations/lti/session/route");
}

async function readSessionCookie(): Promise<Record<string, unknown> | null> {
  const { openSession } = await import("../../lib/auth/cookie-crypto");
  return openSession<Record<string, unknown>>(jar["aivo_session"]);
}

describe("GET /api/integrations/lti/session", () => {
  it("verifies the token, writes the platform session cookie, and forwards per role", async () => {
    const { GET } = await routeHandlers();
    const token = await signLtiSession(teacherClaims);
    const res = await GET(
      new Request(
        `http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(token)}`,
      ),
    );
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/teacher");

    const session = await readSessionCookie();
    expect(session).toMatchObject({
      userId: "lti-user-42",
      role: "teacher", // uppercase LTI role mapped exactly like identity-svc logins
      tenantId: "00000000-0000-0000-0000-0000000000aa",
      email: "teacher@example.edu",
      name: "Terry Teacher",
    });
  });

  it("forwards to the deep-linked next path when it is a safe relative path", async () => {
    const { GET } = await routeHandlers();
    const token = await signLtiSession(teacherClaims);
    const res = await GET(
      new Request(
        `http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(token)}&next=${encodeURIComponent("/learn/lesson-1?unit=2")}`,
      ),
    );
    expect(res.status).toBe(303);
    const location = new URL(res.headers.get("location")!);
    expect(`${location.pathname}${location.search}`).toBe("/learn/lesson-1?unit=2");
  });

  it("never follows an absolute/protocol-relative next (open-redirect guard)", async () => {
    const { GET } = await routeHandlers();
    for (const evil of ["https://evil.example/phish", "//evil.example/phish"]) {
      jar = {};
      const token = await signLtiSession(teacherClaims);
      const res = await GET(
        new Request(
          `http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(token)}&next=${encodeURIComponent(evil)}`,
        ),
      );
      expect(res.status).toBe(303);
      const location = new URL(res.headers.get("location")!);
      expect(location.origin).toBe("http://localhost");
      expect(location.pathname).toBe("/teacher");
    }
  });

  it("maps LEARNER launches to the learner surface", async () => {
    const { GET } = await routeHandlers();
    const token = await signLtiSession({ sub: "lti-learner-7", role: "LEARNER" });
    const res = await GET(
      new Request(
        `http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(token)}`,
      ),
    );
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/learner");
    expect(await readSessionCookie()).toMatchObject({ userId: "lti-learner-7", role: "learner" });
  });

  it("rejects a tampered token and writes NO cookie", async () => {
    const { GET } = await routeHandlers();
    const wrongKey = await signLtiSession(teacherClaims, { secret: "some-other-secret" });
    const forged = (await signLtiSession(teacherClaims)).slice(0, -4) + "AAAA";
    for (const bad of [wrongKey, forged, "garbage.token.value"]) {
      jar = {};
      const res = await GET(
        new Request(
          `http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(bad)}`,
        ),
      );
      expect(res.status).toBe(401);
      const body = (await res.json()) as { status: string; error?: { code: string } };
      expect(body.status).toBe("error");
      expect(body.error?.code).toBe("INVALID_LTI_SESSION");
      expect(jar["aivo_session"]).toBeUndefined();
    }
  });

  it("rejects an expired token", async () => {
    const { GET } = await routeHandlers();
    const token = await signLtiSession(teacherClaims, { expiresIn: "-10s" });
    const res = await GET(
      new Request(
        `http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(token)}`,
      ),
    );
    expect(res.status).toBe(401);
    expect(jar["aivo_session"]).toBeUndefined();
  });

  it("rejects tokens missing identity claims (no sub / unknown role)", async () => {
    const { GET } = await routeHandlers();
    for (const claims of [{ role: "TEACHER" }, { sub: "u-1", role: "SUPERUSER" }]) {
      jar = {};
      const token = await signLtiSession(claims as TokenClaims);
      const res = await GET(
        new Request(
          `http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(token)}`,
        ),
      );
      expect(res.status).toBe(401);
      expect(jar["aivo_session"]).toBeUndefined();
    }
  });

  it("400s when the token is absent", async () => {
    const { GET } = await routeHandlers();
    const res = await GET(new Request("http://localhost/api/integrations/lti/session"));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: { code: string } };
    expect(body.error?.code).toBe("MISSING_TOKEN");
  });
});

describe("POST /api/integrations/lti/session", () => {
  it("exchanges a valid token for a session cookie and returns the forward target", async () => {
    const { POST } = await routeHandlers();
    const token = await signLtiSession(teacherClaims);
    const res = await POST(
      new Request("http://localhost/api/integrations/lti/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ aivo_lti_session: token, next: "/learn/lesson-1" }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      data: { userId: string; role: string; next: string };
    };
    expect(body.status).toBe("success");
    expect(body.data).toMatchObject({
      userId: "lti-user-42",
      role: "teacher",
      next: "/learn/lesson-1",
    });
    expect(await readSessionCookie()).toMatchObject({ userId: "lti-user-42", role: "teacher" });
  });

  it("accepts urlencoded form posts and rejects invalid tokens without a cookie", async () => {
    const { POST } = await routeHandlers();
    const token = await signLtiSession({ sub: "lti-caregiver-1", role: "CAREGIVER" });
    const ok = await POST(
      new Request("http://localhost/api/integrations/lti/session", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ aivo_lti_session: token }).toString(),
      }),
    );
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { data: { next: string } }).data.next).toBe("/caregiver");
    expect(await readSessionCookie()).toMatchObject({ role: "caregiver" });

    // BX11: an LMS launch never seals an AIVO admin role, even with a valid signature.
    jar = {};
    const admin = await POST(
      new Request("http://localhost/api/integrations/lti/session", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          aivo_lti_session: await signLtiSession({ sub: "lti-admin-1", role: "DISTRICT_ADMIN" }),
        }).toString(),
      }),
    );
    expect(admin.status).not.toBe(200);
    expect(jar["aivo_session"]).toBeUndefined();

    jar = {};
    const bad = await POST(
      new Request("http://localhost/api/integrations/lti/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ aivo_lti_session: "tampered" }),
      }),
    );
    expect(bad.status).toBe(401);
    expect(jar["aivo_session"]).toBeUndefined();
  });
});

describe("IX04 — JIT-linked identity, LTI link and deep-link handoff", () => {
  const AIVO_TEACHER = "00000000-0000-4000-8000-0000000000a7";
  const AIVO_LEARNER_USER = "00000000-0000-4000-8000-0000000000b7";
  const LEARNER_ROW = "00000000-0000-4000-8000-0000000000c7";
  const ltiBlock = {
    issuer: "https://canvas.instructure.com",
    deploymentId: "dep-1",
    contextId: "course-101",
    contextTitle: "Period 3 Math",
    contextDbId: "00000000-0000-4000-8000-0000000000d1",
    resourceLinkId: "rl-1",
    resourceLinkDbId: "00000000-0000-4000-8000-0000000000d2",
    platformSub: "canvas-user-42",
    classroomId: "00000000-0000-4000-8000-0000000000d3",
    assignmentId: "00000000-0000-4000-8000-0000000000d4",
  };

  async function signDeepLink(claims: Record<string, unknown>, secret = SECRET): Promise<string> {
    return new jose.SignJWT({ use: "lti_deep_link", ...claims })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("30m")
      .sign(new TextEncoder().encode(secret));
  }

  it("seals the AIVO user, the learner id and ONLY the allowlisted LTI ids", async () => {
    const { GET } = await routeHandlers();
    const token = await signLtiSession({
      sub: AIVO_LEARNER_USER,
      role: "LEARNER",
      tenantId: "00000000-0000-0000-0000-0000000000aa",
      learnerId: LEARNER_ROW,
      lti: ltiBlock,
    } as TokenClaims);
    const res = await GET(
      new Request(`http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(token)}`),
    );
    expect(res.status).toBe(303);
    const session = await readSessionCookie();
    expect(session).toMatchObject({ userId: AIVO_LEARNER_USER, role: "learner", learnerId: LEARNER_ROW });
    expect(session!.lti).toEqual({
      issuer: "https://canvas.instructure.com",
      platformSub: "canvas-user-42",
      deploymentId: "dep-1",
      resourceLinkDbId: ltiBlock.resourceLinkDbId,
      contextDbId: ltiBlock.contextDbId,
      classroomId: ltiBlock.classroomId,
      assignmentId: ltiBlock.assignmentId,
    });
  });

  it("a learnerId on a non-learner token, malformed ids and pre-IX04 lti blocks are never sealed", async () => {
    const { GET } = await routeHandlers();
    const teacher = await signLtiSession({
      sub: AIVO_TEACHER,
      role: "TEACHER",
      learnerId: LEARNER_ROW,
      lti: { ...ltiBlock, assignmentId: "not-a-uuid", classroomId: 7 },
    } as TokenClaims);
    await GET(new Request(`http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(teacher)}`));
    const sealed = await readSessionCookie();
    expect(sealed).not.toHaveProperty("learnerId");
    expect((sealed!.lti as Record<string, unknown>).assignmentId).toBeNull();
    expect((sealed!.lti as Record<string, unknown>).classroomId).toBeNull();

    jar = {};
    const legacy = await signLtiSession(teacherClaims); // pre-IX04: no platformSub
    await GET(new Request(`http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(legacy)}`));
    expect(await readSessionCookie()).not.toHaveProperty("lti");
  });

  it("forwards a teacher's verified deep-link session to the picker", async () => {
    const { GET } = await routeHandlers();
    const token = await signLtiSession({ sub: AIVO_TEACHER, role: "TEACHER", lti: ltiBlock } as TokenClaims);
    const dl = await signDeepLink({ aivo_user_id: AIVO_TEACHER, platform_iss: "https://canvas.instructure.com" });
    const res = await GET(
      new Request(
        `http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(token)}&next=${encodeURIComponent("/lti/deep-link")}&aivo_lti_deep_link=${encodeURIComponent(dl)}`,
      ),
    );
    expect(res.status).toBe(303);
    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe("http://localhost");
    expect(location.pathname).toBe("/lti/deep-link");
    expect(location.searchParams.get("session")).toBe(dl);
  });

  it("never forwards a forged, foreign-user or non-teacher deep-link session", async () => {
    const { GET, POST } = await routeHandlers();
    const teacher = await signLtiSession({ sub: AIVO_TEACHER, role: "TEACHER" });
    const cases = [
      await signDeepLink({ aivo_user_id: AIVO_TEACHER }, "attacker-secret"),
      await signDeepLink({ aivo_user_id: "00000000-0000-4000-8000-00000000beef" }),
      await signDeepLink({ aivo_user_id: AIVO_TEACHER, use: "lti_oidc_state" }),
      "garbage",
    ];
    for (const dl of cases) {
      jar = {};
      const res = await GET(
        new Request(
          `http://localhost/api/integrations/lti/session?aivo_lti_session=${encodeURIComponent(teacher)}&aivo_lti_deep_link=${encodeURIComponent(dl)}`,
        ),
      );
      expect(new URL(res.headers.get("location")!).pathname).toBe("/teacher");
    }
    const learner = await signLtiSession({ sub: AIVO_LEARNER_USER, role: "LEARNER" });
    const dl = await signDeepLink({ aivo_user_id: AIVO_LEARNER_USER });
    const res = await POST(
      new Request("http://localhost/api/integrations/lti/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ aivo_lti_session: learner, aivo_lti_deep_link: dl }),
      }),
    );
    expect(((await res.json()) as { data: { next: string } }).data.next).toBe("/learner");

    const okDl = await signDeepLink({ aivo_user_id: AIVO_TEACHER });
    const ok = await POST(
      new Request("http://localhost/api/integrations/lti/session", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ aivo_lti_session: teacher, aivo_lti_deep_link: okDl }).toString(),
      }),
    );
    expect(((await ok.json()) as { data: { next: string } }).data.next).toBe(
      `/lti/deep-link?session=${encodeURIComponent(okDl)}`,
    );
  });
});
