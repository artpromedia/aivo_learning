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
/**
 * Why the last remember attempt ended as it did. The picker's empty state is
 * identical whether the roster call FAILED or came back with no learners, and
 * on device those are opposite problems — Mobile E2E runs #90, #91 and #94 all
 * showed iOS "Ask a grown-up to sign in on this device first" with no way to
 * tell which had happened, while Android on the same build remembered fine.
 * Machine codes only; no identifiers, no copy.
 */
const FAMILY_OUTCOME_KEY = "aivo.deviceFamily.outcome";

/**
 * In-memory mirror of both keys, the same shape auth.ts already uses for the
 * access token and session provider ("best-effort, memory wins"). It exists
 * because SecureStore is not guaranteed: auth.ts survives a failing keychain
 * precisely BECAUSE it mirrors, and this module — the one place that did not —
 * is the one that loses a child their profile picker when a write fails.
 *
 * Mobile E2E made that concrete. iOS reported auth-learner-empty-none on every
 * run while Android, on the same commit, remembered fine: on iOS the marker
 * write failed too, so not even the reason survived. The adult sign-in in the
 * same flow kept working throughout — because its token was in memory.
 *
 * The mirror does not weaken anything. The picker was always device-local
 * memory of a family, it grants no access by itself, and every profile tap
 * still goes through server-side PIN verification. It simply means a keychain
 * that refuses a write no longer silently costs the whole family.
 */
let memoryFamily: DeviceFamily | null = null;
let memoryOutcome: FamilyMemoryOutcome = "none";

export type FamilyMemoryOutcome =
  /** Roster read succeeded and had at least one learner. */
  | "ok"
  /** Roster read succeeded and this parent genuinely has no learners. */
  | "roster-empty"
  /** Every attempt failed (network, 5xx, storage) — the family is unknown. */
  | "roster-unavailable"
  /** No parent has signed in on this device yet. */
  | "none";

export interface DeviceFamily {
  parentId: string;
  learners: { id: string; firstName: string }[];
}

/** Remember this device's family after a parent sign-in (best-effort: a
 *  failed learner fetch or storage write just leaves the picker empty). */
export async function rememberDeviceFamily(parentId: string): Promise<void> {
  // The roster read gates the write, so a single blip used to cost the whole
  // family memory SILENTLY: the parent signs in, the fetch fails, and the
  // next learner sees "ask a grown-up" with nothing to explain it. Retry
  // twice before giving up — this read happens once per parent sign-in, so
  // the cost of patience is nil and the cost of losing it is a child locked
  // out of their own device. (Mobile E2E: iOS reached auth-learner-empty
  // this way while Android, on the same build, remembered fine.)
  let outcome: FamilyMemoryOutcome = "roster-unavailable";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await api.listLearnersForParent(parentId, { authoritative: true });
      if (res.status === "success") {
        const learners = (res.data as Learner[]).map((l) => ({ id: l.id, firstName: l.firstName }));
        const family: DeviceFamily = { parentId, learners };
        // Memory FIRST, so a refusing keychain cannot cost the picker the
        // family it just fetched — the roster read is the expensive part and
        // it has already succeeded by this point.
        memoryFamily = family;
        outcome = learners.length > 0 ? "ok" : "roster-empty";
        try {
          await SecureStore.setItemAsync(FAMILY_KEY, JSON.stringify(family));
        } catch {
          /* durability only: this session still has the family in memory */
        }
        break;
      }
    } catch {
      /* fall through to the retry / ask-a-grown-up state */
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
  memoryOutcome = outcome;
  try {
    await SecureStore.setItemAsync(FAMILY_OUTCOME_KEY, outcome);
  } catch {
    /* the marker is diagnostics; memory still knows why */
  }
}

/** RT-02: store a roster the caller already read (parent home, onboarding)
 *  without a second fetch, so a learner added after sign-in is on the picker. */
export async function storeDeviceFamily(parentId: string, learners: readonly { id: string; firstName: string }[]): Promise<void> {
  if (!parentId) return;
  const family: DeviceFamily = { parentId, learners: learners.map((l) => ({ id: l.id, firstName: l.firstName })) };
  memoryFamily = family;
  memoryOutcome = family.learners.length > 0 ? "ok" : "roster-empty";
  try {
    await SecureStore.setItemAsync(FAMILY_KEY, JSON.stringify(family));
    await SecureStore.setItemAsync(FAMILY_OUTCOME_KEY, memoryOutcome);
  } catch {
    /* durability only: this session still has the family in memory */
  }
}

/** Why the device has (or lacks) a remembered family. Diagnostics only. */
export async function loadDeviceFamilyOutcome(): Promise<FamilyMemoryOutcome> {
  try {
    const raw = await SecureStore.getItemAsync(FAMILY_OUTCOME_KEY);
    if (raw === "ok" || raw === "roster-empty" || raw === "roster-unavailable") return raw;
  } catch {
    /* fall through to the mirror */
  }
  return memoryOutcome;
}

/** The family remembered on this device, or null. */
export async function loadDeviceFamily(): Promise<DeviceFamily | null> {
  try {
    const raw = await SecureStore.getItemAsync(FAMILY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DeviceFamily;
      if (parsed?.parentId && Array.isArray(parsed.learners)) return parsed;
    }
  } catch {
    /* fall through to the mirror */
  }
  // Stored copy absent or unreadable — this session may still know.
  return memoryFamily;
}

/** Forget the remembered family (e.g. "not my family" on a shared device). */
export async function clearDeviceFamily(): Promise<void> {
  memoryFamily = null;
  memoryOutcome = "none";
  try {
    await SecureStore.deleteItemAsync(FAMILY_KEY);
    await SecureStore.deleteItemAsync(FAMILY_OUTCOME_KEY);
  } catch {
    /* memory is already cleared, which is what this session reads */
  }
}

const PAIRED_PARENT_KEY = "aivo.family.pairedParent";

/** Launch must distinguish a missing pairing from a failed or mismatched read. */
export async function resolveLaunchFamily(): Promise<DeviceFamily | null> {
  const parent = await SecureStore.getItemAsync(PAIRED_PARENT_KEY);
  if (!parent) return null;
  const family = memoryFamily?.parentId === parent ? memoryFamily : await loadDeviceFamily();
  if (family?.parentId !== parent || !Array.isArray(family.learners) ||
      family.learners.some(l => !l || !l.id || typeof l.firstName !== "string")) throw new Error("family-unavailable");
  return family.learners.length ? family : null;
}

export async function pairedDeviceFamily(): Promise<DeviceFamily | null> {
  const [parent, family] = await Promise.all([
    SecureStore.getItemAsync(PAIRED_PARENT_KEY).catch(() => null), loadDeviceFamily(),
  ]);
  return parent && family?.parentId === parent && family.learners.length ? family : null;
}

export async function pairFamilyDevice(parentId: string): Promise<boolean> {
  await rememberDeviceFamily(parentId);
  const family = await loadDeviceFamily();
  if (memoryOutcome !== "ok" || !family?.learners.length || family.parentId !== parentId) return false;
  await SecureStore.setItemAsync(PAIRED_PARENT_KEY, parentId);
  return true;
}

export async function unpairFamilyDevice(): Promise<void> {
  await SecureStore.deleteItemAsync(PAIRED_PARENT_KEY);
  await clearDeviceFamily();
}
