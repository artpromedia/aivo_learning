/**
 * E2E-02 / CC-1 (decision D2, option A): what the Homework Helper can do for
 * this learner right now, read from tutor-svc, and what a failed helper turn
 * says the learner can do next.
 *
 * The shapes are tutor-svc's own (`services/tutor-svc/src/lib/homework-
 * contracts.ts`, imported as types only, so nothing from the service ships in
 * the app bundle):
 *   GET  /api/tutors/homework/capabilities?learnerId=   homework-capabilities/1
 *   POST /api/tutors/homework/session/:id/message (503) homework_chat_unavailable
 *   GET  /api/tutors/homework/parent/:parentId          children[].helper
 *
 * Reads fail closed. A capabilities read that fails, or a body this client
 * does not recognise, is `unknown`: the intake then offers no photo capture
 * (LJ-D4), and nothing is reported as "on" that was not read as on.
 */
import type {
  HomeworkCapabilities,
  HomeworkHelperChatState,
  HomeworkHelperNextStep,
} from "@aivo/tutor-svc/homework-contracts";
import type { Result } from "@/lib/contracts/types";
import { viaService } from "@/lib/api/wire/transport";
import { useData } from "@mobile/useData";

export type { HomeworkHelperChatState, HomeworkHelperNextStep };

const NEXT_STEPS = ["try_again", "ask_grown_up", "keep_working"] as const satisfies readonly HomeworkHelperNextStep[];

function isNextStep(value: unknown): value is HomeworkHelperNextStep {
  return (NEXT_STEPS as readonly unknown[]).includes(value);
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** What the app needs from `homework-capabilities/1`. */
export interface HomeworkHelperCapabilities {
  /** True only when the server said photos can be read now. */
  photoReading: boolean;
  /** Typed chat as the server reported it; null when the block was missing or unreadable. */
  helperChat: HomeworkHelperChatState | null;
}

/** `helperChat` exactly as served, or null when it is not a `homework-help-availability/1` block. */
export function readHelperChatState(value: unknown): HomeworkHelperChatState | null {
  const block = record(value);
  if (!block || block.contract !== "homework-help-availability/1") return null;
  if (block.state === "available") {
    return {
      contract: "homework-help-availability/1",
      state: "available",
      reason: null,
      nextStep: null,
      servedBy: block.servedBy === "owned" || block.servedBy === "hosted_backup" ? block.servedBy : null,
    };
  }
  if (block.state !== "unavailable") return null;
  return {
    contract: "homework-help-availability/1",
    state: "unavailable",
    reason: typeof block.reason === "string" ? (block.reason as HomeworkHelperChatState["reason"]) : null,
    // An unavailable block without a known next step is treated as "try again": the
    // learner is never told a grown-up must act unless the server said so.
    nextStep: isNextStep(block.nextStep) ? block.nextStep : "try_again",
    servedBy: null,
  };
}

/** Adapts the capabilities body. Anything but `ocr: "available"` reads as no photo reading. */
export function adaptHomeworkCapabilities(wire: unknown): HomeworkHelperCapabilities | null {
  const body = record(wire) as Partial<HomeworkCapabilities> | null;
  if (!body || body.contract !== "homework-capabilities/1") return null;
  return {
    photoReading: body.ocr === "available",
    helperChat: readHelperChatState(body.helperChat),
  };
}

/** GET /api/tutors/homework/capabilities?learnerId= through the BFF. */
export function getHomeworkCapabilities(learnerId: string): Promise<Result<HomeworkHelperCapabilities | null>> {
  return viaService<unknown, HomeworkHelperCapabilities | null>(
    "tutor",
    `/api/tutors/homework/capabilities?learnerId=${encodeURIComponent(learnerId)}`,
    adaptHomeworkCapabilities,
    // No fixture: an invented "photos work" answer is exactly what this read must never give.
    async () => ({
      status: "error",
      error: { code: "TUTOR_SERVICE_UNCONFIGURED", message: "Homework capabilities are unavailable.", ref: "AIVO-TUTOR-503" },
    }),
  );
}

export type HomeworkCapabilityView =
  | { kind: "loading" }
  /** The read failed or the body was not recognised: offer no photo capture. */
  | { kind: "unknown" }
  | { kind: "ready"; capabilities: HomeworkHelperCapabilities };

/** The learner's capabilities as a closed view. Photo capture is offered only for `ready` with `photoReading`. */
export function useHomeworkCapabilities(learnerId: string): HomeworkCapabilityView {
  const result = useData<HomeworkHelperCapabilities | null>(() => getHomeworkCapabilities(learnerId), [learnerId], null);
  if (result.status === "loading") return { kind: "loading" };
  if (result.status === "success" && result.data) return { kind: "ready", capabilities: result.data };
  return { kind: "unknown" };
}

/** What a failed helper turn tells the learner. */
export interface HomeworkChatFailure {
  nextStep: HomeworkHelperNextStep;
  /** The reviewed next step tutor-svc sent with the 503 (never a model reply). */
  cue: string | null;
}

/**
 * Reads the 503 `homework_chat_unavailable` body that the transport keeps on
 * `error.details`. A failure without a typed block (a network drop, an older
 * service, any other error) is `try_again` with no cue.
 */
export function homeworkChatFailure(error: { details?: unknown } | null | undefined): HomeworkChatFailure {
  const details = record(error?.details);
  const unavailable = record(details?.unavailable);
  const typed =
    details?.code === "homework_chat_unavailable" &&
    unavailable?.contract === "homework-help-availability/1" &&
    isNextStep(unavailable.nextStep);
  const helper = record(details?.helper);
  const cueText = typeof details?.cue === "string" ? details.cue : typeof helper?.cue === "string" ? helper.cue : "";
  return {
    nextStep: typed ? (unavailable!.nextStep as HomeworkHelperNextStep) : "try_again",
    cue: typed && cueText.trim() ? cueText.trim() : null,
  };
}

/** One child's `helper` block from the parent homework list. */
export interface ChildHomeworkHelper {
  learnerId: string;
  photoReading: boolean;
  helperChat: HomeworkHelperChatState | null;
}

export function adaptParentHomeworkHelpers(wire: unknown): ChildHomeworkHelper[] {
  const children = record(wire)?.children;
  if (!Array.isArray(children)) return [];
  const out: ChildHomeworkHelper[] = [];
  for (const raw of children) {
    const child = record(raw);
    const helper = record(child?.helper);
    if (!child || typeof child.learnerId !== "string" || !helper || helper.contract !== "homework-help-availability/1") continue;
    out.push({
      learnerId: child.learnerId,
      photoReading: helper.photoReading === "available",
      helperChat: readHelperChatState(helper.helperChat),
    });
  }
  return out;
}

/** GET /api/tutors/homework/parent/:parentId through the BFF (the signed-in parent's own list). */
export function getParentHomeworkHelpers(parentId: string): Promise<Result<ChildHomeworkHelper[]>> {
  return viaService<unknown, ChildHomeworkHelper[]>(
    "tutor",
    `/api/tutors/homework/parent/${encodeURIComponent(parentId)}`,
    adaptParentHomeworkHelpers,
    async () => ({
      status: "error",
      error: { code: "TUTOR_SERVICE_UNCONFIGURED", message: "Homework Helper status is unavailable.", ref: "AIVO-TUTOR-503" },
    }),
  );
}
