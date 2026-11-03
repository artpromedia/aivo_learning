/**
 * District proposal validation matrix (design §3 "a district proposal looser
 * than the floor is rejected with the rule and its citation", §5 the
 * proposal's contents). Every error is the typed client code.
 */
import { describe, expect, it } from "vitest";
import { resolveWholeLearnerFloors, type WholeLearnerPackLayerInput } from "../floors.js";
import { validateProposal } from "../proposal.js";
import { US_FEDERAL_BASELINE_PACK } from "../packs/us-federal-baseline.js";
import { WHOLE_LEARNER_SENSITIVE_TOPICS, type WholeLearnerPolicyProposalInput, type WholeLearnerTopicChoice } from "../vocab.js";

const federal: WholeLearnerPackLayerInput = { layer: "federal_baseline", jurisdiction: "US", packId: "pack-us", rules: US_FEDERAL_BASELINE_PACK.rules };
const floors = resolveWholeLearnerFloors([federal]);

const protocol = { responderRole: "School counselor", hours: "07:30–16:00 school days", afterHoursFallback: "988 Suicide & Crisis Lifeline; district on-call administrator" };

function choice(topic: WholeLearnerTopicChoice["topic"], over: Partial<WholeLearnerTopicChoice> = {}): WholeLearnerTopicChoice {
  return { topic, enabled: false, gradeBands: ["g68", "g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 0, ...over };
}

function proposal(over: Partial<WholeLearnerPolicyProposalInput> = {}, topicOver: Partial<Record<WholeLearnerTopicChoice["topic"], Partial<WholeLearnerTopicChoice>>> = {}): WholeLearnerPolicyProposalInput {
  return {
    topics: WHOLE_LEARNER_SENSITIVE_TOPICS.map((t) => choice(t, topicOver[t])),
    crisisProtocol: protocol,
    boardPolicyRef: "Board Policy 5145.6",
    titleIvFunded: false,
    dpiaOnFile: false,
    attestation: true,
    ...over,
  };
}

describe("validateProposal", () => {
  it("accepts a proposal that only tightens the floor and normalises it", () => {
    const r = validateProposal(
      proposal({ boardPolicyRef: "  BP 5145.6  " }, { feelings_checkin: { enabled: true, gradeBands: ["g35", "g35", "g68"] }, substance_use: { enabled: true, consentMode: "parent_opt_in_separate", gradeBands: ["g912"] } }),
      floors,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.enabledTopics).toEqual(["feelings_checkin", "substance_use"]);
    expect(r.proposal.boardPolicyRef).toBe("BP 5145.6");
    expect(r.proposal.topics[0]).toEqual({ topic: "feelings_checkin", enabled: true, gradeBands: ["g35", "g68"], consentMode: "parent_opt_in_written", noticeLeadDays: 0 });
    expect(r.proposal.crisisProtocol).toEqual(protocol);
    expect(r.proposal.attestation).toBe(true);
  });

  it("accepts an all-disabled proposal with no crisis protocol", () => {
    expect(validateProposal(proposal({ crisisProtocol: null }), floors)).toMatchObject({ ok: true, enabledTopics: [] });
  });

  it("rejects a looser consent mode with the floor's rule id and citation", () => {
    const r = validateProposal(proposal({}, { substance_use: { enabled: true, consentMode: "notice_opt_out" } }), floors);
    expect(r).toMatchObject({
      ok: false,
      code: "policy.looser_than_floor",
      topic: "substance_use",
      field: "consentMode",
      ruleId: "us-federal.substance_use",
      citation: { authority: "PPRA" },
    });
  });

  it("rejects grade bands outside the floor and an empty band list", () => {
    expect(validateProposal(proposal({}, { relationships_sexual_health: { enabled: true, gradeBands: ["g35", "g68"] } }), floors)).toMatchObject({
      ok: false,
      code: "policy.looser_than_floor",
      topic: "relationships_sexual_health",
      field: "gradeBands",
      ruleId: "us-federal.relationships_sexual_health",
      citation: { authority: "PPRA", citation: "20 U.S.C. §1232h; 34 CFR Part 98" },
    });
    expect(validateProposal(proposal({}, { relationships_sexual_health: { enabled: true, gradeBands: [] } }), floors)).toMatchObject({
      ok: false,
      code: "policy.invalid_proposal",
      detail: expect.stringContaining("at least one grade band"),
    });
  });

  it("rejects a shorter notice lead time than the floor", () => {
    const state: WholeLearnerPackLayerInput = {
      layer: "state_required",
      jurisdiction: "US-UT",
      rules: [{ ...US_FEDERAL_BASELINE_PACK.rules.find((r) => r.topic === "substance_use")!, ruleId: "ut.substance", layer: "state_required", noticeLeadDays: 10, citations: [{ authority: "Utah", citation: "Utah Code §53G-10-403" }] }],
    };
    const r = validateProposal(proposal({}, { substance_use: { enabled: true, noticeLeadDays: 3 } }), resolveWholeLearnerFloors([federal, state]));
    expect(r).toMatchObject({ ok: false, code: "policy.looser_than_floor", field: "noticeLeadDays", ruleId: "ut.substance", citation: { authority: "Utah" } });
  });

  it("rejects enabling a topic the floor does not allow — a silent topic carries null rule id and citation", () => {
    const noSubstance = resolveWholeLearnerFloors([{ ...federal, rules: federal.rules.filter((r) => r.topic !== "substance_use") }]);
    expect(validateProposal(proposal({}, { substance_use: { enabled: true } }), noSubstance)).toMatchObject({
      ok: false,
      code: "policy.looser_than_floor",
      topic: "substance_use",
      field: "allowed",
      ruleId: null,
      citation: null,
    });
    const forbidden = resolveWholeLearnerFloors([{ ...federal, rules: federal.rules.map((r) => (r.topic === "substance_use" ? { ...r, allowed: false } : r)) }]);
    expect(validateProposal(proposal({}, { substance_use: { enabled: true } }), forbidden)).toMatchObject({
      ok: false,
      code: "policy.looser_than_floor",
      field: "allowed",
      ruleId: "us-federal.substance_use",
    });
  });

  it("forces written opt-in for feelings check-ins under Title IV funding, citing ESSA", () => {
    // A floor that would otherwise allow notice/opt-out for check-ins.
    const lenient = resolveWholeLearnerFloors([
      { ...federal, rules: federal.rules.map((r) => (r.topic === "feelings_checkin" ? { ...r, consentMode: "notice_opt_out" as const } : r)) },
    ]);
    const body = proposal({ titleIvFunded: true }, { feelings_checkin: { enabled: true, consentMode: "notice_opt_out" } });
    expect(validateProposal(body, lenient)).toMatchObject({
      ok: false,
      code: "policy.looser_than_floor",
      topic: "feelings_checkin",
      field: "consentMode",
      ruleId: "us-federal.feelings_checkin",
      citation: { authority: "ESSA Title IV" },
    });
    // The option overrides the body's attestation; without Title IV the lenient floor accepts it.
    expect(validateProposal({ ...body, titleIvFunded: false }, lenient).ok).toBe(true);
    expect(validateProposal({ ...body, titleIvFunded: false }, lenient, { titleIvFunded: true }).ok).toBe(false);
  });

  it("requires a complete crisis protocol for feelings check-ins and crisis-flagged topics", () => {
    const body = proposal({ crisisProtocol: null }, { mental_health_literacy: { enabled: true } });
    expect(validateProposal(body, floors)).toMatchObject({ ok: false, code: "policy.crisis_protocol_required", topics: ["mental_health_literacy"] });
    expect(validateProposal(proposal({ crisisProtocol: { ...protocol, afterHoursFallback: "  " } }, { feelings_checkin: { enabled: true } }), floors)).toMatchObject({
      ok: false,
      code: "policy.crisis_protocol_required",
      topics: ["feelings_checkin"],
    });
    // Not needed for a topic whose floor does not require it.
    expect(validateProposal(proposal({ crisisProtocol: null }, { substance_use: { enabled: true } }), floors).ok).toBe(true);
  });

  it("requires a DPIA on file when any enabled topic's floor requires one", () => {
    const dpia = resolveWholeLearnerFloors([{ ...federal, rules: federal.rules.map((r) => (r.topic === "substance_use" ? { ...r, dpiaRequired: true } : r)) }]);
    expect(validateProposal(proposal({ dpiaOnFile: false }, { substance_use: { enabled: true } }), dpia)).toMatchObject({ ok: false, code: "policy.dpia_required", topics: ["substance_use"] });
    expect(validateProposal(proposal({ dpiaOnFile: true }, { substance_use: { enabled: true } }), dpia).ok).toBe(true);
  });

  it("rejects malformed bodies as invalid_proposal with a detail", () => {
    const cases: Array<[unknown, RegExp]> = [
      [null, /must be an object/],
      [proposal({ attestation: false as unknown as true }), /attestation/],
      [proposal({ boardPolicyRef: "   " }), /boardPolicyRef/],
      [proposal({ titleIvFunded: "yes" as unknown as boolean }), /titleIvFunded/],
      [proposal({ topics: proposal().topics.slice(1) }), /missing: feelings_checkin/],
      [proposal({ topics: [...proposal().topics, choice("substance_use")] }), /more than once/],
      [proposal({ topics: [...proposal().topics.slice(1), { ...choice("feelings_checkin"), topic: "nutrition_general" as never }] }), /not a sensitive/],
      [proposal({}, { substance_use: { consentMode: "maybe" as never } }), /consentMode/],
      [proposal({}, { substance_use: { gradeBands: ["g13" as never] } }), /gradeBands/],
      [proposal({}, { substance_use: { noticeLeadDays: 1.5 } }), /noticeLeadDays/],
      [proposal({}, { substance_use: { enabled: true, consentMode: "not_permitted" } }), /not_permitted/],
      [proposal({ crisisProtocol: "call someone" as never }), /crisisProtocol/],
    ];
    for (const [body, detail] of cases) {
      const r = validateProposal(body, floors);
      expect(r.ok, JSON.stringify(body)).toBe(false);
      if (r.ok) continue;
      expect(r.code).toBe("policy.invalid_proposal");
      expect((r as { detail: string }).detail).toMatch(detail);
    }
  });
});
