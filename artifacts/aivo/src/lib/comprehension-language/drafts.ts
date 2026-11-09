/**
 * Local copy of in-progress task work, keyed by canonical task identity
 * (step + item key + item version + plan version). The server draft
 * (`PUT task-draft`, resumed from `taskSupport.drafts`) is the cross-device
 * truth and always wins; a local copy only bridges offline / a refresh
 * before the server has it. Drafts never carry a verdict.
 */
import type { TaskDraftRecord } from "@aivo/lesson-shell/client";
import type { TaskRef } from "./contract";

export interface DraftStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  keys(): string[];
}

export interface LoadedDraft {
  draft: Record<string, unknown>;
  stage: TaskDraftRecord["stage"];
  /** The server revision this work is based on (the next PUT's baseRevision). */
  revision: number;
  source: "server" | "local";
}

const PREFIX = "aivo.ts.draft.v1:";
const taskPrefix = (ref: TaskRef) => `${PREFIX}${ref.stepId}|${ref.itemKey}|`;

export function draftKey(ref: TaskRef, planVersion: number | null): string {
  return `${taskPrefix(ref)}${ref.itemVersion}|${planVersion ?? "na"}`;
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
        try {
          s.setItem(k, v);
        } catch {
          /* quota: local copies are best-effort */
        }
      },
      remove: (k) => s.removeItem(k),
      keys: () => Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => k != null),
    };
  } catch {
    return memoryDraftStore();
  }
}

export function loadDraft(store: DraftStore, ref: TaskRef, planVersion: number | null, server: TaskDraftRecord | null | undefined): LoadedDraft | null {
  const keep = draftKey(ref, planVersion);
  for (const k of store.keys()) if (k.startsWith(taskPrefix(ref)) && k !== keep) store.remove(k);
  if (server && server.itemKey === ref.itemKey && server.itemVersion === ref.itemVersion) {
    return { draft: server.draft, stage: server.stage, revision: server.revision, source: "server" };
  }
  const raw = store.get(keep);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<LoadedDraft>;
    if (!v || typeof v.draft !== "object" || v.draft === null) throw new Error("bad");
    return { draft: v.draft, stage: v.stage ?? null, revision: typeof v.revision === "number" ? v.revision : 0, source: "local" };
  } catch {
    store.remove(keep);
    return null;
  }
}

export function saveLocalDraft(store: DraftStore, ref: TaskRef, planVersion: number | null, value: Omit<LoadedDraft, "source">): void {
  store.set(draftKey(ref, planVersion), JSON.stringify(value));
}

export function clearDraft(store: DraftStore, ref: TaskRef, planVersion: number | null): void {
  store.remove(draftKey(ref, planVersion));
}
