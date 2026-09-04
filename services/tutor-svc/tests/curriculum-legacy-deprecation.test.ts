/**
 * Legacy-write sunset (syllabus-sync WS7) — the 2026-06-30 sunset has
 * passed, so by DEFAULT the curriculum_uploads write routes answer the
 * documented terminal response: 410 `legacy_curriculum_uploads_sunset`
 * with the canonical-workspace migration pointer, still stamped with the
 * RFC 8594 `Deprecation`/`Sunset`/`Link` headers. A tenant mid-
 * reconciliation opts back in with AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK=on,
 * and only then do the routes behave as before (stamped, counted, and
 * functional). Read routes stay unstamped either way.
 */
process.env.NODE_ENV = "test";

import { describe, it, before, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

const SUNSET = "Tue, 30 Jun 2026 00:00:00 GMT";

let registerCurriculumRoutes: (app: FastifyInstance, db: any) => void;
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;

before(async () => {
  ({ registerCurriculumRoutes } = await import("../src/routes/curriculum.js"));
  ({ signJWT } = await import("@aivo/security"));
});

/** Empty-result fake db — the asserted paths return before touching data. */
function makeDb() {
  const thenable = (rows: any[]): any => {
    const p: any = Promise.resolve(rows);
    p.limit = () => Promise.resolve(rows);
    p.orderBy = () => thenable(rows);
    return p;
  };
  return {
    select() {
      return { from: () => ({ where: () => thenable([]) }) };
    },
  } as any;
}

async function inject(opts: { method: "POST" | "GET"; url: string; token?: string; body?: object }) {
  const app = Fastify({ logger: false });
  registerCurriculumRoutes(app, makeDb());
  await app.ready();
  try {
    return await app.inject({
      method: opts.method,
      url: opts.url,
      headers: opts.token ? { authorization: `Bearer ${opts.token}` } : {},
      ...(opts.body !== undefined ? { payload: opts.body } : {}),
    });
  } finally {
    await app.close();
  }
}

function assertDeprecated(res: { headers: Record<string, unknown> }) {
  assert.equal(res.headers["deprecation"], "true");
  assert.equal(res.headers["sunset"], SUNSET);
  assert.match(String(res.headers["link"]), /rel="deprecation"/);
  assert.match(
    String(res.headers["link"]),
    /curriculum-sync-holiday-learning\/target-architecture/,
  );
}

describe("legacy curriculum write API — sunset default (env unset)", () => {
  beforeEach(() => {
    delete process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK;
  });

  it("POST /upload answers the documented terminal 410 before auth", async () => {
    const res = await inject({
      method: "POST",
      url: "/api/tutors/curriculum/upload",
      body: { subject: "math", text: "fractions this week" },
    });
    assert.equal(res.statusCode, 410);
    assertDeprecated(res);
    const body = JSON.parse(res.body as any);
    assert.equal(body.error, "legacy_curriculum_uploads_sunset");
    assert.match(body.message, /POST \/api\/teacher\/curriculum\/documents/);
    assert.match(body.message, /curriculum-legacy-reconcile\.mjs/);
  });

  it("POST /parse-preview answers the same terminal 410", async () => {
    const token = await signJWT(
      { sub: "99999999-9999-4999-8999-999999999999", role: "TEACHER", tenantId: "" },
      "10m",
    );
    const res = await inject({
      method: "POST",
      url: "/api/tutors/curriculum/parse-preview",
      token,
      body: { text: "week 3: fractions" },
    });
    assert.equal(res.statusCode, 410);
    assertDeprecated(res);
    assert.equal(JSON.parse(res.body as any).error, "legacy_curriculum_uploads_sunset");
  });

  it("read routes keep working, unstamped — the sunset removes writes only", async () => {
    const token = await signJWT(
      { sub: "99999999-9999-4999-8999-999999999999", role: "TEACHER", tenantId: "" },
      "10m",
    );
    const res = await inject({ method: "GET", url: "/api/tutors/curriculum/mine", token });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["deprecation"], undefined);
    assert.equal(res.headers["sunset"], undefined);
  });
});

describe("legacy curriculum write API — reconciliation-window opt-in (=on)", () => {
  beforeEach(() => {
    process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK = "on";
  });
  afterEach(() => {
    delete process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK;
  });

  it("stamps POST /upload — including the pre-validation 400 path", async () => {
    const token = await signJWT(
      { sub: "99999999-9999-4999-8999-999999999999", role: "TEACHER", tenantId: "" },
      "10m",
    );
    const res = await inject({
      method: "POST",
      url: "/api/tutors/curriculum/upload",
      token,
      body: { subject: "math", text: "fractions this week" },
    });
    assert.equal(res.statusCode, 400);
    assertDeprecated(res);
    // Contract shape unchanged: still the plain { error } envelope.
    assert.deepEqual(Object.keys(JSON.parse(res.body as any)), ["error"]);
  });

  it("stamps POST /upload 401 responses too", async () => {
    const res = await inject({
      method: "POST",
      url: "/api/tutors/curriculum/upload",
      body: { subject: "math", text: "x" },
    });
    assert.equal(res.statusCode, 401);
    assertDeprecated(res);
  });

  it("stamps POST /parse-preview", async () => {
    const token = await signJWT(
      { sub: "99999999-9999-4999-8999-999999999999", role: "TEACHER", tenantId: "" },
      "10m",
    );
    const res = await inject({
      method: "POST",
      url: "/api/tutors/curriculum/parse-preview",
      token,
      body: {},
    });
    assert.equal(res.statusCode, 400);
    assertDeprecated(res);
  });
});
