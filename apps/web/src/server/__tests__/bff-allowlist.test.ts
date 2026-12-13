/**
 * B01: the generic BFF proxy (app/api/bff/[svc]/[...path]/route.ts, REAL
 * handler) forwards a request only when (svc, method, path) matches
 * lib/services/bff-allowlist.ts; everything else is a 404 envelope and the
 * upstream is never contacted.
 *
 * Pinned here:
 *   1. every call site the extractor finds in apps/web + apps/mobile matches
 *      the allowlist (run in-process, the same check CI runs with --check);
 *   2. the hard denials (comms send/email/push, governance consent writes,
 *      `internal` segments, status-page subscribers, iepCanonical) 404
 *      without an upstream fetch, even where a `:param` would match;
 *   3. an allowlisted learner read still proxies with the identity headers;
 *   4. an unknown method on a known path and traversal segments are refused.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import * as allowlist from "@/lib/services/bff-allowlist";
import { SERVICE_ENV } from "@/lib/services/registry";
import { extractSites, checkTarget } from "../../../scripts/extract-bff-calls.mjs";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" ? (currentCookie ? { value: currentCookie } : undefined) : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const PARENT = "5a0c2f7e-1b3d-4e6f-8a9b-0c1d2e3f4a5b";
const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";
const LEARNER = "7d1e9c2b-4a3f-4b5e-9c6d-1e2f3a4b5c6d";

function fakeBearer(sub: string): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub, tenantId: TENANT, role: "PARENT", exp: 9_999_999_999 })}.sig`;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

async function call(method: Method, svc: string, segments: string[], body?: string, search = "") {
  const route = await import("../../app/api/bff/[svc]/[...path]/route");
  const req = new Request(`http://localhost/api/bff/${svc}/${segments.join("/")}${search}`, {
    method,
    ...(body !== undefined ? { body, headers: { "content-type": "application/json" } } : {}),
  });
  return route[method](req, { params: Promise.resolve({ svc, path: segments }) });
}

const upstream = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } }));

beforeAll(async () => {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: PARENT, role: "parent", tenantId: TENANT, accessToken: fakeBearer(PARENT) });
});

beforeEach(() => {
  // Every service resolves, so a refusal can only come from the allowlist.
  for (const env of Object.values(SERVICE_ENV)) process.env[env] = `http://${env.toLowerCase()}.internal`;
  upstream.mockClear();
  vi.stubGlobal("fetch", upstream);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const env of Object.values(SERVICE_ENV)) delete process.env[env];
});

async function expectDenied(res: Response) {
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ status: "error", error: { code: "NOT_FOUND", message: "Not found", ref: "AIVO-BFF-404" } });
  expect(upstream).not.toHaveBeenCalled();
}

describe("BFF allowlist covers every real frontend call site", () => {
  it("matches each extracted web + mobile call, with every unresolved site under MANUAL_REVIEW", async () => {
    const sites = extractSites("web");
    // Guard against the extractor silently finding nothing (viaService alone has ~450 sites).
    expect(sites.length).toBeGreaterThan(500);
    const { uncovered, unacknowledged, stale } = await checkTarget("web", sites, allowlist);
    expect(uncovered.map((u: { file: string; line: number; entry: unknown }) => [u.file, u.line, u.entry])).toEqual([]);
    expect(unacknowledged.map((u: { file: string; expr: string }) => [u.file, u.expr])).toEqual([]);
    expect(stale).toEqual([]);
  }, 120_000);

  it("every allowlist entry is reachable (no entry is shadowed by a hard denial)", () => {
    for (const [svc, routes] of [...Object.entries(allowlist.BFF_ALLOWLIST), ...Object.entries(allowlist.HARNESS_ROUTES)]) {
      for (const r of routes) {
        const segments = r.pattern.split("/").filter(Boolean).map((s) => (s.startsWith(":") ? "x1" : s === "*" ? "rest" : s));
        expect(allowlist.isAllowed(svc, r.method, segments), `${svc} ${r.method} ${r.pattern}`).toBe(true);
      }
    }
    expect(allowlist.BFF_ALLOWLIST.iepCanonical).toBeUndefined();
  });

  it("allows the teacher objective source excerpt read", () => {
    expect(
      allowlist.isAllowed("family", "GET", [
        "api", "teacher", "curriculum", "versions", "version-id", "objectives", "objective-id", "source",
      ]),
    ).toBe(true);
  });
});

describe("BFF proxy — hard denials 404 without an upstream request", () => {
  it("POST comms /api/comms/email (and send, email/batch, push)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expectDenied(await call("POST", "comms", ["api", "comms", "email"], JSON.stringify({ to: "victim@example.com", secret: "BODY-MARKER" })));
    for (const p of [["send"], ["email", "batch"], ["push"]]) {
      await expectDenied(await call("POST", "comms", ["api", "comms", ...p], "{}"));
    }
    // The denial is logged with svc, method and path, never the body.
    const line = warn.mock.calls.map((c) => String(c[0])).find((l) => l.includes("bff_route_denied"));
    expect(line).toBeDefined();
    expect(JSON.parse(line!)).toMatchObject({ msg: "bff_route_denied", svc: "comms", method: "POST", path: "/api/comms/email" });
    expect(line).not.toContain("BODY-MARKER");
    expect(line).not.toContain("victim@example.com");
  });

  it("comms admin paths", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expectDenied(await call("GET", "comms", ["api", "comms", "admin", "templates"]));
  });

  it("POST governance /consent and /consent/revoke", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expectDenied(await call("POST", "governance", ["consent"], "{}"));
    await expectDenied(await call("POST", "governance", ["consent", "revoke"], "{}"));
  });

  it("GET engagement /api/engagement/internal/reports/engagement", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expectDenied(await call("GET", "engagement", ["api", "engagement", "internal", "reports", "engagement"]));
  });

  it("GET iepCanonical /api/iep/plans, even with IEP_SVC_URL set", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(process.env.IEP_SVC_URL).toBeTruthy();
    await expectDenied(await call("GET", "iepCanonical", ["api", "iep", "plans"]));
    delete process.env.IEP_SVC_URL;
    await expectDenied(await call("GET", "iepCanonical", ["api", "iep", "plans"]));
  });

  it("GET and POST status /api/statuspage/subscribers", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expectDenied(await call("GET", "status", ["api", "statuspage", "subscribers"]));
    await expectDenied(await call("POST", "status", ["api", "statuspage", "subscribers"], "{}"));
  });

  describe("staging fixture routes (/api/__test__/*)", () => {
    const FIXTURE = ["api", "__test__", "quiz-fixture"];
    const fixtureCall = async (headers: Record<string, string>) => {
      const route = await import("../../app/api/bff/[svc]/[...path]/route");
      const req = new Request(`http://localhost/api/bff/family/${FIXTURE.join("/")}`, { method: "POST", body: "{}", headers });
      return route.POST(req, { params: Promise.resolve({ svc: "family", path: FIXTURE }) });
    };
    afterEach(() => {
      for (const key of ["WEB_TEST_MODE", "AIVO_DEPLOY_ENV", "FIXTURE_AUTH_TOKEN"]) delete process.env[key];
    });

    it("are denied without the fixture triple gate", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await expectDenied(await fixtureCall({}));
      process.env.WEB_TEST_MODE = "1";
      process.env.FIXTURE_AUTH_TOKEN = "fixture-secret";
      await expectDenied(await fixtureCall({ "x-fixture-auth": "wrong" }));
      // Production refuses even with the right token.
      process.env.AIVO_DEPLOY_ENV = "production";
      await expectDenied(await fixtureCall({ "x-fixture-auth": "fixture-secret" }));
    });

    it("pass through on a staging deployment with the fixture token", async () => {
      process.env.WEB_TEST_MODE = "1";
      process.env.AIVO_DEPLOY_ENV = "staging";
      process.env.FIXTURE_AUTH_TOKEN = "fixture-secret";
      const res = await fixtureCall({ "x-fixture-auth": "fixture-secret" });
      expect(res.status).toBe(200);
      expect(upstream).toHaveBeenCalledTimes(1);
      const [target, init] = upstream.mock.calls[0] as unknown as [string, RequestInit];
      expect(target).toBe("http://family_svc_url.internal/api/__test__/quiz-fixture");
      expect((init.headers as Headers).get("x-fixture-auth")).toBe("fixture-secret");
    });

    it("never open a non-fixture service or a traversal", () => {
      expect(allowlist.isFixtureRoute("governance", ["api", "__test__", "x"])).toBe(false);
      expect(allowlist.isFixtureRoute("family", ["api", "__test__", "..", "internal"])).toBe(false);
      expect(allowlist.isFixtureRoute("family", ["api", "family", "__test__"])).toBe(false);
    });

    it("open iepCanonical only for its fixture route, under the same gate", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const route = await import("../../app/api/bff/[svc]/[...path]/route");
      const iepCall = (path: string[], headers: Record<string, string>) =>
        route.POST(
          new Request(`http://localhost/api/bff/iepCanonical/${path.join("/")}`, { method: "POST", body: "{}", headers }),
          { params: Promise.resolve({ svc: "iepCanonical", path }) },
        );
      const FIXTURE_PATH = ["api", "__test__", "iep-case-manager"];
      for (const key of ["WEB_TEST_MODE", "AIVO_DEPLOY_ENV", "FIXTURE_AUTH_TOKEN"]) delete process.env[key];
      await expectDenied(await iepCall(FIXTURE_PATH, { "x-fixture-auth": "fixture-secret" }));
      process.env.WEB_TEST_MODE = "1";
      process.env.AIVO_DEPLOY_ENV = "staging";
      process.env.FIXTURE_AUTH_TOKEN = "fixture-secret";
      await expectDenied(await iepCall(FIXTURE_PATH, { "x-fixture-auth": "wrong" }));
      // A non-fixture iepCanonical path stays excluded even with the token.
      await expectDenied(await iepCall(["api", "iep", "learners", LEARNER, "draft"], { "x-fixture-auth": "fixture-secret" }));
      expect(upstream).not.toHaveBeenCalled();
      const res = await iepCall(FIXTURE_PATH, { "x-fixture-auth": "fixture-secret" });
      expect(res.status).toBe(200);
      const [target, init] = upstream.mock.calls[0] as unknown as [string, RequestInit];
      expect(target).toBe("http://iep_svc_url.internal/api/__test__/iep-case-manager");
      expect((init.headers as Headers).get("x-fixture-auth")).toBe("fixture-secret");
      upstream.mockClear();
      process.env.AIVO_DEPLOY_ENV = "production";
      await expectDenied(await iepCall(FIXTURE_PATH, { "x-fixture-auth": "fixture-secret" }));
    });
  });

  it("a hard-denied name in a `:param` position still loses to the denial", () => {
    // GET learning /api/learning/progress/:param is allowlisted.
    expect(allowlist.isAllowed("learning", "GET", ["api", "learning", "progress", LEARNER])).toBe(true);
    expect(allowlist.isAllowed("learning", "GET", ["api", "learning", "progress", "internal"])).toBe(false);
    expect(allowlist.isAllowed("learning", "GET", ["api", "learning", "progress", "__test__"])).toBe(false);
  });

  it("D13: the fixture harness may DELETE one curriculum document, nothing wider", () => {
    const doc = ["api", "teacher", "curriculum", "documents"];
    expect(allowlist.isAllowed("family", "DELETE", [...doc, LEARNER])).toBe(true);
    expect(allowlist.isAllowed("family", "DELETE", doc)).toBe(false);
    expect(allowlist.isAllowed("family", "DELETE", [...doc, LEARNER, "download"])).toBe(false);
    expect(allowlist.isAllowed("family", "DELETE", [...doc, "internal"])).toBe(false);
  });
});

describe("BFF proxy — allowlisted calls are unchanged", () => {
  it("an allowlisted learner-progress GET proxies with the identity headers", async () => {
    const res = await call("GET", "learning", ["api", "learning", "progress", LEARNER]);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(upstream).toHaveBeenCalledTimes(1);
    const [target, init] = upstream.mock.calls[0] as unknown as [string, RequestInit];
    expect(target).toBe(`http://learning_svc_url.internal/api/learning/progress/${LEARNER}`);
    const headers = init.headers as Headers;
    expect(headers.get("x-aivo-user")).toBe(PARENT);
    expect(headers.get("x-aivo-active-role")).toBe("parent");
    expect(headers.get("authorization")).toBe(`Bearer ${fakeBearer(PARENT)}`);
  });

  it("L1-3: the probe's lesson abandon forwards with the learner's own identity", async () => {
    const SESSION = "0b6f1c9e-2d4a-4e8b-9f3c-5a7d1e2b4c6f";
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const learnerToken = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: LEARNER, tenantId: TENANT, role: "LEARNER", exp: 9_999_999_999 })}.sig`;
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    const parentCookie = currentCookie;
    currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: TENANT, accessToken: learnerToken });
    try {
      const res = await call("POST", "learning", ["api", "learning", "lesson-shell", SESSION, "abandon"], "{}");
      expect(res.status).toBe(200);
      expect(upstream).toHaveBeenCalledTimes(1);
      const [target, init] = upstream.mock.calls[0] as unknown as [string, RequestInit];
      expect(target).toBe(`http://learning_svc_url.internal/api/learning/lesson-shell/${SESSION}/abandon`);
      expect(init.method).toBe("POST");
      const headers = init.headers as Headers;
      expect(headers.get("x-aivo-user")).toBe(LEARNER);
      expect(headers.get("x-aivo-active-role")).toBe("learner");
      expect(headers.get("authorization")).toBe(`Bearer ${learnerToken}`);
    } finally {
      currentCookie = parentCookie;
    }
    // Only POST, and nothing below it.
    upstream.mockClear();
    await expectDenied(await call("GET", "learning", ["api", "learning", "lesson-shell", SESSION, "abandon"]));
    await expectDenied(await call("POST", "learning", ["api", "learning", "lesson-shell", SESSION, "abandon", "all"], "{}"));
  });

  it("an unconfigured service still answers 503 so callers keep their fallback", async () => {
    delete process.env.LEARNING_SVC_URL;
    const res = await call("GET", "learning", ["api", "learning", "progress", LEARNER]);
    expect(res.status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });
});

describe("BFF proxy — HW-L1-1 scratch-pad turn-in", () => {
  // The web and native turn-in clients (HW-AG1-3) open a session, autosave,
  // submit and confirm through the shared API module. Each call reaches
  // learning-svc with the learner's own identity, so learning-svc's own
  // access rule (HW-D2) decides; the BFF adds no identity of its own.
  const SESSION = "4c2e8a1f-6b3d-4f9e-8a7c-2d5b1e9f3a6c";
  const base = ["api", "learning", "scratch-pad", "sessions"];

  async function asLearner<T>(fn: (token: string) => Promise<T>): Promise<T> {
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const learnerToken = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: LEARNER, tenantId: TENANT, role: "LEARNER", exp: 9_999_999_999 })}.sig`;
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    const parentCookie = currentCookie;
    currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: TENANT, accessToken: learnerToken });
    try {
      return await fn(learnerToken);
    } finally {
      currentCookie = parentCookie;
    }
  }

  it.each([
    ["open", [...base]],
    ["autosave", [...base, SESSION, "autosave"]],
    ["submit", [...base, SESSION, "submit"]],
    ["confirm", [...base, SESSION, "confirm"]],
  ])("POST %s forwards with the learner's own identity", async (_name, segments) => {
    await asLearner(async (learnerToken) => {
      const res = await call("POST", "learning", segments, "{}");
      expect(res.status).toBe(200);
      expect(upstream).toHaveBeenCalledTimes(1);
      const [target, init] = upstream.mock.calls[0] as unknown as [string, RequestInit];
      expect(target).toBe(`http://learning_svc_url.internal/${segments.join("/")}`);
      expect(init.method).toBe("POST");
      const headers = init.headers as Headers;
      expect(headers.get("x-aivo-user")).toBe(LEARNER);
      expect(headers.get("x-aivo-active-role")).toBe("learner");
      expect(headers.get("authorization")).toBe(`Bearer ${learnerToken}`);
    });
  });

  it("routes no client calls stay closed: reopen, PATCH, raw strokes and export", async () => {
    await expectDenied(await call("POST", "learning", [...base, SESSION, "reopen"], "{}"));
    await expectDenied(await call("PATCH", "learning", [...base, SESSION], "{}"));
    await expectDenied(await call("POST", "learning", [...base, SESSION, "strokes"], "{}"));
    await expectDenied(await call("POST", "learning", [...base, SESSION, "export"], "{}"));
    await expectDenied(await call("GET", "learning", [...base, SESSION, "exports", "x1"]));
  });

  it("the handwriting reader stays service-only", () => {
    for (const routes of [...Object.values(allowlist.BFF_ALLOWLIST), ...Object.values(allowlist.HARNESS_ROUTES)]) {
      for (const r of routes) expect(r.pattern, r.pattern).not.toMatch(/math-recognizer|handwriting\/read/);
    }
  });
});

describe("BFF proxy — BK-F2 paged skill reads", () => {
  // The allowlist matches (service, method, path) only: paging, filter and
  // search parameters travel in the query string, which is forwarded as is.
  const SEARCH = "?limit=2&cursor=eyJ0IjoiMjAyNi0xMC0wMVQxMDowNzowMC4wMDBaIn0&subject=math%2Cwriting&subDomain=fractions-decimals&grade=3%2C4&state=emerging&q=ratio%20rate&sort=recent";

  it("GET learning …/adaptive/domains/:tutor/skills is allowlisted and forwards the query unchanged", async () => {
    expect(allowlist.isAllowed("learning", "GET", ["api", "learning", "learners", LEARNER, "adaptive", "domains", "nova", "skills"])).toBe(true);
    const res = await call("GET", "learning", ["api", "learning", "learners", LEARNER, "adaptive", "domains", "nova", "skills"], undefined, SEARCH);
    expect(res.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
    const [target] = upstream.mock.calls[0] as unknown as [string, RequestInit];
    expect(target).toBe(`http://learning_svc_url.internal/api/learning/learners/${LEARNER}/adaptive/domains/nova/skills${SEARCH}`);
  });

  it("GET learning …/mastery-evidence forwards cursor, filters and search unchanged", async () => {
    const res = await call("GET", "learning", ["api", "learning", "learners", LEARNER, "mastery-evidence"], undefined, SEARCH);
    expect(res.status).toBe(200);
    const [target] = upstream.mock.calls[0] as unknown as [string, RequestInit];
    expect(target).toBe(`http://learning_svc_url.internal/api/learning/learners/${LEARNER}/mastery-evidence${SEARCH}`);
  });

  it("only GET is open on the skills route, and nothing below it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expectDenied(await call("POST", "learning", ["api", "learning", "learners", LEARNER, "adaptive", "domains", "nova", "skills"], "{}"));
    await expectDenied(await call("GET", "learning", ["api", "learning", "learners", LEARNER, "adaptive", "domains", "nova", "skills", "extra"]));
  });
});

describe("BFF proxy — off-list requests", () => {
  it("an unknown method on a known path is a 404", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expectDenied(await call("DELETE", "learning", ["api", "learning", "progress", LEARNER]));
    await expectDenied(await call("PUT", "learning", ["api", "learning", "progress", LEARNER], "{}"));
  });

  it("a path no frontend calls is a 404", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expectDenied(await call("GET", "learning", ["api", "learning", "progress", LEARNER, "raw"]));
    await expectDenied(await call("GET", "family", ["api", "family", "everything"]));
  });

  it("path traversal (`..`, `.`, encoded %2e%2e) is still blocked", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // `..` in a `:param` position of an allowlisted pattern.
    await expectDenied(await call("GET", "learning", ["api", "learning", "progress", ".."]));
    await expectDenied(await call("GET", "learning", ["api", "learning", "progress", "%2e%2e"]));
    await expectDenied(await call("GET", "learning", ["api", "learning", "progress", "%2E%2E"]));
    await expectDenied(await call("GET", "learning", ["api", "learning", ".", "progress", LEARNER]));
    // Climbing out of an allowlisted prefix towards an internal route.
    await expectDenied(await call("GET", "family", ["api", "family", "learners", LEARNER, "..", "..", "..", "internal", "x"]));
  });

  it("AG9 (U8): deprecated POST /api/family/teacher/syllabus is no longer allowlisted", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(allowlist.isAllowed("family", "POST", ["api", "family", "teacher", "syllabus"])).toBe(false);
    expect(allowlist.isAllowed("family", "GET", ["api", "family", "teacher", "syllabus"])).toBe(true);
    await expectDenied(await call("POST", "family", ["api", "family", "teacher", "syllabus"], "{}"));
  });
});
