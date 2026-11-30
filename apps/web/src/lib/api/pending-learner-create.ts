/**
 * The add-learner save whose outcome is unknown, kept where a reload can find
 * it.
 *
 * identity-svc dedupes a learner create on its operation key, and
 * submitLearnerCreate (./learner-create-operation.ts) keeps the key and the
 * exact body of a save whose answer was lost, so the retry adopts the learner
 * instead of creating a second one. That record lived only in memory: after a
 * reload, or after the app was closed and reopened, the retry carried a new
 * key and the same child was created twice.
 *
 * The record is now also written to storage that survives a reload: the tab's
 * sessionStorage on web, the app's persisted onboarding state on native. It
 * is removed when the save is confirmed or refused for certain, when the
 * parent leaves the form, and after a day. After a reload the form is empty,
 * so what the parent types next may be another child: a restored record is
 * reused only for the same child (isSameUnsavedChild), never matched on the
 * server by name or date of birth.
 *
 * The stored body is the one first sent, unchanged: the server compares a
 * hash of it, and a retry with the same key and another body is a 409. It
 * holds what the parent typed (the child's first name and date of birth), so
 * it is kept only while the outcome is unknown, only in storage private to
 * the tab or to the signed-in guardian on the device, and never logged.
 *
 * A tab outlives a sign-in. The web record is therefore also removed whenever
 * the account in the tab ends or is switched (clearSessionPendingLearnerCreate,
 * called by every web sign-out): the next person to use the tab must not find
 * the previous account's child in it. On native the key carries the
 * guardian's id, so another account never reads it.
 *
 * Pure and free of runtime imports, so the native suites can load it under
 * `node --experimental-strip-types --test`.
 */
import type { CreateLearnerBody, PendingLearnerCreate } from "./learner-create-operation";

/** A save whose outcome is still unknown after this long is an abandoned draft. */
export const PENDING_LEARNER_CREATE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Web: one record per tab (sessionStorage). */
export const PENDING_LEARNER_CREATE_SESSION_KEY = "aivo.onboarding.pending-learner-create";

/** The shape the BFF and identity-svc accept for an operation key. */
const OPERATION_KEY = /^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/;
/** Every field a create body can carry, in the order createLearner declares them. */
const BODY_FIELDS = ["firstName", "lastName", "grade", "iep", "zipCode", "country", "region", "dateOfBirth", "schoolingMode"] as const;
/** A record stamped later than this past "now" comes from a clock that has since been set back. */
const CLOCK_SKEW_MS = 60_000;

export function serializePendingLearnerCreate(pending: PendingLearnerCreate, now: number = Date.now()): string {
  return JSON.stringify({ v: 1, key: pending.key, body: pending.body, savedAt: now });
}

/**
 * Read a stored record. Anything malformed, expired or from another version
 * restores nothing, and the save then starts from a new key as it always did.
 */
export function parsePendingLearnerCreate(raw: string | null | undefined, now: number = Date.now()): PendingLearnerCreate | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const rec = parsed as Record<string, unknown>;
    if (rec.v !== 1 || typeof rec.key !== "string" || !OPERATION_KEY.test(rec.key)) return null;
    if (typeof rec.savedAt !== "number" || !Number.isFinite(rec.savedAt)) return null;
    if (now - rec.savedAt > PENDING_LEARNER_CREATE_MAX_AGE_MS || rec.savedAt - now > CLOCK_SKEW_MS) return null;
    if (!rec.body || typeof rec.body !== "object") return null;
    const stored = rec.body as Record<string, unknown>;
    // Rebuilt in the stored order: the replayed body must serialize exactly as it first did.
    const body: Record<string, string | boolean> = {};
    for (const [field, value] of Object.entries(stored)) {
      if (field === "allowDuplicate" && value === true) { body[field] = true; continue; }
      if (!(BODY_FIELDS as readonly string[]).includes(field)) continue;
      if (typeof value !== "string") return null;
      body[field] = value;
    }
    if (typeof body.firstName !== "string" || !body.firstName.trim()) return null;
    return { key: rec.key, body: body as unknown as CreateLearnerBody, restored: true };
  } catch {
    return null;
  }
}

const sameText = (a: string | undefined, b: string | undefined) =>
  (a ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase() ===
  (b ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Whether two drafts are the same unsaved child: the same name and the same
 * date of birth. The grade, the IEP answer and the place can differ (the
 * parent retyped the form); those are written as corrections after the
 * replay. Without a date of birth on both drafts the answer is no: a first
 * name alone must never merge two children.
 */
export function isSameUnsavedChild(a: CreateLearnerBody, b: CreateLearnerBody): boolean {
  if (!a.dateOfBirth || !b.dateOfBirth || a.dateOfBirth !== b.dateOfBirth) return false;
  return sameText(a.firstName, b.firstName) && sameText(a.lastName, b.lastName);
}

function tabStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try {
    return (globalThis as { sessionStorage?: Storage }).sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Web: the record this tab holds, or null. Storage that is missing or refuses never breaks the save. */
export function readSessionPendingLearnerCreate(now: number = Date.now()): PendingLearnerCreate | null {
  const storage = tabStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(PENDING_LEARNER_CREATE_SESSION_KEY);
    const pending = parsePendingLearnerCreate(raw, now);
    if (raw && !pending) storage.removeItem(PENDING_LEARNER_CREATE_SESSION_KEY);
    return pending;
  } catch {
    return null;
  }
}

/** Web: keep the pending save for this tab, or remove it when there is none. */
export function writeSessionPendingLearnerCreate(pending: PendingLearnerCreate | null, now: number = Date.now()): void {
  const storage = tabStorage();
  if (!storage) return;
  try {
    if (pending) storage.setItem(PENDING_LEARNER_CREATE_SESSION_KEY, serializePendingLearnerCreate(pending, now));
    else storage.removeItem(PENDING_LEARNER_CREATE_SESSION_KEY);
  } catch {
    /* persistence only narrows a rare duplicate; it never blocks the save */
  }
}

/**
 * Web: forget the pending save because the account in this tab is ending
 * (sign-out, or signing out to use another account). Synchronous, so it has
 * run before the navigation that follows a sign-out.
 */
export function clearSessionPendingLearnerCreate(): void {
  writeSessionPendingLearnerCreate(null);
}
