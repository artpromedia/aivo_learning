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
 * The queue uses localStorage on web and an account-scoped secure store on mobile.
 * It is kept separate from the durable
 * lesson outbox: OutboxKind is a closed union owned by the lesson-shell spine
 * and this is a family-svc write, so it keeps its own key. Every storage touch
 * is feature-detected and wrapped, because a browser with storage disabled
 * must still be able to press the button.
 */
import type { KeyValueStore } from "@/lib/offline/storage";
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
    // Legacy recipients omit status. An explicit status must confirm delivery.
    if (rec.status !== undefined && rec.status !== "sent") continue;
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
    typeof row.id === "string" && /^[A-Za-z0-9._:-]{1,96}$/.test(row.id) &&
    typeof row.learnerId === "string" && row.learnerId.trim().length > 0 &&
    typeof row.queuedAt === "number" &&
    typeof row.reason === "string" &&
    (LEARNER_NOTIFY_REASONS as readonly string[]).includes(row.reason)
  );
}

type Queue = QueuedAdultNotify[];
type NativeScope = { store: KeyValueStore; key: string | null; rows: Queue };
let native: NativeScope | null = null;
let generation = 0;
let storageTail = Promise.resolve();
const requests = new Map<string, Promise<AdultNotifyOutcome>>();
const drains = new Map<string, Promise<AdultNotifyFlushResult>>();
const retryIds = new Map<string, string>();

function parseQueue(raw: string | null): Queue {
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed.filter(isQueued) : [];
}

function browserRows(): Queue {
  return parseQueue(window.localStorage.getItem(ADULT_NOTIFY_QUEUE_KEY));
}

export function pendingAdultNotifies(learnerId?: string): Queue {
  try {
    const rows = native ? native.rows : browserRows();
    return rows.filter(row => learnerId === undefined || row.learnerId === learnerId);
  } catch {
    return [];
  }
}

// Serialize only storage operations. A slow POST must never block another ask.
// Re-read before each mutation so a completed drain cannot overwrite newer rows.
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const task = storageTail.then(work);
  storageTail = task.then(() => undefined, () => undefined);
  return task;
}

async function updateQueue(epoch: number, change: (rows: Queue) => Queue = rows => rows): Promise<Queue> {
  const scope = native;
  const update = async (): Promise<Queue> => {
    if (generation !== epoch) return [];
    try {
      if (scope) {
        if (!scope.key) return [];
        const rows = parseQueue(await scope.store.getItem(scope.key));
        if (generation !== epoch) return [];
        const next = change(rows);
        if (next !== rows) {
          if (next.length) await scope.store.setItem(scope.key, JSON.stringify(next));
          else await scope.store.removeItem(scope.key);
        }
        // A disabled or full store can silently discard a write. Read it back.
        const persisted = next === rows ? rows : parseQueue(await scope.store.getItem(scope.key));
        if (generation !== epoch) return [];
        scope.rows = persisted;
        return scope.rows;
      }
      const rows = browserRows();
      const next = change(rows);
      if (next === rows) return rows;
      if (next.length) window.localStorage.setItem(ADULT_NOTIFY_QUEUE_KEY, JSON.stringify(next));
      else window.localStorage.removeItem(ADULT_NOTIFY_QUEUE_KEY);
      return browserRows();
    } catch {
      return [];
    }
  };
  if (scope) return serialize(update);
  // Coordinate simultaneous tabs where Web Locks are available. The fallback
  // does the localStorage read and write in the same synchronous turn.
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return await navigator.locks.request(ADULT_NOTIFY_QUEUE_KEY, update).catch(() => []);
  }
  return update();
}

/** Invalidate in-flight work synchronously before the next user can sign in. */
export function clearAdultNotifyQueue(): void {
  generation++;
  requests.clear();
  drains.clear();
  retryIds.clear();
  const scope = native;
  if (scope) {
    scope.rows = [];
    const key = scope.key;
    if (key) void serialize(async () => {
      // Avoid deleting every chunk for accounts that never queued an alert.
      if (await scope.store.getItem(key).catch(() => "unreadable") !== null) await scope.store.removeItem(key);
    }).catch(() => undefined);
    return;
  }
  try { window.localStorage.removeItem(ADULT_NOTIFY_QUEUE_KEY); } catch { /* storage disabled */ }
}

/** Native injects its existing secure store at the account lifecycle boundary. */
export function setAdultNotifyStore(store: KeyValueStore | null, accountId: string | null): void {
  const key = accountId ? ADULT_NOTIFY_QUEUE_KEY + "." + encodeURIComponent(accountId) : null;
  if (native?.key === key && native.store === store) return;
  if (native) clearAdultNotifyQueue();
  native = store ? { store, key, rows: [] } : null;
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

type NotifyInput = Pick<QueuedAdultNotify, "learnerId" | "reason">;

/** Never add client queue metadata to the closed family-svc body. */
export function postAdultNotify({ learnerId, reason }: NotifyInput, idempotencyKey = mintId()): Promise<Result<NotifyResponse>> {
  return jsonCall<NotifyResponse>(NOTIFY_PATH, { learnerId, reason }, "POST", "NOTIFY", "classify", idempotencyKey);
}

function receipt(data: NotifyResponse | undefined) {
  if (!data || typeof data !== "object" || data.accepted === false ||
      typeof data.requestId !== "string" || !data.requestId.trim()) return null;
  const deliveredTo = parseDeliveredTo(data.deliveredTo);
  if ("deliveredTo" in data && !deliveredTo.length) return null;
  return { requestId: data.requestId.trim(), deliveredTo };
}

function outcome(learnerId: string, delivery: AdultNotifyDelivery): AdultNotifyOutcome {
  return { delivery, requestId: null, deliveredTo: [], pending: pendingAdultNotifies(learnerId).length, offline: deviceOffline() };
}

async function attempt(input: NotifyInput, key: string, epoch: number, replayId?: string): Promise<AdultNotifyOutcome> {
  const { learnerId, reason } = input;
  let id = replayId ?? retryIds.get(key) ?? mintId();
  const rows = await updateQueue(epoch, current => {
    const existing = current.find(row => row.learnerId === learnerId && row.reason === reason);
    if (existing) {
      if (!replayId) id = existing.id;
      return current;
    }
    if (replayId || current.length >= MAX_QUEUED) return current;
    return [...current, { id, learnerId, reason, queuedAt: Date.now() }];
  });
  const stored = rows.some(row => row.id === id && row.learnerId === learnerId && row.reason === reason);
  if (epoch !== generation || (replayId && !stored)) return outcome(learnerId, "failed");

  const result = deviceOffline() ? null : await postAdultNotify(input, id).catch(() => null);
  if (epoch !== generation) return outcome(learnerId, "failed");
  const confirmed = result?.status === "success" ? receipt(result.data) : null;
  const error = result?.error;
  const detail = (error?.details as { error?: unknown } | undefined)?.error;
  const action = !result || result.status === "success" ? "queue" :
    classifyNotifyFailure(error?.code, typeof detail === "string" ? detail : error?.message);
  if (!confirmed && action === "queue") {
    // Even when storage fails, a manual retry in this session must use the
    // same key after a lost response. Memory alone never means "queued".
    const oldest = retryIds.keys().next().value;
    if (oldest && retryIds.size >= MAX_QUEUED && !retryIds.has(key)) retryIds.delete(oldest);
    retryIds.set(key, id);
    const queued = stored && pendingAdultNotifies(learnerId).some(row => row.id === id && row.reason === reason);
    return outcome(learnerId, queued ? "queued" : "failed");
  }

  retryIds.delete(key);
  if (stored) {
    await updateQueue(epoch, current =>
      current.filter(row => row.id !== id || row.learnerId !== learnerId || row.reason !== reason));
  }
  if (epoch !== generation) return outcome(learnerId, "failed");
  if (confirmed) return { ...outcome(learnerId, "sent"), ...confirmed };
  return outcome(learnerId, action === "no_adult" ? "no_adult" : "failed");
}

function send(input: NotifyInput, replayId?: string): Promise<AdultNotifyOutcome> {
  const key = JSON.stringify([input.learnerId, input.reason]);
  const existing = requests.get(key);
  if (existing) return existing;
  const task = attempt(input, key, generation, replayId).finally(() => {
    if (requests.get(key) === task) requests.delete(key);
  });
  requests.set(key, task);
  return task;
}

export function notifyMyAdult(input: NotifyInput): Promise<AdultNotifyOutcome> {
  if (!input.learnerId.trim() || !LEARNER_NOTIFY_REASONS.includes(input.reason)) {
    return Promise.resolve(outcome(input.learnerId, "failed"));
  }
  return send(input);
}

export interface AdultNotifyFlushResult {
  sent: number;
  kept: number;
  dropped: number;
}

async function drain(learnerId: string | undefined, epoch: number): Promise<AdultNotifyFlushResult> {
  const rows = await updateQueue(epoch);
  // Legacy callers without a learner may drain only an unambiguous queue.
  const owner = learnerId ?? (new Set(rows.map(row => row.learnerId)).size === 1 ? rows[0]?.learnerId : undefined);
  let sent = 0;
  let dropped = 0;
  if (owner) {
    for (const row of rows) {
      if (generation !== epoch || deviceOffline()) break;
      if (row.learnerId !== owner || !pendingAdultNotifies(owner).some(item => item.id === row.id)) continue;
      const result = await send(row, row.id);
      if (generation !== epoch || result.delivery === "queued") break;
      if (result.delivery === "sent") sent++;
      else if (!pendingAdultNotifies(owner).some(item => item.id === row.id)) dropped++;
      else break;
    }
  }
  return { sent, dropped, kept: generation === epoch ? pendingAdultNotifies(owner).length : 0 };
}

/** Replay only the active learner's rows, in order, stopping at a transient failure. */
export function flushAdultNotifyQueue(learnerId?: string): Promise<AdultNotifyFlushResult> {
  const key = learnerId ?? "*";
  const existing = drains.get(key);
  if (existing) return existing;
  const task = drain(learnerId, generation).finally(() => {
    if (drains.get(key) === task) drains.delete(key);
  });
  drains.set(key, task);
  return task;
}
