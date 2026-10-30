/**
 * P1 (Devin handoff / BR05): authority read failures are typed degradation,
 * never silent availability.
 *
 * Fault injection: a db wrapper rejects every select on the lifecycle and
 * tool-control tables (cold cache), while all other reads pass through to
 * the real database. Pins:
 *   - agenticSession reads temporarily_unavailable (flag on, lifecycle
 *     unreadable) — never available;
 *   - every declared tool reads temporarily_unavailable — a failed
 *     kill-switch register read never publishes a tool as available;
 *   - certification-state answers 503 {code:"temporarily_unavailable",
 *     retryable:true} — never an empty-success "no lifecycles";
 *   - flag OFF still reads disabled (the discriminating case from the
 *     handoff: the unconditional operator withhold needs no lifecycle).
 *
 * DB-gated: skips without DATABASE_URL.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";

const SKIP = !process.env.DATABASE_URL;
const run = SKIP ? describe.skip : describe;

function failingAuthorityDb(real: any, failingTables: ReadonlySet<unknown>) {
  return new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "select") {
        return (...args: unknown[]) => {
          const q = (target as any).select(...args);
          return {
            from(table: unknown) {
              if (failingTables.has(table)) throw new Error("injected authority failure");
              return q.from(table);
            },
          };
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

run("P1: authority failures fail closed", () => {
  it("availability and certification-state degrade honestly", async () => {
    const { createDb, closeDb, tutorAgentLifecycle, tutorAgentToolControls } = await import("@aivo/db");
    const { registerTutorAvailabilityRoutes } = await import("../src/routes/tutorAvailability.js");
    const { registerTutorOpsStatusRoutes } = await import("../src/routes/tutorOpsStatus.js");
    const { _resetTutorLifecycleCacheForTest } = await import("../src/agent/tutor-lifecycle.js");
    const { getTutorDefinition } = await import("../src/modes/registry.js");

    const realDb = createDb(process.env.DATABASE_URL!);
    const db = failingAuthorityDb(realDb, new Set([tutorAgentLifecycle, tutorAgentToolControls]));
    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      (req as any).auth = { sub: "svc", role: "service", serviceName: "web-bff" };
    });
    registerTutorAvailabilityRoutes(app, db);
    registerTutorOpsStatusRoutes(app, db);
    await app.ready();

    const flagBefore = process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
    try {
      // Flag ON + lifecycle authority unreadable → temporarily_unavailable.
      process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = "true";
      _resetTutorLifecycleCacheForTest();
      const degraded = await app.inject({ method: "GET", url: "/api/tutors/nova/availability" });
      assert.equal(degraded.statusCode, 200, degraded.body);
      const body = degraded.json();
      assert.equal(body.agenticSession.state, "temporarily_unavailable", degraded.body);
      assert.match(body.agenticSession.reason, /could not be read/);
      const def = getTutorDefinition("nova")!;
      assert.equal(body.tools.length, def.toolset!.length);
      assert.ok(
        body.tools.every((t: any) => t.state === "temporarily_unavailable"),
        `no tool may read available on a failed register read: ${JSON.stringify(body.tools.slice(0, 2))}`,
      );

      // Certification-state: typed retryable 503, never empty success.
      _resetTutorLifecycleCacheForTest();
      const cert = await app.inject({ method: "GET", url: "/api/tutors/certification-state" });
      assert.equal(cert.statusCode, 503, cert.body);
      assert.equal(cert.json().code, "temporarily_unavailable");
      assert.equal(cert.json().retryable, true);

      // Flag OFF stays the unconditional operator withhold (disabled).
      delete process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
      _resetTutorLifecycleCacheForTest();
      const off = await app.inject({ method: "GET", url: "/api/tutors/nova/availability" });
      assert.equal(off.json().agenticSession.state, "disabled");
    } finally {
      if (flagBefore === undefined) delete process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
      else process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = flagBefore;
      _resetTutorLifecycleCacheForTest();
      await app.close();
      await closeDb(realDb);
    }
  });
});
