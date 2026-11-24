import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Journey receipt recorder (aivo.client-journey-receipt/2).
 *
 * A journey spec records each UI action it performs and the server identifier
 * that action produced, then writes one receipt for one attempt at one
 * grade × subject cell on one platform. The receipt is verified by
 * scripts/curriculum/journey-evidence.mjs through
 * `node scripts/curriculum/grade-learner-coverage.mjs --receipts-dir`.
 *
 * What a receipt may hold: identifiers, versions, stage names, action names,
 * modes, booleans and counts. It never holds what the learner answered, said
 * or drew, a name, or a raw tenant or learner ID. `opaqueRef` turns an ID into
 * the reference the receipt carries, and every name is checked against the
 * verifier's token pattern before it is recorded.
 *
 * `sourceClass` is the caller's honest label. A lane that seeds its learner
 * through the API, answers through the API, or runs against a local model
 * double is `fixture`: the verifier reads such a receipt and awards it
 * nothing. Only a run against a pinned candidate, driven through the UI, is
 * `live_candidate`, and the verifier still checks every identifier against
 * the candidate's signed server-evidence export.
 */
export const JOURNEY_RECEIPT_SCHEMA = "aivo.client-journey-receipt/2";

export type JourneySourceClass = "live_candidate" | "fixture" | "synthetic";
export type JourneyPlatform = "web" | "ios" | "android";
export type JourneyOutcome = "passed" | "failed" | "held" | "unavailable";
export type JourneyInputMode = "tap" | "type" | "pen" | "voice" | "aac" | "switch" | "partner" | "look" | "draw" | "ink";
export type JourneyStage = "entry" | "today" | "launch" | "work" | "feedback" | "revision" | "transfer" | "recap" | "resume";
export type JourneyHelp = "none" | "assistive" | "instructional";
export type JourneyServerRef = { kind: "attempt" | "completion"; id: string };

export type JourneyObservation =
  | { kind: "independent_check"; attemptId: string | null; mode: JourneyInputMode; eligible: boolean; ineligibleReason?: string | null; assessable: boolean | null; help: JourneyHelp }
  | { kind: "first_cue_revision"; cueAttemptId: string; revisionAttemptId: string | null; mode: JourneyInputMode; corrected: boolean | null }
  | { kind: "fresh_transfer"; attemptId: string | null; mode: JourneyInputMode; fresh: boolean; help: JourneyHelp; successful: boolean | null }
  | { kind: "denied_input"; deniedMode: JourneyInputMode; recoveredMode: JourneyInputMode | null; completedAfterRecovery: boolean | null }
  | { kind: "submission"; attemptId: string; mode: JourneyInputMode; resolved: boolean; referenceCorrect: boolean | null; scoredCorrect: boolean | null };

export interface JourneyDelivered {
  objectiveId: string | null;
  selectedObjectiveId?: string | null;
  contentId: string | null;
  contentVersion: string | null;
  artifactVersion: string | null;
  rubricVersion: string | null;
  enrolledGrade?: string | null;
  deliveryGrade?: string | null;
  course?: string | null;
  teachingMode?: string | null;
  practiceMode?: string | null;
  studioId?: string | null;
}

export interface JourneyRecorderInit {
  receiptId: string;
  sourceClass: JourneySourceClass;
  notice?: string;
  candidate: { candidateId: string; commit: string; environment: string; tenantRef: string };
  platform: JourneyPlatform;
  client: { build: string; deviceClass: "browser" | "physical" | "simulator"; os: string; device?: string | null };
  cellId: string;
  attempt?: { ordinal?: number; retestOf?: string | null };
  actor: { signedIn: boolean; entryPoint: string; learnerRef: string };
  effectiveFlags: Record<string, boolean | string | number | null>;
  evidenceLink: string;
  /** Clock, for tests. */
  now?: () => Date;
}

export interface JourneyReceipt {
  schema: typeof JOURNEY_RECEIPT_SCHEMA;
  receiptId: string;
  sourceClass: JourneySourceClass;
  notice?: string;
  candidate: JourneyRecorderInit["candidate"];
  platform: JourneyPlatform;
  client: { build: string; deviceClass: "browser" | "physical" | "simulator"; os: string; device: string | null };
  cellId: string;
  attempt: { ordinal: number; retestOf: string | null; startedAt: string; endedAt: string };
  actor: JourneyRecorderInit["actor"];
  delivered: JourneyDelivered;
  effectiveFlags: JourneyRecorderInit["effectiveFlags"];
  inputMode: JourneyInputMode | null;
  supportHistory: { kind: string; class: "instructional" | "assistive" | "regulation"; count: number }[];
  uiActions: { seq: number; stage: JourneyStage; action: string; at: string; serverRef: JourneyServerRef | null }[];
  serverEvidence: { sessionId: string | null; taskId: string | null; attemptIds: string[]; completionId: string | null };
  stagesReached: string[];
  outcome: JourneyOutcome;
  blocked: { stage: string; reasonCode: string } | null;
  observations: JourneyObservation[];
  evidenceLink: string;
}

const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._:@/+-]{0,159}$/;

/** The opaque reference a receipt carries in place of a tenant or learner ID. */
export function opaqueRef(id: string): string {
  return createHash("sha256").update(id).digest("hex");
}

/** A value usable as a receipt identifier, or null. Free text never passes. */
export function tokenOrNull(value: unknown): string | null {
  return typeof value === "string" && TOKEN.test(value) ? value : null;
}

function token(value: string, what: string): string {
  if (!TOKEN.test(value)) throw new Error(`journey receipt: ${what} is not an identifier; receipts never carry free text`);
  return value;
}

export function createJourneyRecorder(init: JourneyRecorderInit) {
  const now = init.now ?? (() => new Date());
  const startedAt = now().toISOString();
  const uiActions: JourneyReceipt["uiActions"] = [];
  const attemptIds: string[] = [];
  const stagesReached: string[] = [];
  const supportHistory: JourneyReceipt["supportHistory"] = [];
  const observations: JourneyObservation[] = [];
  let sessionId: string | null = null;
  let taskId: string | null = null;
  let completionId: string | null = null;
  let delivered: JourneyDelivered = { objectiveId: null, contentId: null, contentVersion: null, artifactVersion: null, rubricVersion: null };

  const addAttempt = (id: string) => {
    if (!attemptIds.includes(id)) attemptIds.push(id);
  };

  return {
    /** The server session (and Today task, when there is one) this journey ran in. */
    session(ids: { sessionId: string; taskId?: string | null }) {
      sessionId = token(ids.sessionId, "sessionId");
      taskId = ids.taskId == null ? null : token(ids.taskId, "taskId");
    },
    /** What the server delivered: objective, content, artifact and rubric versions. */
    deliver(value: JourneyDelivered) {
      delivered = { ...delivered, ...value };
    },
    /** A milestone of the journey (`entry`, `delivered`, `completed`, …). */
    reach(stage: string) {
      if (!stagesReached.includes(token(stage, "stage"))) stagesReached.push(stage);
    },
    /**
     * One thing the signed-in learner did in the UI. Pass the server
     * identifier the action produced: the attempt key of a submit, or the
     * completion ID of the completing action.
     */
    action(stage: JourneyStage, action: string, serverRef: JourneyServerRef | null = null) {
      if (serverRef) {
        token(serverRef.id, "serverRef.id");
        if (serverRef.kind === "attempt") addAttempt(serverRef.id);
        else completionId = serverRef.id;
      }
      uiActions.push({ seq: uiActions.length + 1, stage, action: token(action, "action"), at: now().toISOString(), serverRef });
    },
    /**
     * A server attempt this journey made WITHOUT a UI action (a spec that
     * finishes a lesson through the API). It is recorded so the receipt
     * accounts for every attempt in the session; the verifier refuses a pass
     * that has any.
     */
    apiAttempt(attemptId: string) {
      addAttempt(token(attemptId, "attemptId"));
    },
    /** A completion the server issued to an API call rather than to a UI action. */
    apiCompletion(id: string) {
      completionId = token(id, "completionId");
    },
    /** Help the learner received. Assistive input is not instructional help. */
    support(kind: string, supportClass: "instructional" | "assistive" | "regulation", count = 1) {
      const existing = supportHistory.find((entry) => entry.kind === kind && entry.class === supportClass);
      if (existing) existing.count += count;
      else supportHistory.push({ kind: token(kind, "support kind"), class: supportClass, count });
    },
    /** One learning observation. It names attempts; it never carries the work. */
    observe(observation: JourneyObservation) {
      observations.push(observation);
    },
    /**
     * Close the attempt. A journey that did not complete passes `blocked`
     * and leaves the completion ID null: none is ever made up.
     */
    finish(result: { outcome: JourneyOutcome; inputMode: JourneyInputMode | null; blocked?: { stage: string; reasonCode: string } | null }): JourneyReceipt {
      if (result.outcome === "passed" && completionId === null) throw new Error("journey receipt: a passed journey needs the completion ID the server issued");
      if (result.outcome !== "passed" && !result.blocked) throw new Error("journey receipt: a journey that did not pass needs its blocked stage and reason code");
      return {
        schema: JOURNEY_RECEIPT_SCHEMA,
        receiptId: token(init.receiptId, "receiptId"),
        sourceClass: init.sourceClass,
        ...(init.notice ? { notice: init.notice } : {}),
        candidate: init.candidate,
        platform: init.platform,
        client: { ...init.client, device: init.client.device ?? null },
        cellId: token(init.cellId, "cellId"),
        attempt: { ordinal: init.attempt?.ordinal ?? 1, retestOf: init.attempt?.retestOf ?? null, startedAt, endedAt: now().toISOString() },
        actor: init.actor,
        delivered,
        effectiveFlags: init.effectiveFlags,
        inputMode: result.inputMode,
        supportHistory,
        uiActions,
        serverEvidence: { sessionId, taskId, attemptIds, completionId },
        stagesReached,
        outcome: result.outcome,
        blocked: result.blocked ?? null,
        observations,
        evidenceLink: init.evidenceLink,
      };
    },
  };
}

export type JourneyRecorder = ReturnType<typeof createJourneyRecorder>;

/** Write one receipt as `<dir>/<receiptId>.json` and return the path. */
export function writeJourneyReceipt(dir: string, receipt: JourneyReceipt): string {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${receipt.receiptId.replace(/[^A-Za-z0-9._-]/g, "_")}.json`);
  writeFileSync(file, `${JSON.stringify(receipt, null, 2)}\n`);
  return file;
}
