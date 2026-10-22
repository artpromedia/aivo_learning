/**
 * Draft persistence for in-progress learner work, keyed by canonical task
 * identity (task + item version + plan revision). The server's `savedWork`
 * is the cross-device truth and always wins; a local draft only bridges a
 * refresh before the server has the work. Drafts never carry a verdict.
 */
import type { TaskIdentity } from "./contract";

export interface DraftStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  keys(): string[];
}

const PREFIX = "aivo.cl.draft.v1:";

export function draftKey(task: TaskIdentity): string {
  return `${PREFIX}${task.taskId}:${task.itemVersion}:${task.planRevision}`;
}

export function memoryDraftStore(): DraftStore {
  const m = new Map<string, string>();
  return {
    get: (k) => m.get(k) ?? null,
    set: (k, v) => void m.set(k, v),
    remove: (k) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}

/** Web: sessionStorage (scoped to the tab/sign-in, cleared on sign-out). */
export function browserDraftStore(): DraftStore {
  try {
    const s = typeof window !== "undefined" ? window.sessionStorage : null;
    if (!s) return memoryDraftStore();
    return {
      get: (k) => s.getItem(k),
      set: (k, v) => {
        try { s.setItem(k, v); } catch { /* quota: drafts are best-effort */ }
      },
      remove: (k) => s.removeItem(k),
      keys: () => Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => k != null),
    };
  } catch {
    return memoryDraftStore();
  }
}

export function loadDraft<T>(store: DraftStore, task: TaskIdentity, serverSaved: T | null): T | null {
  // Any draft from an older plan revision / item version of this task is stale.
  const keep = draftKey(task);
  for (const k of store.keys()) {
    if (k.startsWith(`${PREFIX}${task.taskId}:`) && k !== keep) store.remove(k);
  }
  if (serverSaved != null) return serverSaved;
  const raw = store.get(keep);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    store.remove(keep);
    return null;
  }
}

export function saveDraft(store: DraftStore, task: TaskIdentity, work: unknown): void {
  store.set(draftKey(task), JSON.stringify(work));
}

export function clearDraft(store: DraftStore, task: TaskIdentity): void {
  store.remove(draftKey(task));
}
