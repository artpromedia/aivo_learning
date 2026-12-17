/**
 * E5 — learner-voice input validation (contract learner-voice/v1).
 *
 * Everything a learner (or an adult helping them) sends is parsed into a
 * CLOSED shape: unknown keys are refused rather than stored, free text is
 * bounded and stripped of control characters, and symbol/picture references
 * are opaque keys. Learner words are untrusted data — displayed back verbatim,
 * never interpreted as instructions, never turned into evidence.
 */
import {
  LEARNER_EXPRESSION_MODES,
  REFLECTION_PROMPTS,
  SUPPORT_REQUEST_KEYS,
  type LearnerExpression,
  type LearnerExpressionMode,
  type ReflectionPrompt,
  type SupportRequestKey,
  type VoiceContributorKind,
} from "@aivo/aivo-intelligence-contracts";

export class VoiceInputError extends Error {
  constructor(
    readonly code: string,
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

export const CLIENT_KEY_RE = /^[A-Za-z0-9._:-]{1,128}$/;
const SYMBOL_REF_RE = /^[A-Za-z0-9._:/-]{1,64}$/;
const KEY_RE = /^[a-z][a-z0-9_]{0,39}$/;
const MAX_TEXT = 280;
const MAX_LIST = 12;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function assertOnlyKeys(obj: Record<string, unknown>, allowed: readonly string[], field: string): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) throw new VoiceInputError("invalid_shape", `${field}.${key}`, `unexpected field ${field}.${key}`);
  }
}

/** Strip control characters, collapse runs of whitespace, bound the length. */
export function cleanText(input: unknown, field: string, max = MAX_TEXT): string {
  if (typeof input !== "string") throw new VoiceInputError("invalid_shape", field, `${field} must be text`);
  // eslint-disable-next-line no-control-regex
  const cleaned = input.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (cleaned.length > max) throw new VoiceInputError("too_long", field, `${field} is longer than ${max} characters`);
  return cleaned;
}

export function parseClientKey(input: unknown, field = "clientRequestId"): string {
  if (typeof input !== "string" || !CLIENT_KEY_RE.test(input))
    throw new VoiceInputError("invalid_client_key", field, `${field} must match ${CLIENT_KEY_RE}`);
  return input;
}

/**
 * Parse one LearnerExpression. `adult_scribed` is only valid when an adult is
 * writing the learner's words down for them; a learner token never claims it.
 */
export function parseExpression(input: unknown, field: string, contributor: VoiceContributorKind): LearnerExpression {
  if (!isPlainObject(input)) throw new VoiceInputError("invalid_shape", field, `${field} must be an expression object`);
  assertOnlyKeys(input, ["mode", "value", "symbolRefs"], field);
  const mode = input.mode as LearnerExpressionMode;
  if (!(LEARNER_EXPRESSION_MODES as readonly string[]).includes(mode))
    throw new VoiceInputError("invalid_mode", `${field}.mode`, `unsupported expression mode`);
  if (mode === "adult_scribed" && contributor !== "adult_assisted")
    throw new VoiceInputError("invalid_mode", `${field}.mode`, "adult_scribed is recorded by an adult helping the learner");
  const rawRefs = input.symbolRefs ?? [];
  if (!Array.isArray(rawRefs) || rawRefs.length > MAX_LIST)
    throw new VoiceInputError("invalid_shape", `${field}.symbolRefs`, `symbolRefs must be a list of up to ${MAX_LIST}`);
  const symbolRefs = rawRefs.map((r, i) => {
    if (typeof r !== "string" || !SYMBOL_REF_RE.test(r))
      throw new VoiceInputError("invalid_shape", `${field}.symbolRefs[${i}]`, "symbol references are opaque keys");
    return r;
  });
  const value = input.value === undefined || input.value === null ? null : cleanText(input.value, `${field}.value`);
  if (mode === "selection") {
    if (!value || !KEY_RE.test(value)) throw new VoiceInputError("invalid_shape", `${field}.value`, "a selection is an option key");
  } else if (mode === "picture" || mode === "aac_symbols") {
    if (symbolRefs.length === 0)
      throw new VoiceInputError("invalid_shape", `${field}.symbolRefs`, "pictures and AAC need at least one symbol");
  } else if (!value) {
    throw new VoiceInputError("invalid_shape", `${field}.value`, "this expression needs words");
  }
  return { mode, value: value || null, symbolRefs };
}

export function parseOptionalExpression(input: unknown, field: string, contributor: VoiceContributorKind): LearnerExpression | null {
  return input === undefined || input === null ? null : parseExpression(input, field, contributor);
}

export function parseRefList(input: unknown, field: string, max = 8): string[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > max) throw new VoiceInputError("invalid_shape", field, `${field} must be a list of up to ${max}`);
  return [
    ...new Set(
      input.map((v, i) => {
        if (typeof v !== "string" || v.length === 0 || v.length > 128 || !/^[A-Za-z0-9._:/-]+$/.test(v))
          throw new VoiceInputError("invalid_shape", `${field}[${i}]`, "objective references are codes, not text");
        return v;
      }),
    ),
  ];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseOptionalUuid(input: unknown, field: string): string | null {
  if (input === undefined || input === null) return null;
  if (typeof input !== "string" || !UUID_RE.test(input)) throw new VoiceInputError("invalid_shape", field, `${field} must be a uuid`);
  return input;
}
export const isUuidLike = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------

export interface GoalInput {
  clientRequestId: string;
  statement: LearnerExpression;
  objectiveRefs: string[];
  projectId: string | null;
  nextStep: LearnerExpression | null;
  minutesPerWeek: number | null;
  onWorkloadConflict: "refuse" | "save_paused_and_ask_adult";
}

export function parseGoalInput(body: unknown, contributor: VoiceContributorKind): GoalInput {
  if (!isPlainObject(body)) throw new VoiceInputError("invalid_shape", "body", "body must be an object");
  assertOnlyKeys(body, ["clientRequestId", "statement", "objectiveRefs", "projectId", "nextStep", "minutesPerWeek", "onWorkloadConflict"], "body");
  const minutes = body.minutesPerWeek;
  if (minutes !== undefined && minutes !== null && (!Number.isInteger(minutes) || (minutes as number) <= 0 || (minutes as number) > 1200))
    throw new VoiceInputError("invalid_shape", "minutesPerWeek", "minutesPerWeek must be a whole number between 1 and 1200");
  const onConflict = body.onWorkloadConflict ?? "refuse";
  if (onConflict !== "refuse" && onConflict !== "save_paused_and_ask_adult")
    throw new VoiceInputError("invalid_shape", "onWorkloadConflict", "unsupported workload choice");
  return {
    clientRequestId: parseClientKey(body.clientRequestId),
    statement: parseExpression(body.statement, "statement", contributor),
    objectiveRefs: parseRefList(body.objectiveRefs, "objectiveRefs"),
    projectId: parseOptionalUuid(body.projectId, "projectId"),
    nextStep: parseOptionalExpression(body.nextStep, "nextStep", contributor),
    minutesPerWeek: (minutes as number | null | undefined) ?? null,
    onWorkloadConflict: onConflict,
  };
}

export interface GoalPatch {
  expectedVersion: number;
  status: "active" | "paused" | "done" | "withdrawn" | null;
  statement: LearnerExpression | null;
  nextStep: LearnerExpression | null | undefined;
}

export function parseGoalPatch(body: unknown, contributor: VoiceContributorKind): GoalPatch {
  if (!isPlainObject(body)) throw new VoiceInputError("invalid_shape", "body", "body must be an object");
  assertOnlyKeys(body, ["expectedVersion", "status", "statement", "nextStep"], "body");
  if (!Number.isInteger(body.expectedVersion) || (body.expectedVersion as number) < 1)
    throw new VoiceInputError("invalid_shape", "expectedVersion", "expectedVersion is required");
  const status = body.status ?? null;
  if (status !== null && !["active", "paused", "done", "withdrawn"].includes(status as string))
    throw new VoiceInputError("invalid_shape", "status", "unsupported goal status");
  return {
    expectedVersion: body.expectedVersion as number,
    status: status as GoalPatch["status"],
    statement: parseOptionalExpression(body.statement, "statement", contributor),
    nextStep: body.nextStep === undefined ? undefined : parseOptionalExpression(body.nextStep, "nextStep", contributor),
  };
}

/** Goal status machine (server-owned). */
export const GOAL_TRANSITIONS: Record<string, readonly string[]> = {
  active: ["paused", "done", "withdrawn"],
  paused: ["active", "done", "withdrawn"],
  done: ["active"],
  withdrawn: [],
};

// ---------------------------------------------------------------------------
// Reflections
// ---------------------------------------------------------------------------

export interface ReflectionInput {
  clientRequestId: string;
  goalId: string | null;
  projectId: string | null;
  portfolioEntryId: string | null;
  lessonSessionId: string | null;
  artifactRevisionId: string | null;
  responses: Partial<Record<ReflectionPrompt, LearnerExpression>>;
  skipped: boolean;
}

export function parseReflectionInput(body: unknown, contributor: VoiceContributorKind): ReflectionInput {
  if (!isPlainObject(body)) throw new VoiceInputError("invalid_shape", "body", "body must be an object");
  assertOnlyKeys(
    body,
    ["clientRequestId", "goalId", "projectId", "portfolioEntryId", "lessonSessionId", "artifactRevisionId", "responses", "skipped"],
    "body",
  );
  const skipped = body.skipped === true;
  const responses: Partial<Record<ReflectionPrompt, LearnerExpression>> = {};
  if (body.responses !== undefined && body.responses !== null) {
    if (!isPlainObject(body.responses)) throw new VoiceInputError("invalid_shape", "responses", "responses must be an object");
    assertOnlyKeys(body.responses, REFLECTION_PROMPTS, "responses");
    for (const prompt of REFLECTION_PROMPTS) {
      const v = (body.responses as Record<string, unknown>)[prompt];
      if (v !== undefined && v !== null) responses[prompt] = parseExpression(v, `responses.${prompt}`, contributor);
    }
  }
  const answered = Object.keys(responses).length;
  if (skipped && answered > 0) throw new VoiceInputError("invalid_shape", "skipped", "a skipped reflection carries no answers");
  if (!skipped && answered === 0) throw new VoiceInputError("invalid_shape", "responses", "answer at least one prompt, or skip");
  const ids = {
    goalId: parseOptionalUuid(body.goalId, "goalId"),
    projectId: parseOptionalUuid(body.projectId, "projectId"),
    portfolioEntryId: parseOptionalUuid(body.portfolioEntryId, "portfolioEntryId"),
    lessonSessionId: parseOptionalUuid(body.lessonSessionId, "lessonSessionId"),
    artifactRevisionId: parseOptionalUuid(body.artifactRevisionId, "artifactRevisionId"),
  };
  if (!Object.values(ids).some(Boolean))
    throw new VoiceInputError("invalid_shape", "body", "a reflection is about real work: link a goal, project, portfolio entry, lesson or revision");
  return { clientRequestId: parseClientKey(body.clientRequestId), ...ids, responses, skipped };
}

// ---------------------------------------------------------------------------
// Support card
// ---------------------------------------------------------------------------

export interface SupportCardInput {
  clientRequestId: string;
  expectedRevision: number;
  strengths: Array<{ key: string | null; expression: LearnerExpression | null }>;
  preferences: Array<{ context: string; expression: LearnerExpression }>;
  usefulSupports: Array<{ expression: LearnerExpression; example: LearnerExpression | null }>;
  requests: Array<{ requestKey: SupportRequestKey; expression: LearnerExpression | null; context: string | null }>;
  /**
   * `adult_scribed` expressions a learner sent back. A learner can never author
   * one, but a card an adult helped write carries them, and a learner keeping
   * that item re-sends it. Each one is only accepted if it is the very
   * expression the current revision already holds in the same slot; see
   * `unmatchedInheritedScribed`. Always empty for an adult-assisted write.
   */
  inheritedScribed: InheritedScribedExpression[];
}

export type SupportCardSlot =
  | "strengths.expression"
  | "preferences.expression"
  | "usefulSupports.expression"
  | "usefulSupports.example"
  | "requests.expression";

export interface InheritedScribedExpression {
  slot: SupportCardSlot;
  field: string;
  expression: LearnerExpression;
}

function parseList<T>(input: unknown, field: string, each: (v: Record<string, unknown>, f: string) => T): T[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > MAX_LIST) throw new VoiceInputError("invalid_shape", field, `${field} must be a list of up to ${MAX_LIST}`);
  return input.map((v, i) => {
    if (!isPlainObject(v)) throw new VoiceInputError("invalid_shape", `${field}[${i}]`, "each entry is an object");
    return each(v, `${field}[${i}]`);
  });
}

function parseKey(input: unknown, field: string): string {
  if (typeof input !== "string" || !KEY_RE.test(input)) throw new VoiceInputError("invalid_shape", field, `${field} must be a short key`);
  return input;
}

export function parseSupportCardInput(body: unknown, contributor: VoiceContributorKind): SupportCardInput {
  if (!isPlainObject(body)) throw new VoiceInputError("invalid_shape", "body", "body must be an object");
  const inheritedScribed: InheritedScribedExpression[] = [];
  // A learner's adult_scribed expression is parsed with the adult rules and set
  // aside for the caller to prove it is inherited unchanged; every other mode
  // goes through the ordinary learner rules.
  const expressionIn = (input: unknown, field: string, slot: SupportCardSlot): LearnerExpression => {
    if (contributor !== "adult_assisted" && isPlainObject(input) && input.mode === "adult_scribed") {
      const expression = parseExpression(input, field, "adult_assisted");
      inheritedScribed.push({ slot, field: `${field}.mode`, expression });
      return expression;
    }
    return parseExpression(input, field, contributor);
  };
  const optionalExpressionIn = (input: unknown, field: string, slot: SupportCardSlot): LearnerExpression | null =>
    input === undefined || input === null ? null : expressionIn(input, field, slot);
  assertOnlyKeys(body, ["clientRequestId", "expectedRevision", "strengths", "preferences", "usefulSupports", "requests"], "body");
  if (!Number.isInteger(body.expectedRevision) || (body.expectedRevision as number) < 0)
    throw new VoiceInputError("invalid_shape", "expectedRevision", "expectedRevision is required (0 for the first card)");
  const strengths = parseList(body.strengths, "strengths", (v, f) => {
    assertOnlyKeys(v, ["key", "expression"], f);
    const key = v.key === undefined || v.key === null ? null : parseKey(v.key, `${f}.key`);
    const expression = optionalExpressionIn(v.expression, `${f}.expression`, "strengths.expression");
    if (!key && !expression) throw new VoiceInputError("invalid_shape", f, "a strength needs a choice or the learner's words");
    return { key, expression };
  });
  const preferences = parseList(body.preferences, "preferences", (v, f) => {
    assertOnlyKeys(v, ["context", "expression"], f);
    return { context: parseKey(v.context, `${f}.context`), expression: expressionIn(v.expression, `${f}.expression`, "preferences.expression") };
  });
  const usefulSupports = parseList(body.usefulSupports, "usefulSupports", (v, f) => {
    assertOnlyKeys(v, ["expression", "example"], f);
    return {
      expression: expressionIn(v.expression, `${f}.expression`, "usefulSupports.expression"),
      example: optionalExpressionIn(v.example, `${f}.example`, "usefulSupports.example"),
    };
  });
  const requests = parseList(body.requests, "requests", (v, f) => {
    assertOnlyKeys(v, ["requestKey", "expression", "context"], f);
    const requestKey = v.requestKey as SupportRequestKey;
    if (!(SUPPORT_REQUEST_KEYS as readonly string[]).includes(requestKey))
      throw new VoiceInputError("invalid_shape", `${f}.requestKey`, "unsupported request");
    const expression = optionalExpressionIn(v.expression, `${f}.expression`, "requests.expression");
    if (requestKey === "own_words" && !expression)
      throw new VoiceInputError("invalid_shape", `${f}.expression`, "an own-words request needs the learner's words");
    return { requestKey, expression, context: v.context === undefined || v.context === null ? null : parseKey(v.context, `${f}.context`) };
  });
  return {
    clientRequestId: parseClientKey(body.clientRequestId),
    expectedRevision: body.expectedRevision as number,
    strengths,
    preferences,
    usefulSupports,
    requests,
    inheritedScribed,
  };
}

const sameExpression = (a: LearnerExpression, b: unknown): boolean => {
  if (!isPlainObject(b)) return false;
  const refs = Array.isArray(b.symbolRefs) ? b.symbolRefs : [];
  return (
    a.mode === b.mode &&
    (a.value ?? null) === (b.value ?? null) &&
    a.symbolRefs.length === refs.length &&
    a.symbolRefs.every((ref, i) => ref === refs[i])
  );
};

/**
 * The first learner-sent `adult_scribed` expression that is NOT an unchanged
 * copy of one the current revision holds in the same slot (each stored copy
 * vouches for one sent copy), or null when every one is inherited. A learner
 * cannot mint adult attribution: new or edited adult_scribed words are refused.
 */
export function unmatchedInheritedScribed(
  inherited: readonly InheritedScribedExpression[],
  current: { strengths?: unknown; preferences?: unknown; usefulSupports?: unknown; requests?: unknown } | null | undefined,
): InheritedScribedExpression | null {
  if (inherited.length === 0) return null;
  const items = (list: unknown): Record<string, unknown>[] => (Array.isArray(list) ? list.filter(isPlainObject) : []);
  const stored: Record<SupportCardSlot, unknown[]> = {
    "strengths.expression": items(current?.strengths).map((i) => i.expression),
    "preferences.expression": items(current?.preferences).map((i) => i.expression),
    "usefulSupports.expression": items(current?.usefulSupports).map((i) => i.expression),
    "usefulSupports.example": items(current?.usefulSupports).map((i) => i.example),
    "requests.expression": items(current?.requests).map((i) => i.expression),
  };
  for (const claim of inherited) {
    const pool = stored[claim.slot];
    const at = pool.findIndex((candidate) => sameExpression(claim.expression, candidate));
    if (at === -1) return claim;
    pool.splice(at, 1);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Shares
// ---------------------------------------------------------------------------

export const SHARE_SUBJECT_KINDS = ["support_card", "goal", "reflection"] as const;
export type ShareSubjectKind = (typeof SHARE_SUBJECT_KINDS)[number];
export const SHARE_AUDIENCES = ["guardians", "teachers", "care_team"] as const;
export type ShareAudience = (typeof SHARE_AUDIENCES)[number];

export interface ShareInput {
  clientRequestId: string | null;
  subjectKind: ShareSubjectKind;
  subjectId: string;
  audience: ShareAudience;
  previewDigest: string | null;
}

export function parseShareInput(body: unknown, requireKey: boolean): ShareInput {
  if (!isPlainObject(body)) throw new VoiceInputError("invalid_shape", "body", "body must be an object");
  assertOnlyKeys(body, ["clientRequestId", "subjectKind", "subjectId", "audience", "previewDigest"], "body");
  if (!(SHARE_SUBJECT_KINDS as readonly string[]).includes(body.subjectKind as string))
    throw new VoiceInputError("invalid_shape", "subjectKind", "unsupported share subject");
  if (!(SHARE_AUDIENCES as readonly string[]).includes(body.audience as string))
    throw new VoiceInputError("invalid_shape", "audience", "unsupported audience");
  const subjectId = parseOptionalUuid(body.subjectId, "subjectId");
  if (!subjectId) throw new VoiceInputError("invalid_shape", "subjectId", "subjectId is required");
  const previewDigest = body.previewDigest === undefined || body.previewDigest === null ? null : String(body.previewDigest);
  if (previewDigest !== null && !/^[0-9a-f]{64}$/.test(previewDigest))
    throw new VoiceInputError("invalid_shape", "previewDigest", "previewDigest is the digest returned by preview");
  return {
    clientRequestId: requireKey ? parseClientKey(body.clientRequestId) : null,
    subjectKind: body.subjectKind as ShareSubjectKind,
    subjectId,
    audience: body.audience as ShareAudience,
    previewDigest,
  };
}
