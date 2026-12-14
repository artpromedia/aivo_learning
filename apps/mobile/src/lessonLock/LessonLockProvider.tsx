/**
 * LessonLockProvider — the AIVO Pad LEGACY (protocol v1) delegate of the
 * AIVO Focus engine. It wires the pure LessonLockController to the device:
 * enrollment credentials, the /api/devices/** v1 endpoints (device-token
 * auth), the native Lock Task module, a durable offline queue, policy
 * pull-sync, and the AppState watchdog.
 *
 * GENERALIZATION NOTE (AIVO Focus): screens no longer call useLessonLock
 * directly — the ONE protected-session adapter
 * (@mobile/focus/useProtectedSession) delegates into this provider for the
 * tutor-stage session types, so the Pad's v1 behavior (engage-first,
 * offline pair-cancel, unlockOn semantics, teacher override, and honest
 * mode-specific pill copy for lock_task, screen_pinning, and unavailable) is
 * preserved while the v2 Focus session machine runs alongside. The root
 * FocusDeviceAgentProvider syncs BOTH protocols: v1 /api/devices/sync here
 * (Pad policy + lock-session echo) and v2 /api/devices/focus/sync in the
 * agent. A server-verified teacher override here also notifies the focus engine
 * so the v2 session settles as an adult release instead of believing protection
 * still holds.
 *
 *  - Policy sync: on mount and every foreground, POST /api/devices/sync with
 *    the stored per-scope policy versions; the diff is applied to SecureStore
 *    and the active lock_session is reconciled (a console override unlocks the
 *    Pad here; a rebooted Pad re-engages here).
 *  - Offline: lock-session start/complete events queue in a dedicated
 *    OfflineOutbox (device-token auth) and flush on foreground — the same
 *    honest pattern the lesson-shell completion uses. maxOfflineDays comes
 *    from the synced policy: past it, sync failures surface as stale-policy
 *    (the lock still fails SAFE — it engages from the cached policy).
 *  - Watchdog: any AppState transition to 'active' while a session is locked
 *    re-engages the native lock.
 *  - Status & override UI: while locked or pinned, a discreet pill renders
 *    with mode-specific copy and opens the teacher-passcode prompt →
 *    POST /api/devices/lock-sessions/:id/override (server-verified only);
 *    while unavailable, a non-interactive status badge renders with no
 *    override prompt.
 *
 * On unenrolled devices (no aivo.device.* credentials) everything here is a
 * no-op and no UI renders — Lesson Lock is an AIVO Pad / managed-device
 * feature, and the app must not pretend otherwise.
 */
import * as React from "react";
import { AppState, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { OfflineOutbox } from "@/lib/offline/offlineOutbox";
import { readJson, writeJson } from "@/lib/offline/storage";
import { apiUrl } from "@/lib/api/wire/base";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { isLessonLockNativeAvailable, startLessonLock, stopLessonLock } from "../../modules/lesson-lock";
import {
  LessonLockController,
  type LessonLockPolicy,
  type LockStateSnapshot,
  type OverrideResult,
  type StartResult,
} from "./lessonLockController";
import { loadDeviceCredentials, type DeviceCredentials } from "./deviceEnrollment";
import { autoEnroll } from "./enrollment";
import { useFocusExternalReleaseNotifier } from "@mobile/focus/FocusDeviceAgentProvider";
import { boundFetch } from "../lib/boundFetch";

const POLICY_STATE_KEY = "@aivo/lesson-lock-policy";
const OUTBOX_KEY = "@aivo/lesson-lock-outbox";
const DLQ_KEY = "@aivo/lesson-lock-dlq";

interface StoredPolicyState {
  versions: Record<string, number>;
  lessonLock: LessonLockPolicy | null;
  syncedAt: number;
}

interface LessonLockContextValue {
  /** Snapshot of the lock state (phase, mode, lessonRef, sessionId). */
  lock: LockStateSnapshot;
  /** True when this device is enrolled AND the synced policy enables Lesson Lock. */
  enabled: boolean;
  beginLesson(learnerId: string, lessonRef: string): Promise<boolean>;
  completeLesson(): Promise<void>;
  endSession(): Promise<"released" | "kept">;
  requestOverride(passcode: string): Promise<OverrideResult>;
}

const IDLE: LockStateSnapshot = { phase: "idle", mode: null, lessonRef: null, learnerId: null, sessionId: null };
const noop = async () => false as const;
const LessonLockContext = React.createContext<LessonLockContextValue>({
  lock: IDLE,
  enabled: false,
  beginLesson: noop,
  completeLesson: async () => {},
  endSession: async () => "released",
  requestOverride: async () => "not_locked",
});

export function useLessonLock(): LessonLockContextValue {
  return React.useContext(LessonLockContext);
}

// ---------------------------------------------------------------------------
// Device-authenticated API calls (Bearer <enrollToken> — NOT the user session)
// ---------------------------------------------------------------------------

async function deviceFetch(creds: DeviceCredentials, path: string, body: unknown): Promise<{ status: number; json: unknown } | null> {
  try {
    const res = await fetch(apiUrl(path), {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${creds.enrollToken}` },
      body: JSON.stringify(body),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch {
    return null; // offline / unreachable
  }
}

interface SyncResponse {
  policies: { action: "add" | "update" | "remove"; scope: string; version: number; config?: { lessonLock?: LessonLockPolicy } }[];
  lockSession: { id: string; lessonRef: string; learnerId: string } | null;
}

/**
 * Decision D8: an Android binary without the Lesson Lock module (the Play Store
 * build) is not an AIVO Pad. It never self-enrolls, syncs lock policy or runs
 * the lock watchdog, so the provider stays idle and `enabled` stays false. iOS
 * has no module either but keeps the in-app session gate driven by server
 * policy, so it is not affected.
 */
export function androidWithoutLessonLock(os: string = Platform.OS, nativeAvailable = isLessonLockNativeAvailable()): boolean {
  return os === "android" && !nativeAvailable;
}

export function LessonLockProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations("learner.lessonLock");
  const notifyFocusRelease = useFocusExternalReleaseNotifier();
  const [creds, setCreds] = React.useState<DeviceCredentials | null>(null);
  const [lock, setLock] = React.useState<LockStateSnapshot>(IDLE);
  const [policy, setPolicy] = React.useState<LessonLockPolicy | null>(null);
  const [promptVisible, setPromptVisible] = React.useState(false);

  const policyRef = React.useRef<LessonLockPolicy | null>(null);
  policyRef.current = policy;
  const credsRef = React.useRef<DeviceCredentials | null>(null);
  credsRef.current = creds;

  const outbox = React.useMemo(() => new OfflineOutbox(secureKeyValueStore, OUTBOX_KEY, DLQ_KEY), []);

  const controller = React.useMemo(
    () =>
      new LessonLockController({
        policy: () => policyRef.current,
        native: {
          engage: () => startLessonLock(),
          release: () => stopLessonLock(),
        },
        api: {
          async startSession(learnerId, lessonRef): Promise<StartResult> {
            const c = credsRef.current;
            if (!c) return { ok: false, transient: false };
            const res = await deviceFetch(c, "/api/devices/lock-sessions", { deviceId: c.deviceId, learnerId, lessonRef });
            if (!res) return { ok: false, transient: true };
            const data = (res.json as { data?: { session?: { id?: string } } } | null)?.data;
            if (res.status === 200 && data?.session?.id) return { ok: true, sessionId: data.session.id };
            return { ok: false, transient: res.status >= 500 || res.status === 429 };
          },
          async completeSession(sessionId) {
            const c = credsRef.current;
            if (!c) return { ok: false, transient: false };
            const res = await deviceFetch(c, `/api/devices/lock-sessions/${encodeURIComponent(sessionId)}/complete`, { deviceId: c.deviceId });
            if (!res) return { ok: false, transient: true };
            return { ok: res.status === 200, transient: res.status >= 500 || res.status === 429 };
          },
          async overrideSession(sessionId, passcode) {
            const c = credsRef.current;
            if (!c) return "offline";
            const res = await deviceFetch(c, `/api/devices/lock-sessions/${encodeURIComponent(sessionId)}/override`, { deviceId: c.deviceId, passcode });
            if (!res) return "offline";
            if (res.status === 200) return "released";
            if (res.status === 403 || res.status === 400) return "denied";
            return "offline";
          },
        },
        queue: {
          async enqueueStart(learnerId, lessonRef) {
            const c = credsRef.current;
            if (!c) return;
            await outbox.enqueue({
              id: `lessonlock-start:${lessonRef}`,
              kind: "lessonlock.start",
              endpoint: "/api/devices/lock-sessions",
              method: "POST",
              body: { deviceId: c.deviceId, learnerId, lessonRef },
            });
          },
          async enqueueComplete(sessionId) {
            const c = credsRef.current;
            if (!c) return;
            await outbox.enqueue({
              id: `lessonlock-complete:${sessionId}`,
              kind: "lessonlock.complete",
              endpoint: `/api/devices/lock-sessions/${encodeURIComponent(sessionId)}/complete`,
              method: "POST",
              body: { deviceId: c.deviceId },
            });
          },
          cancelStart: (lessonRef) => outbox.remove(`lessonlock-start:${lessonRef}`),
        },
        onChange: setLock,
      }),
    [outbox],
  );

  /** Pull-sync: apply the policy diff, persist versions, reconcile the lock. */
  const sync = React.useCallback(async () => {
    const c = credsRef.current;
    if (!c) return;
    // Drain queued lock events first so the server's lockSession echo is fresh.
    await outbox.flush({ fetchFn: boundFetch, apiBase: apiUrl(""), authHeader: `Bearer ${c.enrollToken}` }).catch(() => {});
    const stored = await readJson<StoredPolicyState>(secureKeyValueStore, POLICY_STATE_KEY, { versions: {}, lessonLock: null, syncedAt: 0 });
    const res = await deviceFetch(c, "/api/devices/sync", { deviceId: c.deviceId, policyVersions: stored.versions });
    if (!res || res.status !== 200) return; // offline → keep cached policy (fail safe)
    const data = (res.json as { data?: SyncResponse } | null)?.data;
    if (!data) return;
    const versions = { ...stored.versions };
    let lessonLock = stored.lessonLock;
    for (const action of data.policies) {
      if (action.action === "remove") {
        delete versions[action.scope];
        continue;
      }
      versions[action.scope] = action.version;
      if (action.config?.lessonLock) lessonLock = action.config.lessonLock;
    }
    await writeJson(secureKeyValueStore, POLICY_STATE_KEY, { versions, lessonLock, syncedAt: Date.now() } satisfies StoredPolicyState);
    setPolicy(lessonLock);
    policyRef.current = lessonLock;
    await controller.adoptServerSession(data.lockSession);
  }, [controller, outbox]);

  // Boot: load enrollment + cached policy, then sync. On a factory-fresh
  // device-owner build (QR provisioning) there are no credentials yet but the
  // admin extras carry a one-time enrollment code — redeem it first, so the
  // Pad self-enrolls on first launch without any human input.
  React.useEffect(() => {
    if (androidWithoutLessonLock()) return;
    let cancelled = false;
    (async () => {
      let loaded = await loadDeviceCredentials();
      if (!loaded) {
        const outcome = await autoEnroll();
        if (outcome === "enrolled") loaded = await loadDeviceCredentials();
      }
      if (cancelled) return;
      setCreds(loaded);
      credsRef.current = loaded;
      if (!loaded) return;
      const stored = await readJson<StoredPolicyState>(secureKeyValueStore, POLICY_STATE_KEY, { versions: {}, lessonLock: null, syncedAt: 0 });
      if (cancelled) return;
      setPolicy(stored.lessonLock);
      policyRef.current = stored.lessonLock;
      await sync();
    })();
    return () => {
      cancelled = true;
    };
  }, [sync]);

  // Foreground watchdog: re-engage the lock and re-sync policy/lock state.
  React.useEffect(() => {
    if (androidWithoutLessonLock()) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void controller.reEngage();
      void sync();
    });
    return () => sub.remove();
  }, [controller, sync]);

  // Server-verified override releases the device NATIVELY through the v1
  // controller; the focus engine must settle its v2 session as an adult
  // release rather than believing protection still holds.
  const requestOverride = React.useCallback(
    async (passcode: string): Promise<OverrideResult> => {
      const res = await controller.requestOverride(passcode);
      if (res === "released") notifyFocusRelease();
      return res;
    },
    [controller, notifyFocusRelease],
  );

  const value = React.useMemo<LessonLockContextValue>(
    () => ({
      lock,
      enabled: Boolean(creds && policy?.enabled),
      beginLesson: (learnerId, lessonRef) => controller.beginLesson(learnerId, lessonRef),
      completeLesson: () => controller.completeLesson(),
      endSession: () => controller.endSession(),
      requestOverride,
    }),
    [lock, creds, policy, controller, requestOverride],
  );

  const presentation = lessonLockPresentation(lock.phase, lock.mode);

  return (
    <LessonLockContext.Provider value={value}>
      {children}
      {presentation ? (
        presentation.allowOverride ? (
          <Pressable
            testID="lesson-lock-pill"
            onPress={() => setPromptVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={t(presentation.pillA11yKey as never)}
            style={s.pill}
          >
            <Text style={s.pillText}>{presentation.icon ? `${presentation.icon} ` : ""}{t(presentation.pillKey as never)}</Text>
          </Pressable>
        ) : (
          <View
            testID="lesson-lock-unavailable"
            accessibilityRole="text"
            style={[s.pill, s.unavailablePill]}
          >
            <Text style={s.pillText}>{t(presentation.pillKey as never)}</Text>
          </View>
        )
      ) : null}
      <OverridePrompt
        visible={promptVisible && Boolean(presentation?.allowOverride)}
        bodyKey={presentation?.modalBodyKey ?? "modalBody"}
        onClose={() => setPromptVisible(false)}
        onSubmit={requestOverride}
      />
    </LessonLockContext.Provider>
  );
}

export interface LessonLockPresentation {
  pillKey: "pill" | "pinnedPill" | "unavailablePill";
  pillA11yKey: "pillA11y" | "pinnedPillA11y" | "unavailablePill";
  modalBodyKey: "modalBody" | "pinnedModalBody" | null;
  icon: string | null;
  allowOverride: boolean;
}

/**
 * Pure presentation mapping (F14 / FD-04):
 *  - `locked` + `lock_task` → "Lesson Lock on" (device locked to Aivo)
 *  - `pinned` + `screen_pinning` → "Screen pinned" (never claims device lock)
 *  - `unavailable` → "Device lock unavailable" (non-interactive, never claims lock)
 *  - `idle` → nothing rendered
 */
export function lessonLockPresentation(
  phase: LockStateSnapshot["phase"],
  mode: LockStateSnapshot["mode"],
): LessonLockPresentation | null {
  if (phase === "idle") return null;
  if (phase === "locked" && mode === "lock_task") {
    return {
      pillKey: "pill",
      pillA11yKey: "pillA11y",
      modalBodyKey: "modalBody",
      icon: "🔒",
      allowOverride: true,
    };
  }
  if (phase === "pinned" && mode === "screen_pinning") {
    return {
      pillKey: "pinnedPill",
      pillA11yKey: "pinnedPillA11y",
      modalBodyKey: "pinnedModalBody",
      icon: null,
      allowOverride: true,
    };
  }
  return {
    pillKey: "unavailablePill",
    pillA11yKey: "unavailablePill",
    modalBodyKey: null,
    icon: null,
    allowOverride: false,
  };
}

/** Teacher-passcode prompt. Verification is server-side; offline is refused honestly. */
function OverridePrompt({
  visible,
  bodyKey,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  bodyKey: "modalBody" | "pinnedModalBody";
  onClose: () => void;
  onSubmit: (passcode: string) => Promise<OverrideResult>;
}) {
  const t = useTranslations("learner.lessonLock");
  const [passcode, setPasscode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const close = () => {
    setPasscode("");
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (busy || passcode.length === 0) return;
    setBusy(true);
    try {
      const res = await onSubmit(passcode);
      if (res === "released" || res === "not_locked") {
        close();
      } else {
        setError(res === "denied" ? t("denied") : t("offline"));
        setPasscode("");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={s.backdrop}>
        <View style={s.card}>
          <Text style={s.title}>{t("modalTitle")}</Text>
          <Text style={s.body}>{t(bodyKey as never)}</Text>
          <TextInput
            value={passcode}
            onChangeText={(v) => {
              setPasscode(v);
              setError(null);
            }}
            secureTextEntry
            keyboardType="number-pad"
            placeholder={t("placeholder")}
            placeholderTextColor={C.muted}
            style={s.input}
            accessibilityLabel={t("placeholder")}
          />
          {error ? (
            <Text style={s.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <View style={s.row}>
            <Pressable onPress={close} accessibilityRole="button" style={s.cancelBtn}>
              <Text style={s.cancelText}>{t("cancel")}</Text>
            </Pressable>
            <Pressable onPress={submit} accessibilityRole="button" disabled={busy} style={[s.unlockBtn, busy && { opacity: 0.6 }]}>
              <Text style={s.unlockText}>{t("unlock")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  pill: {
    position: "absolute",
    bottom: 18,
    right: 14,
    backgroundColor: C.slateInk,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    ...shadow(4),
  },
  unavailablePill: {
    backgroundColor: C.slateInkMid,
  },
  pillText: { color: C.white, fontWeight: "800", fontSize: 12.5 },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)", alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 360, backgroundColor: C.card, borderRadius: RADIUS.lg, padding: 20, ...shadow(6) },
  title: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 19, color: C.ink },
  body: { marginTop: 6, fontFamily: FONT.body, fontWeight: "600", color: C.muted, lineHeight: 20 },
  input: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    letterSpacing: 4,
    color: C.ink,
  },
  error: { marginTop: 8, color: C.dangerInkDeep, fontWeight: "700", fontSize: 13 },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 16 },
  cancelBtn: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10 },
  cancelText: { fontWeight: "800", color: C.muted },
  unlockBtn: { backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 16, paddingVertical: 10 },
  unlockText: { fontWeight: "800", color: C.white },
});
