import { useLessonCountdownHidden } from "@mobile/lib/studioSlices/lessonTiming";
import * as React from "react";
import { View, Pressable, Modal, StyleSheet, AppState as RNAppState } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useTranslations, useLocale } from "@mobile/i18n";
import { useFocusAgent, useFocusSession } from "@mobile/focus/FocusDeviceAgentProvider";
import { useApp } from "@mobile/AppContext";
import { ScanControlBar, ScanModalScope, ScanTarget } from "@mobile/components/SwitchScan";
import * as api from "@/lib/api";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import {
  deviceOffline,
  flushAdultNotifyQueue,
  formatDeliveredToNames,
  notifyMyAdult,
  pendingAdultNotifies,
  type AdultNotifyDelivery,
  type AdultNotifyRecipient,
} from "@/lib/api/learner-notify";
import {
  FOCUS_SCOPE_DETAIL_KEYS,
  focusChipLabelKey,
  focusScopeIsClaimable,
  focusStateChangeReason,
  focusStateChip,
  learnerFocusView,
  type LearnerFocusScope,
  type LearnerFocusState,
  type LearnerFocusView,
} from "@mobile/focusLearnerView";

/**
 * Learner-facing Focus chrome (redesign D8, board 3g), mounted inside the
 * learner lesson shell:
 *
 *  - FocusStatusChip: the eight-state status pill. The state comes from the
 *    server's `learnerFocus` reading of the session (the same wire block the
 *    web chip renders); the label is scope-truthful: an engaged session is
 *    named by the scope the platform VERIFIED ("Focus on, this tab only" /
 *    "this app is pinned" / "this device is set up for focus"), never a
 *    device-lock claim the platform did not confirm. Tapping the chip opens a
 *    details sheet with the state card and emergency help.
 *  - FocusDegradedBanner: honest reduced-protection note (degraded) and the
 *    adult-needed note (recovery/quarantine), colored by the shared state
 *    tokens, never alarming.
 *  - FocusBlockedCard: the ONE supportive intercept card every blocked
 *    navigation target shows ("Keep going" / "Ask an adult"). Never punitive.
 *
 * Truth rules (same as web):
 *  - A state word this build does not know renders NOTHING rather than a guess.
 *  - Minutes left appear only while protection genuinely runs (engaged/break).
 *  - A FAILED focus read is reported as "we could not check", never as
 *    "focus is off", and emergency help is never gated on it.
 *  - Emergency help is never disabled, never asks why, and records the ask
 *    through the durable learner-analytics queue BEFORE any network work.
 *
 * Copy lives in learner.focus.* (shared catalog with the web lesson shell).
 */

const PROTECTED = new Set(["active", "degraded", "break", "release_requested", "release_delivered"]);

/**
 * States in which the LOCAL machine still holds (or may hold) the learner —
 * the release/recovery tail included. The offline fallback chip and the
 * details sheet (which hosts EmergencyAssistNative) render for ALL of them:
 * a learner behind an unverified release with no network used to get NO
 * chrome at all, which meant no visible emergency affordance on exactly the
 * device most likely to need one.
 */
const LOCALLY_ENGAGED = new Set([
  ...PROTECTED,
  "releasing_platform",
  "release_verification_failed",
  "recovery_required",
  "quarantined",
]);

/* ------------------------------------------------------------------ */
/* One poll, many readers (mirror of web lib/focus/focusView)           */
/* ------------------------------------------------------------------ */

export interface NativeFocusRead {
  learnerId: string;
  focus: LearnerFocusView | null;
  /** True when the LAST completed read failed. Never rendered as "focus off". */
  readFailed: boolean;
  loaded: boolean;
}

export const EMPTY_NATIVE_FOCUS_READ: NativeFocusRead = Object.freeze({
  learnerId: "",
  focus: null,
  readFailed: false,
  loaded: false,
});

let current: NativeFocusRead = EMPTY_NATIVE_FOCUS_READ;
const listeners = new Set<() => void>();
/** Which mounted poll currently owns the published store. */
let owner = 0;

function publishFocusRead(next: NativeFocusRead): void {
  current = next;
  for (const listener of [...listeners]) listener();
}

function subscribeFocusRead(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test hook: clears the published read and the owner between cases. */
export function _resetNativeFocusReadForTests(): void {
  owner += 1;
  publishFocusRead(EMPTY_NATIVE_FOCUS_READ);
}

const FOCUS_POLL_MS = 60_000;

/**
 * Poll GET /api/learn/focus/session (60s, refreshed on foreground) and narrow
 * the `learnerFocus` block. Any error resolves to a readFailed reading, never
 * a claim. Emits focus_state_changed only on a real two-reading transition:
 * the first reading is arrival, not movement.
 */
export function useLearnerFocusReadNative(learnerId: string): NativeFocusRead {
  const [read, setRead] = React.useState<NativeFocusRead>(EMPTY_NATIVE_FOCUS_READ);

  React.useEffect(() => {
    if (!learnerId) return;
    let alive = true;
    let inFlight = false;
    const mine = ++owner;
    let previous: LearnerFocusState | null = null;

    const apply = (next: NativeFocusRead) => {
      if (!alive) return;
      setRead(next);
      if (owner === mine) publishFocusRead(next);
    };

    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      const res = await api.getLearnerActiveFocusSession(learnerId).catch(() => null);
      inFlight = false;
      if (!alive) return;
      if (!res || res.status !== "success" || !res.data) {
        previous = null;
        apply({ learnerId, focus: null, readFailed: true, loaded: true });
        return;
      }
      const focus = learnerFocusView(res.data.learnerFocus);
      if (focus && previous && previous !== focus.state) {
        const reason = focusStateChangeReason(focus);
        trackLearnerEvent("focus_state_changed", {
          from: previous,
          to: focus.state,
          ...(reason ? { reason } : {}),
        });
      }
      previous = focus ? focus.state : null;
      apply({ learnerId, focus, readFailed: false, loaded: true });
    };

    void load();
    const interval = setInterval(() => {
      if (RNAppState.currentState === "active") void load();
    }, FOCUS_POLL_MS);
    const sub = RNAppState.addEventListener("change", (state) => {
      if (state === "active") void load();
    });
    return () => {
      alive = false;
      clearInterval(interval);
      sub.remove();
      // Whoever polls next owns the store; if nobody does, it is empty rather
      // than holding a state no reader is refreshing.
      if (owner === mine && current !== EMPTY_NATIVE_FOCUS_READ) {
        publishFocusRead(EMPTY_NATIVE_FOCUS_READ);
      }
    };
  }, [learnerId]);

  return read;
}

/** Read the published focus state WITHOUT starting a poll (the banner does). */
export function useLearnerFocusViewNative(): NativeFocusRead {
  return React.useSyncExternalStore(subscribeFocusRead, () => current, () => EMPTY_NATIVE_FOCUS_READ);
}

/* ------------------------------------------------------------------ */
/* Tones (board 3g palette, shared state tokens; icon + text, never     */
/* color alone)                                                         */
/* ------------------------------------------------------------------ */

interface Tone {
  bg: string;
  border: string;
  fg: string;
}

const FOCUS_STATE_TONE: Readonly<Record<LearnerFocusState, Tone>> = Object.freeze({
  engaged: { bg: C.focusScopeBg, border: C.focusScopeBorder, fg: C.focusScopeFg },
  break: { bg: C.primaryWash, border: C.sessionResumedBorder, fg: C.sessionResumedFg },
  released: { bg: C.slateBorderSoft, border: C.slateBorder, fg: C.slateInkMid },
  degraded: { bg: C.stateDegradedBg, border: C.sessionSavingBorder, fg: C.stateDegradedFg },
  recovery_required: { bg: C.stateRecoveryBg, border: C.dangerBorder, fg: C.stateRecoveryFg },
  quarantine: { bg: C.stateRecoveryBg, border: C.dangerBorder, fg: C.stateRecoveryFg },
  offline_expiry: { bg: C.slateBorderSoft, border: C.slateBorder, fg: C.slateInkMid },
  release_requested: { bg: C.primaryWash, border: C.sessionResumedBorder, fg: C.sessionResumedFg },
  adult_release: { bg: C.primaryWash, border: C.sessionResumedBorder, fg: C.sessionResumedFg },
  completed: { bg: C.slateBorderSoft, border: C.slateBorder, fg: C.slateInkMid },
  reconnecting: { bg: C.primaryWash, border: C.sessionResumedBorder, fg: C.sessionResumedFg },
});

const FOCUS_STATE_EMOJI: Readonly<Record<LearnerFocusState, string>> = Object.freeze({
  engaged: "●",
  break: "🫧",
  released: "🔓",
  degraded: "⚠️",
  recovery_required: "🔒",
  quarantine: "🚧",
  offline_expiry: "📡",
  release_requested: "🔑",
  adult_release: "🔑",
  completed: "✅",
  reconnecting: "🔄",
});

/** Card headline key per state (learner.focus.*). */
const TITLE_KEYS: Readonly<Record<LearnerFocusState, string>> = Object.freeze({
  engaged: "state.engaged",
  break: "card.break.title",
  released: "card.released.title",
  degraded: "card.degraded.title",
  recovery_required: "card.recovery.title",
  quarantine: "card.quarantine.title",
  offline_expiry: "card.offlineExpiry.title",
  release_requested: "card.releaseRequested.title",
  adult_release: "card.adultRelease.title",
  completed: "card.completed.title",
  reconnecting: "card.reconnecting.title",
});

/** Card body key per state. Engaged explains its verified scope instead. */
const BODY_KEYS: Readonly<Record<LearnerFocusState, string>> = Object.freeze({
  engaged: "",
  break: "card.break.body",
  released: "card.released.body",
  degraded: "degraded",
  recovery_required: "card.recovery.body",
  quarantine: "card.quarantine.body",
  offline_expiry: "card.offlineExpiry.body",
  release_requested: "card.releaseRequested.body",
  adult_release: "card.adultRelease.body",
  completed: "card.completed.body",
  reconnecting: "card.reconnecting.body",
});

const ROLE_KEYS: Readonly<Record<string, string>> = Object.freeze({
  parent: "by.parent",
  caregiver: "by.caregiver",
  teacher: "by.teacher",
  district_admin: "by.district_admin",
  platform_support: "by.platform_support",
});

/* ------------------------------------------------------------------ */
/* The chip                                                             */
/* ------------------------------------------------------------------ */

export function FocusStatusChip() {
  const untimed = useLessonCountdownHidden();
  const t = useTranslations("learner.focus");
  const { snapshot } = useFocusSession();
  const app = useApp();
  const learnerId = app.role === "learner" && app.currentUser ? app.currentUser.userId : "";
  const read = useLearnerFocusReadNative(learnerId);
  const [open, setOpen] = React.useState(false);
  const [, forceTick] = React.useReducer((n: number) => n + 1, 0);

  // Re-derive each half minute so minutes-left and ended-state aging stay
  // honest without a re-fetch.
  const hasSomething = read.focus !== null || LOCALLY_ENGAGED.has(snapshot.state);
  React.useEffect(() => {
    if (!hasSomething || untimed) return;
    const timer = setInterval(forceTick, 30_000);
    return () => clearInterval(timer);
  }, [hasSomething, untimed]);

  const now = Date.now();
  const chip = focusStateChip(read.focus, now);

  // ---- the eight-state chip (server learnerFocus truth) -----------------
  if (chip && read.focus) {
    const tone = FOCUS_STATE_TONE[chip.state];
    const label = t(focusChipLabelKey(chip.state, chip.scope));
    const a11y =
      untimed || chip.minutesLeft === null
        ? t("chip.a11yState", { state: label })
        : t("chip.a11yStateTime", { state: label, minutes: chip.minutesLeft });
    return (
      <>
        <ScanTarget onActivate={() => setOpen(true)} label={label} radius={RADIUS.pill}>
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={a11y}
            accessibilityLiveRegion="polite"
            testID="focus-status-chip"
            style={[s.chip, { backgroundColor: tone.bg, borderColor: tone.border }]}
          >
            <Text style={s.chipEmoji} accessibilityElementsHidden importantForAccessibility="no">
              {FOCUS_STATE_EMOJI[chip.state]}
            </Text>
            <Text style={[s.chipText, { color: tone.fg }]}>{label}</Text>
            {!untimed && chip.minutesLeft !== null ? (
              <Text style={[s.chipMinutes, { color: tone.fg }]}>
                · {t("chip.minutesLeft", { minutes: chip.minutesLeft })}
              </Text>
            ) : null}
          </Pressable>
        </ScanTarget>
        <FocusDetailsSheet
          open={open}
          onClose={() => setOpen(false)}
          focus={read.focus}
          readFailed={false}
          learnerId={learnerId}
        />
      </>
    );
  }

  // ---- the read failed: say we could not check, never "focus is off" ----
  if (read.readFailed) {
    const tone = FOCUS_STATE_TONE.released;
    return (
      <>
        <ScanTarget onActivate={() => setOpen(true)} label={t("card.unknown.title")} radius={RADIUS.pill}>
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t("card.unknown.title")}
            testID="focus-status-chip-unknown"
            style={[s.chip, { backgroundColor: tone.bg, borderColor: tone.border }]}
          >
            <Text style={[s.chipText, { color: tone.fg }]}>{t("card.unknown.title")}</Text>
          </Pressable>
        </ScanTarget>
        <FocusDetailsSheet
          open={open}
          onClose={() => setOpen(false)}
          focus={null}
          readFailed
          learnerId={learnerId}
        />
      </>
    );
  }

  // ---- legacy fallback: the on-device machine, for servers that sent no
  // learnerFocus block (or no network at all). Capability-accurate and
  // time-honest, and it covers the release/recovery tail so the details
  // sheet — and with it emergency help — is reachable OFFLINE in every
  // state where the platform may still be holding the learner. ----
  if (!LOCALLY_ENGAGED.has(snapshot.state) || !snapshot.session) return null;
  if (
    snapshot.state === "recovery_required" ||
    snapshot.state === "release_verification_failed" ||
    snapshot.state === "releasing_platform" ||
    snapshot.state === "quarantined"
  ) {
    // Local recovery reading: honest "we could not confirm" chrome with the
    // details sheet (state card + emergency help) behind it.
    const tone = FOCUS_STATE_TONE.recovery_required;
    return (
      <>
        <ScanTarget onActivate={() => setOpen(true)} label={t("state.recovery")} radius={RADIUS.pill}>
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t("state.recovery")}
            accessibilityLiveRegion="polite"
            testID="focus-status-chip-local-recovery"
            style={[s.chip, { backgroundColor: tone.bg, borderColor: tone.border }]}
          >
            <Text style={s.chipEmoji} accessibilityElementsHidden importantForAccessibility="no">
              {FOCUS_STATE_EMOJI.recovery_required}
            </Text>
            <Text style={[s.chipText, { color: tone.fg }]}>{t("state.recovery")}</Text>
          </Pressable>
        </ScanTarget>
        <FocusDetailsSheet
          open={open}
          onClose={() => setOpen(false)}
          focus={null}
          readFailed
          learnerId={learnerId}
        />
      </>
    );
  }
  const minutes = Math.max(0, Math.ceil((snapshot.session.localDeadline - now) / 60_000));
  return (
    <View
      style={s.chip}
      accessibilityRole="text"
      accessibilityLabel={untimed ? t("chip.on") : t("chip.a11y", { tier: "", minutes })}
      accessibilityLiveRegion="polite"
    >
      <View style={s.chipDot} />
      <Text style={[s.chipText, { color: C.primary }]}>{t("chip.on")}</Text>
      {!untimed && <Text style={[s.chipMinutes, { color: C.ink2 }]}>{t("chip.minutesLeft", { minutes })}</Text>}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Details sheet: the state card in full + emergency help               */
/* ------------------------------------------------------------------ */

function FocusDetailsSheet({
  open,
  onClose,
  focus,
  readFailed,
  learnerId,
}: {
  open: boolean;
  onClose: () => void;
  focus: LearnerFocusView | null;
  readFailed: boolean;
  learnerId: string;
}) {
  const t = useTranslations("learner.focus");
  if (!open) return null;
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.scrim}>
        <View style={s.sheetBox} accessibilityViewIsModal testID="focus-details-sheet">
          {/* Switch scanning must reach the sheet's controls: the app-level
              control bar cannot reach inside a Modal, so it is re-hosted. */}
          <ScanControlBar inline />
          {focus ? (
            <FocusStateCardNative focus={focus} />
          ) : readFailed ? (
            <View
              style={[s.card, { backgroundColor: C.slateBorderSoft, borderColor: C.slateBorder }]}
              testID="focus-state-unknown"
            >
              <Text style={[s.cardTitle, { color: C.slateInkMid }]} accessibilityRole="header">
                {t("card.unknown.title")}
              </Text>
              <Text style={[s.cardBody, { color: C.slateInkMid }]}>{t("card.unknown.body")}</Text>
            </View>
          ) : null}
          <EmergencyAssistNative
            learnerId={learnerId}
            focusState={focus?.state ?? null}
            scope={focus?.scope ?? null}
          />
          <ScanTarget onActivate={onClose} label={t("card.close")} radius={RADIUS.md}>
            <Pressable onPress={onClose} accessibilityRole="button" style={s.closeBtn} testID="focus-details-close">
              <Text style={s.closeBtnText}>{t("card.close")}</Text>
            </Pressable>
          </ScanTarget>
        </View>
      </View>
    </Modal>
  );
}

/** One card per state, board-3g copy. Honest, not alarming. */
function FocusStateCardNative({ focus }: { focus: LearnerFocusView }) {
  const t = useTranslations("learner.focus");
  const { locale } = useLocale();
  const tone = FOCUS_STATE_TONE[focus.state];

  // A time the server dated, or null. Never a guess, never "just now".
  const clock = (iso: string | null): string | null => {
    if (!iso) return null;
    const at = new Date(iso);
    if (!Number.isFinite(at.getTime())) return null;
    try {
      return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "numeric" }).format(at);
    } catch {
      return null;
    }
  };

  const title = t(TITLE_KEYS[focus.state]);
  const body =
    focus.state === "engaged" ? t(FOCUS_SCOPE_DETAIL_KEYS[focus.scope]) : t(BODY_KEYS[focus.state]);
  const endedAt = clock(focus.settledAt);
  const who = focus.releasedBy ? t(ROLE_KEYS[focus.releasedBy]) : null;
  // Who and when, in whatever combination the server actually evidenced. No
  // evidence for either means the line is not rendered at all.
  const endedLine = who
    ? endedAt
      ? t("card.endedByAt", { who, time: endedAt })
      : t("card.endedBy", { who })
    : endedAt
      ? t("card.endedAt", { time: endedAt })
      : null;
  const startedAt =
    focus.state === "engaged" || focus.state === "break" ? clock(focus.engagedAt) : null;
  const adultRestart =
    focus.state === "degraded" || focus.state === "recovery_required" || focus.state === "quarantine";

  return (
    <View
      style={[s.card, { backgroundColor: tone.bg, borderColor: tone.border }]}
      testID={`focus-state-card-${focus.state}`}
    >
      <View style={s.cardChipRow}>
        <Text style={s.chipEmoji} accessibilityElementsHidden importantForAccessibility="no">
          {FOCUS_STATE_EMOJI[focus.state]}
        </Text>
        <Text style={[s.cardChipText, { color: tone.fg }]}>
          {t(focusChipLabelKey(focus.state, focus.scope))}
        </Text>
      </View>
      <Text style={[s.cardTitle, { color: tone.fg }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[s.cardBody, { color: tone.fg }]}>{body}</Text>
      {focus.state === "degraded" ? (
        <Text style={[s.cardBody, { color: tone.fg }]}>{t("card.degraded.keepGoing")}</Text>
      ) : null}
      {/* The reason the device gave, when it gave one. Null renders nothing. */}
      {focus.degradedReason ? (
        <Text style={[s.cardBody, { color: tone.fg }]} testID="focus-degraded-reason">
          {t(`reason.${focus.degradedReason}`)}
        </Text>
      ) : null}
      {endedLine ? (
        <Text style={[s.cardBody, { color: tone.fg }]} testID="focus-ended-line">
          {endedLine}
        </Text>
      ) : null}
      {startedAt ? (
        <Text style={[s.cardBody, { color: tone.fg }]}>{t("card.startedAt", { time: startedAt })}</Text>
      ) : null}
      {/* The scope line, only while there is protection to describe. */}
      {focusScopeIsClaimable(focus.state) && focus.state !== "engaged" ? (
        <Text style={[s.cardBody, { color: tone.fg }]} testID="focus-scope-line">
          {t(FOCUS_SCOPE_DETAIL_KEYS[focus.scope])}
        </Text>
      ) : null}
      {adultRestart ? (
        <Text style={[s.cardBody, { color: tone.fg }]}>{t("card.adultCanRestart")}</Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Emergency help: never gated, never asks why, never fakes "sent"      */
/* ------------------------------------------------------------------ */

type AssistState = "idle" | "sending" | AdultNotifyDelivery;

export function EmergencyAssistNative({
  learnerId,
  focusState,
  scope,
}: {
  learnerId: string;
  /** The state it was pressed in. Telemetry only, never shown as a reason. */
  focusState: LearnerFocusState | null;
  scope: LearnerFocusScope | null;
}) {
  const t = useTranslations("learner.focus");
  const tCalm = useTranslations("learner.calm");
  const [state, setState] = React.useState<AssistState>("idle");
  const [offline, setOffline] = React.useState(false);
  const [pending, setPending] = React.useState(0);
  const [deliveredTo, setDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);
  const sendingRef = React.useRef(false);

  // Anything already waiting gets one more try as soon as this mounts.
  React.useEffect(() => {
    let live = true;
    const sync = () => {
      if (live) setPending(pendingAdultNotifies(learnerId).length);
    };
    sync();
    void flushAdultNotifyQueue(learnerId).then(sync).catch(sync);
    return () => {
      live = false;
    };
  }, [learnerId]);

  const press = React.useCallback(() => {
    // The record of the ask is made FIRST and unconditionally, through the
    // learner-analytics queue: on native that queue persists to the device
    // store and replays across restarts, which is the durable offline path.
    // (The lesson shell's own emergency row also sends the durable shell
    // event; this component has no session id and does not pretend to.)
    trackLearnerEvent("emergency_assist_used", {
      state: deviceOffline() ? "offline" : "online",
      ...(scope ? { scope } : {}),
    });
    if (sendingRef.current) return;
    if (!learnerId) {
      // Nobody to attribute the message to, so nothing is sent and nothing
      // claims to have been. The ask above was still recorded.
      setDeliveredTo([]);
      setState("failed");
      return;
    }
    sendingRef.current = true;
    setDeliveredTo([]);
    setState("sending");
    void notifyMyAdult({ learnerId, reason: "get_my_adult" })
      .then((outcome) => {
        sendingRef.current = false;
        setOffline(outcome.offline);
        setPending(outcome.pending);
        setDeliveredTo(outcome.deliveredTo ?? []);
        setState(outcome.delivery);
        trackLearnerEvent("adult_rescue_requested", {
          reason: "get_my_adult",
          delivery: outcome.delivery === "no_adult" ? "failed" : outcome.delivery,
        });
      })
      .catch(() => {
        sendingRef.current = false;
        setDeliveredTo([]);
        setState("failed");
      });
  }, [learnerId, scope]);

  const retryWord = state === "failed" || state === "queued";
  const recipientNames =
    deliveredTo.length > 0
      ? formatDeliveredToNames(deliveredTo, (role) => tCalm(`adult.roles.${role}`))
      : "";

  return (
    <View
      style={s.assistBox}
      // The state it stands by in rides the testID; it is never rendered as
      // words and never spoken.
      testID={`emergency-assist-${focusState ?? "unknown"}`}
    >
      {/* Never disabled, in any state: the way to a grown-up is never closed. */}
      <ScanTarget onActivate={press} label={t("emergency")} radius={RADIUS.md}>
        <Pressable
          onPress={press}
          accessibilityRole="button"
          accessibilityState={{ busy: state === "sending" }}
          testID="emergency-assist-button"
          style={s.assistBtn}
        >
          <Text style={s.assistEmoji} accessibilityElementsHidden importantForAccessibility="no">
            🆘
          </Text>
          <Text style={s.assistBtnText}>{retryWord ? t("assist.tryAgain") : t("emergency")}</Text>
        </Pressable>
      </ScanTarget>
      <Text style={s.assistHint}>{t("assist.hint")}</Text>
      <View accessibilityLiveRegion="polite" testID={`emergency-assist-status-${state}`}>
        {state === "sending" ? <Text style={s.assistStatus}>{t("assist.sending")}</Text> : null}
        {state === "sent" ? (
          <>
            <Text style={s.assistStatus}>{t("assist.sent")}</Text>
            {recipientNames ? (
              <Text style={s.assistStatus} testID="emergency-assist-delivered-to">
                {t("assist.sentTo", { recipients: recipientNames })}
              </Text>
            ) : null}
          </>
        ) : null}
        {state === "queued" ? (
          <Text style={s.assistStatus}>
            {offline ? t("assist.queuedOffline") : t("assist.queuedNotSeen")}
          </Text>
        ) : null}
        {state === "no_adult" ? <Text style={s.assistStatus}>{t("assist.noAdult")}</Text> : null}
        {state === "failed" ? <Text style={s.assistStatus}>{t("assist.failed")}</Text> : null}
        {state !== "queued" && pending > 0 ? (
          <Text style={s.assistStatus}>{t("assist.queuedNotSeen")}</Text>
        ) : null}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Banner + blocked card                                                */
/* ------------------------------------------------------------------ */

export function FocusDegradedBanner() {
  const t = useTranslations("learner.focus");
  const { snapshot } = useFocusSession();
  const published = useLearnerFocusViewNative();
  const focus = published.focus;

  // Server truth first: degraded wears the degraded state tokens, the two
  // adult-needed states wear the recovery tokens. Reason lines render only
  // when the server evidenced one.
  if (focus && focus.state === "degraded") {
    return (
      <View
        style={[s.banner, { backgroundColor: C.stateDegradedBg, borderColor: C.sessionSavingBorder }]}
        accessibilityLiveRegion="polite"
        testID="focus-banner-degraded"
      >
        <Text style={[s.bannerText, { color: C.stateDegradedFg }]}>{t("degraded")}</Text>
        {focus.degradedReason ? (
          <Text style={[s.bannerText, { color: C.stateDegradedFg }]}>
            {t(`reason.${focus.degradedReason}`)}
          </Text>
        ) : null}
      </View>
    );
  }
  if (focus && (focus.state === "recovery_required" || focus.state === "quarantine")) {
    return (
      <View
        style={[s.banner, { backgroundColor: C.stateRecoveryBg, borderColor: C.dangerBorder }]}
        accessibilityLiveRegion="polite"
        testID="focus-banner-recovery"
      >
        <Text style={[s.bannerText, { color: C.stateRecoveryFg }]}>
          {t(TITLE_KEYS[focus.state])}
        </Text>
        <Text style={[s.bannerText, { color: C.stateRecoveryFg }]}>{t("card.adultCanRestart")}</Text>
      </View>
    );
  }

  // Fallback: the on-device machine's degraded signal, same honest note.
  if (snapshot.state !== "degraded") return null;
  return (
    <View
      style={[s.banner, { backgroundColor: C.stateDegradedBg, borderColor: C.sessionSavingBorder }]}
      accessibilityLiveRegion="polite"
    >
      <Text style={[s.bannerText, { color: C.stateDegradedFg }]}>{t("degraded")}</Text>
    </View>
  );
}

/**
 * The supportive blocked-navigation card. Renders whenever the Lesson Focus
 * Guard intercepts an attempt to leave the protected activity; dismissing it
 * ("Keep going") returns to the activity, "Ask an adult" explains the
 * adult-release paths without exposing any release mechanism to the child.
 */
export function FocusBlockedCard() {
  const t = useTranslations("learner.focus");
  const { lastBlocked } = useFocusAgent();
  const { snapshot } = useFocusSession();
  const [dismissedAt, setDismissedAt] = React.useState(0);
  const [askAdult, setAskAdult] = React.useState(false);

  const visible =
    lastBlocked !== null &&
    lastBlocked.at > dismissedAt &&
    PROTECTED.has(snapshot.state);

  const dismiss = React.useCallback(() => {
    setAskAdult(false);
    setDismissedAt(Date.now());
  }, []);
  const handleAskAdult = React.useCallback(() => {
    setAskAdult(true);
  }, []);

  if (!visible) return null;
  return (
    <Modal transparent animationType="fade" onRequestClose={dismiss}>
      <ScanModalScope visible={visible}>
        <View style={s.scrim}>
          <View style={s.cardBox} accessibilityViewIsModal accessibilityLiveRegion="polite" testID="focus-blocked-card">
            <ScanControlBar inline />
            <Text style={s.blockedTitle} accessibilityRole="header">{t("guard.title")}</Text>
            <Text style={s.blockedBody}>{t("guard.body")}</Text>
            {askAdult ? <Text style={s.blockedHint} testID="focus-blocked-hint">{t("guard.askAdultHint")}</Text> : null}
            <ScanTarget onActivate={dismiss} label={t("guard.keepGoing")} radius={RADIUS.md}>
              <Pressable onPress={dismiss} accessibilityRole="button" style={s.primaryBtn} testID="focus-blocked-keep-going">
                <Text style={s.primaryBtnText}>{t("guard.keepGoing")}</Text>
              </Pressable>
            </ScanTarget>
            {!askAdult ? (
              <ScanTarget onActivate={handleAskAdult} label={t("guard.askAdult")} radius={RADIUS.md}>
                <Pressable
                  onPress={handleAskAdult}
                  accessibilityRole="button"
                  style={s.secondaryBtn}
                  testID="focus-blocked-ask-adult"
                >
                  <Text style={s.secondaryBtnText}>{t("guard.askAdult")}</Text>
                </Pressable>
              </ScanTarget>
            ) : null}
          </View>
        </View>
      </ScanModalScope>
    </Modal>
  );
}

const s = StyleSheet.create({
  chip: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: C.primaryWash, borderWidth: 1, borderColor: C.primary,
    borderRadius: RADIUS.pill, paddingHorizontal: 10, minHeight: 28, paddingVertical: 3,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary },
  chipEmoji: { fontSize: 11 },
  chipText: { fontFamily: FONT.adult, fontWeight: "800", fontSize: 12 },
  chipMinutes: { fontFamily: FONT.adult, fontSize: 12 },
  banner: {
    borderWidth: 1, borderRadius: RADIUS.md, gap: 2,
    paddingHorizontal: 12, paddingVertical: 8, marginHorizontal: 12, marginTop: 6,
  },
  bannerText: { fontFamily: FONT.adult, fontSize: 13, lineHeight: 18 },
  scrim: { flex: 1, backgroundColor: "rgba(20,20,40,0.45)", alignItems: "center", justifyContent: "center", padding: 24 },
  sheetBox: { backgroundColor: C.card, borderRadius: RADIUS.card, padding: 16, gap: 12, width: "100%", maxWidth: 400, ...shadow(4) },
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: 14, gap: 4 },
  cardChipRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  cardChipText: { fontFamily: FONT.adult, fontWeight: "800", fontSize: 12 },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15.5 },
  cardBody: { fontFamily: FONT.body, fontSize: 13, fontWeight: "600", lineHeight: 19 },
  closeBtn: {
    borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, minHeight: 44,
    alignItems: "center", justifyContent: "center", backgroundColor: C.card,
  },
  closeBtnText: { fontFamily: FONT.body, fontWeight: "800", fontSize: 14, color: C.ink2 },
  assistBox: {
    borderWidth: 1, borderColor: C.dangerBorder, backgroundColor: C.stateRecoveryBg,
    borderRadius: RADIUS.lg, padding: 10, gap: 4,
  },
  assistBtn: {
    minHeight: 56, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center",
    borderRadius: RADIUS.md, paddingHorizontal: 16,
  },
  assistEmoji: { fontSize: 18 },
  assistBtnText: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 16, color: C.stateRecoveryFg },
  assistHint: { fontFamily: FONT.body, fontSize: 12.5, fontWeight: "600", textAlign: "center", color: C.stateRecoveryFg },
  assistStatus: { fontFamily: FONT.body, fontSize: 12.5, fontWeight: "800", textAlign: "center", color: C.stateRecoveryFg, marginTop: 2 },
  cardBox: { backgroundColor: C.card, borderRadius: RADIUS.card, padding: 20, gap: 10, width: "100%", maxWidth: 380, ...shadow(4) },
  blockedTitle: { fontFamily: FONT.heading, fontSize: 18, color: C.ink, textAlign: "center" },
  blockedBody: { fontFamily: FONT.adult, fontSize: 15, color: C.ink2, textAlign: "center", lineHeight: 21 },
  blockedHint: { fontFamily: FONT.adult, fontSize: 13, color: C.muted, textAlign: "center", lineHeight: 18 },
  primaryBtn: {
    backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: 48,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 16,
  },
  primaryBtnText: { fontFamily: FONT.adult, fontWeight: "800", fontSize: 15, color: "#fff" },
  secondaryBtn: {
    borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, minHeight: 48,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 16, backgroundColor: C.card,
  },
  secondaryBtnText: { fontFamily: FONT.adult, fontWeight: "700", fontSize: 15, color: C.ink },
});
