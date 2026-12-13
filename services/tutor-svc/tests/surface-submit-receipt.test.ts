/**
 * F13 — POST /api/tutor/surface-submit persists a scoring receipt.
 *
 * The route already scored server-side but discarded the verdict; now every
 * verdict lands in tutor_scoring_receipts BEFORE it is returned (the insert
 * is load-bearing: a failure is a 500, never a silent skip), and the reply
 * carries receiptId so the outcome route can reference it. Also pins the
 * wave-1 named-service pre-gate this route now shares with the other
 * compute routes: an anonymous service token is refused.
 *
 * F13 follow-up: the verdict behind a receipt derives ONLY from the
 * SERVER-HELD spec recorded when the surface was served
 * (tutor_served_surfaces). A client-supplied spec can neither change the
 * stored verdict nor mint a receipt for a surface the server never served —
 * such submissions are scored for UX but stay unreceipted (non-evidence).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { learners, tutorScoringReceipts, tutorServedSurfaces, tutorSessions } from "@aivo/db";
import { registerTutorSurfaceSubmitRoute } from "../src/routes/surfaceSubmit.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

const TENANT = "33333333-3333-4333-8333-333333333333";
const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const PARENT = "44444444-4444-4444-8444-444444444444";

const LEARNER_ROW = {
  id: LEARNER,
  tenantId: TENANT,
  parentId: PARENT,
  userId: "66666666-6666-4666-8666-666666666666",
  schoolId: null,
  districtId: null,
};

function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) =>
      Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

/** The scoring truth the server recorded when it served surf-1 —
 *  resolution happens by surface id, never from the request body. */
const SERVED_SURFACE_ROW = {
  id: "55555555-5555-4555-8555-555555555551",
  tenantId: TENANT,
  learnerId: LEARNER,
  tutorKey: "nova",
  surfaceId: "surf-1",
  scoring: { mode: "exact", correctAnswer: "7" },
  createdAt: new Date("2026-09-01T12:00:00Z"),
};

function makeFakeDb(opts: {
  receiptInserts: Record<string, unknown>[];
  failReceiptInsert?: boolean;
  /** Rows the served-surface resolution sees; defaults to surf-1's truth. */
  servedSurfaceRows?: Record<string, unknown>[];
}) {
  return {
    select(_projection?: unknown) {
      return {
        from(table: unknown) {
          if (table === learners) return rowChain(() => [LEARNER_ROW]);
          if (table === tutorServedSurfaces) {
            return rowChain(() => opts.servedSurfaceRows ?? [SERVED_SURFACE_ROW]);
          }
          // P2: the receipt's session_id is a VERIFIED binding (FK to
          // tutor_sessions) — the route stores it only when the submitted
          // sessionId names a real tutor session, so the fake db must know
          // the session for the stored-binding assertions to hold.
          if (table === tutorSessions) return rowChain(() => [{ id: SESSION }]);
          return rowChain(() => []);
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: Record<string, unknown>) {
          if (table === tutorScoringReceipts) {
            if (opts.failReceiptInsert) {
              throw new Error("synthetic receipt insert failure");
            }
            opts.receiptInserts.push(v);
            return { returning: () => Promise.resolve([{ id: "receipt-1", ...v }]) };
          }
          return { returning: () => Promise.resolve([v]) };
        },
      };
    },
    // The discovery release gate reads this learner as unmanaged (no registry row).
    execute: withUnmanagedDiscovery(async () => { throw new Error("unexpected execute in fixture"); }),
  };
}

function makeApp(db: any, auth: Record<string, unknown>): FastifyInstance {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = auth;
  });
  registerTutorSurfaceSubmitRoute(app, db);
  return app;
}

const NAMED_SERVICE = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" };
const ANONYMOUS_SERVICE = { sub: "service", role: "service", tenantId: "" };
const GUARDIAN = { sub: PARENT, role: "PARENT", tenantId: TENANT };

const payload = (answer: string) => ({
  learnerId: LEARNER,
  sessionId: SESSION,
  tutorKey: "nova",
  segmentId: "seg-independent-1",
  surface: { id: "surf-1", type: "choice_grid", scoring: { mode: "exact", correctAnswer: "7" } },
  response: { surfaceId: "surf-1", answer },
});

describe("POST /api/tutor/surface-submit — scoring receipts (F13)", () => {
  it("persists the verdict and returns receiptId (named service caller)", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(makeFakeDb({ receiptInserts }), NAMED_SERVICE);
    const body = payload("7");
    const res = await app.inject({ method: "POST", url: "/api/tutor/surface-submit", payload: body });
    assert.equal(res.statusCode, 200, res.body);
    const reply = res.json() as { correct: boolean; receiptId: string | null };
    assert.equal(reply.correct, true);
    assert.equal(reply.receiptId, "receipt-1");

    assert.equal(receiptInserts.length, 1);
    const row = receiptInserts[0] as Record<string, unknown>;
    assert.equal(row.tenantId, TENANT);
    assert.equal(row.learnerId, LEARNER);
    assert.equal(row.sessionId, SESSION);
    assert.equal(row.tutorKey, "nova");
    assert.equal(row.surfaceId, "surf-1");
    assert.equal(row.segmentId, "seg-independent-1");
    assert.equal(row.scoringMode, "exact");
    assert.equal(row.correct, true);
    assert.equal(row.score, 1);
    // The digest binds the verdict to the exact scored response body.
    assert.equal(
      row.responseDigest,
      createHash("sha256").update(JSON.stringify(body.response)).digest("hex"),
    );
  });

  it("records incorrect verdicts honestly", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(makeFakeDb({ receiptInserts }), NAMED_SERVICE);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: payload("6"),
    });
    assert.equal(res.statusCode, 200);
    assert.equal((res.json() as { correct: boolean }).correct, false);
    assert.equal(receiptInserts[0].correct, false);
    assert.equal(receiptInserts[0].score, 0);
  });

  it("500s when the receipt cannot be persisted — a verdict without a record never serves", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(makeFakeDb({ receiptInserts, failReceiptInsert: true }), NAMED_SERVICE);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: payload("7"),
    });
    assert.equal(res.statusCode, 500);
    assert.equal(receiptInserts.length, 0);
  });

  it("403s an anonymous service caller (wave-1 named-service pre-gate)", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(makeFakeDb({ receiptInserts }), ANONYMOUS_SERVICE);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: payload("7"),
    });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, "service_name_missing");
    assert.equal(receiptInserts.length, 0);
  });

  it("guardian (human) callers still pass the relationship gate and mint receipts", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(makeFakeDb({ receiptInserts }), GUARDIAN);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: payload("7"),
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(receiptInserts.length, 1);
    assert.equal(receiptInserts[0].tenantId, TENANT);
  });
});

describe("POST /api/tutor/surface-submit — receipts derive from SERVER-HELD truth only", () => {
  it("a client-tampered scoring spec cannot change the stored verdict", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    // Server truth: correctAnswer "7". The caller ships their own key
    // matching their own answer — the pre-fix route would have minted
    // correct=true from it.
    const app = makeApp(makeFakeDb({ receiptInserts }), NAMED_SERVICE);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: {
        ...payload("5"),
        surface: {
          id: "surf-1",
          type: "choice_grid",
          scoring: { mode: "exact", correctAnswer: "5" },
        },
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal((res.json() as { correct: boolean }).correct, false);
    assert.equal(receiptInserts.length, 1);
    assert.equal(receiptInserts[0].correct, false, "verdict ran against the SERVED key, not the client's");
    assert.equal(receiptInserts[0].scoringMode, "exact");
  });

  it("a client-chosen 'process' mode cannot mint a receipt for an unserved surface", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    // scoreProcess returns correct=true for ANY non-empty inkStrokes — the
    // exact one-fake-stroke fabrication from the finding. With no served
    // spec, the response is scored for UX but NO receipt row exists to
    // back evidence.
    const app = makeApp(makeFakeDb({ receiptInserts, servedSurfaceRows: [] }), NAMED_SERVICE);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: {
        learnerId: LEARNER,
        sessionId: SESSION,
        tutorKey: "nova",
        segmentId: "seg-independent-1",
        surface: { id: "surf-unserved", type: "scratchpad", scoring: { mode: "process" } },
        response: { surfaceId: "surf-unserved", inkStrokes: [{ x: 1, y: 1 }] },
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const reply = res.json() as { correct: boolean | null; receiptId: string | null; outcome: string };
    assert.equal(reply.correct, null, "process work carries no correctness verdict");
    assert.equal(reply.outcome, "participation");
    assert.equal(reply.receiptId, null, "no served spec → no receipt");
    assert.equal(receiptInserts.length, 0, "nothing persisted that could back evidence");
  });

  it("a served process submission is participation-only and mints no receipt", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const processSurface = {
      ...SERVED_SURFACE_ROW,
      scoring: { mode: "process" },
    };
    const app = makeApp(
      makeFakeDb({ receiptInserts, servedSurfaceRows: [processSurface] }),
      NAMED_SERVICE,
    );
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: {
        ...payload(""),
        surface: { id: "surf-1", type: "scratchpad", scoring: { mode: "process" } },
        response: { surfaceId: "surf-1", inkStrokes: [{}] },
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().correct, null);
    assert.equal(res.json().outcome, "participation");
    assert.equal(res.json().participation, "engaged");
    assert.equal(res.json().score, 0.5);
    assert.equal(res.json().receiptId, null);
    assert.equal(receiptInserts.length, 0);
  });

  it("a client-supplied answer key on an unserved surface scores for UX but mints no receipt", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(makeFakeDb({ receiptInserts, servedSurfaceRows: [] }), GUARDIAN);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: payload("7"),
    });
    assert.equal(res.statusCode, 200, res.body);
    const reply = res.json() as { correct: boolean; receiptId: string | null };
    assert.equal(reply.correct, true);
    assert.equal(reply.receiptId, null);
    assert.equal(receiptInserts.length, 0);
  });

  it("the genuine served flow still mints a receipt with the served verdict", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(makeFakeDb({ receiptInserts }), NAMED_SERVICE);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: payload("7"),
    });
    assert.equal(res.statusCode, 200, res.body);
    const reply = res.json() as { correct: boolean; receiptId: string | null };
    assert.equal(reply.correct, true);
    assert.equal(reply.receiptId, "receipt-1");
    assert.equal(receiptInserts.length, 1);
    assert.equal(receiptInserts[0].correct, true);
  });
});

/** A rubric-scored scratch-pad surface the server recorded serving. */
const SERVED_RUBRIC_ROW = {
  id: "55555555-5555-4555-8555-555555555552",
  tenantId: TENANT,
  learnerId: LEARNER,
  tutorKey: "nova",
  surfaceId: "surf-2",
  scoring: { mode: "rubric", rubric: [{ id: "r1", points: 2 }] },
  createdAt: new Date("2026-09-01T12:00:00Z"),
};

const rubricPayload = (extraResponse: Record<string, unknown>) => ({
  learnerId: LEARNER,
  sessionId: SESSION,
  tutorKey: "nova",
  segmentId: "seg-independent-1",
  surface: {
    id: "surf-2",
    type: "scratchpad",
    scoring: { mode: "rubric", rubric: [{ id: "r1", points: 2 }] },
  },
  response: { surfaceId: "surf-2", answer: "my working", ...extraResponse },
});

describe("POST /api/tutor/surface-submit — uncertain recognition (B05/BR06)", () => {
  it("uncertain recognition with visible work is needs_confirmation, never minted correctness", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(
      makeFakeDb({ receiptInserts, servedSurfaceRows: [SERVED_RUBRIC_ROW] }),
      NAMED_SERVICE,
    );
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: rubricPayload({ recognitionBand: "uncertain", inkStrokes: [{ p: [1, 2] }] }),
    });
    assert.equal(res.statusCode, 200, res.body);
    const reply = res.json() as { correct: boolean | null; verdict: string };
    assert.equal(reply.verdict, "needs_confirmation");
    assert.equal(reply.correct, null, "uncertain perception is neither right nor wrong to the client");

    // The receipt records the typed state and the RAW deterministic outcome —
    // an arbitrary recognitionBand can never mint correct=true (the old
    // coercion did exactly that).
    assert.equal(receiptInserts.length, 1);
    assert.equal(receiptInserts[0].verdict, "needs_confirmation");
    assert.equal(receiptInserts[0].correct, false);
  });

  it("recognized work scores deterministically as confirmed", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(
      makeFakeDb({ receiptInserts, servedSurfaceRows: [SERVED_RUBRIC_ROW] }),
      NAMED_SERVICE,
    );
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: rubricPayload({ recognitionBand: "recognized", inkStrokes: [{ p: [1, 2] }] }),
    });
    assert.equal(res.statusCode, 200, res.body);
    const reply = res.json() as { correct: boolean; verdict: string };
    assert.equal(reply.verdict, "confirmed");
    assert.equal(reply.correct, false);
    assert.equal(receiptInserts[0].verdict, "confirmed");
    assert.equal(receiptInserts[0].correct, false);
  });

  it("an uncertain band cannot dodge an exact-mode miss", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(makeFakeDb({ receiptInserts }), NAMED_SERVICE);
    const body = payload("6") as Record<string, any>;
    body.response.recognitionBand = "uncertain";
    body.response.inkStrokes = [{ p: [1, 2] }];
    const res = await app.inject({ method: "POST", url: "/api/tutor/surface-submit", payload: body });
    assert.equal(res.statusCode, 200, res.body);
    const reply = res.json() as { correct: boolean; verdict: string };
    assert.equal(reply.verdict, "confirmed");
    assert.equal(reply.correct, false);
    assert.equal(receiptInserts[0].verdict, "confirmed");
  });

  it("an uncertain band without visible work stays a confirmed verdict", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(
      makeFakeDb({ receiptInserts, servedSurfaceRows: [SERVED_RUBRIC_ROW] }),
      NAMED_SERVICE,
    );
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: rubricPayload({ recognitionBand: "uncertain" }),
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal((res.json() as { verdict: string }).verdict, "confirmed");
  });
});

const SERVED_PAIRS_ROW = {
  id: "55555555-5555-4555-8555-555555555553",
  tenantId: TENANT,
  learnerId: LEARNER,
  tutorKey: "nova",
  surfaceId: "surf-pairs",
  scoring: {
    mode: "exact",
    correctPairs: { "item-a": "tens", "item-b": "ones" },
  },
  createdAt: new Date("2026-09-01T12:00:00Z"),
};

describe("POST /api/tutor/surface-submit — C1 pair-by-pair drag_drop & match receipts", () => {
  it("mints correct=true receipt only when all server-held pairs match", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(
      makeFakeDb({ receiptInserts, servedSurfaceRows: [SERVED_PAIRS_ROW] }),
      NAMED_SERVICE,
    );
    const body = {
      learnerId: LEARNER,
      sessionId: SESSION,
      tutorKey: "nova",
      segmentId: "seg-independent-1",
      surface: {
        id: "surf-pairs",
        type: "drag_manipulative",
        scoring: { mode: "exact", correctPairs: { "item-a": "tens", "item-b": "ones" } },
      },
      response: {
        surfaceId: "surf-pairs",
        pairs: { "item-a": "tens", "item-b": "ones" },
      },
    };
    const res = await app.inject({ method: "POST", url: "/api/tutor/surface-submit", payload: body });
    assert.equal(res.statusCode, 200, res.body);
    const reply = res.json() as { correct: boolean; score: number; receiptId: string | null };
    assert.equal(reply.correct, true);
    assert.equal(reply.score, 1);
    assert.equal(reply.receiptId, "receipt-1");
    assert.equal(receiptInserts.length, 1);
    assert.equal(receiptInserts[0]!.correct, true);
    assert.equal(receiptInserts[0]!.score, 1);
    assert.equal(
      receiptInserts[0]!.responseDigest,
      createHash("sha256").update(JSON.stringify(body.response)).digest("hex"),
    );
  });

  it("scores swapped pairs as partial / incorrect and blocks tampered client scoring specs", async () => {
    const receiptInserts: Record<string, unknown>[] = [];
    const app = makeApp(
      makeFakeDb({ receiptInserts, servedSurfaceRows: [SERVED_PAIRS_ROW] }),
      NAMED_SERVICE,
    );
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: {
        learnerId: LEARNER,
        sessionId: SESSION,
        tutorKey: "nova",
        segmentId: "seg-independent-1",
        surface: {
          id: "surf-pairs",
          type: "drag_manipulative",
          scoring: { mode: "exact", correctPairs: { "item-a": "ones", "item-b": "tens" } },
        },
        response: {
          surfaceId: "surf-pairs",
          pairs: { "item-a": "ones", "item-b": "ones" },
        },
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const reply = res.json() as { correct: boolean; score: number; receiptId: string | null };
    assert.equal(reply.correct, false);
    assert.equal(reply.score, 0.5);
    assert.equal(receiptInserts[0]!.correct, false);
    assert.equal(receiptInserts[0]!.score, 0.5);
  });
});
