/**
 * Lesson-completion OBSERVATION contract (CC-08 — canonical Brain/mastery
 * write authority).
 *
 * Invariants enforced by shape:
 * - Clients submit OBSERVATIONS — item responses, scoring evidence, timings,
 *   attempt ids and the content version they rendered — never mastery
 *   values. There is no field on this contract by which a client can name a
 *   mastery score, a mastery level, a scaffold rung, or an accommodation;
 *   the schema layer rejects unknown keys (`masteryUpdates` included) so
 *   they cannot be smuggled in.
 * - Mastery is recomputed SERVER-SIDE by the owning services: mastery-svc
 *   (per-skill BKT/DKT) owns mastery truth; brain-svc owns brain_states.
 *   learning-svc validates observations against the session it served and
 *   forwards them to the owners through the transactional outbox.
 * - Evidence is tamper-evident: `evidenceHash` is the SHA-256 of the
 *   canonical (key-sorted, observation-sorted) evidence body. The same
 *   attempt id with a different hash is a tamper signal, not a retry.
 * - Every rejection names a closed reason code so clients and audits can
 *   distinguish "you sent mastery" from "your content version is stale".
 *
 * The hash helpers are pure TypeScript with no platform dependency so the
 * React Native surface (which reuses the web client library) computes the
 * identical digest the Fastify/FastAPI owners verify.
 */

/* ------------------------------ Versioning ----------------------------- */

/** Wire version of the observation payload accepted by session completion. */
export const LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION = "2" as const;
export type LessonCompletionObservationContractVersion =
  typeof LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION;

/* ------------------------------ Vocabulary ----------------------------- */

/** Response kinds the tutor-stage surfaces produce; `none` = no response. */
export const OBSERVATION_RESPONSE_KINDS = [
  "choice",
  "math",
  "number_line",
  "free_text",
  "voice",
  "scratch_pad",
  "none",
] as const;
export type ObservationResponseKind = (typeof OBSERVATION_RESPONSE_KINDS)[number];

/**
 * Closed rejection vocabulary for observation intake. Owners answer with one
 * of these in `reasonCode`; nothing else is a valid refusal.
 */
export const MASTERY_OBSERVATION_REJECTION_CODES = [
  /** The body carried mastery values (masteryUpdates / masteryScore / …). */
  "CLIENT_MASTERY_REJECTED",
  "OBSERVATION_CONTRACT_VERSION_UNSUPPORTED",
  "ATTEMPT_ID_MISSING",
  "CONTENT_VERSION_MISSING",
  "STALE_CONTENT_VERSION",
  "STALE_CURRICULUM_VERSION",
  "STALE_SKILL_GRAPH_VERSION",
  "UNKNOWN_ITEM",
  "UNKNOWN_SKILL",
  "IMPOSSIBLE_TIMING",
  "DUPLICATE_OBSERVATION",
  "DUPLICATE_COMPLETION",
  "EVIDENCE_HASH_MISMATCH",
  "CROSS_TENANT_ID",
  "SESSION_NOT_ACTIVE",
  "OBSERVATION_LIMIT_EXCEEDED",
] as const;
export type MasteryObservationRejectionCode =
  (typeof MASTERY_OBSERVATION_REJECTION_CODES)[number];

/** Keys that a completion body may NEVER carry — client mastery escalation. */
export const CLIENT_MASTERY_FORBIDDEN_KEYS = [
  "masteryUpdates",
  "masteryAfter",
  "masteryBefore",
  "masteryScore",
  "masteryLevels",
  "mastery",
  "pMastery",
  "theta",
  "scaffoldLevels",
  "scaffoldLevel",
  "accommodations",
  "activeAccommodations",
] as const;

/* ------------------------------- Bounds ------------------------------- */

/** Timing plausibility bounds shared by client validation and the owners. */
export const OBSERVATION_TIMING_BOUNDS = {
  /** Slowest plausible single response (6h) — anything longer is a clock fault. */
  maxResponseMs: 6 * 60 * 60 * 1000,
  /** Fastest plausible graded response; below this is automation, not a learner. */
  minResponseMs: 150,
  /** Tolerated clock skew between client and server timestamps. */
  clockSkewMs: 2 * 60 * 1000,
  /** Longest plausible session (12h). */
  maxSessionMs: 12 * 60 * 60 * 1000,
  /** Hard cap on observations per completion payload. */
  maxObservations: 500,
} as const;

/* ------------------------------- Shapes ------------------------------- */

/** One learner response to one served item (a stage beat / shell step). */
export interface LessonItemObservation {
  /** Served item id (stage beat id) — must exist in the served content. */
  itemId: string;
  /** Optional skill the item exercised; must be known to the session. */
  skillId?: string;
  responseKind: ObservationResponseKind;
  /**
   * Answer identity the server re-grades against the served answer key
   * (choice id, numeric/string value). Never a transcript or free prose.
   */
  responseKey?: string;
  /** Client's advisory grading; the server re-grades whenever a key exists. */
  correct?: boolean;
  /** Time-on-item in milliseconds (bounded by OBSERVATION_TIMING_BOUNDS). */
  responseMs: number;
  /** RFC3339 capture time. */
  capturedAt: string;
  /** True when a scaffold/support was in force for this response. */
  supported?: boolean;
  hintsUsed?: number;
}

export interface LessonCompletionTimings {
  startedAt: string;
  completedAt: string;
  /** Active learner time in ms (never more than the wall-clock span + skew). */
  activeMs: number;
}

/**
 * The versioned completion payload web/mobile submit. Carries evidence and
 * provenance only — no mastery, no scaffold, no accommodation values.
 */
export interface LessonCompletionObservation {
  contractVersion: LessonCompletionObservationContractVersion;
  /** Client-generated attempt id — the idempotency key of this completion. */
  attemptId: string;
  sessionId: string;
  /** Optional echoes; a mismatch with the session row is CROSS_TENANT_ID. */
  learnerId?: string;
  tenantId?: string;
  /** Content version the client rendered (server-issued; see computeContentVersion). */
  contentVersion: string;
  /** Published curriculum version the session was created against, when known. */
  curriculumVersionId?: string | null;
  /** Skill-graph catalogue digest the client/session pinned, when known. */
  skillGraphVersion?: string;
  timings: LessonCompletionTimings;
  observations: LessonItemObservation[];
  /** sha256 hex of canonicalObservationEvidence(...) — tamper evidence. */
  evidenceHash: string;
}

/**
 * The top-level keys of the v2 completion payload — exactly the keys of
 * `lessonCompletionObservationSchema` (pinned by test). The WIRE body a
 * client submits may carry engagement siblings next to the observation
 * (`beatsCompleted`, `beatsTotal`, …); a server splits the body on THIS
 * list before the strict schema runs, so a sibling key is never mistaken
 * for a contract violation and a contract key is never mistaken for an
 * engagement signal.
 */
export const LESSON_COMPLETION_OBSERVATION_KEYS = [
  "contractVersion",
  "attemptId",
  "sessionId",
  "learnerId",
  "tenantId",
  "contentVersion",
  "curriculumVersionId",
  "skillGraphVersion",
  "timings",
  "observations",
  "evidenceHash",
] as const satisfies readonly (keyof LessonCompletionObservation)[];

/** Owner-side adjudication verdict for one intake. */
export const MASTERY_OBSERVATION_INTAKE_STATUSES = ["accepted", "rejected", "duplicate"] as const;
export type MasteryObservationIntakeStatus =
  (typeof MASTERY_OBSERVATION_INTAKE_STATUSES)[number];

/* ------------------------- Canonical serialization -------------------- */

/**
 * Deterministic JSON: object keys sorted recursively, arrays kept in order,
 * `undefined` members dropped (as JSON.stringify does). Stable across
 * runtimes so client and owners hash the same bytes.
 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return value === undefined ? "null" : JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

/** Observation identity used for duplicate detection: item + capture time. */
export function observationKey(o: Pick<LessonItemObservation, "itemId" | "capturedAt">): string {
  return `${o.itemId}@${o.capturedAt}`;
}

function compareObservations(a: LessonItemObservation, b: LessonItemObservation): number {
  if (a.capturedAt !== b.capturedAt) return a.capturedAt < b.capturedAt ? -1 : 1;
  if (a.itemId !== b.itemId) return a.itemId < b.itemId ? -1 : 1;
  return 0;
}

/**
 * The exact bytes `evidenceHash` commits to. Everything that changes the
 * mastery consequence of the payload is inside: attempt, session, content
 * version, curriculum/skill-graph pins, timings and every observation.
 */
export function canonicalObservationEvidence(
  input: Omit<LessonCompletionObservation, "evidenceHash">,
): string {
  const observations = [...input.observations].sort(compareObservations).map((o) => ({
    itemId: o.itemId,
    skillId: o.skillId,
    responseKind: o.responseKind,
    responseKey: o.responseKey,
    correct: o.correct,
    responseMs: o.responseMs,
    capturedAt: o.capturedAt,
    supported: o.supported,
    hintsUsed: o.hintsUsed,
  }));
  return stableStringify({
    contractVersion: input.contractVersion,
    attemptId: input.attemptId,
    sessionId: input.sessionId,
    learnerId: input.learnerId,
    tenantId: input.tenantId,
    contentVersion: input.contentVersion,
    curriculumVersionId: input.curriculumVersionId ?? null,
    skillGraphVersion: input.skillGraphVersion,
    timings: input.timings,
    observations,
  });
}

/** sha256 hex of the canonical evidence body. */
export function computeObservationEvidenceHash(
  input: Omit<LessonCompletionObservation, "evidenceHash">,
): string {
  return sha256Hex(canonicalObservationEvidence(input));
}

/**
 * Content version of served items: a digest over the canonical JSON of the
 * beats/steps the learner was shown. Issued by the server with the session
 * and echoed by the client; recomputed by the server on completion so a
 * payload built against a different (edited, regenerated, replayed) plan
 * is refused as STALE_CONTENT_VERSION.
 */
export const CONTENT_VERSION_PREFIX = "cv1:" as const;

export function computeContentVersion(items: unknown): string {
  return `${CONTENT_VERSION_PREFIX}${sha256Hex(stableStringify(items))}`;
}

/* ------------------------------- SHA-256 ------------------------------ */

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** UTF-8 encode without relying on TextEncoder (Hermes/older RN safety). */
function utf8Bytes(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    let code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
      }
    }
    if (code < 0x80) out.push(code);
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000)
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    else
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
  }
  return Uint8Array.from(out);
}

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

/**
 * Pure SHA-256 (FIPS 180-4) over the UTF-8 bytes of `input`, returned as
 * lowercase hex. Zero dependencies so web, React Native and Node compute
 * the identical digest the owners verify.
 */
export function sha256Hex(input: string): string {
  const bytes = utf8Bytes(input);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  // 64-bit big-endian length; JS numbers are exact well past any payload size here.
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(padded.length - 4, bitLen >>> 0);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let a = h[0]!;
    let b = h[1]!;
    let c = h[2]!;
    let d = h[3]!;
    let e = h[4]!;
    let f = h[5]!;
    let g = h[6]!;
    let hh = h[7]!;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0]! + a) >>> 0;
    h[1] = (h[1]! + b) >>> 0;
    h[2] = (h[2]! + c) >>> 0;
    h[3] = (h[3]! + d) >>> 0;
    h[4] = (h[4]! + e) >>> 0;
    h[5] = (h[5]! + f) >>> 0;
    h[6] = (h[6]! + g) >>> 0;
    h[7] = (h[7]! + hh) >>> 0;
  }
  let hex = "";
  for (let i = 0; i < 8; i += 1) hex += h[i]!.toString(16).padStart(8, "0");
  return hex;
}

/* ------------------------- Owner command envelope --------------------- */

/**
 * Typed command types the brain-svc inbox accepts. Every cross-service
 * mutation of brain_states travels as one of these through the
 * transactional outbox; brain-svc adjudicates and writes official state.
 */
export const BRAIN_STATE_COMMAND_TYPES = [
  /** Per-skill scaffold ladder evidence from a completed session. */
  "brain.scaffold.apply_evidence",
  /** Session correctness evidence for the per-subject mastery projection. */
  "brain.mastery_projection.fold",
  /** Human-approved recommendation effect (accommodations / profile / mastery nudge). */
  "brain.recommendation_effect.apply",
  /**
   * The learner's ENROLLED grade changed (identity-svc): moves
   * `curriculum_alignment.grade_band` only — never the delivery level,
   * mastery or scaffold ladder (a grade change is not an ability signal).
   */
  "brain.enrolled_grade.set",
] as const;
export type BrainStateCommandType = (typeof BRAIN_STATE_COMMAND_TYPES)[number];

export const BRAIN_STATE_COMMAND_STATUSES = [
  "applied",
  "duplicate",
  "rejected",
  "superseded",
] as const;
export type BrainStateCommandStatus = (typeof BRAIN_STATE_COMMAND_STATUSES)[number];

/** Closed rejection vocabulary for the brain-svc command inbox. */
export const BRAIN_STATE_COMMAND_REJECTION_CODES = [
  "UNKNOWN_COMMAND_TYPE",
  "BRAIN_STATE_MISSING",
  "CROSS_TENANT_ID",
  "INVALID_PAYLOAD",
  "STALE_STATE_SEQ",
  "UNAUTHORIZED_SOURCE",
] as const;
export type BrainStateCommandRejectionCode =
  (typeof BRAIN_STATE_COMMAND_REJECTION_CODES)[number];

/** Wire shape of one inbox command. */
export interface BrainStateCommand {
  commandType: BrainStateCommandType;
  /** Stable idempotency key — duplicates are acknowledged, never re-applied. */
  idempotencyKey: string;
  tenantId: string;
  learnerId: string;
  sourceService: string;
  /** Producer's causation anchor (session id, recommendation id, outbox id). */
  sourceEventId?: string;
  /** When the evidence was observed — the replay ordering key. */
  observedAt: string;
  /** Optional optimistic pin on brain_states.state_seq. */
  expectedStateSeq?: number;
  payload: Record<string, unknown>;
}
