/**
 * D01 §1 — lesson evidence sync states (contract C04).
 *
 * The lesson shell tells the learner four honest things about one answer
 * attempt, each read from a SERVER fact the durable answer contract
 * (`packages/lesson-shell/src/answer-receipt.ts`, C04) actually returns:
 *
 *   received / saved         `AnswerResponse.receipt.receiptId` present (the
 *                            attempt, its state and the verdict receipt were
 *                            committed in one transaction);
 *   verified evidence        the same receipt AND `result === "correct"` AND
 *                            the receipt's `eventType === "answer_correct"`
 *                            AND `masteryDelta > 0` AND the server's own
 *                            practice classification is NOT `"guided"`
 *                            (`AnswerResponse.practice`, C03: a pass on the
 *                            item the explainer narrated is counted as
 *                            supported practice, never credited) — the only
 *                            combination the server credits toward mastery;
 *   saved · practice         the same receipt on a correct guided pass: saved,
 *                            honestly labelled practice, never "counts";
 *   awaiting verification    the response was sent, no verdict landed, and
 *                            the device is offline: the attempt key + scoped
 *                            input are remembered on the device, nothing is
 *                            credited, the SAME key is resent on reconnect;
 *   retryable sync failure   the response was sent while online and was lost
 *                            (transport error, or an honest `answer_not_saved`
 *                            500): the learner's work stays on screen and
 *                            "Try again" resends the SAME attempt key, so the
 *                            server replays the original receipt instead of
 *                            scoring a second attempt;
 *   key refused (409)        `idempotency_key_reused` / `attempt_key_collision`:
 *                            the server refused THIS key for good and the hook
 *                            dropped it, so "Try again" sends the same work
 *                            under a FRESH key (the server replays an already
 *                            applied step) — nothing counted twice, and the
 *                            copy never claims "we couldn't sync it";
 *   unavailable (definitive) a 404 / 403 / 400 / 409 refusal the server will
 *                            give again for the same request (session gone,
 *                            authority ended, unknown step, stale cursor):
 *                            no same-key loop, no "your work is safe" — an
 *                            honest alert with the shell's exit path;
 *   not checked here (BH-10) `domain_task_requires_learning_svc`, the
 *                            web-local runtime's 409 for a domain-task
 *                            answer: it has no domain scorer, so it scored
 *                            nothing and recorded nothing — a calm status
 *                            (never a wrong verdict, never "we couldn't
 *                            sync it", never the exit path); the learner's
 *                            work stays on screen;
 *   restored (fix 7)         an attempt rebuilt from the C04 device record on
 *                            prepare/resume (tab restore / app restart): no
 *                            scene renderer holds its snapshot, so the card
 *                            presents its awaiting / failed state whatever
 *                            the scene's ownership, and the hook's own
 *                            resends of that key keep the mark.
 *
 * Nothing here is optimistic: a click yields `pending`, and `pending`
 * renders nothing. Pure and dependency-free so the shared web/mobile hook,
 * the web renderer, the native stage and node tests all import it; the
 * mobile twin (`apps/mobile/src/lib/attemptSync.ts`) is pinned byte-identical
 * from the marker below by `apps/mobile/src/__tests__/lesson-attempt-sync.test.ts`.
 */

/** The shape of an answer verdict as far as sync evidence is concerned. */
export interface AnswerVerdictEvidence {
  result: string;
  masteryDelta: number;
  advance: boolean;
  replayed?: boolean;
  /** `AnswerResponse.practice`: the server's own classification ("guided" = never credited). */
  practice?: string | null;
  receipt?: {
    receiptId: string;
    stepId: string;
    attemptKey: string;
    eventType: string;
    recordedAt: string;
  } | null;
}

/** A transport / server failure as `Result.error` carries it. */
export interface AnswerFailureEvidence {
  code?: string;
  message?: string;
  details?: unknown;
  /** The web-local runtime's envelope carries the server's retryability on the error itself. */
  retryable?: unknown;
}

export interface AttemptSyncBase {
  /** The stable idempotency key of this attempt (C04 `clientEventId`). */
  attemptKey: string;
  stepId: string;
  /** How many times this SAME attempt key has been (re)sent so far. */
  retries: number;
  /**
   * D01 fix 7: this attempt was rebuilt from the device record on
   * prepare/resume (tab restore / app restart) rather than sent by a
   * renderer of this instance — no scene renderer holds its snapshot, so
   * the card presents it whatever `sceneOwnsFailure` says (no renderer can
   * own a snapshot it never made). Set by the hook's hydration only, carried
   * through the hook's OWN resends of the same key (`retryAnswer`: the
   * reconnect, the card's "Try again"), dropped the moment a renderer sends
   * the work itself (it then holds the snapshot again) or a fresh attempt
   * starts. Never set on a committed receipt (the card renders every one).
   */
  restored?: boolean;
}

export type AttemptSyncState =
  /** The request is on the wire. Renders nothing — never a claim. */
  | (AttemptSyncBase & { phase: "pending" })
  /** Sent while offline, no verdict landed; the work waits on the device. */
  | (AttemptSyncBase & { phase: "awaiting"; savedOnDevice: boolean; code: string | null })
  /**
   * Sent while online and no verdict landed. `retryable` = the SAME key may
   * be resent (transport loss, 5xx, 429, `answer_not_saved`); a key refusal
   * (`isAttemptKeyRefusal(code)`) is resent under a fresh key; anything else
   * is a definitive refusal the surface presents as unavailable.
   */
  | (AttemptSyncBase & { phase: "failed"; savedOnDevice: boolean; code: string | null; retryable: boolean })
  /** The server committed the attempt and returned its receipt. */
  | (AttemptSyncBase & {
      phase: "committed";
      receiptId: string;
      eventType: string;
      recordedAt: string;
      /** `AnswerResponse.replayed`: this receipt was already committed earlier. */
      replayed: boolean;
      /** Server-credited toward mastery (see header). Never true otherwise. */
      credited: boolean;
      /** `AnswerResponse.practice === "guided"`: a correct pass the server counts as practice. */
      guided: boolean;
      /** `AnswerResponse.advance`: the learner may move on (false after wrong #1). */
      advance: boolean;
    });

/**
 * The state a landed verdict proves. A verdict WITHOUT a receipt (an older
 * runtime) proves nothing about durability, so it maps to null: the verdict
 * banner still renders the server's feedback, but no "saved" claim is made.
 */
export function attemptSyncFromVerdict(
  verdict: AnswerVerdictEvidence,
  attempt: { attemptKey: string; stepId: string; retries: number },
): AttemptSyncState | null {
  const receipt = verdict.receipt;
  if (!receipt || typeof receipt.receiptId !== "string" || receipt.receiptId.length === 0) return null;
  const guided = verdict.practice === "guided";
  const credited =
    !guided &&
    verdict.result === "correct" &&
    receipt.eventType === "answer_correct" &&
    typeof verdict.masteryDelta === "number" &&
    verdict.masteryDelta > 0;
  return {
    phase: "committed",
    attemptKey: attempt.attemptKey,
    stepId: receipt.stepId || attempt.stepId,
    retries: attempt.retries,
    receiptId: receipt.receiptId,
    eventType: receipt.eventType,
    recordedAt: receipt.recordedAt,
    replayed: verdict.replayed === true,
    credited,
    guided,
    advance: verdict.advance === true,
  };
}

/** The server's own error word when the body carries one, else the transport code. */
export function answerFailureCode(error: AnswerFailureEvidence | undefined): string | null {
  if (!error) return null;
  const details = error.details as { error?: unknown; code?: unknown } | undefined;
  if (details && typeof details.error === "string") return details.error;
  if (details && typeof details.code === "string") return details.code;
  return typeof error.code === "string" ? error.code : null;
}

export function answerFailureCurrent(error: AnswerFailureEvidence | undefined): {
  workStepId: string;
  revision: number | null;
} | null {
  const details = error?.details;
  if (!details || typeof details !== "object") return null;
  const current = (details as Record<string, unknown>).current;
  if (!current || typeof current !== "object") return null;
  const value = current as Record<string, unknown>;
  if (typeof value.workStepId !== "string") return null;
  return {
    workStepId: value.workStepId,
    revision: typeof value.revision === "number" ? value.revision : null,
  };
}

/**
 * The two 409 codes that refuse THIS attempt key for good (C04): the hook
 * drops the key, and the recovery is the same work under a FRESH key.
 */
export const ATTEMPT_KEY_REFUSALS = ["idempotency_key_reused", "attempt_key_collision"] as const;

export function isAttemptKeyRefusal(code: string | null | undefined): boolean {
  return !!code && (ATTEMPT_KEY_REFUSALS as readonly string[]).includes(code);
}

/**
 * BH-10: the web-local runtime's typed 409 for a domain-task answer
 * (`domain_task_requires_learning_svc`): the fallback has no domain scorer,
 * so it scored nothing and recorded nothing. Not a sync loss (the server
 * answered, and will answer the same way again) and not a verdict: the
 * surface says "not checked here", keeps the learner's work, and offers
 * neither a same-key retry nor the exit path. learning-svc never emits it.
 */
export const UNSCORED_HERE_REFUSALS = ["domain_task_requires_learning_svc"] as const;

export function isUnscoredHereRefusal(code: string | null | undefined): boolean {
  return !!code && (UNSCORED_HERE_REFUSALS as readonly string[]).includes(code);
}

/**
 * The server's own reason codes for a refusal it will give again for the
 * same request — the web-local runtime returns them as the envelope's
 * `error.code` with NO HTTP status prefix (`jsonCall` keeps a
 * `{status:"error"}` envelope verbatim), and learning-svc's bare bodies
 * arrive as `SVC_4xx` with the word under `details.error`. Either way a
 * same-key retry cannot land: session gone (404), authority ended (403 /
 * 401), a malformed or unknown request (400 / 404), a session that is not a
 * lesson shell or a stale cursor (409).
 */
export const DEFINITIVE_ANSWER_REFUSALS = [
  "NOT_FOUND",
  "FORBIDDEN",
  "UNAUTHORIZED",
  "BAD_JSON",
  "invalid_answer",
  "unknown_step",
  "not_a_lesson_shell_session",
  "step_out_of_order",
  "session_not_found",
  "Session not found",
  "forbidden",
] as const;

/**
 * Whether the SAME key may be resent. The server says so on `answer_not_saved`
 * (`retryable: true`) and denies it on `attempt_key_collision`
 * (`retryable: false`, the hook mints a fresh key) — on the error body
 * (`details.retryable`, learning-svc via the BFF) or on the envelope error
 * itself (`retryable`, web-local). Transport losses and 5xx/429 are
 * retryable by nature; a 4xx, or one of the runtimes' definitive reason
 * codes, is not.
 */
export function answerFailureRetryable(error: AnswerFailureEvidence | undefined): boolean {
  if (!error) return true;
  const details = error.details as { retryable?: unknown } | undefined;
  if (details && typeof details.retryable === "boolean") return details.retryable;
  if (typeof error.retryable === "boolean") return error.retryable;
  const code = error.code ?? "";
  // BH-10: the runtime that cannot check this task will say so again.
  if (isUnscoredHereRefusal(code)) return false;
  if (code === "NETWORK" || code === "SERVICE_UNREACHABLE" || code === "SVC_429") return true;
  if (/^SVC_5\d\d$/.test(code)) return true;
  if (/^SVC_4\d\d$/.test(code)) return false;
  if ((DEFINITIVE_ANSWER_REFUSALS as readonly string[]).includes(code)) return false;
  return true;
}

/**
 * The state a lost response proves. Offline → awaiting (the reconnect
 * resends the same key); online → failed (the learner retries the same key).
 */
export function attemptSyncFromFailure(
  error: AnswerFailureEvidence | undefined,
  ctx: { attemptKey: string; stepId: string; retries: number; online: boolean; savedOnDevice: boolean; restored?: boolean },
): AttemptSyncState {
  const code = answerFailureCode(error);
  // Fix 7: the mark of a restored attempt rides on every state of its key
  // (present only when true, so an ordinary attempt's shape is unchanged).
  const restored = ctx.restored === true ? { restored: true as const } : {};
  if (!ctx.online) {
    return { phase: "awaiting", attemptKey: ctx.attemptKey, stepId: ctx.stepId, retries: ctx.retries, savedOnDevice: ctx.savedOnDevice, code, ...restored };
  }
  return {
    phase: "failed",
    attemptKey: ctx.attemptKey,
    stepId: ctx.stepId,
    retries: ctx.retries,
    savedOnDevice: ctx.savedOnDevice,
    code,
    retryable: answerFailureRetryable(error),
    ...restored,
  };
}

export type AttemptSyncTone = "saved" | "awaiting" | "failed" | "verified" | "unavailable";

/** What a surface renders for a state: tone, live-region role, glyph, copy keys. */
export interface AttemptSyncPresentation {
  tone: AttemptSyncTone;
  /** `alert` exactly once, for a failure; every other state is polite. */
  role: "status" | "alert";
  /** Static glyph beside the word — meaning is never colour alone. */
  glyph: "✓" | "◔" | "↻" | "✕";
  /** `learner.lesson.attemptSync.<labelKey>` */
  labelKey:
    | "savedLabel"
    | "savedPracticeLabel"
    | "awaitingLabel"
    | "failedTitle"
    | "keyRefusedTitle"
    | "unavailableTitle"
    | "unscoredHereLabel"
    | "verifiedLabel";
  /** `learner.lesson.attemptSync.<bodyKey>` */
  bodyKey:
    | "savedBody"
    | "savedRetryBody"
    | "savedReplayedBody"
    | "savedPracticeBody"
    | "awaitingBody"
    | "awaitingMemoryBody"
    | "awaitingRestoredBody"
    | "failedBody"
    | "keyRefusedBody"
    | "unavailableBody"
    | "unscoredHereBody"
    | "verifiedBody";
  /** A real ≥44px "Try again" button: resends the SAME attempt key (or a fresh one after a key refusal). */
  retry: boolean;
  /** A real ≥44px exit action (the shell's save-and-leave path): the only recovery for a definitive refusal. */
  leave: boolean;
  /** The decorative verified pulse dot (aria-hidden, gated by calm motion). */
  pulse: boolean;
}

/**
 * How much of a lost response a scene renderer owns (C03: Stage / band /
 * code / rhythm renderers keep "sent, no verdict landed" with a resend of
 * the same snapshot, so the shell must not add a second message for the
 * same tap):
 *   `true`      the renderer owns every recoverable failure (its own
 *               awaiting state and its own resend) — code grid, rhythm
 *               pads, band interfaces;
 *   `"offline"` the renderer owns only the OFFLINE awaiting state (its
 *               overlay + resend); an ONLINE loss is the shell card's alert
 *               + "Try again", and the renderer applies the verdict the
 *               host's resend lands (`hostVerdict`) — the Stage;
 *   `false`     the shell card renders every state.
 * A definitive refusal (unavailable) always renders on the card: no
 * renderer's resend can recover it, and the exit path lives in the shell.
 */
export type SceneFailureOwnership = boolean | "offline";

const AWAITING = (state: Extract<AttemptSyncState, { phase: "awaiting" | "failed" }>, offline: boolean): AttemptSyncPresentation => ({
  tone: "awaiting",
  role: "status",
  glyph: "◔",
  labelKey: "awaitingLabel",
  // "Saved on this device" only when the device record really holds the key
  // (read back by the hook); otherwise the answer waits in memory only.
  // Fix 7: a restored attempt presented while the surface is ONLINE is
  // about to be resent by the hook itself ("Checking it now"), so the copy
  // never promises "once you're back online" to a learner who is online.
  bodyKey: !state.savedOnDevice ? "awaitingMemoryBody" : state.restored && !offline ? "awaitingRestoredBody" : "awaitingBody",
  retry: false,
  leave: false,
  pulse: false,
});

/**
 * State → presentation. `offline` lets a surface with a richer connectivity
 * signal than the hook's (the native outbox depth) present a lost response
 * as awaiting rather than failed; a server refusal is never "offline".
 */
export function attemptSyncPresentation(
  state: AttemptSyncState | null,
  opts: { sceneOwnsFailure?: SceneFailureOwnership; offline?: boolean } = {},
): AttemptSyncPresentation | null {
  if (!state) return null;
  // Fix 7: a scene renderer owns a lost response only while it holds the
  // snapshot it sent; an attempt rebuilt from the device record after a tab
  // restore / app restart has no such holder, so the card presents it.
  const owns: SceneFailureOwnership = state.restored ? false : (opts.sceneOwnsFailure ?? false);
  const offline = opts.offline === true;
  switch (state.phase) {
    case "pending":
      return null;
    case "committed":
      if (state.credited) {
        return { tone: "verified", role: "status", glyph: "✓", labelKey: "verifiedLabel", bodyKey: "verifiedBody", retry: false, leave: false, pulse: true };
      }
      if (state.guided && !state.replayed) {
        return { tone: "saved", role: "status", glyph: "✓", labelKey: "savedPracticeLabel", bodyKey: "savedPracticeBody", retry: false, leave: false, pulse: false };
      }
      return {
        tone: "saved",
        role: "status",
        glyph: "✓",
        labelKey: state.guided ? "savedPracticeLabel" : "savedLabel",
        bodyKey: state.replayed ? "savedReplayedBody" : state.advance ? "savedBody" : "savedRetryBody",
        retry: false,
        leave: false,
        pulse: false,
      };
    case "awaiting":
      if (owns) return null;
      return AWAITING(state, offline);
    case "failed": {
      if (isUnscoredHereRefusal(state.code)) {
        // BH-10: the server answered that it cannot check this task here and
        // recorded nothing — a calm status on the card whatever the scene's
        // ownership or the device's connectivity: never offline copy, never
        // a retry into the same refusal, never the exit path.
        return { tone: "awaiting", role: "status", glyph: "◔", labelKey: "unscoredHereLabel", bodyKey: "unscoredHereBody", retry: false, leave: false, pulse: false };
      }
      const keyRefusal = isAttemptKeyRefusal(state.code);
      if (!keyRefusal && !state.retryable) {
        // The server answered, and will answer the same way again: never a
        // same-key loop, never "your work is safe", never presented as offline.
        return { tone: "unavailable", role: "alert", glyph: "✕", labelKey: "unavailableTitle", bodyKey: "unavailableBody", retry: false, leave: true, pulse: false };
      }
      if (owns === true) return null;
      if (keyRefusal) {
        // The server refused THIS key for good and the hook dropped it: the
        // retry goes out under a fresh key. Not a sync loss, so its own copy.
        if (owns === "offline" && offline) return null;
        return { tone: "failed", role: "alert", glyph: "↻", labelKey: "keyRefusedTitle", bodyKey: "keyRefusedBody", retry: true, leave: false, pulse: false };
      }
      if (offline) return owns === "offline" ? null : AWAITING(state, offline);
      return { tone: "failed", role: "alert", glyph: "↻", labelKey: "failedTitle", bodyKey: "failedBody", retry: true, leave: false, pulse: false };
    }
    default:
      return null;
  }
}

/**
 * Whether the current attempt is still UNSYNCED — sent but not yet committed
 * by the server, with a same-key resend still to come: awaiting the network,
 * a retryable loss the learner (or the reconnect) will resend, or that resend
 * itself on the wire (`pending` with `retries > 0`). The shell's header
 * session chip folds this into its honest "Saved · syncing" treatment
 * (D01 fix 6): "✓ Saved" alone is never shown beside an answer the server
 * has not confirmed. A key refusal and a definitive refusal read false — the
 * card's own alert carries them, and nothing is "syncing" any more; a first
 * send (`retries === 0`) reads false too — a click is never a claim either way.
 */
export function isAttemptUnsynced(state: AttemptSyncState | null): boolean {
  if (!state) return false;
  switch (state.phase) {
    case "awaiting":
      return true;
    case "failed":
      return state.retryable && !isAttemptKeyRefusal(state.code);
    case "pending":
      return state.retries > 0;
    default:
      return false;
  }
}

/**
 * The operator diagnostic (support / platform admin ONLY — the caller gates
 * it on the viewer's role; a learner or family surface never calls this).
 * Identifiers only: no learner data, no provider or model internals.
 */
export function attemptSyncDiagnostic(
  state: AttemptSyncState | null,
  ctx: { sessionId: string | null; outboxPending: number },
): { session: string; attempt: string; receipt: string; outbox: number; state: string; code: string } {
  return {
    session: ctx.sessionId ?? "",
    attempt: state?.attemptKey ?? "",
    receipt: state?.phase === "committed" ? state.receiptId : "",
    outbox: ctx.outboxPending,
    state: state ? (state.phase === "committed" && state.replayed ? "committed(replayed)" : state.phase) : "idle",
    code: state && (state.phase === "failed" || state.phase === "awaiting") ? state.code ?? "" : "",
  };
}

/** Raw identity-svc roles that may see infrastructure diagnostics (D01 §1). */
export const INFRASTRUCTURE_DIAGNOSTIC_ROLES = ["SUPPORT", "PLATFORM_ADMIN"] as const;

/**
 * Whether a viewer may see the infrastructure diagnostic line. Decided from
 * the session's roles alone: the subject role (web-mapped or raw) and, under
 * "View As", the impersonating admin's own role. Learner, parent, caregiver,
 * teacher, therapist and every org-admin role read false.
 */
export function canSeeInfrastructureDiagnostics(viewer: {
  role?: string | null;
  rawRole?: string | null;
  impersonatorRole?: string | null;
}): boolean {
  const allowed = (r: string | null | undefined): boolean => {
    if (!r) return false;
    if (r === "platform_admin") return true;
    return (INFRASTRUCTURE_DIAGNOSTIC_ROLES as readonly string[]).includes(r.toUpperCase());
  };
  return allowed(viewer.role) || allowed(viewer.rawRole) || allowed(viewer.impersonatorRole);
}
