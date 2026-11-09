/**
 * LANG-SENT@v1 / LANG-TENSE@v1 scorer.
 *
 * Evaluates only the dimensions the rubric claims to measure, against
 * reviewed patterns in the item's own TARGET language (never the UI
 * locale). The order of evidence:
 *
 *   1. recognition (a keyed choice) → recognition evidence only;
 *   2. connector-only answer to a combining task → connector evidence only,
 *      the full sentence is `not_assessed` (never claimed);
 *   3. a sentence that equals the displayed model → reconstruction;
 *   4. reconstruction rubric (accepted token orders);
 *   5. accepted patterns → demonstrated;
 *   6. reviewed error patterns → the named dimension not demonstrated,
 *      with targeted feedback; the dimensions the error preserves stay
 *      demonstrated (e.g. "I goed to the park" keeps its meaning);
 *   7. anything else → `uncertain` / outside the rubric (review), never wrong.
 *
 * Recognition caveats: a dictation transcript may have normalised the
 * learner's inflection, so form-sensitive dimensions are `uncertain` for
 * dictation; unconfirmed handwriting recognition needs clarification
 * before anything is scored.
 */
import type { LanguageTaskKey, LanguageTaskResponse, SentencePayload, SentenceRubric, TensePayload } from "./schemas.js";
import { compilePattern, matchPattern, normalizeTokens, punctuationFacts } from "./rubric.js";
import {
  type CompositionMethod,
  type ConstructRole,
  type DimensionReasonCode,
  type DimensionStatus,
  type EvidenceDimension,
  FORM_SENSITIVE_DIMENSIONS,
  type LanguageDimension,
  type TaskDemand,
  weakerDemand,
} from "./vocabulary.js";

export interface RawDimensionVerdict {
  dimension: EvidenceDimension;
  role: ConstructRole;
  status: DimensionStatus;
  feedbackCode: string | null;
  reasonCodes: DimensionReasonCode[];
}

export interface SentenceEvaluation {
  verdicts: RawDimensionVerdict[];
  qualified: boolean;
  /** The matched rubric line (accepted pattern or error code), for the receipt; never sent to clients as a key. */
  matched: { kind: "accepted" | "error" | "reconstruction" | "none"; code: string | null };
}

function measuredOf(rubric: SentenceRubric): Array<{ dimension: LanguageDimension; role: ConstructRole }> {
  return rubric.measures.map((m) => ({ dimension: m.dimension, role: m.role }));
}

function all(
  rubric: SentenceRubric,
  status: DimensionStatus,
  reasonCodes: DimensionReasonCode[] = [],
  feedbackCode: string | null = null,
): RawDimensionVerdict[] {
  return measuredOf(rubric).map((m) => ({ ...m, status, reasonCodes: [...reasonCodes], feedbackCode }));
}

/**
 * Evaluate a composed sentence against a rubric. `method` decides the
 * recognition caveats and whether punctuation was elicited at all.
 */
export function evaluateSentence(input: {
  rubric: SentenceRubric;
  text: string;
  method: CompositionMethod;
  confirmedRecognition: boolean;
  tokenTexts?: readonly string[] | null;
}): SentenceEvaluation {
  const { rubric, text, method } = input;
  const lang = rubric.language;
  const tokens = normalizeTokens(text, lang);
  if (tokens.length === 0) {
    return { verdicts: all(rubric, "not_assessed", ["not_elicited"]), qualified: true, matched: { kind: "none", code: null } };
  }

  let statusFor: (d: LanguageDimension) => { status: DimensionStatus; feedbackCode: string | null; reasons: DimensionReasonCode[] };
  let matched: SentenceEvaluation["matched"] = { kind: "none", code: null };
  let qualified = true;

  const reconstructionHit =
    rubric.reconstruction && input.tokenTexts
      ? rubric.reconstruction.sequences.some(
          (seq) => seq.length === input.tokenTexts!.length && seq.every((t, i) => normalizeTokens(t, lang).join(" ") === normalizeTokens(input.tokenTexts![i], lang).join(" ")),
        )
      : false;
  const acceptedHit = rubric.accepted.find((p) => matchPattern(compilePattern(p, lang), tokens));
  const errorHit = acceptedHit ? undefined : rubric.errors.find((e) => matchPattern(compilePattern(e.pattern, lang), tokens));

  if (reconstructionHit || acceptedHit) {
    matched = { kind: reconstructionHit ? "reconstruction" : "accepted", code: null };
    statusFor = () => ({ status: "demonstrated", feedbackCode: null, reasons: [] });
  } else if (rubric.reconstruction && input.tokenTexts && !errorHit) {
    // A fixed-model reconstruction in an order the rubric does not accept.
    matched = { kind: "none", code: "reconstruction.order" };
    statusFor = () => ({ status: "not_demonstrated", feedbackCode: "reconstruction.order", reasons: [] });
  } else if (errorHit) {
    matched = { kind: "error", code: errorHit.code };
    statusFor = (d) =>
      d === errorHit.dimension
        ? { status: "not_demonstrated", feedbackCode: errorHit.code, reasons: [] }
        : errorHit.preserves.includes(d)
          ? { status: "demonstrated", feedbackCode: null, reasons: [] }
          : { status: "uncertain", feedbackCode: null, reasons: ["outside_rubric"] };
  } else {
    qualified = false;
    statusFor = () => ({ status: "uncertain", feedbackCode: null, reasons: ["outside_rubric"] });
  }

  const written = method === "text" || method === "handwriting";
  const verdicts: RawDimensionVerdict[] = measuredOf(rubric).map((m) => {
    if (m.dimension === "punctuation") {
      if (!written || !rubric.punctuation) return { ...m, status: "not_assessed", feedbackCode: null, reasonCodes: ["not_elicited"] };
      const facts = punctuationFacts(text);
      const ok = (!rubric.punctuation.capital || facts.capital) && (!rubric.punctuation.terminal || facts.terminal);
      return { ...m, status: ok ? "demonstrated" : "not_demonstrated", feedbackCode: ok ? null : "punctuation.capital_or_end", reasonCodes: [] };
    }
    const s = statusFor(m.dimension);
    let status = s.status;
    const reasonCodes = [...s.reasons];
    if (method === "dictation" && (FORM_SENSITIVE_DIMENSIONS as readonly string[]).includes(m.dimension) && (status === "demonstrated" || status === "not_demonstrated")) {
      status = "uncertain";
      reasonCodes.push("recognition_may_normalize_form");
    }
    return { ...m, status, feedbackCode: status === "not_demonstrated" ? s.feedbackCode : null, reasonCodes };
  });
  if (method === "dictation" && verdicts.some((v) => v.reasonCodes.includes("recognition_may_normalize_form"))) qualified = false;
  return { verdicts, qualified, matched };
}

export type LanguageScoreOutcome =
  | { kind: "malformed"; reason: string }
  | { kind: "needs_clarification"; reason: "recognition_unconfirmed" }
  | {
      kind: "scored";
      verdicts: RawDimensionVerdict[];
      qualified: boolean;
      /** Demand evidenced by the response shape itself (before assistance). */
      demand: TaskDemand;
      copiedModel: boolean;
      matched: SentenceEvaluation["matched"];
    };

/** Assemble the learner's sentence from the response shape the method uses. */
export function composeSentence(
  payload: SentencePayload | TensePayload,
  response: LanguageTaskResponse,
): { text: string | null; tokenTexts: string[] | null; error: string | null } {
  if (response.tokens && response.tokens.length > 0) {
    const bank = new Map((payload.tokens ?? []).map((t) => [t.id, t.text] as const));
    const texts: string[] = [];
    const seen = new Set<string>();
    for (const tokenId of response.tokens) {
      const t = bank.get(tokenId);
      if (t === undefined) return { text: null, tokenTexts: null, error: "unknown_token" };
      if (seen.has(tokenId)) return { text: null, tokenTexts: null, error: "token_instance_reused" };
      seen.add(tokenId);
      texts.push(t);
    }
    return { text: texts.join(" "), tokenTexts: texts, error: null };
  }
  if (response.slots && payload.frame) {
    const parts: string[] = [];
    for (const part of payload.frame.parts) {
      if (part.kind === "text") parts.push(part.text);
      else parts.push(response.slots[part.id] ?? "");
    }
    return { text: parts.join(" ").replace(/\s+/g, " ").trim(), tokenTexts: null, error: null };
  }
  if (typeof response.text === "string") return { text: response.text, tokenTexts: null, error: null };
  return { text: null, tokenTexts: null, error: null };
}

export function scoreLanguageTask(
  payload: SentencePayload | TensePayload,
  key: LanguageTaskKey,
  response: LanguageTaskResponse,
): LanguageScoreOutcome {
  const rubric = key.rubric;
  if (!payload.responseMethods.includes(response.method)) return { kind: "malformed", reason: "response_method_not_permitted" };
  if (response.method === "handwriting" && response.recognition?.confirmedByLearner !== true) {
    return { kind: "needs_clarification", reason: "recognition_unconfirmed" };
  }

  // 1. Recognition: a keyed choice.
  if (response.choiceId !== undefined) {
    if (!rubric.choice) return { kind: "malformed", reason: "choice_not_offered" };
    if (!(payload.choices ?? []).some((c) => c.id === response.choiceId)) return { kind: "malformed", reason: "unknown_choice" };
    const ok = rubric.choice.acceptedIds.includes(response.choiceId);
    return {
      kind: "scored",
      verdicts: all(rubric, ok ? "demonstrated" : "not_demonstrated", [], ok ? null : "choice.not_target_form"),
      qualified: true,
      demand: "recognition",
      copiedModel: false,
      matched: { kind: ok ? "accepted" : "none", code: null },
    };
  }

  const composed = composeSentence(payload, response);
  if (composed.error) return { kind: "malformed", reason: composed.error };

  // 2. Connector-only answer: the connector is evidence; the sentence is not elicited.
  if (composed.text === null && response.connectiveId !== undefined) {
    if (!(payload.connectives ?? []).some((c) => c.id === response.connectiveId)) return { kind: "malformed", reason: "unknown_connective" };
    const ok = rubric.connective?.acceptedIds.includes(response.connectiveId) ?? false;
    const verdicts = measuredOf(rubric).map((m): RawDimensionVerdict =>
      m.dimension === "connective"
        ? { ...m, status: rubric.connective ? (ok ? "demonstrated" : "not_demonstrated") : "uncertain", feedbackCode: ok ? null : "connective.relationship", reasonCodes: rubric.connective ? [] : ["outside_rubric"] }
        : { ...m, status: "not_assessed", feedbackCode: null, reasonCodes: ["not_elicited"] },
    );
    return { kind: "scored", verdicts, qualified: Boolean(rubric.connective), demand: "recognition", copiedModel: false, matched: { kind: ok ? "accepted" : "none", code: null } };
  }
  if (composed.text === null) return { kind: "malformed", reason: "empty_response" };

  // 3. Copying the displayed model is reconstruction, whatever the item claims.
  const copiedModel = Boolean(
    payload.model && normalizeTokens(payload.model.text, rubric.language).join(" ") === normalizeTokens(composed.text, rubric.language).join(" "),
  );
  const evaluation = evaluateSentence({
    rubric,
    text: composed.text,
    method: response.method,
    confirmedRecognition: response.recognition?.confirmedByLearner ?? false,
    tokenTexts: composed.tokenTexts,
  });
  let demand: TaskDemand = payload.demand;
  if (copiedModel) demand = weakerDemand(demand, "reconstruction");
  if (response.slots && payload.frame) demand = weakerDemand(demand, "cued_formulation");
  const verdicts = copiedModel
    ? evaluation.verdicts.map((v) => ({ ...v, reasonCodes: [...v.reasonCodes, "model_copied" as const] }))
    : evaluation.verdicts;
  return { kind: "scored", verdicts, qualified: evaluation.qualified, demand, copiedModel, matched: evaluation.matched };
}
