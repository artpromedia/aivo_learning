/**
 * G-017: OCR accepts only bytes uploaded through the service — `fileUrl` is
 * refused (the textract engine used to fetch it unchecked: SSRF into the
 * cluster and the metadata endpoint), uploads are capped at 10 MiB, and the
 * bytes must be an image/PDF matching the declared mimeType.
 * G-074: homework routes are schema-bounded.
 * G-016: a database failure answers `{ error: "internal_error", ref }`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import { initialStepState } from "../services/homework-step-engine.js";
import { clearHomeworkSessionsForTest, createSessionForTest } from "../routes/homework-sessions.js";
import type { HomeworkOcrProvider } from "../services/homework-ocr.js";
// These suites stub the database, so the plan cannot be resolved: they
// exercise the routes with the Homework Helper gate open. The gate itself
// is covered by homework-helper-gate.test.ts.
import { permissiveHomeworkHelperGate } from "../lib/homework-helper.js";

const learnerId = "11111111-1111-1111-1111-111111111111";
const parentId = "33333333-3333-3333-3333-333333333333";
const tenantId = "00000000-0000-0000-0000-000000000001";
const sessionId = "44444444-4444-4444-4444-444444444444";

const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const sessionRecord = {
  id: sessionId,
  learnerId,
  tenantId,
  subject: "math",
  stepState: initialStepState(),
  events: [],
  problems: [],
};

/** One row serving both the learners lookup and the homework_sessions load. */
function makeDb() {
  const learnerRow = [{ id: learnerId, userId: "u", parentId, tenantId, runtimeState: sessionRecord }];
  return {
    select() {
      return { from() { return { where() { return { limit: async () => learnerRow }; } }; } };
    },
    update() {
      return { set() { return { where() { return { returning: async () => [{ id: "row" }] }; } }; } };
    },
    insert() {
      return { values() { return { returning: async () => [{ id: "row" }] }; } };
    },
  } as any;
}

let app: FastifyInstance | undefined;
const extract = vi.fn(async () => ({ text: "2 + 2", confidence: 0.9, detectedProblems: [] }));
const ocrProvider: HomeworkOcrProvider = { extract };

async function boot(db: any = makeDb()) {
  app = await buildApp({ skipAuth: true, homeworkHelperGate: permissiveHomeworkHelperGate, db, ocrProvider });
  app.addHook("onRequest", async (req) => {
    (req as any).enterpriseContext = {
      actorId: parentId,
      actorRole: "parent",
      tenant: { tenantId, role: "parent" },
      sourceService: "test",
    };
  });
  await app.ready();
  createSessionForTest({ ...sessionRecord, stepState: initialStepState() });
  return app;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
  clearHomeworkSessionsForTest();
  extract.mockClear();
});

const upload = (a: FastifyInstance, payload: Record<string, unknown>, route = "upload") =>
  a.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/${route}`, payload });

describe("homework OCR input (G-017)", () => {
  it("fileUrl → 400 on /upload and /extract, and the provider never runs", async () => {
    const a = await boot();
    for (const route of ["upload", "extract"]) {
      const res = await upload(
        a,
        { learnerId, mimeType: "image/png", fileUrl: "http://169.254.169.254/latest/meta-data/" },
        route,
      );
      expect(res.statusCode, route).toBe(400);
      expect(res.json().error).toBe("file_url_not_supported");
    }
    expect(extract).not.toHaveBeenCalled();
  });

  it("an 11 MiB upload → 413", async () => {
    const a = await boot();
    const bytes = Buffer.alloc(11 * 1024 * 1024);
    Buffer.from(PNG_HEADER).copy(bytes);
    const res = await upload(a, { learnerId, mimeType: "image/png", base64: bytes.toString("base64") });
    expect(res.statusCode).toBe(413);
    expect(res.json().error).toBe("file_too_large");
    expect(extract).not.toHaveBeenCalled();
  });

  it("text/html bytes → 415, declared as html or disguised as png", async () => {
    const a = await boot();
    const html = Buffer.from("<html><script>alert(1)</script></html>").toString("base64");
    const asHtml = await upload(a, { learnerId, mimeType: "text/html", base64: html });
    expect(asHtml.statusCode).toBe(415);
    const disguised = await upload(a, { learnerId, mimeType: "image/png", base64: html });
    expect(disguised.statusCode).toBe(415);
    expect(extract).not.toHaveBeenCalled();
  });

  it("a real PNG (data URL or bare base64) and plain text uploads are accepted", async () => {
    const a = await boot();
    const png = Buffer.concat([Buffer.from(PNG_HEADER), Buffer.alloc(32)]).toString("base64");
    const bare = await upload(a, { learnerId, mimeType: "image/png", base64: png });
    expect(bare.statusCode).toBe(200);
    const dataUrl = await upload(a, { learnerId, mimeType: "image/png", base64: `data:image/png;base64,${png}` });
    expect(dataUrl.statusCode).toBe(200);
    const pdf = await upload(a, { learnerId, mimeType: "application/pdf", base64: Buffer.from("%PDF-1.7\n").toString("base64") }, "extract");
    expect(pdf.statusCode).toBe(200);
    const text = await upload(a, { learnerId, mimeType: "text/plain", text: "1. 2+2\n2. 3+3" });
    expect(text.statusCode).toBe(200);
    expect(extract).toHaveBeenCalledTimes(4);
  });
});

describe("homework schema bounds (G-074)", () => {
  it("rejects oversized strings and malformed bodies", async () => {
    const a = await boot();
    const longSubject = await a.inject({
      method: "POST",
      url: "/api/homework-sessions",
      payload: { learnerId, subject: "x".repeat(65) },
    });
    expect(longSubject.statusCode).toBe(400);
    const badAnswer = await a.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/answer`,
      payload: { problemId: "p".repeat(129), correct: true },
    });
    expect(badAnswer.statusCode).toBe(400);
    const badSignals = await a.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/focus-check`,
      payload: { signals: { inactivityMs: -1 } },
    });
    expect(badSignals.statusCode).toBe(400);
    const tooManyAccommodations = await a.inject({
      method: "POST",
      url: "/api/homework-sessions",
      payload: { learnerId, subject: "math", profile: { accommodations: Array.from({ length: 51 }, () => "a") } },
    });
    expect(tooManyAccommodations.statusCode).toBe(400);
  });
});

describe("homework 5xx masking (G-016)", () => {
  it("a forced DB error answers internal_error + ref, never the driver message", async () => {
    const failing = {
      select() {
        throw Object.assign(
          new Error('Failed query: select "runtime_state" from "homework_sessions" where "id" = $1\nparams: secret-session'),
          { code: "08006" },
        );
      },
    };
    const a = await boot(failing);
    clearHomeworkSessionsForTest();
    const res = await a.inject({
      method: "POST",
      url: "/api/homework-sessions/55555555-5555-5555-5555-555555555555/step",
      headers: { "x-request-id": "hw-ref-1" },
    });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: "internal_error", ref: "hw-ref-1" });
    expect(res.body).not.toMatch(/select|params|secret-session|homework_sessions/);
  });
});
