/**
 * Unsaved review edits kept on this phone (CONTRACT.md §1):
 * `curriculum-draft:${versionId}:${revision.id}`. A draft is always tied to
 * the revision it was typed against, so a newer saved copy can never be
 * overwritten by restoring one — the restore goes through the same
 * comparison as a 409.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DraftRevision } from "@mobile/lib/api/curriculumRevision";
import type { EditableUnit } from "./reviewModel";

export type LocalDraft = {
  v: 1;
  versionId: string;
  userId: string;
  baseRevision: DraftRevision;
  title: string;
  units: EditableUnit[];
  storedAt: string;
};

const prefix = (versionId: string) => `curriculum-draft:${versionId}:`;
export const draftKey = (versionId: string, revisionId: string) => `${prefix(versionId)}${revisionId}`;

export async function saveLocalDraft(draft: Omit<LocalDraft, "v" | "storedAt">): Promise<void> {
  try {
    const stored: LocalDraft = { ...draft, v: 1, storedAt: new Date().toISOString() };
    await AsyncStorage.setItem(draftKey(draft.versionId, draft.baseRevision.id), JSON.stringify(stored));
  } catch {
    /* Storage full or unavailable: the on-screen draft is still intact. */
  }
}

function parseDraft(raw: string | null, versionId: string): LocalDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<LocalDraft> | null;
    if (!d || d.v !== 1 || d.versionId !== versionId || typeof d.userId !== "string") return null;
    const rev = d.baseRevision;
    if (!rev || typeof rev.id !== "string" || typeof rev.number !== "number") return null;
    if (typeof d.title !== "string" || !Array.isArray(d.units) || typeof d.storedAt !== "string") return null;
    return d as LocalDraft;
  } catch {
    return null;
  }
}

/** The newest draft this user left for the version, or null. */
export async function findLocalDraft(versionId: string, userId: string): Promise<LocalDraft | null> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix(versionId)));
    let newest: LocalDraft | null = null;
    for (const key of keys) {
      const draft = parseDraft(await AsyncStorage.getItem(key), versionId);
      if (!draft || draft.userId !== userId) continue;
      if (!newest || draft.storedAt > newest.storedAt) newest = draft;
    }
    return newest;
  } catch {
    return null;
  }
}

export async function clearLocalDrafts(versionId: string): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix(versionId)));
    await Promise.all(keys.map((k) => AsyncStorage.removeItem(k)));
  } catch {
    /* Nothing to clear, or storage unavailable. */
  }
}
