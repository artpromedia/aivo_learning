/**
 * Last-learner device memory (design contract 05).
 *
 * A parent with several learners lands straight in the learner space they
 * used last on THIS device instead of re-answering the chooser every time.
 * Storage discipline:
 *   - key `aivo_ctx:{adult AIVO UUID}` in localStorage, value IDs ONLY
 *     ({learnerId, tenantId, savedAt}) — never a learner name;
 *   - written on an explicit choice, cleared on "Switch learner";
 *   - convenience, never authorization: callers may only act on it when the
 *     remembered learner is still in the FRESH exchange's authorized set
 *     (revocation wins instantly), and multi-ROLE is never auto-restored.
 *
 * Every storage access is guarded: SSR has no window, and browsers can block
 * or throw on storage access entirely — memory then simply doesn't exist.
 */

export interface ContextMemory {
  learnerId: string;
  tenantId: string | null;
  savedAt: number;
}

/** One-shot arrival-note payload (sessionStorage, cleared on first read). */
export interface RestoredNote {
  learnerId: string;
  learnerName: string;
}

const MEMORY_PREFIX = "aivo_ctx:";
const RESTORED_KEY = "aivo_ctx_restored";

function memoryKey(adultUserId: string): string {
  return `${MEMORY_PREFIX}${adultUserId}`;
}

export function readContextMemory(adultUserId: string): ContextMemory | null {
  if (!adultUserId) return null;
  try {
    const raw = window.localStorage.getItem(memoryKey(adultUserId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) return null;
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.learnerId !== "string" || rec.learnerId.length === 0) return null;
    return {
      learnerId: rec.learnerId,
      tenantId: typeof rec.tenantId === "string" ? rec.tenantId : null,
      savedAt: typeof rec.savedAt === "number" && Number.isFinite(rec.savedAt) ? rec.savedAt : 0,
    };
  } catch {
    return null;
  }
}

export function writeContextMemory(
  adultUserId: string,
  value: { learnerId: string; tenantId: string | null },
): void {
  if (!adultUserId || !value.learnerId) return;
  try {
    window.localStorage.setItem(
      memoryKey(adultUserId),
      JSON.stringify({ learnerId: value.learnerId, tenantId: value.tenantId, savedAt: Date.now() }),
    );
  } catch {
    // Blocked storage = no memory; the chooser simply shows next time.
  }
}

export function clearContextMemory(adultUserId: string): void {
  if (!adultUserId) return;
  try {
    window.localStorage.removeItem(memoryKey(adultUserId));
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

/**
 * Stash the arrival-note payload for the destination page. sessionStorage on
 * purpose: per-tab, one navigation's worth of state — the name shown in the
 * note never touches the persistent device memory.
 */
export function writeRestoredNote(note: RestoredNote): void {
  try {
    window.sessionStorage.setItem(RESTORED_KEY, JSON.stringify(note));
  } catch {
    // No storage → no arrival note; the restore itself already happened.
  }
}

/** Read AND clear the arrival-note flag — the note renders exactly once. */
export function readAndClearRestoredNote(): RestoredNote | null {
  try {
    const raw = window.sessionStorage.getItem(RESTORED_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(RESTORED_KEY);
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) return null;
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.learnerId !== "string" || typeof rec.learnerName !== "string") return null;
    return { learnerId: rec.learnerId, learnerName: rec.learnerName };
  } catch {
    return null;
  }
}
