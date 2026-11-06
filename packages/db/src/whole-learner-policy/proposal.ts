/**
 * District proposal validation — pure. A proposal may only TIGHTEN the legal
 * floor the active packs resolve to (design §3, §5). The first violation is
 * returned as the typed error the client already renders
 * (`apps/web/src/lib/api/whole-learner-policy.ts`): the route wraps it in the
 * nested envelope `{ error: { code, ... } }`.
 *
 * Checks, in order:
 *   1. shape — `policy.invalid_proposal { detail }` (attestation, board policy
 *      reference, one choice per sensitive topic, valid vocabularies);
 *   2. per topic (client order), for an ENABLED topic — `policy.looser_than_floor
 *      { topic, field, ruleId, citation }`: the floor allows it, the consent
 *      mode is at least as strict, the grade bands are within the floor's and
 *      non-empty, the notice lead time is at least the floor's, and a Title IV
 *      funded programme keeps feelings check-ins at written opt-in or stricter
 *      (ESSA Title IV §4001(a));
 *   3. `policy.crisis_protocol_required` when any enabled topic is
 *      `feelings_checkin` or its floor requires a crisis protocol and the
 *      proposal's protocol is missing or incomplete;
 *   4. `policy.dpia_required` when any enabled topic's floor requires a DPIA
 *      and none is attested on file.
 *
 * `ruleId` / `citation` are null only when the floor is D1's silent-topic
 * default (no pack rule names the topic) — never a made-up reference.
 */
import type { ResolvedWholeLearnerFloors, ResolvedWholeLearnerRule, WholeLearnerFloorField } from "./floors.js";
import {
  WHOLE_LEARNER_SENSITIVE_TOPICS,
  atLeastAsStrict,
  isWholeLearnerConsentMode,
  isWholeLearnerGradeBand,
  isWholeLearnerSensitiveTopic,
  type WholeLearnerCitation,
  type WholeLearnerConsentMode,
  type WholeLearnerCrisisProtocol,
  type WholeLearnerGradeBand,
  type WholeLearnerPolicyProposalInput,
  type WholeLearnerSensitiveTopic,
  type WholeLearnerTopicChoice,
} from "./vocab.js";

export const WHOLE_LEARNER_PROPOSAL_ERROR_CODES = [
  "policy.looser_than_floor",
  "policy.crisis_protocol_required",
  "policy.dpia_required",
  "policy.invalid_proposal",
] as const;
export type WholeLearnerProposalErrorCode = (typeof WHOLE_LEARNER_PROPOSAL_ERROR_CODES)[number];

export type WholeLearnerProposalError =
  | {
      ok: false;
      code: "policy.looser_than_floor";
      topic: WholeLearnerSensitiveTopic;
      field: Extract<WholeLearnerFloorField, "allowed" | "consentMode" | "gradeBands" | "noticeLeadDays">;
      ruleId: string | null;
      citation: WholeLearnerCitation | null;
      message: string;
    }
  | { ok: false; code: "policy.crisis_protocol_required"; topics: WholeLearnerSensitiveTopic[]; message: string }
  | { ok: false; code: "policy.dpia_required"; topics: WholeLearnerSensitiveTopic[]; message: string }
  | { ok: false; code: "policy.invalid_proposal"; detail: string; message: string };

/** A proposal that passed, normalised (trimmed reference, de-duplicated bands, topics in client order). */
export interface WholeLearnerValidProposal {
  ok: true;
  proposal: WholeLearnerPolicyProposalInput;
  /** Topics the proposal enables, in client order. */
  enabledTopics: WholeLearnerSensitiveTopic[];
}

export type WholeLearnerProposalValidation = WholeLearnerValidProposal | WholeLearnerProposalError;

export interface ValidateProposalOptions {
  /** The funding attestation; defaults to the proposal's own `titleIvFunded`. */
  titleIvFunded?: boolean;
}

function invalid(detail: string): WholeLearnerProposalError {
  return { ok: false, code: "policy.invalid_proposal", detail, message: `Proposal rejected: ${detail}` };
}

function looser(
  topic: WholeLearnerSensitiveTopic,
  field: Extract<WholeLearnerFloorField, "allowed" | "consentMode" | "gradeBands" | "noticeLeadDays">,
  floor: ResolvedWholeLearnerRule,
  message: string,
  citation?: WholeLearnerCitation | null,
): WholeLearnerProposalError {
  const prov = floor.provenance[field];
  return {
    ok: false,
    code: "policy.looser_than_floor",
    topic,
    field,
    ruleId: prov?.ruleId ?? null,
    citation: citation === undefined ? (prov?.citations[0] ?? floor.citations[0] ?? null) : citation,
    message,
  };
}

function crisisProtocolComplete(value: unknown): value is WholeLearnerCrisisProtocol {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as Record<string, unknown>;
  return (["responderRole", "hours", "afterHoursFallback"] as const).every((k) => typeof p[k] === "string" && (p[k] as string).trim().length > 0);
}

/** The ESSA Title IV citation on a resolved rule, when the pack cites it; else the rule's consent-mode citation. */
function titleIvCitation(floor: ResolvedWholeLearnerRule): WholeLearnerCitation | null {
  const essa = floor.citations.find((c) => /ESSA|Title IV|§4001/i.test(`${c.authority} ${c.citation}`));
  return essa ?? floor.provenance.consentMode?.citations[0] ?? floor.citations[0] ?? null;
}

interface NormalisedChoice {
  topic: WholeLearnerSensitiveTopic;
  enabled: boolean;
  gradeBands: WholeLearnerGradeBand[];
  consentMode: WholeLearnerConsentMode;
  noticeLeadDays: number;
}

function normaliseChoice(value: unknown, index: number): NormalisedChoice | WholeLearnerProposalError {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid(`topics[${index}] must be an object`);
  const c = value as Record<string, unknown>;
  if (!isWholeLearnerSensitiveTopic(c.topic)) return invalid(`topics[${index}].topic is not a sensitive whole-learner topic`);
  if (typeof c.enabled !== "boolean") return invalid(`${c.topic}: enabled must be boolean`);
  if (!Array.isArray(c.gradeBands) || !c.gradeBands.every(isWholeLearnerGradeBand)) return invalid(`${c.topic}: gradeBands must list grade bands`);
  if (!isWholeLearnerConsentMode(c.consentMode)) return invalid(`${c.topic}: consentMode is not a consent mode`);
  if (!Number.isInteger(c.noticeLeadDays) || (c.noticeLeadDays as number) < 0) return invalid(`${c.topic}: noticeLeadDays must be a non-negative integer`);
  if (c.enabled && c.consentMode === "not_permitted") return invalid(`${c.topic}: an enabled topic cannot have consent mode "not_permitted"`);
  return {
    topic: c.topic,
    enabled: c.enabled,
    gradeBands: [...new Set(c.gradeBands as WholeLearnerGradeBand[])],
    consentMode: c.consentMode,
    noticeLeadDays: c.noticeLeadDays as number,
  };
}

/**
 * Validate a proposal body against the resolved floors. `input` is the raw
 * request body (unknown) so the route needs no second schema; `floors` is
 * `resolveWholeLearnerFloors(activeLayers)`.
 */
export function validateProposal(
  input: unknown,
  floors: ResolvedWholeLearnerFloors,
  opts: ValidateProposalOptions = {},
): WholeLearnerProposalValidation {
  if (!input || typeof input !== "object" || Array.isArray(input)) return invalid("body must be an object");
  const body = input as Record<string, unknown>;

  if (body.attestation !== true) return invalid("the approver attestation must be accepted (attestation: true)");
  if (typeof body.boardPolicyRef !== "string" || !body.boardPolicyRef.trim()) return invalid("boardPolicyRef is required");
  if (typeof body.titleIvFunded !== "boolean") return invalid("titleIvFunded must be boolean");
  if (typeof body.dpiaOnFile !== "boolean") return invalid("dpiaOnFile must be boolean");
  if (body.crisisProtocol !== null && body.crisisProtocol !== undefined && (typeof body.crisisProtocol !== "object" || Array.isArray(body.crisisProtocol))) {
    return invalid("crisisProtocol must be an object or null");
  }
  if (!Array.isArray(body.topics)) return invalid("topics must be an array");

  const byTopic = new Map<WholeLearnerSensitiveTopic, NormalisedChoice>();
  for (const [i, raw] of body.topics.entries()) {
    const choice = normaliseChoice(raw, i);
    if ("ok" in choice) return choice;
    if (byTopic.has(choice.topic)) return invalid(`${choice.topic} appears more than once`);
    byTopic.set(choice.topic, choice);
  }
  const missing = WHOLE_LEARNER_SENSITIVE_TOPICS.filter((t) => !byTopic.has(t));
  if (missing.length) return invalid(`every sensitive topic needs a choice; missing: ${missing.join(", ")}`);

  const titleIvFunded = opts.titleIvFunded ?? body.titleIvFunded;
  const topics: WholeLearnerTopicChoice[] = [];
  const enabledTopics: WholeLearnerSensitiveTopic[] = [];
  const crisisTopics: WholeLearnerSensitiveTopic[] = [];
  const dpiaTopics: WholeLearnerSensitiveTopic[] = [];

  for (const topic of WHOLE_LEARNER_SENSITIVE_TOPICS) {
    const choice = byTopic.get(topic)!;
    const floor = floors.full.get(topic);
    if (!floor) return invalid(`no floor resolved for ${topic}`);
    topics.push({ topic, enabled: choice.enabled, gradeBands: choice.gradeBands, consentMode: choice.consentMode, noticeLeadDays: choice.noticeLeadDays });
    if (!choice.enabled) continue;
    enabledTopics.push(topic);

    if (!floor.allowed) {
      return looser(topic, "allowed", floor, `${topic} is not allowed under the jurisdiction's policy pack`);
    }
    if (!atLeastAsStrict(choice.consentMode, floor.consentMode)) {
      return looser(topic, "consentMode", floor, `${topic}: consent mode "${choice.consentMode}" is looser than the floor "${floor.consentMode}"`);
    }
    if (titleIvFunded && topic === "feelings_checkin" && !atLeastAsStrict(choice.consentMode, "parent_opt_in_written")) {
      return looser(
        topic,
        "consentMode",
        floor,
        "feelings_checkin: a Title IV funded programme requires prior written parent consent for a mental-health assessment or service",
        titleIvCitation(floor),
      );
    }
    if (choice.gradeBands.length === 0) return invalid(`${topic}: an enabled topic needs at least one grade band`);
    const outside = choice.gradeBands.filter((b) => !floor.gradeBands.includes(b));
    if (outside.length) {
      return looser(topic, "gradeBands", floor, `${topic}: grade band(s) ${outside.join(", ")} are outside the floor's ${floor.gradeBands.join(", ") || "(none)"}`);
    }
    if (choice.noticeLeadDays < floor.noticeLeadDays) {
      return looser(topic, "noticeLeadDays", floor, `${topic}: notice lead time ${choice.noticeLeadDays} day(s) is shorter than the floor's ${floor.noticeLeadDays}`);
    }
    if (topic === "feelings_checkin" || floor.crisisProtocolRequired) crisisTopics.push(topic);
    if (floor.dpiaRequired) dpiaTopics.push(topic);
  }

  if (crisisTopics.length && !crisisProtocolComplete(body.crisisProtocol)) {
    return {
      ok: false,
      code: "policy.crisis_protocol_required",
      topics: crisisTopics,
      message: `A crisis protocol (responder role, hours, after-hours fallback) must be on file before enabling ${crisisTopics.join(", ")}`,
    };
  }
  if (dpiaTopics.length && body.dpiaOnFile !== true) {
    return {
      ok: false,
      code: "policy.dpia_required",
      topics: dpiaTopics,
      message: `A data protection impact assessment must be attested on file before enabling ${dpiaTopics.join(", ")}`,
    };
  }

  const crisisProtocol = crisisProtocolComplete(body.crisisProtocol)
    ? {
        responderRole: body.crisisProtocol.responderRole.trim(),
        hours: body.crisisProtocol.hours.trim(),
        afterHoursFallback: body.crisisProtocol.afterHoursFallback.trim(),
      }
    : null;

  return {
    ok: true,
    enabledTopics,
    proposal: {
      topics,
      crisisProtocol,
      boardPolicyRef: body.boardPolicyRef.trim(),
      titleIvFunded: body.titleIvFunded,
      dpiaOnFile: body.dpiaOnFile,
      attestation: true,
    },
  };
}
