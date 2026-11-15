/**
 * O3 (owner accepted the recommended default on 2026-11-15): kindergarten
 * lessons inherit the lesson shell's gates. The K eligibility and open read
 * them from the lesson shell's own readiness check (learning-svc's
 * per-learner readiness projection), never a re-derived rule.
 *
 * No database: the baseline row read is a stub and learning-svc is stubbed
 * at the fetch boundary.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  LESSON_SHELL_READINESS_PATH,
  kGateFromReadiness,
  readKLessonShellGate,
} from "../src/lib/k-lesson-shell-gates.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "22222222-2222-4222-8222-222222222222";
const ENV = { LEARNING_SVC_URL: "http://learning.test/", NODE_ENV: "test" };

function fakeDb(baselineCompletedAt: Date | null, opts: { throws?: boolean } = {}) {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            if (opts.throws) throw new Error("db down");
            return baselineCompletedAt === undefined ? [] : [{ baselineCompletedAt }];
          },
        }),
      }),
    }),
  };
}

const readinessFor = (tutorKey: string, reasons: string[]) => ({ learnerId: LEARNER, readiness: { [tutorKey]: { readinessV2: { state: "unavailable", reasons } } } });

function stubFetch(answer: () => Response) {
  const calls: Array<{ url: string; method: string; headers: Record<string, string> }> = [];
  const fetchImpl = (async (url: unknown, init: { method?: string; headers?: Record<string, string> } = {}) => {
    calls.push({ url: String(url), method: init.method ?? "GET", headers: init.headers ?? {} });
    return answer();
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("O3: the lesson shell's gates on a K lesson", () => {
  it("the lesson shell's baseline_required refuses; any other answer for the tutor clears the baseline gate", () => {
    assert.deepEqual(kGateFromReadiness(readinessFor("nova", ["baseline_required"]), "nova"), { kind: "baseline_required" });
    // Placement deferred: the lesson shell would serve, so the K lesson may too.
    assert.deepEqual(kGateFromReadiness(readinessFor("nova", ["placement_deferred", "no_inventory"]), "nova"), { kind: "clear", source: "lesson_shell_readiness" });
    // Inventory verdicts are the K planner's to judge, not the lesson shell's templates.
    assert.deepEqual(kGateFromReadiness(readinessFor("nova", ["no_inventory"]), "nova"), { kind: "clear", source: "lesson_shell_readiness" });
    assert.deepEqual(kGateFromReadiness(readinessFor("nova", []), "nova"), { kind: "clear", source: "lesson_shell_readiness" });
  });

  it("a locked answer that did not judge the baseline (not_entitled, consent_required) is not a clear gate", () => {
    // decideLessonReadiness reports these INSTEAD of the baseline (else-if),
    // while prepare checks the baseline first: with no completed baseline and
    // no word of a placement deferral, the K lesson is refused as prepare would.
    assert.deepEqual(kGateFromReadiness(readinessFor("nova", ["not_entitled"]), "nova"), { kind: "baseline_required" });
    assert.deepEqual(kGateFromReadiness(readinessFor("nova", ["consent_required"]), "nova"), { kind: "baseline_required" });
  });

  it("an answer that does not state this tutor's readiness is not a clear gate", () => {
    assert.equal(kGateFromReadiness(null, "nova").kind, "unavailable");
    assert.equal(kGateFromReadiness({}, "nova").kind, "unavailable");
    assert.equal(kGateFromReadiness(readinessFor("sage", []), "nova").kind, "unavailable");
    assert.equal(kGateFromReadiness({ readiness: { nova: { readinessV2: {} } } }, "nova").kind, "unavailable");
  });

  it("a completed baseline clears the gate without asking learning-svc", async () => {
    const { calls, fetchImpl } = stubFetch(() => json(readinessFor("nova", ["baseline_required"])));
    const gate = await readKLessonShellGate(fakeDb(new Date("2026-11-01T00:00:00Z")), { tenantId: TENANT, learnerId: LEARNER, tutorKey: "nova" }, { fetchImpl, env: ENV });
    assert.deepEqual(gate, { kind: "clear", source: "baseline_completed" });
    assert.equal(calls.length, 0);
  });

  it("without a baseline, asks the lesson shell's readiness check once, as tutor-svc with service auth, and follows it", async () => {
    const { calls, fetchImpl } = stubFetch(() => json(readinessFor("nova", ["baseline_required"])));
    const gate = await readKLessonShellGate(fakeDb(null), { tenantId: TENANT, learnerId: LEARNER, tutorKey: "nova" }, { fetchImpl, env: ENV });
    assert.deepEqual(gate, { kind: "baseline_required" });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.method, "GET");
    assert.equal(calls[0]!.url, `http://learning.test${LESSON_SHELL_READINESS_PATH}?learnerId=${LEARNER}`);
    assert.ok(calls[0]!.headers["x-service-token"], "service auth travels with the read");
    assert.equal(calls[0]!.headers["x-internal-service"], "tutor-svc");
    assert.equal(calls[0]!.headers["x-tenant-id"], TENANT);

    const deferred = stubFetch(() => json(readinessFor("nova", ["placement_deferred"])));
    const clear = await readKLessonShellGate(fakeDb(null), { tenantId: TENANT, learnerId: LEARNER, tutorKey: "nova" }, { fetchImpl: deferred.fetchImpl, env: ENV });
    assert.deepEqual(clear, { kind: "clear", source: "lesson_shell_readiness" });
  });

  it("fails closed: unconfigured in production, a refusal, a network error or an unreadable baseline row is unavailable", async () => {
    const input = { tenantId: TENANT, learnerId: LEARNER, tutorKey: "nova" };
    const never = stubFetch(() => json({}));
    assert.equal((await readKLessonShellGate(fakeDb(null), input, { fetchImpl: never.fetchImpl, env: { NODE_ENV: "production" } })).kind, "unavailable");
    assert.equal(never.calls.length, 0);
    const refused = stubFetch(() => json({ error: "nope" }, 404));
    assert.equal((await readKLessonShellGate(fakeDb(null), input, { fetchImpl: refused.fetchImpl, env: ENV })).kind, "unavailable");
    const down = { fetchImpl: (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch };
    assert.equal((await readKLessonShellGate(fakeDb(null), input, { ...down, env: ENV })).kind, "unavailable");
    assert.equal((await readKLessonShellGate(fakeDb(null, { throws: true }), input, { fetchImpl: never.fetchImpl, env: ENV })).kind, "unavailable");
  });
});
