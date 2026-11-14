/**
 * B07 — PreK first-lesson probe, tutor-svc producer. A plan composed from
 * the real PRE_K Nova pack yields observation-ladder evidence from verified
 * scorer observations only; the tutor outbox drain routes the rows to
 * assessment-svc with service auth and fails closed without a base URL.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getSeededPack } from "@aivo/content-pack";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { composeLearningPlan } from "../src/agent/planner.js";
import { getTutorDefinition } from "../src/modes/registry.js";
import {
  collectPlanPrekProbeObservations,
  derivePlanPrekLevel,
  planPrekObservationKey,
  planPrekOutboxKey,
  planPrekProbes,
  PREK_PROBE_INTAKE_PATH,
} from "../src/lib/prek-probe-observations.js";
import { assessmentSvcBaseUrl, deliverTutorOutboxRow } from "../src/lib/outbox-drain.js";

const PREK_PACK = "math-prek-fall-2026";
const NOW = () => new Date("2026-11-08T00:00:00Z");

function prekPlan() {
  const def = getTutorDefinition("nova")!;
  const pack = getSeededPack(PREK_PACK)!;
  const pedagogyPack = getPedagogyPack("nova")!;
  const skillId = pack.activities[0]!.skillId;
  const adaptiveState = buildAdaptiveStateV2({
    brainContext: { grade_band: "PRE_K", functioning_level_profile: { level: "SUPPORTED" } },
    functioningLevel: "SUPPORTED",
    def,
    aiPersonalizationConsent: false,
    now: NOW,
  });
  const plan = composeLearningPlan({
    tutorKey: "nova", def, pedagogyPack, contentPack: pack, adaptiveState,
    tenantId: "00000000-0000-4000-8000-000000000001", learnerId: "00000000-0000-4000-8000-000000000002",
    tutorProfileVersion: "test", objectiveSkillIds: [skillId], allowScaffold: true, priorExposedActivityIds: [], now: NOW,
  });
  return { plan, pack, skillId };
}

const scorer = (segmentId: string, over: Record<string, unknown> = {}) => ({
  segmentId,
  origin: "deterministic_scorer" as const,
  receiptId: `r-${segmentId}`,
  isCorrect: true,
  observationDigest: "d",
  observedAt: "2026-11-08T00:05:00Z",
  linkage: { linkStatus: "verified", unverifiedReasons: [] } as never,
  ...over,
});

describe("B07 tutor-svc PreK probe producer", () => {
  it("the real PRE_K Nova plan exposes probe points only on observation-rubric activities of PreK-graph skills", () => {
    const { plan, pack } = prekPlan();
    const probes = planPrekProbes(plan, pack);
    assert.ok(probes.length > 0, "the PRE_K pack carries observation-ladder checks");
    for (const p of probes) {
      assert.equal(p.graphId, "k12w5-prek-math");
      assert.ok(plan.segments.some((s) => s.segmentId === p.segmentId && s.activityRefs.includes(p.activityId)));
      const activity = pack.activities.find((a) => a.id === p.activityId)!;
      assert.ok(activity.rubric?.criteria.some((c) => c.id === "observation"));
    }
    // A K pack binds nothing (never relabelled as PreK).
    assert.deepEqual(planPrekProbes(plan, getSeededPack("math-k-fall-2026")!), []);
    assert.deepEqual(planPrekProbes(plan, null), []);
  });

  it("ladder levels derive only from server facts; incorrect and adult observations yield no record", () => {
    assert.equal(derivePlanPrekLevel(null), "not_observed");
    assert.equal(derivePlanPrekLevel(scorer("s")), "independent");
    assert.equal(derivePlanPrekLevel(scorer("s", { hintsUsed: 1 })), "prompted");
    assert.equal(derivePlanPrekLevel(scorer("s", { scaffoldsUsed: 2 })), "prompted");
    assert.equal(derivePlanPrekLevel(scorer("s", { responseMethod: "partner_assisted" })), "partner_assisted");
    assert.equal(derivePlanPrekLevel(scorer("s", { responseMethod: "partner", isCorrect: false })), "partner_assisted");
    assert.equal(derivePlanPrekLevel(scorer("s", { isCorrect: false })), null);
    assert.equal(derivePlanPrekLevel({ origin: "adult_observation", isCorrect: true }), null);
  });

  it("collects one observation per probe; unobserved probes are not_observed; unverified linkage never counts", () => {
    const { plan, pack } = prekPlan();
    const probes = planPrekProbes(plan, pack);
    const [first, ...rest] = probes;
    const observations = [
      scorer(first!.segmentId),
      scorer(first!.segmentId, { observedAt: "2026-11-08T00:01:00Z", isCorrect: false }), // older, superseded
      ...(rest[0] ? [scorer(rest[0].segmentId, { linkage: { linkStatus: "unverified", unverifiedReasons: ["receipt_not_found"] } })] : []),
    ];
    const collected = collectPlanPrekProbeObservations(probes, observations, NOW());
    const byKey = new Map(collected.map((o) => [`${o.segmentId}:${o.skillId}`, o]));
    assert.equal(byKey.get(`${first!.segmentId}:${first!.skillId}`)?.level, "independent", "latest verified observation wins");
    if (rest[0]) {
      assert.equal(byKey.get(`${rest[0].segmentId}:${rest[0].skillId}`)?.level, "not_observed", "an unverified observation proves nothing → not observed");
    }
    assert.equal(collected.length, probes.length);
    assert.equal(planPrekObservationKey("s1", "seg", "aivo.math.prek.x"), "s1:segment:seg:aivo.math.prek.x");
    assert.equal(planPrekOutboxKey("s1", "aivo.math.prek.x"), "prek-probe:s1:aivo.math.prek.x");
  });

  it("the drain routes the assessment-svc audience with service auth and fails closed in production without a URL", async () => {
    const prior = { ...process.env };
    try {
      process.env.NODE_ENV = "production";
      delete process.env.ASSESSMENT_SVC_URL;
      assert.equal(assessmentSvcBaseUrl(), null);
      process.env.ASSESSMENT_SVC_URL = "https://assessment.internal.test/";
      process.env.INTERNAL_SERVICE_TOKEN = "test-internal-service-token";
      assert.equal(assessmentSvcBaseUrl(), "https://assessment.internal.test");
      const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
      const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), headers: Object.fromEntries(new Headers(init?.headers).entries()), body: String(init?.body ?? "") });
        return new Response(JSON.stringify({ recorded: 1 }), { status: 200, headers: { "content-type": "application/json" } });
      }) as typeof fetch;
      const row = {
        id: "row-1", tenantId: "00000000-0000-4000-8000-000000000001", learnerId: "l", eventType: "tutor.prek_probe_observations",
        audience: "assessment-svc", targetPath: PREK_PROBE_INTAKE_PATH, payload: { source: "first_lesson_probe", observations: [] },
        idempotencyKey: "prek-probe:s:k", correlationId: null, causationId: null, attempts: 0, maxAttempts: 8,
      } as never;
      const delivered = await deliverTutorOutboxRow(row, { fetchImpl });
      assert.deepEqual(delivered, { ok: true });
      assert.equal(calls.length, 1);
      assert.equal(calls[0]!.url, `https://assessment.internal.test${PREK_PROBE_INTAKE_PATH}`);
      assert.equal(calls[0]!.headers["x-aivo-audience"], "assessment-svc");
      assert.equal(calls[0]!.headers["x-tenant-id"], "00000000-0000-4000-8000-000000000001");
      assert.equal(calls[0]!.headers["x-service-token"], "test-internal-service-token", "service auth is attached");
      assert.equal(calls[0]!.headers["x-internal-service"], "tutor-svc");
      assert.equal(calls[0]!.headers["x-idempotency-key"], "prek-probe:s:k");
      // Unknown audiences still dead-letter.
      const bad = await deliverTutorOutboxRow({ ...(row as object), audience: "brain-svc" } as never, { fetchImpl });
      assert.equal(bad.ok, false);
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in prior)) delete process.env[k];
      Object.assign(process.env, prior);
    }
  });
});
