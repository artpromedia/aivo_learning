import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";

let app: FastifyInstance;

beforeEach(async () => {
  app = await buildApp({ skipAuth: true });
});

afterEach(async () => {
  await app.close();
});

describe("POST /api/math-recognizer/recognize", () => {
  it("accepts math work when learnerId is missing", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: { subject: "math" },
    });
    expect(response.statusCode).toBe(200);
  });

  it("returns 400 for a non-math subject", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: { subject: "science" },
    });
    expect(response.statusCode).toBe(400);
  });

  it("recognizes area work and reports correctness", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        prompt: "Find the area of the rectangle.",
        typedWork: "8 * 4 cm^2",
        finalAnswer: 32,
        expectedAnswer: 32,
      },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.correctness).toBe(true);
    expect(body.recognizedSteps.length).toBeGreaterThan(0);
  });

  it("flags blank scratchpad with submitted answer", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        prompt: "Find the area of the rectangle.",
        finalAnswer: 32,
        strokes: [],
      },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.misconceptions.map((m: { id: string }) => m.id)).toContain(
      "blank_scratchpad_with_answer",
    );
  });

  it("flags perimeter-instead-of-area misconception via the route", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        prompt: "Find the area of the rectangle.",
        typedWork: "2 * (8 + 4)",
        finalAnswer: 24,
      },
    });
    const body = response.json();
    expect(body.misconceptions.map((m: { id: string }) => m.id)).toContain(
      "perimeter_instead_of_area",
    );
  });

  it("rejects callers without the service token", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      payload: { learnerId: "l1", subject: "math", prompt: "x" },
    });
    expect(response.statusCode).toBe(401);
  });
});

describe("POST /api/math-recognizer/work-analysis", () => {
  it("requires the service token", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/work-analysis",
      payload: { lines: ["1/4 + 2/4"] },
    });
    expect(response.statusCode).toBe(401);
  });

  it("rejects stroke payloads", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/work-analysis",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: { lines: ["1/4 + 2/4"], strokes: [] },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "strokes_not_accepted" });
  });

  it.each(["answer", "expectedAnswer"])("rejects the %s key", async (key) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/work-analysis",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: { lines: ["1/4 + 2/4"], [key]: "3/4" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "answer_not_accepted" });
  });

  it("rejects more than 30 lines", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/work-analysis",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: { lines: Array.from({ length: 31 }, () => "1 + 1") },
    });
    expect(response.statusCode).toBe(400);
  });

  it.each([
    ["missing lines", {}],
    ["non-string lines", { lines: [42] }],
    ["a line longer than 200 trimmed characters", { lines: ["x".repeat(201)] }],
  ])("rejects %s", async (_name, payload) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/work-analysis",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload,
    });
    expect(response.statusCode).toBe(400);
  });

  it("returns the work-analysis contract", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/work-analysis",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: { lines: ["1/4 + 2/4", "", "3/4"] },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.contract).toBe("work-analysis/1");
    expect(body.lines).toHaveLength(2);
    expect(body.lines.map((line: { status: string }) => line.status)).toEqual([
      "follows",
      "follows",
    ]);
  });
});

describe("envelope provenance and honesty", () => {
  it("carries provider identity, state, and verification on every response", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        typedWork: "8 * 4",
        finalAnswer: 32,
        expectedAnswer: 32,
      },
    });
    const body = response.json();
    expect(body.provider.id).toBe("rule-based");
    expect(body.provider.kind).toBe("deterministic-rule-based");
    expect(typeof body.provider.version).toBe("string");
    expect(body.state).toBe("live");
    expect(body.degraded).toBe(false);
    expect(body.needsConfirmation).toBe(false);
    expect(Array.isArray(body.ambiguities)).toBe(true);
    expect(body.verification.verifier.id).toBe("deterministic-math-verifier");
    expect(body.verification.firstDivergenceIndex).toBeNull();
  });

  it("derives confidence from parse signals, not hardcoded constants", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: { learnerId: "l1", subject: "math", typedWork: "8 * 4", finalAnswer: 32 },
    });
    const body = response.json();
    const typed = body.recognizedSteps.find((s: { type: string }) => s.type !== "answer");
    const answer = body.recognizedSteps.find((s: { type: string }) => s.type === "answer");
    expect(typed.confidence).toBeGreaterThan(0.9);
    expect(answer.confidence).toBeGreaterThan(0.9);
    expect(body.confidence).toBeGreaterThan(0.9);
  });

  it("reports null confidence and not-enough-evidence when it truly knows nothing", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        strokes: [{ id: "s1", points: [{ x: 0, y: 0 }, { x: 5, y: 5 }] }],
      },
    });
    const body = response.json();
    expect(body.confidence).toBeNull();
    expect(body.state).toBe("not-enough-evidence");
    expect(body.degraded).toBe(true);
    expect(body.ambiguities.some((a: { source: string }) => a.source === "strokes")).toBe(
      true,
    );
  });

  it("flags unread ink as degraded even alongside recognized typed work", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        typedWork: "8 * 4",
        finalAnswer: 32,
        // Privacy-minimized stroke payload shape (what learning-svc sends).
        strokes: [{ id: "s1", points: 12, tool: "pen" }],
      },
    });
    const body = response.json();
    expect(body.state).toBe("degraded");
    expect(body.ambiguities.some((a: { source: string }) => a.source === "strokes")).toBe(
      true,
    );
  });
});

describe("deterministic correctness authority", () => {
  it("accepts equivalent but differently formed answers (6/8 vs 3/4)", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        finalAnswer: "6/8",
        expectedAnswer: "3/4",
      },
    });
    const body = response.json();
    expect(body.correctness).toBe(true);
    expect(body.correctnessBasis).toBe("deterministic-equivalence");
  });

  it("accepts a fraction against a decimal expectation (3/4 vs 0.75)", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        finalAnswer: "3/4",
        expectedAnswer: 0.75,
      },
    });
    expect(response.json().correctness).toBe(true);
  });

  it("marks a genuinely different value wrong", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        finalAnswer: "5/8",
        expectedAnswer: "3/4",
      },
    });
    const body = response.json();
    expect(body.correctness).toBe(false);
    expect(body.correctnessBasis).toBe("deterministic-equivalence");
  });

  it("reports first divergence through the route", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        typedWork: "2*(8+4)\n2*10\n20",
      },
    });
    expect(response.json().verification.firstDivergenceIndex).toBe(1);
  });
});

describe("needs-confirmation guard", () => {
  it("never auto-scores an unrecognizable answer", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        finalAnswer: "thirty two",
        expectedAnswer: "32",
      },
    });
    const body = response.json();
    expect(body.correctness).toBeUndefined();
    expect(body.correctnessBasis).toBe("not-verifiable");
    expect(body.needsConfirmation).toBe(true);
    const answer = body.recognizedSteps.find((s: { type: string }) => s.type === "answer");
    expect(answer.confidence).toBeNull();
    expect(answer.needsConfirmation).toBe(true);
  });

  it("flags heuristic readings with an ambiguity span and low confidence", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        typedWork: "8 x 4",
        finalAnswer: 32,
      },
    });
    const body = response.json();
    expect(body.needsConfirmation).toBe(true);
    expect(body.state).toBe("degraded");
    expect(body.ambiguities.length).toBeGreaterThan(0);
    expect(body.ambiguities[0].source).toBe("typedWork");
    const typed = body.recognizedSteps.find((s: { type: string }) => s.type !== "answer");
    expect(typed.confidence).toBeLessThan(0.7);
    expect(typed.needsConfirmation).toBe(true);
  });

  it("withholds correctness when the answer reading itself is assumed", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": "aivo-internal-dev-token" },
      payload: {
        learnerId: "l1",
        subject: "math",
        finalAnswer: "8 x 4",
        expectedAnswer: "32",
      },
    });
    const body = response.json();
    expect(body.correctness).toBeUndefined();
    expect(body.correctnessBasis).toBe("withheld-needs-confirmation");
    expect(body.needsConfirmation).toBe(true);
  });
});
