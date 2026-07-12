/**
 * Device family memory — the honest replacement for the login screen's old
 * hardcoded demo parent ("sarah").
 *
 * The learner profile picker on the sign-in screen runs while nobody is
 * authenticated, so it cannot ask the server who this family's learners are.
 * Instead, a successful PARENT sign-in on this device remembers the family
 * (parent id + learner display list) in expo-secure-store; the picker renders
 * from that device-local memory, and each tap still goes through the real
 * server-side PIN verification (identity-svc pin-login) — the cache grants
 * nothing by itself. No remembered family → the picker honestly asks a
 * grown-up to sign in first.
 */
import * as SecureStore from "expo-secure-store";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";

const FAMILY_KEY = "aivo.deviceFamily";

export interface DeviceFamily {
  parentId: string;
  learners: { id: string; firstName: string }[];
}

/** Remember this device's family after a parent sign-in (best-effort: a
 *  failed learner fetch or storage write just leaves the picker empty). */
export async function rememberDeviceFamily(parentId: string): Promise<void> {
  try {
    const res = await api.listLearnersForParent(parentId);
    if (res.status !== "success") return;
    const learners = (res.data as Learner[]).map((l) => ({ id: l.id, firstName: l.firstName }));
    await SecureStore.setItemAsync(FAMILY_KEY, JSON.stringify({ parentId, learners } satisfies DeviceFamily));
  } catch {
    /* picker falls back to its ask-a-grown-up state */
  }
}

/** The family remembered on this device, or null. */
export async function loadDeviceFamily(): Promise<DeviceFamily | null> {
  try {
    const raw = await SecureStore.getItemAsync(FAMILY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DeviceFamily;
    if (!parsed?.parentId || !Array.isArray(parsed.learners)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Forget the remembered family (e.g. "not my family" on a shared device). */
export async function clearDeviceFamily(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(FAMILY_KEY);
  } catch {
    /* ignore */
  }
}
