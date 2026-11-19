/**
 * The teaching contract on the tutor-agent path.
 *
 * What these tests establish, and at which evidence class:
 *
 *  - EXTRACTED FUNCTION: the session delivery-level and subject resolvers,
 *    the required floor, the per-turn contract and the authority key.
 *  - ORCHESTRATOR (in-memory decision store, scripted ai-svc): what is sent
 *    to ai-svc for a turn, that authority is re-resolved for a NEW turn and
 *    never for a replay, that a refusal calls no model and preserves the
 *    learner's answer, that a mid-session revision changes later turns and
 *    leaves settled receipts as they were, and what each decision records
 *    about what served it.
 *
 * The contract fixtures are the shared golden corpus — real output of the
 * @aivo/pedagogy builder. ai-svc is scripted: nothing here is evidence that
 * a model teaches well.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  countsTowardFreshOwnedAcceptance,
  isTeachingContract,
  teachingContractIssues,
  type TeachingContract,
} from "@aivo/aivo-intelligence-contracts";
import {
  AgentOrchestrator,
  initialAgentState,
  type AgentSessionRow,
  type AgentSessionState,
  type AiTurnResult,
  type LessonObservation,
  type TurnDecision,
} from "../src/agent/orchestrator.js";
import { memoryDecisionStore } from "../src/agent/decision-store.js";
import { getTutorDefinition } from "../src/modes/registry.js";
import { normalizeGradeBand } from "../src/lib/learnerContext.js";
import {
  applyRequiredFloorToBrain,
  contractForTurn,
  parseSessionTeaching,
  resolveSessionDeliveryLevel,
  resolveSessionSubject,
  sessionTeachingRefusalBody,
  teachingAuthorityKey,
  type SessionTeaching,
  type SessionTeachingResolution,
} from "../src/lib/teaching-contract.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const TENANT = "33333333-3333-4333-8333-333333333333";
const DIGEST = `sha256:${"a".repeat(64)}`;

const corpus = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "../../../packages/aivo-intelligence-contracts/schemas/golden/teaching-contract.cases.json"),
    "utf8",
  ),
) as { cases: Array<{ id: string; contract: TeachingContract }> };

const contract = (id: string): TeachingContract => structuredClone(corpus.cases.find((c) => c.id === id)!.contract);

function teaching(id: string, required: string[] = [], authorityKey = `sha256:${"1".repeat(64)}`): SessionTeaching {
  const c = contract(id);
  return { contract: c, authorityKey, requiredAccommodations: required, subjectRequested: c.subject.requested };
}

function observation(overrides: Partial<LessonObservation> = {}): LessonObservation {
  return {
    beatIndex: 5,
    totalBeats: 8,
    beatKind: "guided",
    beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
    prompt: "What is 3 + 4?",
    learnerResponse: "6",
    isCorrect: false,
    attemptsOnBeat: 2,
    hintsUsed: 0,
    recentMissStreak: 1,
    skillId: "ccss.3.oa.a.1",
    ...overrides,
  };
}

const OWNED_SERVING: NonNullable<AiTurnResult["serving"]> = {
  mode: "aivo_self_hosted",
  model: "aivo-tutor",
  deployment_id: "dep-synthetic-1",
  artifact_digest: DIGEST,
  serving_stage: "shadow",
  prompt_version: "agent_turn_v3",
  fresh_owned_inference: true,
  cache_hit: false,
  receipt_id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  rejected_attempts: 0,
};

const scaffold = (serving: AiTurnResult["serving"] = OWNED_SERVING): AiTurnResult => ({
  kind: "action",
  action: { kind: "insert_scaffold", scaffold: "Count on from three." },
  rationale: "miss on a guided beat",
  serving,
});

interface Harness {
  orchestrator: AgentOrchestrator;
  aiCalls: Array<Record<string, unknown>>;
  savedStates: AgentSessionState[];
  authorityCalls: Array<{ held: SessionTeaching | null }>;
  setAuthority(next: (held: SessionTeaching | null) => SessionTeachingResolution | Promise<SessionTeachingResolution>): void;
  setScript(script: Array<AiTurnResult | Error>): void;
  setFreshBrain(brain: Record<string, unknown>): void;
}

function harness(opts: { teaching?: SessionTeaching | null; brain?: Record<string, unknown>; wireAuthority?: boolean } = {}): Harness {
  const sessions = new Map<string, AgentSessionRow>();
  const savedStates: AgentSessionState[] = [];
  const aiCalls: Array<Record<string, unknown>> = [];
  const authorityCalls: Array<{ held: SessionTeaching | null }> = [];
  let script: Array<AiTurnResult | Error> = [];
  let freshBrain: Record<string, unknown> = { grade_band: "3" };
  let authority: (held: SessionTeaching | null) => SessionTeachingResolution | Promise<SessionTeachingResolution> = (held) =>
    held ? { status: "unchanged", teaching: held } : { status: "unavailable", reason: "subject_unresolved", requiredAccommodations: [] };

  const agentState: AgentSessionState = initialAgentState({
    tutorKey: "nova",
    negotiatedLevel: "STANDARD",
    deliveryLevel: "3",
    lessonRunId: "lesson-run-1",
    ...(opts.teaching !== undefined ? { teaching: opts.teaching } : {}),
  });
  sessions.set(SESSION, {
    id: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorSku: "ADDON_TUTOR_MATH",
    sessionType: "agent_lesson",
    functioningLevel: "STANDARD",
    brainContext: opts.brain ?? { grade_band: "3", mastery_levels: { "ccss.3.oa.a.1": 0.35 } },
    agentState,
    completedAt: null,
  });

  const orchestrator = new AgentOrchestrator({
    store: memoryDecisionStore({
      async loadSession(id) {
        const row = sessions.get(id);
        return row ? { ...row, agentState: row.agentState ? structuredClone(row.agentState) : null } : null;
      },
      async saveAgentState(id, state) {
        savedStates.push(structuredClone(state));
        const row = sessions.get(id);
        if (row) row.agentState = structuredClone(state);
      },
      async insertTrace() {},
    }),
    async callAiTurn(payload) {
      aiCalls.push(structuredClone(payload));
      const next = script.shift();
      if (!next) throw new Error("ai script exhausted");
      if (next instanceof Error) throw next;
      return next;
    },
    async fetchBrainContext() {
      return freshBrain;
    },
    async getCurriculumFocus() {
      return null;
    },
    ...(opts.wireAuthority === false
      ? {}
      : {
          async resolveTeachingAuthority(args) {
            authorityCalls.push({ held: args.held });
            return authority(args.held);
          },
        }),
  });

  return {
    orchestrator,
    aiCalls,
    savedStates,
    authorityCalls,
    setAuthority: (next) => void (authority = next),
    setScript: (s) => void (script = [...s]),
    setFreshBrain: (b) => void (freshBrain = b),
  };
}

function turn(h: Harness, eventId: string, obs = observation()) {
  return h.orchestrator.runTurn({
    sessionId: SESSION,
    learnerId: LEARNER,
    observation: obs,
    getDefinition: getTutorDefinition,
    receipt: { source: "lesson_shell_step", eventId },
  });
}

const decided = (result: Awaited<ReturnType<typeof turn>>): TurnDecision => {
  assert.ok(!("error" in result), `expected a decision, got ${JSON.stringify(result)}`);
  assert.notEqual(result.kind, "in_progress");
  return result as TurnDecision;
};

/* ------------------------- Session delivery level ------------------------ */

describe("resolveSessionDeliveryLevel — one resolution, no silent grade", () => {
  const base = { governed: false, governedBand: null, subjectKeys: ["writing", "ela"], normalize: normalizeGradeBand };

  it("uses the governed per-subject context before anything in the brain", () => {
    const r = resolveSessionDeliveryLevel({
      ...base,
      governed: true,
      governedBand: "6",
      brainContext: { functioning_level_profile: { deliveryLevel: "2" }, grade_band: "7" },
    });
    assert.deepEqual(r, { level: "6", source: "governed_subject_context", resolved: true });
  });

  it("puts the subject's own alignment level before the learner's aggregate level", () => {
    // The old resolver returned the aggregate "2" here, ahead of the subject's "6".
    const r = resolveSessionDeliveryLevel({
      ...base,
      brainContext: {
        functioning_level_profile: { deliveryLevel: "2" },
        curriculum_alignment: { delivery_levels: { writing: "6" } },
      },
    });
    assert.deepEqual(r, { level: "6", source: "brain_alignment_subject_level", resolved: true });
  });

  it("falls to the aggregate only when the subject has no level of its own", () => {
    const r = resolveSessionDeliveryLevel({ ...base, brainContext: { functioning_level_profile: { deliveryLevel: "2" } } });
    assert.deepEqual(r, { level: "2", source: "brain_aggregate_level", resolved: true });
  });

  it("normalizes every stored Pre-K spelling to one level and never forwards the raw value", () => {
    for (const stored of ["PreK", "Pre-K", "pre-k", "PRE_K", "prek", "pre k"]) {
      const r = resolveSessionDeliveryLevel({ ...base, brainContext: { grade_band: stored } });
      assert.deepEqual(r, { level: "PRE_K", source: "grade_band", resolved: true }, stored);
    }
  });

  it("skips an unparseable stored level instead of forwarding it", () => {
    const r = resolveSessionDeliveryLevel({
      ...base,
      brainContext: { functioning_level_profile: { deliveryLevel: "grade-ish" }, grade_band: "5" },
    });
    assert.deepEqual(r, { level: "5", source: "grade_band", resolved: true });
  });

  it("reports an unknown age as unresolved, with the legacy level labelled a default", () => {
    const r = resolveSessionDeliveryLevel({ ...base, brainContext: {} });
    assert.deepEqual(r, { level: "3", source: "default", resolved: false });
  });

  it("honours a validated trusted override first", () => {
    const r = resolveSessionDeliveryLevel({ ...base, governed: true, governedBand: "6", trustedOverride: "4", brainContext: {} });
    assert.deepEqual(r, { level: "4", source: "trusted_service_override", resolved: true });
  });
});

describe("resolveSessionSubject — the tutor does not decide the subject", () => {
  it("honours a subject the tutor owns", () => {
    assert.deepEqual(resolveSessionSubject("sage", "writing"), { requested: "writing", canonical: "writing" });
    assert.deepEqual(resolveSessionSubject("sage", "reading"), { requested: "reading", canonical: "reading" });
    assert.deepEqual(resolveSessionSubject("compass", "life"), { requested: "life", canonical: "life" });
    assert.deepEqual(resolveSessionSubject("compass", "life_skills"), { requested: "life_skills", canonical: "life" });
    assert.deepEqual(resolveSessionSubject("compass", "executive-function"), { requested: "executive-function", canonical: "executive-function" });
  });

  it("falls back to the tutor's first subject for a subject it does not own or does not recognise", () => {
    assert.deepEqual(resolveSessionSubject("sage", "math"), { requested: "reading", canonical: "reading" });
    assert.deepEqual(resolveSessionSubject("sage", undefined), { requested: "reading", canonical: "reading" });
    assert.deepEqual(resolveSessionSubject("compass", ""), { requested: "executive-function", canonical: "executive-function" });
    assert.deepEqual(resolveSessionSubject("nova", { subject: "x" }), { requested: "math", canonical: "math" });
  });
});

/* ------------------------------ Required floor ------------------------------ */

describe("required floor", () => {
  it("adds approved supports to a brain read that lacks them and keeps what was there", () => {
    const floored = applyRequiredFloorToBrain({ active_accommodations: ["visual_supports"], grade_band: "3" }, ["read_aloud", "aac"]);
    assert.deepEqual(floored.active_accommodations, ["visual_supports", "read_aloud", "aac"]);
    assert.deepEqual(floored.required_accommodations, ["read_aloud", "aac"]);
    assert.equal(floored.grade_band, "3");
  });

  it("leaves the brain untouched when nothing is required", () => {
    const brain = { active_accommodations: ["visual_supports"] };
    assert.equal(applyRequiredFloorToBrain(brain, []), brain);
    assert.equal(applyRequiredFloorToBrain(brain, null), brain);
  });
});

/* ----------------------------- Per-turn contract ----------------------------- */

describe("contractForTurn — the verified response class", () => {
  const base = contract("g3-required-aac-and-visual");

  it("re-seals a valid contract for each response class", () => {
    for (const verdict of [
      { isCorrect: true },
      { isCorrect: true, hintsUsed: 1 },
      { isCorrect: false },
      { isCorrect: false, misconceptionId: "math.frac.counts-pieces" },
      { isCorrect: false, inaccessible: true },
    ]) {
      const turnContract = contractForTurn(base, verdict);
      assert.deepEqual(teachingContractIssues(turnContract), []);
      assert.notEqual(turnContract.digest, base.digest);
      assert.equal(turnContract.supports.fingerprint, base.supports.fingerprint);
    }
  });

  it("an approved accommodation is not assistance: AAC and visual supports leave a correct answer independent", () => {
    // Required AAC and visual supports are how this learner responds and
    // sees the task. They are access, and carry no assistance classification.
    assert.deepEqual(base.supports.required.map((s) => s.key), ["aac", "reduced_choices", "visual_supports"]);
    assert.equal(contractForTurn(base, { isCorrect: true, hintsUsed: 0, scaffoldsUsed: 0 }).priorResponse?.class, "correct_independent");
  });

  it("an instructional hint or scaffold keeps its own assistance classification", () => {
    assert.equal(contractForTurn(base, { isCorrect: true, hintsUsed: 1 }).priorResponse?.class, "correct_supported");
    assert.equal(contractForTurn(base, { isCorrect: true, scaffoldsUsed: 2 }).priorResponse?.class, "correct_supported");
  });

  it("an inaccessible response is never recorded as a wrong answer", () => {
    assert.equal(contractForTurn(base, { isCorrect: false, inaccessible: true }).priorResponse?.class, "inaccessible");
    assert.equal(contractForTurn(base, { isCorrect: false }).priorResponse?.class, "incorrect");
    assert.deepEqual(contractForTurn(base, { isCorrect: false, misconceptionId: "math.frac.counts-pieces" }).priorResponse, {
      class: "misconception",
      misconceptionId: "math.frac.counts-pieces",
    });
  });
});

describe("authority key and stored teaching", () => {
  const approved = (version: number, required: Array<{ accommodation: string; authority: "iep" | "teacher" }>) =>
    ({
      status: "approved",
      revision: { id: "6f1d3c2b-8a4e-4b7f-9c0d-1e2f3a4b5c6d", profileVersion: version },
      requiredAccommodations: required.map((r) => r.accommodation),
      requiredAccommodationSources: required,
    }) as unknown as Parameters<typeof teachingAuthorityKey>[0];

  it("is stable for the same authority and changes with the revision, a support or its authority", () => {
    const a = teachingAuthorityKey(approved(4, [{ accommodation: "read_aloud", authority: "iep" }]));
    assert.equal(a, teachingAuthorityKey(approved(4, [{ accommodation: "read_aloud", authority: "iep" }])));
    assert.notEqual(a, teachingAuthorityKey(approved(5, [{ accommodation: "read_aloud", authority: "iep" }])));
    assert.notEqual(a, teachingAuthorityKey(approved(4, [{ accommodation: "read_aloud", authority: "teacher" }])));
    assert.notEqual(
      a,
      teachingAuthorityKey(approved(4, [{ accommodation: "read_aloud", authority: "iep" }, { accommodation: "aac", authority: "iep" }])),
    );
    assert.notEqual(a, teachingAuthorityKey({ status: "none_on_file" }));
    assert.doesNotMatch(a, /6f1d3c2b/);
  });

  it("drops a stored contract that no longer seals", () => {
    const good = teaching("g6-math-equations");
    assert.ok(parseSessionTeaching(structuredClone(good)));
    const tampered = structuredClone(good);
    tampered.contract.grade.delivery = "2";
    assert.equal(parseSessionTeaching(tampered), null);
    assert.equal(parseSessionTeaching({ ...good, requiredAccommodations: [3] }), null);
    assert.equal(parseSessionTeaching(null), null);
  });
});

/* ------------------------------ Orchestrator ------------------------------ */

describe("agent turn — the contract reaches ai-svc", () => {
  it("sends the session contract with the verified response class, beside the legacy fields", async () => {
    const held = teaching("g3-required-aac-and-visual", ["aac", "visual_supports", "reduced_choices"]);
    const h = harness({ teaching: held });
    h.setScript([scaffold()]);

    decided(await turn(h, "evt-1", observation({ isCorrect: false })));

    const payload = h.aiCalls[0]!;
    const sent = payload.teaching_contract as TeachingContract;
    assert.ok(isTeachingContract(sent));
    assert.equal(sent.supports.fingerprint, held.contract.supports.fingerprint);
    assert.deepEqual(sent.supports.required.map((s) => s.key), ["aac", "reduced_choices", "visual_supports"]);
    assert.deepEqual(sent.priorResponse, { class: "incorrect", misconceptionId: null });
    // Older ai-svc builds still read these; a contract-aware build lets them lose.
    assert.equal(payload.delivery_level, "3");
    assert.equal(payload.functioning_level, "STANDARD");
  });

  it("a session opened before the contract existed gets one on its next turn", async () => {
    const h = harness();
    h.setAuthority(() => ({ status: "resolved", teaching: teaching("g6-math-equations"), changes: ["none"] }));
    h.setScript([scaffold()]);

    decided(await turn(h, "evt-1"));

    assert.equal(h.authorityCalls[0]!.held, null);
    assert.ok(isTeachingContract(h.aiCalls[0]!.teaching_contract));
    assert.equal(h.savedStates.at(-1)!.teaching?.contract.subject.id, "math");
  });

  it("without a contract the turn runs on legacy fields and still states the required supports", async () => {
    const h = harness();
    h.setAuthority(() => ({ status: "unavailable", reason: "subject_unresolved", requiredAccommodations: ["read_aloud", "extended_time"] }));
    h.setScript([scaffold()]);

    const result = decided(await turn(h, "evt-1"));

    const payload = h.aiCalls[0]!;
    assert.equal(payload.teaching_contract, undefined);
    assert.match(String(payload.persona_context), /Required supports for this learner \(never remove, weaken or describe as optional\): read_aloud, extended_time\./);
    assert.equal(result.teachingAct?.gradeProvenance, "legacy_loose_field");
    assert.equal(result.teachingAct?.contract, null);
  });

  it("legacy wiring with no authority dependency is unchanged", async () => {
    const h = harness({ wireAuthority: false });
    h.setScript([scaffold()]);
    const result = decided(await turn(h, "evt-1"));
    assert.equal(result.kind, "action");
    assert.equal(h.aiCalls[0]!.teaching_contract, undefined);
    assert.doesNotMatch(String(h.aiCalls[0]!.persona_context), /Required supports/);
  });
});

describe("agent turn — the required floor survives every brain read", () => {
  const required = ["read_aloud", "aac"];

  it("a mid-session snapshot refresh cannot drop an approved support", async () => {
    const h = harness({ teaching: teaching("g3-required-aac-and-visual", required), brain: { grade_band: "3", active_accommodations: ["visual_supports"] } });
    // A raw brain read that knows nothing of the governed supports.
    h.setFreshBrain({ grade_band: "3", active_accommodations: [] });
    h.setScript([scaffold()]);

    decided(await turn(h, "evt-1", observation({ frustrationEvent: true })));

    const seeded = (h.aiCalls[0]!.tool_results as Array<{ name: string; result: Record<string, unknown> }>).find((t) => t.name === "get_learner_snapshot");
    assert.ok(seeded, "the refresh pre-seeds a snapshot");
    assert.deepEqual(seeded!.result.accommodations, ["read_aloud", "aac"]);
    assert.deepEqual(seeded!.result.required_accommodations, ["read_aloud", "aac"]);
  });

  it("the snapshot tool re-applies the floor on top of its fresh read", async () => {
    const h = harness({ teaching: teaching("g3-required-aac-and-visual", required) });
    h.setFreshBrain({ grade_band: "3", active_accommodations: ["visual_supports"] });
    h.setScript([
      { kind: "tool_request", tool_calls: [{ name: "get_learner_snapshot", arguments: {} }], serving: OWNED_SERVING },
      scaffold(),
    ]);

    decided(await turn(h, "evt-1"));

    const results = h.aiCalls[1]!.tool_results as Array<{ name: string; result: Record<string, unknown> }>;
    const snapshot = results.find((t) => t.name === "get_learner_snapshot")!;
    assert.deepEqual(snapshot.result.accommodations, ["visual_supports", "read_aloud", "aac"]);
    assert.deepEqual(snapshot.result.required_accommodations, ["read_aloud", "aac"]);
  });
});

describe("agent turn — authority is re-resolved for a new turn, never for a replay", () => {
  it("a consent withdrawn mid-session refuses the next turn before any model call and preserves the answer", async () => {
    const h = harness({ teaching: teaching("g6-math-equations") });
    h.setScript([scaffold(), scaffold()]);
    decided(await turn(h, "evt-1"));

    h.setAuthority(() => ({ status: "refused", code: "profile_authority_withdrawn", httpStatus: 409, retryable: false, reason: "consent_withdrawn" }));
    const refused = await turn(h, "evt-2");

    assert.ok("error" in refused);
    assert.equal(refused.status, 409);
    assert.deepEqual(refused.refusal, {
      error: "profile_authority_withdrawn",
      code: "profile_authority_withdrawn",
      retryable: false,
      workPreserved: true,
      reason: "consent_withdrawn",
    });
    assert.equal(h.aiCalls.length, 1, "no model was called for the refused turn");

    // Work preserved: once authority is restored the SAME receipt is decided.
    h.setAuthority((held) => ({ status: "unchanged", teaching: held! }));
    const retried = decided(await turn(h, "evt-2"));
    assert.equal(retried.kind, "action");
    assert.equal(retried.replayed, false);
    assert.equal(h.aiCalls.length, 2);
  });

  it("an unreadable profile is a retryable refusal, not a turn without its supports", async () => {
    const h = harness({ teaching: teaching("g3-required-aac-and-visual", ["aac"]) });
    h.setAuthority(() => ({ status: "refused", code: "profile_temporarily_unavailable", httpStatus: 503, retryable: true }));
    h.setScript([scaffold()]);

    const refused = await turn(h, "evt-1");

    assert.ok("error" in refused);
    assert.equal(refused.status, 503);
    assert.equal(refused.refusal?.retryable, true);
    assert.equal(refused.refusal?.workPreserved, true);
    assert.equal(h.aiCalls.length, 0);
  });

  it("a resolver that throws is treated as unreadable authority, never as no requirements", async () => {
    const h = harness({ teaching: teaching("g3-required-aac-and-visual", ["aac"]) });
    h.setAuthority(() => {
      throw new Error("connection reset");
    });
    h.setScript([scaffold()]);

    const refused = await turn(h, "evt-1");

    assert.ok("error" in refused);
    assert.equal(refused.status, 503);
    assert.equal(refused.refusal?.code, "profile_temporarily_unavailable");
    assert.equal(h.aiCalls.length, 0);
  });

  it("a required response method that cannot be delivered is a recoverable access barrier", async () => {
    const h = harness({ teaching: teaching("g3-required-aac-and-visual", ["aac"]) });
    h.setAuthority(() => ({ status: "refused", code: "required_support_unavailable", httpStatus: 409, retryable: false, undeliverable: ["aac"] }));
    h.setScript([scaffold()]);

    const refused = await turn(h, "evt-1");

    assert.ok("error" in refused);
    assert.equal(refused.status, 409);
    assert.deepEqual(refused.refusal?.undeliverableSupports, ["aac"]);
    assert.equal(refused.refusal?.recovery?.action, "use_approved_equivalent");
    assert.match(refused.refusal!.recovery!.message, /No answer was marked wrong/);
    assert.equal(h.aiCalls.length, 0);
  });

  it("an identical retry of a settled turn replays its decision without consulting authority again", async () => {
    const h = harness({ teaching: teaching("g6-math-equations") });
    h.setScript([scaffold()]);
    const first = decided(await turn(h, "evt-1"));
    assert.equal(h.authorityCalls.length, 1);

    // Authority is now withdrawn — the settled turn still replays unchanged.
    h.setAuthority(() => ({ status: "refused", code: "profile_authority_withdrawn", httpStatus: 409, retryable: false, reason: "consent_withdrawn" }));
    const replay = decided(await turn(h, "evt-1"));

    assert.equal(replay.replayed, true);
    assert.equal(replay.decisionId, first.decisionId);
    assert.deepEqual(replay.teachingAct, first.teachingAct);
    assert.equal(h.authorityCalls.length, 1, "a replay is not re-evaluated");
    assert.equal(h.aiCalls.length, 1, "one model call, one receipt");
  });

  it("a corrected revision governs the next new turn and leaves the settled receipt as it was", async () => {
    const before = teaching("g6-math-equations", [], `sha256:${"1".repeat(64)}`);
    const h = harness({ teaching: before });
    h.setScript([scaffold(), scaffold()]);
    const first = decided(await turn(h, "evt-1"));
    assert.equal(first.teachingAct?.contract?.digest !== undefined, true);
    const firstScope = first.teachingAct!.contract!.cacheScope;

    // A newly approved revision adds a required support mid-session.
    const after = teaching("g3-required-aac-and-visual", ["aac", "visual_supports", "reduced_choices"], `sha256:${"2".repeat(64)}`);
    h.setAuthority(() => ({ status: "resolved", teaching: after, changes: ["plan_revision", "required_supports"] }));
    const second = decided(await turn(h, "evt-2"));

    const sent = h.aiCalls[1]!.teaching_contract as TeachingContract;
    assert.deepEqual(sent.supports.required.map((s) => s.key), ["aac", "reduced_choices", "visual_supports"]);
    assert.deepEqual(second.teachingAct?.contract?.requiredSupports, ["aac", "reduced_choices", "visual_supports"]);
    assert.equal(h.savedStates.at(-1)!.teaching?.authorityKey, after.authorityKey);

    // The first turn's receipt is historical: replaying it returns the scope
    // it was actually decided under, not the new one.
    const replay = decided(await turn(h, "evt-1"));
    assert.equal(replay.replayed, true);
    assert.equal(replay.teachingAct?.contract?.cacheScope, firstScope);
    assert.deepEqual(replay.teachingAct?.contract?.requiredSupports, []);
  });
});

describe("agent turn — what each decision records about what served it", () => {
  it("a fresh, attributed owned inference is recorded as one and may count toward acceptance", async () => {
    const h = harness({ teaching: teaching("g6-math-equations") });
    h.setScript([scaffold({ ...OWNED_SERVING, teaching: { supports: { passed: true, enforced: ["simplified_language"], unverified: ["read_aloud"] } } })]);

    const act = decided(await turn(h, "evt-1")).teachingAct!;

    assert.equal(act.source, "owned_model_fresh");
    assert.deepEqual(act.serving, {
      mode: "aivo_self_hosted",
      modelId: "aivo-tutor",
      deploymentId: "dep-synthetic-1",
      artifactDigest: DIGEST,
      servingStage: "shadow",
      promptVersion: "agent_turn_v3",
      cacheHit: false,
      freshOwnedInference: true,
      receiptId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      rejectedAttempts: 0,
    });
    assert.deepEqual(act.supports, { passed: true, enforced: ["simplified_language"], unverified: ["read_aloud"] });
    assert.equal(act.constructId, "ccss-math.6.EE.B.7");
    assert.equal(act.stage, "guided_attempt");
    assert.equal(act.delivery, "served");
    assert.equal(act.teachingCredit, "none");
    assert.equal(act.creditWithheldBecause, "awaiting_client_acknowledgement");
    assert.equal(countsTowardFreshOwnedAcceptance(act), true);
  });

  it("cached, hosted and alias-only answers are each recorded as what they are and never count", async () => {
    const cases: Array<[string, AiTurnResult["serving"], string]> = [
      ["cached", { ...OWNED_SERVING, cache_hit: true, fresh_owned_inference: false }, "owned_model_cached"],
      ["hosted", { mode: "hosted_fallback", model: "vendor/model", artifact_digest: DIGEST, deployment_id: "dep-synthetic-1" }, "hosted_model"],
      ["alias only", { mode: "aivo_self_hosted", model: "aivo-tutor", fresh_owned_inference: true }, "owned_model_cached"],
    ];
    for (const [label, serving, source] of cases) {
      const h = harness({ teaching: teaching("g6-math-equations") });
      h.setScript([scaffold(serving)]);
      const act = decided(await turn(h, "evt-1")).teachingAct!;
      assert.equal(act.source, source, label);
      assert.equal(act.serving.freshOwnedInference, false, label);
      assert.equal(countsTowardFreshOwnedAcceptance(act), false, label);
    }
  });

  it("a hosted answer never carries owned artifact identity", async () => {
    const h = harness({ teaching: teaching("g6-math-equations") });
    h.setScript([scaffold({ mode: "hosted_fallback", model: "vendor/model", artifact_digest: DIGEST, deployment_id: "dep-synthetic-1", serving_stage: "shadow" })]);
    const act = decided(await turn(h, "evt-1")).teachingAct!;
    assert.deepEqual([act.serving.artifactDigest, act.serving.deploymentId, act.serving.servingStage], [null, null, null]);
  });

  it("a fallback records the rejected owned attempts apart from the deterministic result served", async () => {
    const h = harness({ teaching: teaching("g3-required-aac-and-visual", ["aac"]) });
    h.setScript([
      {
        kind: "fallback",
        fallback_reason: "validation_retries_exhausted",
        serving: { mode: "deterministic_fallback", rejected_attempts: 2, teaching: null },
      },
    ]);

    const result = decided(await turn(h, "evt-1"));

    assert.equal(result.kind, "deterministic");
    const act = result.teachingAct!;
    assert.equal(act.source, "deterministic");
    assert.equal(act.serving.mode, "deterministic_fallback");
    assert.equal(act.serving.modelId, null);
    assert.equal(act.delivery, "none");
    assert.equal(act.creditWithheldBecause, "no_model_content");
    assert.equal(countsTowardFreshOwnedAcceptance(act), false);
  });

  it("a model timeout is a deterministic decision with a reason, never content", async () => {
    const h = harness({ teaching: teaching("g6-math-equations") });
    h.setScript([new Error("owned model timed out")]);

    const result = decided(await turn(h, "evt-1"));

    assert.equal(result.kind, "deterministic");
    assert.equal(result.action, null);
    assert.equal(result.reason, "ai_unreachable");
    assert.equal(result.teachingAct?.source, "deterministic");
    assert.equal(result.teachingAct?.contract?.digest !== undefined, true);
  });

  it("an unscored scope says so on the act: Pre-K and an unknown age", async () => {
    for (const id of ["prek-art-play-observed", "unknown-age-no-plan"]) {
      const h = harness({ teaching: teaching(id) });
      h.setScript([scaffold()]);
      const act = decided(await turn(h, "evt-1")).teachingAct!;
      assert.equal(act.creditWithheldBecause, "scoring_unavailable", id);
      assert.equal(act.contract?.scoringMode, "unavailable", id);
    }
  });
});

describe("refusal body", () => {
  it("is typed, content-free and says the work is preserved", () => {
    const body = sessionTeachingRefusalBody({ status: "refused", code: "profile_temporarily_unavailable", httpStatus: 503, retryable: true });
    assert.deepEqual(body, { error: "profile_temporarily_unavailable", code: "profile_temporarily_unavailable", retryable: true, workPreserved: true });
  });
});
