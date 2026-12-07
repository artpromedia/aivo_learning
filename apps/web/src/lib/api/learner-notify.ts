/**
 * "Get my adult" client transport (design handoff D5, boards 3b and 3f).
 *
 *   POST /api/family/notify { learnerId, reason } -> 201 { requestId, accepted }
 *
 * family-svc owns the route (services/family-svc/src/routes/learner-notify.ts)
 * and it runs on the LEARNER session token. `reason` is a CLOSED enum: a
 * learner asking for a grown-up is never asked why, and nothing they could
 * type reaches an adult inbox. There is no free-text field on this wire and
 * there must never be one.
 *
 * THE ONE RULE THIS FILE EXISTS TO ENFORCE: a request is reported as "sent"
 * if, and ONLY if, the service answered 2xx with a real notification id. Every
 * other answer is reported as what it actually is.
 *
 *   · A transient failure (offline, unreachable, 5xx, 408, 429) is QUEUED, and
 *     the surface says so in those words. A queued message is not a sent
 *     message, and the copy never implies an adult has seen anything.
 *   · 409 no_adult_to_notify means there is no grown-up on the account for
 *     this learner. Nobody would ever receive this. It is surfaced as its own
 *     honest state and is NOT queued, because a replay cannot fix it.
 *   · Any other 4xx is a refusal a replay cannot fix either, so it is reported
 *     as a failure the learner can retry by hand, never silently dropped.
 *
 * The queue is a small guarded localStorage list rather than the durable
 * lesson outbox: OutboxKind is a closed union owned by the lesson-shell spine
 * and this is a family-svc write, so it keeps its own key. Every storage touch
 * is feature-detected and wrapped, because a browser with storage disabled
 * must still be able to press the button.
 */
import type { Result } from "@/lib/contracts/types";
import { jsonCall } from "./lesson-shell";

/** Closed reason vocabulary, mirrored from family-svc (DV1 / AG4). No free text, ever. */
export const LEARNER_NOTIFY_REASONS = [
  "get_my_adult",
  "need_help",
  "pin_help",
  "break",
  "too_hard",
  "too_loud",
  "quiet",
  "i_feel_bad",
  "unresponsive",
  "feel_sick",
] as const;
export type LearnerNotifyReason = (typeof LEARNER_NOTIFY_REASONS)[number];

export const ADULT_NOTIFY_RECIPIENT_ROLES = [
  "parent",
  "teacher",
  "supervising_teacher",
  "case_manager",
  "counselor",
  "co_learning_adult",
  "school_contact",
  "school_nurse",
  "designated_reporter",
  "safety_moderator",
] as const;
export type AdultNotifyRecipientRole = (typeof ADULT_NOTIFY_RECIPIENT_ROLES)[number];

export interface AdultNotifyRecipient {
  role: AdultNotifyRecipientRole;
  name?: string | null;
}

const RECIPIENT_ROLE_SET = new Set<string>(ADULT_NOTIFY_RECIPIENT_ROLES);

/**
 * Parse `deliveredTo` from family-svc's DV1 201 response (or an AdultAlert
 * shape). Entries explicitly marked `status: "failed"` are excluded so the
 * learner is never told someone was reached when delivery failed.
 */
export function parseDeliveredTo(raw: unknown): AdultNotifyRecipient[] {
  if (!Array.isArray(raw)) return [];
  const out: AdultNotifyRecipient[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { role?: unknown; name?: unknown; status?: unknown };
    if (typeof rec.role !== "string" || !RECIPIENT_ROLE_SET.has(rec.role)) continue;
    if (rec.status === "failed") continue;
    const name = typeof rec.name === "string" && rec.name.trim().length > 0 ? rec.name.trim() : null;
    out.push({ role: rec.role as AdultNotifyRecipientRole, ...(name ? { name } : {}) });
  }
  return out;
}

/**
 * Turn `deliveredTo` into a child-friendly, de-duplicated plain-language list
 * (e.g. "Ms. Alvarez (your teacher), Maya (your parent)").
 */
export function formatDeliveredToNames(
  deliveredTo: readonly AdultNotifyRecipient[],
  roleLabel: (role: AdultNotifyRecipientRole) => string,
): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const rec of deliveredTo) {
    const label = roleLabel(rec.role);
    const display = rec.name ? `${rec.name} (${label})` : label;
    const key = display.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(display);
  }
  return parts.join(", ");
}

/**
 * What actually happened. There is deliberately no value that means "probably
 * fine": `sent` is the only one that claims delivery, and it is only ever
 * produced by a 2xx carrying a requestId (and, when `deliveredTo` is present,
 * at least one non-failed recipient).
 */
export type AdultNotifyDelivery = "sent" | "queued" | "no_adult" | "failed";

export interface AdultNotifyOutcome {
  delivery: AdultNotifyDelivery;
  /** The family-svc notification row id. Non-null ONLY when delivery is "sent". */
  requestId: string | null;
  /** Who family-svc told (from `deliveredTo` in DV1). Empty when unknown or not sent. */
  deliveredTo: AdultNotifyRecipient[];
  /** How many messages are still waiting to send, after this call. */
  pending: number;
  /**
   * True when the device itself reports no connection. Lets the surface say
   * "you're offline" only when that is the actual reason, and fall back to a
   * plainer "this has not sent yet" when the network is up but the service
   * is not answering.
   */
  offline: boolean;
}

export interface QueuedAdultNotify {
  id: string;
  learnerId: string;
  reason: LearnerNotifyReason;
  /** Epoch ms the learner pressed the button. Never shown as a countdown. */
  queuedAt: number;
}

export const ADULT_NOTIFY_QUEUE_KEY = "aivo.learner-notify.queue.v1";
/** Bounded: a stuck queue must not grow without limit on a device. */
const MAX_QUEUED = 20;
const NOTIFY_PATH = "/api/bff/family/api/family/notify";

/* ------------------------------------------------------------------ */
/* Failure classification (pure)                                       */
/* ------------------------------------------------------------------ */

/** What to do with a non-success answer. Pure, so the rules are unit-testable. */
export type NotifyFailureAction = "queue" | "no_adult" | "fail";

const TRANSIENT_CODES = new Set([
  "NETWORK",
  "SERVICE_UNCONFIGURED",
  "SERVICE_UNREACHABLE",
  "SVC_408",
  "SVC_429",
  "SVC_502",
  "SVC_503",
  "SVC_504",
]);

/**
 * Classify a failed notify.
 *
 * `no_adult` is recognised on the service's exact code word, not on the bare
 * 409 status, so a future 409 that means something else cannot quietly inherit
 * the "there is nobody to tell you" wording.
 */
export function classifyNotifyFailure(
  code: string | undefined,
  message?: string | undefined,
): NotifyFailureAction {
  if (message === "no_adult_to_notify") return "no_adult";
  // A 409 the service did not label is still a refusal, not a retry.
  if (code === "SVC_409") return "fail";
  if (code && TRANSIENT_CODES.has(code)) return "queue";
  if (code && /^SVC_5\d\d$/.test(code)) return "queue";
  return "fail";
}

/* ------------------------------------------------------------------ */
/* Guarded queue storage                                               */
/* ------------------------------------------------------------------ */

function isQueued(value: unknown): value is QueuedAdultNotify {
  const row = value as Partial<QueuedAdultNotify> | null;
  return (
    !!row &&
    typeof row === "object" &&
    typeof row.id === "string" &&
    typeof row.learnerId === "string" &&
    typeof row.queuedAt === "number" &&
    typeof row.reason === "string" &&
    (LEARNER_NOTIFY_REASONS as readonly string[]).includes(row.reason)
  );
}

/** Every failure mode returns an empty queue: storage is never a dependency. */
export function pendingAdultNotifies(): QueuedAdultNotify[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage?.getItem(ADULT_NOTIFY_QUEUE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isQueued) : [];
  } catch {
    return [];
  }
}

function writeQueue(rows: QueuedAdultNotify[]): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage?.setItem(ADULT_NOTIFY_QUEUE_KEY, JSON.stringify(rows.slice(-MAX_QUEUED)));
  } catch {
    // Storage disabled or full. The message is lost rather than misreported:
    // the caller has already been told this did not send.
  }
}

/** Drop everything pending. Exported for the learner exit path and for tests. */
export function clearAdultNotifyQueue(): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage?.removeItem(ADULT_NOTIFY_QUEUE_KEY);
  } catch {
    /* nothing to do: an unreadable queue is already an empty one */
  }
}

function mintId(): string {
  try {
    const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    if (typeof c?.randomUUID === "function") return c.randomUUID();
  } catch {
    /* fall through to the arithmetic id */
  }
  return `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * One pending message per (learner, reason). Tapping the button four times
 * while offline is one ask for one grown-up, not four inbox rows, and the
 * count the surface shows stays truthful about how many messages exist.
 */
function enqueue(learnerId: string, reason: LearnerNotifyReason): QueuedAdultNotify[] {
  const rows = pendingAdultNotifies();
  if (rows.some((row) => row.learnerId === learnerId && row.reason === reason)) return rows;
  const next = [...rows, { id: mintId(), learnerId, reason, queuedAt: Date.now() }];
  writeQueue(next);
  return next;
}

/** The device's own connectivity claim, guarded. Unknown reads as online. */
export function deviceOffline(): boolean {
  try {
    if (typeof navigator === "undefined") return false;
    return navigator.onLine === false;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* The call                                                            */
/* ------------------------------------------------------------------ */

interface NotifyResponse {
  requestId?: unknown;
  accepted?: unknown;
  deliveredTo?: unknown;
}

/** The raw POST. Exported so the flush and the button share one definition. */
export function postAdultNotify(input: {
  learnerId: string;
  reason: LearnerNotifyReason;
}): Promise<Result<NotifyResponse>> {
  return jsonCall<NotifyResponse>(NOTIFY_PATH, input, "POST", "NOTIFY");
}

/**
 * Ask for a grown-up.
 *
 * Never throws and never resolves to a state the learner cannot trust. The
 * caller renders exactly the returned `delivery` and `deliveredTo`, and
 * nothing more optimistic.
 */
export async function notifyMyAdult(input: {
  learnerId: string;
  reason: LearnerNotifyReason;
}): Promise<AdultNotifyOutcome> {
  const offline = deviceOffline();
  // A device that already knows it has no connection does not need a failed
  // round trip to find out. It queues straight away and says so.
  if (offline) {
    const rows = enqueue(input.learnerId, input.reason);
    return { delivery: "queued", requestId: null, deliveredTo: [], pending: rows.length, offline: true };
  }

  const res = await postAdultNotify(input);
  if (res.status === "success") {
    const requestId = typeof res.data?.requestId === "string" ? res.data.requestId : null;
    const hasDeliveredToField = res.data !== undefined && res.data !== null && "deliveredTo" in res.data;
    const deliveredTo = parseDeliveredTo(res.data?.deliveredTo);
    if (requestId && (!hasDeliveredToField || deliveredTo.length > 0)) {
      return { delivery: "sent", requestId, deliveredTo, pending: pendingAdultNotifies().length, offline: false };
    }
    if (hasDeliveredToField && deliveredTo.length === 0) {
      // Server explicitly reported nobody reached: never claim an adult was told.
      const rows = enqueue(input.learnerId, input.reason);
      return { delivery: "queued", requestId: null, deliveredTo: [], pending: rows.length, offline: false };
    }
    // 2xx with no id: the service did not say a row exists, so neither do we.
    const rows = enqueue(input.learnerId, input.reason);
    return { delivery: "queued", requestId: null, deliveredTo: [], pending: rows.length, offline: false };
  }

  const action = classifyNotifyFailure(res.error?.code, res.error?.message);
  if (action === "no_adult") {
    return {
      delivery: "no_adult",
      requestId: null,
      deliveredTo: [],
      pending: pendingAdultNotifies().length,
      offline: false,
    };
  }
  if (action === "queue") {
    const rows = enqueue(input.learnerId, input.reason);
    return { delivery: "queued", requestId: null, deliveredTo: [], pending: rows.length, offline: deviceOffline() };
  }
  return {
    delivery: "failed",
    requestId: null,
    deliveredTo: [],
    pending: pendingAdultNotifies().length,
    offline: false,
  };
}

export interface AdultNotifyFlushResult {
  sent: number;
  kept: number;
  /** Rows a replay can never fix (no adult on file, a refusal). Removed. */
  dropped: number;
}

/**
 * Replay what is waiting. Called on mount and on the browser's `online` event.
 *
 * Order is preserved and a transient failure STOPS the drain, so a message
 * queued first is never overtaken by one queued after it.
 */
export async function flushAdultNotifyQueue(): Promise<AdultNotifyFlushResult> {
  const rows = pendingAdultNotifies();
  if (rows.length === 0) return { sent: 0, kept: 0, dropped: 0 };
  if (deviceOffline()) return { sent: 0, kept: rows.length, dropped: 0 };

  let sent = 0;
  let dropped = 0;
  const remaining = [...rows];
  while (remaining.length > 0) {
    const row = remaining[0];
    const res = await postAdultNotify({ learnerId: row.learnerId, reason: row.reason });
    if (res.status === "success" && typeof res.data?.requestId === "string") {
      remaining.shift();
      sent += 1;
      continue;
    }
    const action =
      res.status === "success"
        ? "queue"
        : classifyNotifyFailure(res.error?.code, res.error?.message);
    if (action === "queue") break;
    // no_adult or a refusal: replaying will not change the answer.
    remaining.shift();
    dropped += 1;
  }
  writeQueue(remaining);
  return { sent, kept: remaining.length, dropped };
}
