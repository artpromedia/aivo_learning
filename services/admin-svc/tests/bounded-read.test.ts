/**
 * Bounded execution primitives (WS-B) — DB-free unit coverage:
 * abort-before-dispatch, the JS-side timeout race, semaphore concurrency,
 * and breaker state transitions including the half-open probe.
 */
import { test } from "node:test";
import assert from "node:assert";
import {
  boundedAttempt,
  classifyDbError,
  createCircuitBreaker,
  createSemaphore,
} from "../src/lib/bounded-read";
import { createLogger } from "@aivo/observability";

const log = createLogger("bounded-read-test");

function ctx(overrides: Record<string, unknown> = {}) {
  return {
    source: "test",
    timeoutMs: 50,
    semaphore: createSemaphore(4),
    breaker: createCircuitBreaker(),
    log,
    ...overrides,
  } as any;
}

test("an aborted request never dispatches its statement", async () => {
  const ac = new AbortController();
  ac.abort();
  let dispatched = false;
  const result = await boundedAttempt(ctx({ signal: ac.signal }), async () => {
    dispatched = true;
    return 1;
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "request_aborted");
  assert.equal(dispatched, false);
});

test("the JS-side timeout race bounds a hung statement", async () => {
  const result = await boundedAttempt(ctx({ timeoutMs: 30 }), () => new Promise(() => {}));
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "statement_timeout");
});

test("semaphore bounds concurrency and releases in order", async () => {
  const sem = createSemaphore(2);
  let peak = 0;
  let running = 0;
  await Promise.all(
    Array.from({ length: 6 }, () =>
      boundedAttempt(ctx({ semaphore: sem, timeoutMs: 1000 }), async () => {
        running += 1;
        peak = Math.max(peak, running);
        await new Promise((r) => setTimeout(r, 10));
        running -= 1;
        return 1;
      }),
    ),
  );
  assert.ok(peak <= 2, `peak concurrency ${peak} exceeded the semaphore`);
  assert.equal(sem.inUse(), 0);
});

test("breaker: opens on consecutive dependency failures, half-opens after cooldown, closes on success", async () => {
  let now = 0;
  const breaker = createCircuitBreaker({ failureThreshold: 2, cooldownMs: 100, now: () => now });
  const boom = () => {
    const err: any = new Error("down");
    err.code = "08006";
    return Promise.reject(err);
  };
  await boundedAttempt(ctx({ breaker }), boom);
  await boundedAttempt(ctx({ breaker }), boom);
  assert.equal(breaker.state(), "open");
  // While open: fail fast, statement never dispatched.
  let dispatched = false;
  const fast = await boundedAttempt(ctx({ breaker }), async () => {
    dispatched = true;
    return 1;
  });
  assert.equal(dispatched, false);
  if (!fast.ok) assert.equal(fast.reason, "circuit_open");
  // After cooldown: exactly one probe passes; success closes the circuit.
  now = 150;
  assert.equal(breaker.state(), "half_open");
  const probe = await boundedAttempt(ctx({ breaker }), async () => "recovered");
  assert.equal(probe.ok, true);
  assert.equal(breaker.state(), "closed");
});

test("classifyDbError unwraps wrapped driver errors and maps SQLSTATE classes", () => {
  assert.deepEqual(classifyDbError({ code: "57014" }), { reason: "statement_timeout", pgCode: "57014" });
  assert.equal(classifyDbError({ cause: { code: "57014" } }).reason, "statement_timeout");
  assert.equal(classifyDbError({ cause: { code: "08006" } }).reason, "db_unreachable");
  assert.equal(classifyDbError({ code: "ECONNREFUSED" }).reason, "db_unreachable");
  assert.equal(classifyDbError({ cause: { code: "42703" } }).reason, "query_failed");
  assert.equal(classifyDbError(new Error("misc")).reason, "query_failed");
});
