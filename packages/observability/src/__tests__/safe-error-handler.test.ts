import { describe, expect, it } from "vitest";
import { registerSafeErrorHandler } from "../safe-error-handler.js";
import type { Logger } from "../index.js";

function harness(options?: Parameters<typeof registerSafeErrorHandler>[2]) {
  let handler: (err: any, req: any, reply: any) => unknown = () => undefined;
  const logged: Array<{ message: string; data: Record<string, unknown> }> = [];
  const logger = {
    error: (message: string, data: Record<string, unknown>) => logged.push({ message, data }),
    warn: () => undefined,
    info: () => undefined,
    debug: () => undefined,
  } as unknown as Logger;
  registerSafeErrorHandler({ setErrorHandler: (fn: typeof handler) => (handler = fn) }, logger, options);
  const run = (err: unknown) => {
    const out: { status?: number; body?: any; headers: Record<string, unknown> } = { headers: {} };
    const reply = {
      status(code: number) {
        out.status = code;
        return reply;
      },
      headers(h: Record<string, unknown>) {
        Object.assign(out.headers, h);
        return reply;
      },
      send(body: unknown) {
        out.body = body;
        return reply;
      },
    };
    handler(err, { method: "POST", requestId: "req-123", routeOptions: { url: "/api/x/:id" } }, reply);
    return out;
  };
  return { run, logged };
}

const driverError = () =>
  Object.assign(
    new Error(
      'Failed query: insert into "sped_goal_observations" ("narrative") values ($1)\nparams: Sam cried during reading',
    ),
    { code: "23505", cause: { message: "duplicate key value violates unique constraint" } },
  );

describe("registerSafeErrorHandler", () => {
  it("masks a 5xx driver error: no SQL, no params, carries the request ref", () => {
    const { run, logged } = harness();
    const out = run(driverError());
    expect(out.status).toBe(500);
    expect(out.body).toEqual({ error: "internal_error", ref: "req-123" });
    expect(JSON.stringify(out.body)).not.toMatch(/insert|params|Sam/);
    // Full detail stays server-side.
    expect(logged).toHaveLength(1);
    expect(String(logged[0].data.err_message)).toContain("insert into");
    expect(logged[0].data.request_id).toBe("req-123");
    expect(logged[0].data.path).toBe("/api/x/:id");
  });

  it("masks explicit 5xx status codes too", () => {
    const { run } = harness();
    const out = run(Object.assign(new Error("upstream said: secret detail"), { statusCode: 503 }));
    expect(out.status).toBe(503);
    expect(out.body).toEqual({ error: "internal_error", ref: "req-123" });
  });

  it("keeps 4xx validation messages in Fastify's default shape", () => {
    const { run, logged } = harness();
    const out = run(
      Object.assign(new Error("body/learnerId must NOT have more than 64 characters"), {
        statusCode: 400,
        code: "FST_ERR_VALIDATION",
        validation: [],
      }),
    );
    expect(out.status).toBe(400);
    expect(out.body).toEqual({
      statusCode: 400,
      code: "FST_ERR_VALIDATION",
      error: "Bad Request",
      message: "body/learnerId must NOT have more than 64 characters",
    });
    expect(logged).toHaveLength(0);
  });

  it("supports a service-specific 4xx body, error headers and an intercept", () => {
    const { run } = harness({
      clientErrorBody: (err) => ({ error: err.message }),
      intercept: (err, _req, reply) => {
        if (err?.name !== "AuthorizationUnavailableError") return false;
        reply.status(503).send({ error: "authorization_unavailable" });
        return true;
      },
    });
    const limited = run(Object.assign(new Error("Rate limit exceeded"), { statusCode: 429, headers: { "retry-after": "60" } }));
    expect(limited.body).toEqual({ error: "Rate limit exceeded" });
    expect(limited.headers["retry-after"]).toBe("60");
    const typed = run(Object.assign(new Error("x"), { name: "AuthorizationUnavailableError" }));
    expect(typed.status).toBe(503);
    expect(typed.body).toEqual({ error: "authorization_unavailable" });
  });
});
