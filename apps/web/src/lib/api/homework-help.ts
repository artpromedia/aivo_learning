/**
 * E2E-02 (decision D2): what the Homework Helper can do for one learner right
 * now, as tutor-svc reports it, and why a helper turn was not answered.
 *
 * The shapes are copied from services/tutor-svc/src/lib/homework-contracts.ts
 * (`homework-capabilities/1`, `homework-help-availability/1`); the web app does
 * not depend on the service package. Every reader here is defensive: a field
 * the server did not send, or sent outside the closed vocabulary, reads as
 * "not known", never as "available".
 */
import type { Result } from "../contracts/types";
import { viaService } from "./wire/transport";

export const HOMEWORK_HELPER_NEXT_STEPS = ["try_again", "ask_grown_up", "keep_working"] as const;
/** The one thing the person can do when chat cannot answer. */
export type HomeworkHelperNextStep = (typeof HOMEWORK_HELPER_NEXT_STEPS)[number];

/** `helperChat` on capabilities and on each child of the parent list. */
export interface HomeworkHelperChatState {
  state: "available" | "unavailable";
  /** Closed server reason. Kept for logs and tests; never shown to a learner. */
  reason: string | null;
  /** Null when available. */
  nextStep: HomeworkHelperNextStep | null;
  servedBy: "owned" | "hosted_backup" | null;
}

/** The fields of `homework-capabilities/1` the web reads. */
export interface HomeworkCapabilities {
  /** `available` only while the owned reading model serves this tenant. */
  ocr: "available" | "unavailable";
  ocrReason: string | null;
  typedEntry: true;
  /** Null when the server sent no readable `helperChat` (an older tutor-svc). */
  helperChat: HomeworkHelperChatState | null;
  pdf: { textLayer: boolean; scanned: boolean; maxPages: number | null };
}

/** `helper` on each child of GET /api/tutors/homework/parent/:parentId. */
export interface ParentHomeworkHelper {
  typedEntry: true;
  photoReading: "available" | "unavailable";
  photoReadingReason: string | null;
  helperChat: HomeworkHelperChatState | null;
}

export interface ParentHomeworkChild {
  learnerId: string;
  learnerName: string | null;
  /** Null when the server sent no readable `helper` block. */
  helper: ParentHomeworkHelper | null;
  assignments: Array<{ id: string; subject: string | null; status: string; createdAt: string | null }>;
}

/**
 * Why one helper turn was not answered, from the 503
 * `homework_chat_unavailable` body. A failure with no typed block (a network
 * error, a timeout, an older server) is `try_again`, the only safe default:
 * it never hides the retry the learner may need.
 */
export interface HomeworkChatFailure {
  nextStep: HomeworkHelperNextStep;
  /** The reviewed next-step cue the server sent beside the failure, if any. */
  cue: string | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function nextStepOf(value: unknown): HomeworkHelperNextStep | null {
  return (HOMEWORK_HELPER_NEXT_STEPS as readonly unknown[]).includes(value) ? (value as HomeworkHelperNextStep) : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export function homeworkHelperChatStateOf(wire: unknown): HomeworkHelperChatState | null {
  const w = record(wire);
  if (!w) return null;
  if (w.state === "available") {
    return {
      state: "available",
      reason: null,
      nextStep: null,
      servedBy: w.servedBy === "hosted_backup" ? "hosted_backup" : w.servedBy === "owned" ? "owned" : null,
    };
  }
  if (w.state !== "unavailable") return null;
  return {
    state: "unavailable",
    reason: stringOrNull(w.reason),
    // An unavailable state with no readable next step offers a retry, never a dead end.
    nextStep: nextStepOf(w.nextStep) ?? "try_again",
    servedBy: null,
  };
}

export function homeworkCapabilitiesOf(wire: unknown): HomeworkCapabilities {
  const w = record(wire) ?? {};
  const pdf = record(w.pdf);
  return {
    ocr: w.ocr === "available" ? "available" : "unavailable",
    ocrReason: w.ocr === "available" ? null : stringOrNull(w.ocrReason),
    typedEntry: true,
    helperChat: homeworkHelperChatStateOf(w.helperChat),
    pdf: {
      textLayer: pdf ? pdf.textLayer === true : true,
      scanned: pdf ? pdf.scanned === true : false,
      maxPages: pdf && typeof pdf.maxPages === "number" ? pdf.maxPages : null,
    },
  };
}

function parentHomeworkHelperOf(wire: unknown): ParentHomeworkHelper | null {
  const w = record(wire);
  if (!w) return null;
  return {
    typedEntry: true,
    photoReading: w.photoReading === "available" ? "available" : "unavailable",
    photoReadingReason: w.photoReading === "available" ? null : stringOrNull(w.photoReadingReason),
    helperChat: homeworkHelperChatStateOf(w.helperChat),
  };
}

export function parentHomeworkChildrenOf(wire: unknown): ParentHomeworkChild[] {
  const children = record(wire)?.children;
  if (!Array.isArray(children)) return [];
  return children.flatMap((raw) => {
    const c = record(raw);
    if (!c || typeof c.learnerId !== "string") return [];
    const assignments = Array.isArray(c.assignments) ? c.assignments : [];
    return [{
      learnerId: c.learnerId,
      learnerName: stringOrNull(c.learnerName),
      helper: parentHomeworkHelperOf(c.helper),
      assignments: assignments.flatMap((rawAssignment) => {
        const a = record(rawAssignment);
        if (!a || typeof a.id !== "string") return [];
        return [{
          id: a.id,
          subject: stringOrNull(a.subject),
          status: typeof a.status === "string" ? a.status : "UNKNOWN",
          createdAt: stringOrNull(a.createdAt),
        }];
      }),
    }];
  });
}

/**
 * Read the typed failure from a `sendHomeworkMessage` error. The transport
 * keeps a non-2xx service body on `error.details` (wire/transport.ts), so the
 * 503 body's `unavailable` and `cue` are read from there.
 */
export function homeworkChatFailureOf(error: Result<unknown>["error"] | undefined): HomeworkChatFailure {
  const details = record(error?.details);
  const unavailable = record(details?.unavailable);
  const helper = record(details?.helper);
  return {
    nextStep: nextStepOf(unavailable?.nextStep) ?? "try_again",
    cue: stringOrNull(details?.cue) ?? stringOrNull(helper?.cue),
  };
}

/** GET /api/tutors/homework/capabilities?learnerId= through the tutor BFF. */
export function getHomeworkCapabilities(learnerId: string): Promise<Result<HomeworkCapabilities>> {
  return viaService<unknown, HomeworkCapabilities>(
    "tutor",
    `/api/tutors/homework/capabilities?learnerId=${encodeURIComponent(learnerId)}`,
    homeworkCapabilitiesOf,
    // No fixture: a fabricated "photos work" would offer a camera that cannot be read.
    async () => ({
      status: "error",
      error: { code: "TUTOR_SERVICE_UNCONFIGURED", message: "Homework capabilities are unavailable.", ref: "AIVO-TUTOR-503" },
    }),
  );
}

/** GET /api/tutors/homework/parent/:parentId: each child's homework and what the helper can do now. */
export function listParentHomework(parentId: string): Promise<Result<ParentHomeworkChild[]>> {
  return viaService<unknown, ParentHomeworkChild[]>(
    "tutor",
    `/api/tutors/homework/parent/${encodeURIComponent(parentId)}`,
    parentHomeworkChildrenOf,
    async () => ({
      status: "error",
      error: { code: "TUTOR_SERVICE_UNCONFIGURED", message: "Homework status is unavailable.", ref: "AIVO-TUTOR-503" },
    }),
  );
}
