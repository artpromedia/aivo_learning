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
      const res = await api.listLearnersForParent(parentId);
      if (res.status === "success") {
        const learners = (res.data as Learner[]).map((l) => ({ id: l.id, firstName: l.firstName }));
        await SecureStore.setItemAsync(
          FAMILY_KEY,
          JSON.stringify({ parentId, learners } satisfies DeviceFamily),
        );
        outcome = learners.length > 0 ? "ok" : "roster-empty";
        break;
      }
    } catch {
      /* fall through to the retry / ask-a-grown-up state */
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
  // Best-effort and last: losing the marker must never cost the family memory
  // itself, which is already written above.
  try {
    await SecureStore.setItemAsync(FAMILY_OUTCOME_KEY, outcome);
  } catch {
    /* the picker falls back to "none" */
  }
}

/** Why the device has (or lacks) a remembered family. Diagnostics only. */
export async function loadDeviceFamilyOutcome(): Promise<FamilyMemoryOutcome> {
  try {
    const raw = await SecureStore.getItemAsync(FAMILY_OUTCOME_KEY);
    if (raw === "ok" || raw === "roster-empty" || raw === "roster-unavailable") return raw;
    return "none";
  } catch {
    return "none";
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
