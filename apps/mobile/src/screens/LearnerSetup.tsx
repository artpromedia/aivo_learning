import * as React from "react";
import { View, Pressable, AppState, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import {
  AAC_INPUT_METHODS,
  MAX_AAC_SCAN_DELAY_MS,
  MIN_AAC_SCAN_DELAY_MS,
  clampScanDelayMs,
  mergeLearnerPreferences,
  type AacInputMethod,
  type AccessibilityProfile,
  type RequiredSupportFloor,
} from "@aivo/accessibility-contract";
import {
  cancelAccommodationRequest,
  classifyPreferenceWriteFailure,
  createAccommodationRequest,
  getLearnerPreferences,
  isRemovableSupportField,
  listAccommodationRequests,
  saveLearnerPreferences,
  type AccessibilityPatchInput,
  type AccommodationChangeRequest,
} from "@/lib/api/learner-preferences";
import {
  FLOOR_CHIP,
  FLOOR_IDS,
  PREF_ROWS,
  analyticsKeyFor,
  type BooleanPrefField,
} from "@/components/learner/setup/catalog";
import {
  coalescePatch,
  reconcilePrefsOutbox,
  type ReconcileOutcome,
} from "@/components/learner/setup/prefsOutbox";

const PREF_ICON_GLYPH: Readonly<Record<string, string>> = {
  numbers: "Aa",
  book: "Ab",
  volume: "♪",
  headphones: "CC",
  image: "▧",
  music: "♫",
  check: "✓",
  timer: "◷",
  waves: "≈",
  lightbulb: "✦",
  activity: "↗",
  eye: "◉",
  volumeOff: "∅",
  keyboard: "⌨",
  hand: "☞",
};
import {
  SESSION_CHOICE_FIELDS,
  asPreferenceLayer,
  toggleSessionChoice,
  type SessionChoiceField,
  type SessionPrefs,
} from "@/components/learner/setup/sessionPrefs";
import {
  readPrefsOutboxNative,
  readSessionPrefsNative,
  writePrefsOutboxNative,
  writeSessionPrefsNative,
} from "@mobile/lib/learnerSetupStore";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useTranslations, useLocale } from "@mobile/i18n";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { ScanTarget } from "@mobile/components/SwitchScan";

/**
 * My Learning Setup on native (design handoff D4, board 3a · web
 * /learner/setup parity, screen id "setup"). The learner's own preference
 * surface: four plain-language sections, no level, no tier, no clinical word.
 *
 * The write rules are the web surface's, verbatim (same endpoints through the
 * shared @/lib/api/learner-preferences module):
 *
 *  1. ADDING SUPPORT IS INSTANT AND ALWAYS ALLOWED: turning something ON
 *     applies locally in the same frame and is then persisted.
 *  2. REMOVING SUPPORT IS NEVER APPLIED BEFORE THE SERVER AGREES. A support
 *     an adult turned on comes back `403 { error: "adult_approval_required" }`
 *     with NOTHING written, so a switch-off is sent FIRST and applied only on
 *     success: the control does not move and then snap back. The refusal
 *     turns into the "ask an adult" affordance in section four.
 *  3. THE OWNERSHIP 403 (`Forbidden`) is a different fact with its own copy:
 *     classifyPreferenceWriteFailure branches on the error string.
 *  4. A WRITE THAT COULD NOT BE DELIVERED SAYS "WAITING TO SAVE": it is
 *     coalesced into one pending patch in SecureStore and replayed on
 *     foreground; the route is a merge, so replay is idempotent.
 *
 * Session-only chips live in SecureStore (aivo.session-prefs.v1), only ever
 * ADD, expire at the local day boundary, and are cleared when the learner
 * session ends (App.tsx clears them on sign-out and role switch).
 *
 * The AAC scan-timing row drives the learnerProfile provider's EXISTING sync
 * (setScanDelayMs: live scanner + canonical store write); the aacEnabled row
 * additionally arms or disarms the in-app scanner through the same provider.
 */
type ReadState = "loading" | "ready" | "error";

/** Which honest line the live region is showing right now. */
type NoticeKey = "saved" | "waitingToSave" | "needsAdult" | "notYours" | "saveFailed" | null;

const SCAN_DELAY_STEP_MS = 300;

export function LearnerSetup({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("learner.setup");
  const { locale } = useLocale();
  const { theme, a11y, setScanning, scanDelayMs, setScanDelayMs } = useLearnerProfile();
  const learnerId = useSessionUserId();
  const { logout } = useApp();
  const hit = Math.max(48, a11y.hitTarget);

  const [readState, setReadState] = React.useState<ReadState>("loading");
  const [stored, setStored] = React.useState<Partial<AccessibilityProfile>>({});
  const [session, setSession] = React.useState<SessionPrefs>({});
  const [pending, setPending] = React.useState<AccessibilityPatchInput>({});
  const [adultSetFields, setAdultSetFields] = React.useState<readonly string[]>([]);
  const [requests, setRequests] = React.useState<readonly AccommodationChangeRequest[]>([]);
  const [busyFields, setBusyFields] = React.useState<readonly string[]>([]);
  const [askingFields, setAskingFields] = React.useState<readonly string[]>([]);
  const [cancelling, setCancelling] = React.useState<readonly string[]>([]);
  const [notice, setNotice] = React.useState<NoticeKey>(null);

  /**
   * Adult-required supports, learned from refusals only: a field lands here
   * because assessment-svc answered `adult_approval_required` for it, in this
   * session. Deliberately not persisted, so a floor an adult lifted
   * disappears on the next visit instead of being remembered as a rule that
   * no longer exists.
   */
  const floor: RequiredSupportFloor = React.useMemo(() => {
    const out: RequiredSupportFloor = {};
    for (const field of adultSetFields) out[field as keyof AccessibilityProfile] = true;
    return out;
  }, [adultSetFields]);

  /** Defaults, then what is stored, then today's choices, then the floor. */
  const effective: AccessibilityProfile = React.useMemo(
    () =>
      mergeLearnerPreferences({ floor, persistent: stored, session: asPreferenceLayer(session) }),
    [floor, stored, session],
  );

  /* ---------------------------------------------------------------- */
  /* Reads                                                             */
  /* ---------------------------------------------------------------- */

  const loadPreferences = React.useCallback(async () => {
    setReadState("loading");
    const result = await getLearnerPreferences(learnerId);
    if (result.status === "success") {
      // `prefs: null` means nothing stored yet, which is not an error: the
      // contract defaults apply and the learner edits from there.
      setStored(result.data?.prefs ?? {});
      setReadState("ready");
      return true;
    }
    setReadState("error");
    return false;
  }, [learnerId]);

  const loadRequests = React.useCallback(async () => {
    const result = await listAccommodationRequests(learnerId);
    if (result.status !== "success" || !result.data) return;
    const fresh = result.data.requests.filter((r) => r.status === "pending");
    setRequests((prev) => {
      // A row this screen just filed and the read has not caught up with yet
      // is kept: a list arriving a moment later must not erase the ask the
      // learner is looking at.
      const seen = new Set(fresh.map((r) => r.id));
      return [...prev.filter((r) => !seen.has(r.id) && r.status === "pending"), ...fresh];
    });
  }, [learnerId]);

  // Device layers are async on native (SecureStore), so they hydrate in an
  // effect; until then the stored profile shows through, which is honest.
  React.useEffect(() => {
    let alive = true;
    void readSessionPrefsNative(learnerId).then((p) => { if (alive) setSession(p); });
    void readPrefsOutboxNative(learnerId).then((p) => { if (alive) setPending(p); });
    return () => { alive = false; };
  }, [learnerId]);

  React.useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  /* ---------------------------------------------------------------- */
  /* Writes                                                            */
  /* ---------------------------------------------------------------- */

  const markBusy = (field: string, busy: boolean) =>
    setBusyFields((prev) => (busy ? [...prev, field] : prev.filter((f) => f !== field)));

  const queue = React.useCallback(
    (patch: AccessibilityPatchInput) => {
      setPending((prev) => {
        const next = coalescePatch(prev, patch);
        void writePrefsOutboxNative(learnerId, next);
        return next;
      });
    },
    [learnerId],
  );

  const applyOutcome = React.useCallback(
    (outcome: ReconcileOutcome) => {
      if (outcome.prefs) setStored(outcome.prefs);
      if (outcome.refusedFields.length > 0) {
        setAdultSetFields((prev) => [
          ...prev,
          ...outcome.refusedFields.map(String).filter((f) => !prev.includes(f)),
        ]);
      }
      setPending(outcome.remaining);
      void writePrefsOutboxNative(learnerId, outcome.remaining);
      if (outcome.status === "refused") setNotice("needsAdult");
      else if (outcome.status === "sent") setNotice("saved");
      else if (outcome.status === "kept") setNotice("waitingToSave");
      else if (outcome.status === "dropped") setNotice("saveFailed");
    },
    [learnerId],
  );

  /** Replay whatever is queued. Safe to call repeatedly: the patch is a merge. */
  const flushPending = React.useCallback(async () => {
    const queued = await readPrefsOutboxNative(learnerId);
    if (Object.keys(queued).length === 0) return;
    const outcome = await reconcilePrefsOutbox(queued, (patch) =>
      saveLearnerPreferences(learnerId, patch),
    );
    applyOutcome(outcome);
  }, [applyOutcome, learnerId]);

  // Load, then replay once the read has landed (a read that resolves after a
  // replay would paint the profile as it was BEFORE the queued change), and
  // replay again whenever the app comes back to the foreground: that is the
  // native "back online" moment (same trigger the offline outbox drains on).
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = await loadPreferences();
      if (!cancelled && ok) await flushPending();
    })();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void flushPending();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [flushPending, loadPreferences]);

  /**
   * Persist one change. `optimistic` decides whether local state moved BEFORE
   * the write: true for an addition (always allowed) and for the AAC method
   * (which no floor can pin), false for a switch-off, whose whole point is
   * that the server decides. `revert` restores the previous value when an
   * optimistic write is refused for a reason no retry fixes.
   */
  const persist = React.useCallback(
    async (
      field: keyof AccessibilityProfile,
      patch: AccessibilityPatchInput,
      options: { optimistic: boolean; revert?: () => void },
    ) => {
      markBusy(field, true);
      const result = await saveLearnerPreferences(learnerId, patch);
      markBusy(field, false);

      if (result.status === "success" && result.data) {
        setStored(result.data.prefs);
        // The server accepted a change here, so any adult-required mark this
        // surface was carrying for the field is out of date.
        setAdultSetFields((prev) => prev.filter((f) => f !== field));
        setNotice("saved");
        return true;
      }

      const failure = classifyPreferenceWriteFailure(result.error);
      if (failure.kind === "transport") {
        // Keep the intent, tell the truth about where it is.
        queue(patch);
        setNotice("waitingToSave");
        return false;
      }
      if (options.optimistic) options.revert?.();
      if (failure.kind === "adult_approval_required") {
        const fields = failure.fields.length > 0 ? failure.fields : [field];
        setAdultSetFields((prev) => [
          ...prev,
          ...fields.map(String).filter((f) => !prev.includes(f)),
        ]);
        setNotice("needsAdult");
        return false;
      }
      setNotice(failure.kind === "forbidden" ? "notYours" : "saveFailed");
      return false;
    },
    [learnerId, queue],
  );

  const onToggleField = React.useCallback(
    (field: BooleanPrefField, next: boolean) => {
      if (next) {
        // Adding support: instant, then persisted.
        const previous = effective[field];
        setStored((prev) => ({ ...prev, [field]: true }));
        trackLearnerEvent("pref_changed", { key: analyticsKeyFor(field), state: "on" });
        void persist(field, { [field]: true }, {
          optimistic: true,
          revert: () => setStored((prev) => ({ ...prev, [field]: previous })),
        }).then((ok) => {
          // Arm the in-app scanner through the provider's existing sync so
          // the choice is live now, not on the next sign-in.
          if (ok && field === "aacEnabled") setScanning(true);
        });
        return;
      }
      // Removing support: the server decides first. Nothing moves here.
      void persist(field, { [field]: false }, { optimistic: false }).then((ok) => {
        if (ok) {
          trackLearnerEvent("pref_changed", { key: analyticsKeyFor(field), state: "off" });
          if (field === "aacEnabled") setScanning(false);
        }
      });
    },
    [effective, persist, setScanning],
  );

  const onAacMethod = React.useCallback(
    (method: AacInputMethod) => {
      if (method === effective.aacInputMethod) return;
      const previous = effective.aacInputMethod;
      setStored((prev) => ({ ...prev, aacInputMethod: method }));
      trackLearnerEvent("pref_changed", { key: analyticsKeyFor("aacInputMethod") });
      void persist("aacInputMethod", { aacInputMethod: method }, {
        optimistic: true,
        revert: () => setStored((prev) => ({ ...prev, aacInputMethod: previous })),
      });
    },
    [effective.aacInputMethod, persist],
  );

  const onScanDelay = React.useCallback(
    (raw: number) => {
      const value = clampScanDelayMs(raw);
      if (value === scanDelayMs) return;
      // The provider's existing sync: applies to the live scanner at once and
      // writes the canonical store (same endpoint, merge semantics).
      setScanDelayMs(value);
      setStored((prev) => ({ ...prev, aacScanDelayMs: value }));
      trackLearnerEvent("pref_changed", { key: analyticsKeyFor("aacScanDelayMs") });
    },
    [scanDelayMs, setScanDelayMs],
  );

  const onSessionToggle = React.useCallback(
    (field: SessionChoiceField, next: boolean) => {
      setSession((prev) => {
        const updated = toggleSessionChoice(prev, field, next);
        void writeSessionPrefsNative(learnerId, updated);
        return updated;
      });
      trackLearnerEvent("session_choice", {
        key: analyticsKeyFor(field),
        state: next ? "on" : "off",
      });
    },
    [learnerId],
  );

  /* ---------------------------------------------------------------- */
  /* Asking an adult                                                   */
  /* ---------------------------------------------------------------- */

  const onAsk = React.useCallback(
    async (field: string) => {
      if (!isRemovableSupportField(field)) return;
      setAskingFields((prev) => [...prev, field]);
      const result = await createAccommodationRequest({ learnerId, kind: "remove_support", field });
      setAskingFields((prev) => prev.filter((f) => f !== field));
      if (result.status !== "success" || !result.data) {
        setNotice("saveFailed");
        return;
      }
      trackLearnerEvent("adult_request_created", {
        kind: "remove_support",
        key: analyticsKeyFor(field as keyof AccessibilityProfile),
      });
      // Render from what the service returned. approverName is unknown until
      // the list is re-read, and unknown renders as no name at all.
      setRequests((prev) => [
        {
          id: result.data!.id,
          kind: "remove_support",
          field,
          detailKey: null,
          status: result.data!.status,
          requestedAt: result.data!.requestedAt,
          resolvedAt: null,
          approverName: null,
        },
        ...prev,
      ]);
      void loadRequests();
    },
    [learnerId, loadRequests],
  );

  const onCancel = React.useCallback(
    async (request: AccommodationChangeRequest) => {
      setCancelling((prev) => [...prev, request.id]);
      const result = await cancelAccommodationRequest(learnerId, request.id);
      setCancelling((prev) => prev.filter((id) => id !== request.id));
      if (result.status !== "success") {
        setNotice("saveFailed");
        return;
      }
      trackLearnerEvent("adult_request_cancelled", {
        kind: "remove_support",
        key: analyticsKeyFor(request.field as keyof AccessibilityProfile),
      });
      setRequests((prev) => prev.filter((r) => r.id !== request.id));
    },
    [learnerId],
  );

  /* ---------------------------------------------------------------- */
  /* Render                                                            */
  /* ---------------------------------------------------------------- */

  const labelForField = React.useCallback((field: string) => t(`prefs.rows.${field}.label`), [t]);

  const pendingFields = new Set(Object.keys(pending));
  const askedFields = new Set(requests.map((r) => r.field));
  const adultRows = adultSetFields.filter(
    (field) => !askedFields.has(field) && isRemovableSupportField(field),
  );

  const scanSeconds = (scanDelayMs / 1000).toFixed(1);
  const askedWhen = (iso: string | null): string | null => {
    if (!iso) return null;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return null;
    return new Date(ms).toLocaleDateString(locale, { month: "short", day: "numeric" });
  };

  const card = { backgroundColor: theme.card, borderColor: theme.cardBorder };

  return (
    <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }} testID="setup-root">
      <Text accessibilityRole="header" style={[s.title, { color: theme.text }]}>{t("title")}</Text>
      <Text style={[s.sub, { color: theme.textMuted }]}>{t("subtitle")}</Text>

      {/* One honest line for every state change on this screen. */}
      <Text
        accessibilityLiveRegion="polite"
        style={[s.notice, { color: C.primary }]}
        testID="setup-notice"
      >
        {notice ? t(notice) : ""}
      </Text>

      {/* 1 · Always here: the shared SUPPORT_FLOOR, not a hand-written list. */}
      <View style={[s.section, card]} testID="setup-floor">
        <View style={s.sectionHead}>
          <Text accessibilityRole="header" style={[s.sectionTitle, { color: theme.text }]}>
            {t("floor.title")}
          </Text>
          <Text style={s.floorBadge}>{t("floor.chip")}</Text>
        </View>
        <Text style={[s.sectionBody, { color: theme.textMuted }]}>{t("floor.body")}</Text>
        <View style={s.chipWrap}>
          {FLOOR_IDS.map((id) => (
            <View key={id} style={s.floorChip} testID={`floor-chip-${id}`}>
              <Text style={s.floorChipText}>
                {PREF_ICON_GLYPH[FLOOR_CHIP[id].icon] ?? "•"} {t(`floor.items.${FLOOR_CHIP[id].key}`)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* 2 · My preferences: every boolean field of the contract, real
          switches, plus the AAC method and scan-timing rows. */}
      <View style={[s.section, card]} testID="setup-prefs">
        <Text accessibilityRole="header" style={[s.sectionTitle, { color: theme.text }]}>
          {t("prefs.title")}
        </Text>
        <Text style={[s.sectionBody, { color: theme.textMuted }]}>{t("prefs.body")}</Text>

        {readState === "loading" ? (
          <Text style={[s.stateLine, { color: theme.textMuted }]}>{t("loading")}</Text>
        ) : readState === "error" ? (
          <View>
            <Text style={[s.stateLine, { color: theme.textMuted }]}>{t("readFailed")}</Text>
            <ScanTarget onActivate={() => void loadPreferences()} label={t("retry")} radius={999}>
              <Pressable
                onPress={() => void loadPreferences()}
                accessibilityRole="button"
                testID="setup-retry"
                style={[s.retryBtn, { minHeight: hit }]}
              >
                <Text style={s.retryText}>{t("retry")}</Text>
              </Pressable>
            </ScanTarget>
          </View>
        ) : (
          <View style={{ gap: 8, marginTop: 10 }}>
            {PREF_ROWS.map((row) => {
              const checked = effective[row.field];
              const adultSet = adultSetFields.includes(row.field);
              return (
                <ScanTarget
                  key={row.field}
                  onActivate={() => onToggleField(row.field, !checked)}
                  label={t(`prefs.rows.${row.field}.label`)}
                  radius={RADIUS.md}
                >
                  <Pressable
                    onPress={() => onToggleField(row.field, !checked)}
                    accessibilityRole="switch"
                    accessibilityState={{ checked, busy: busyFields.includes(row.field) }}
                    accessibilityLabel={t(`prefs.rows.${row.field}.label`)}
                    accessibilityHint={t(`prefs.rows.${row.field}.sub`)}
                    testID={`pref-row-${row.field}`}
                    style={[s.prefRow, { minHeight: hit, borderColor: theme.cardBorder }]}
                  >
                    <Text style={s.prefIcon}>{PREF_ICON_GLYPH[row.icon] ?? "•"}</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[s.prefLabel, { color: theme.text }]}>
                        {t(`prefs.rows.${row.field}.label`)}
                      </Text>
                      <Text style={[s.prefSub, { color: theme.textMuted }]} numberOfLines={2}>
                        {t(`prefs.rows.${row.field}.sub`)}
                      </Text>
                      {adultSet ? (
                        <Text style={s.adultSetLine} testID={`pref-adult-set-${row.field}`}>
                          {t("prefs.adultSet")}
                        </Text>
                      ) : null}
                      {pendingFields.has(row.field) ? (
                        <Text style={s.pendingLine} testID={`pref-pending-${row.field}`}>
                          {t("prefs.pending")}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[s.stateWord, checked ? s.stateOn : s.stateOff]}>
                      {checked ? t("prefs.on") : t("prefs.off")}
                    </Text>
                  </Pressable>
                </ScanTarget>
              );
            })}

            {/* How the board is driven. No floor can pin a method. */}
            <View style={[s.prefRow, { borderColor: theme.cardBorder, alignItems: "flex-start", flexDirection: "column" }]}>
              <Text style={[s.prefLabel, { color: theme.text }]}>{t("prefs.aacMethod.label")}</Text>
              <Text style={[s.prefSub, { color: theme.textMuted }]}>{t("prefs.aacMethod.sub")}</Text>
              <View style={s.chipWrap} accessibilityRole="radiogroup" accessibilityLabel={t("prefs.aacMethod.label")}>
                {AAC_INPUT_METHODS.map((method) => {
                  const active = effective.aacInputMethod === method;
                  return (
                    <ScanTarget
                      key={method}
                      onActivate={() => onAacMethod(method)}
                      label={t(`prefs.aacMethod.options.${method}`)}
                      radius={999}
                    >
                      <Pressable
                        onPress={() => onAacMethod(method)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active, checked: active }}
                        testID={`setup-aac-${method}`}
                        style={[
                          s.methodPill,
                          { minHeight: Math.max(40, hit - 8) },
                          active && { backgroundColor: C.primary, borderColor: C.primary },
                        ]}
                      >
                        <Text style={[s.methodPillText, active && { color: C.white }]}>
                          {t(`prefs.aacMethod.options.${method}`)}
                        </Text>
                      </Pressable>
                    </ScanTarget>
                  );
                })}
              </View>
            </View>

            {/* How long each choice waits. Stepper, not a slider: two big
                targets a switch or dwell user can actually operate. */}
            <View style={[s.prefRow, { borderColor: theme.cardBorder, alignItems: "flex-start", flexDirection: "column" }]}>
              <Text style={[s.prefLabel, { color: theme.text }]}>{t("prefs.scanDelay.label")}</Text>
              <Text style={[s.prefSub, { color: theme.textMuted }]}>{t("prefs.scanDelay.sub")}</Text>
              <View style={s.scanRow}>
                <ScanTarget
                  onActivate={() => onScanDelay(scanDelayMs - SCAN_DELAY_STEP_MS)}
                  label={t("prefs.scanDelay.min")}
                  radius={999}
                >
                  <Pressable
                    onPress={() => onScanDelay(scanDelayMs - SCAN_DELAY_STEP_MS)}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: scanDelayMs <= MIN_AAC_SCAN_DELAY_MS }}
                    testID="setup-scan-quicker"
                    style={[s.stepBtn, { minHeight: hit }]}
                  >
                    <Text style={s.stepBtnText}>{t("prefs.scanDelay.min")}</Text>
                  </Pressable>
                </ScanTarget>
                <Text style={[s.scanValue, { color: theme.text }]} testID="setup-scan-value">
                  {t("prefs.scanDelay.value", { seconds: scanSeconds })}
                </Text>
                <ScanTarget
                  onActivate={() => onScanDelay(scanDelayMs + SCAN_DELAY_STEP_MS)}
                  label={t("prefs.scanDelay.max")}
                  radius={999}
                >
                  <Pressable
                    onPress={() => onScanDelay(scanDelayMs + SCAN_DELAY_STEP_MS)}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: scanDelayMs >= MAX_AAC_SCAN_DELAY_MS }}
                    testID="setup-scan-slower"
                    style={[s.stepBtn, { minHeight: hit }]}
                  >
                    <Text style={s.stepBtnText}>{t("prefs.scanDelay.max")}</Text>
                  </Pressable>
                </ScanTarget>
              </View>
            </View>
          </View>
        )}
      </View>

      {/* 3 · Just for today: additive session chips, gone tonight. */}
      <View style={[s.section, card]} testID="setup-session">
        <View style={s.sectionHead}>
          <Text accessibilityRole="header" style={[s.sectionTitle, { color: theme.text }]}>
            {t("session.title")}
          </Text>
          <Text style={s.sessionBadge}>{t("session.chip")}</Text>
        </View>
        <Text style={[s.sectionBody, { color: theme.textMuted }]}>{t("session.body")}</Text>
        <View style={s.chipWrap}>
          {SESSION_CHOICE_FIELDS.map((field) => {
            const on = session[field] === true;
            return (
              <ScanTarget
                key={field}
                onActivate={() => onSessionToggle(field, !on)}
                label={t(`session.items.${field}`)}
                radius={999}
              >
                <Pressable
                  onPress={() => onSessionToggle(field, !on)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  testID={`session-chip-${field}`}
                  style={[
                    s.sessionChip,
                    { minHeight: hit },
                    on && { backgroundColor: C.primary, borderColor: C.primary },
                  ]}
                >
                  <Text style={[s.sessionChipText, on && { color: C.white }]}>
                    {t(`session.items.${field}`)}
                  </Text>
                  <Text style={[s.sessionChipState, on && { color: C.white }]}>
                    {on ? t("session.onState") : t("session.offState")}
                  </Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      </View>

      {/* 4 · With an adult: pending asks (cancellable) + adult-set rows. */}
      <View style={[s.section, card]} testID="setup-adult">
        <Text accessibilityRole="header" style={[s.sectionTitle, { color: theme.text }]}>
          {t("adult.title")}
        </Text>
        <Text style={[s.sectionBody, { color: theme.textMuted }]}>{t("adult.body")}</Text>

        {requests.length === 0 && adultRows.length === 0 ? (
          <Text style={[s.stateLine, { color: theme.textMuted }]}>{t("adult.empty")}</Text>
        ) : (
          <View style={{ gap: 8, marginTop: 10 }}>
            {requests.map((request) => {
              const support = labelForField(request.field);
              const when = askedWhen(request.requestedAt);
              const line = request.approverName
                ? when
                  ? t("adult.askedWithName", { name: request.approverName, when })
                  : t("adult.askedNoDate")
                : when
                  ? t("adult.askedNoName", { when })
                  : t("adult.askedNoDate");
              return (
                <View
                  key={request.id}
                  style={[s.adultRow, { borderColor: theme.cardBorder }]}
                  testID={`adult-pending-${request.field}`}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.prefLabel, { color: theme.text }]}>
                      {t("adult.turnOff", { support })}
                    </Text>
                    <Text style={[s.prefSub, { color: theme.textMuted }]}>{line}</Text>
                  </View>
                  <ScanTarget
                    onActivate={() => void onCancel(request)}
                    label={t("adult.cancelAria", { support })}
                    radius={999}
                  >
                    <Pressable
                      onPress={() => void onCancel(request)}
                      accessibilityRole="button"
                      accessibilityLabel={t("adult.cancelAria", { support })}
                      accessibilityState={{ busy: cancelling.includes(request.id) }}
                      testID={`adult-cancel-${request.id}`}
                      style={[s.smallBtn, { minHeight: hit }]}
                    >
                      <Text style={s.smallBtnText}>{t("adult.cancel")}</Text>
                    </Pressable>
                  </ScanTarget>
                </View>
              );
            })}

            {adultRows.map((field) => {
              const support = labelForField(field);
              return (
                <View
                  key={field}
                  style={[s.adultRow, { borderColor: theme.cardBorder }]}
                  testID={`adult-managed-${field}`}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.prefLabel, { color: theme.text }]}>{support}</Text>
                    <Text style={[s.prefSub, { color: theme.textMuted }]}>{t("adult.adultSetBody")}</Text>
                  </View>
                  <ScanTarget
                    onActivate={() => void onAsk(field)}
                    label={t("adult.askAria", { support })}
                    radius={999}
                  >
                    <Pressable
                      onPress={() => void onAsk(field)}
                      accessibilityRole="button"
                      accessibilityLabel={t("adult.askAria", { support })}
                      accessibilityState={{ busy: askingFields.includes(field) }}
                      testID={`adult-ask-${field}`}
                      style={[s.smallBtn, s.smallBtnPrimary, { minHeight: hit }]}
                    >
                      <Text style={[s.smallBtnText, { color: C.white }]}>{t("adult.ask")}</Text>
                    </Pressable>
                  </ScanTarget>
                </View>
              );
            })}
          </View>
        )}
      </View>
      {/* RT-09: a sign-out on the settings screen the tablet rail opens. */}
      <Pressable
        onPress={() => void logout()}
        accessibilityRole="button"
        accessibilityLabel={t("signOut")}
        testID="learner-setup-sign-out"
        style={[s.signOut, { minHeight: hit, borderColor: C.slateBorder }]}
      >
        <Text style={[s.signOutText, { color: theme.text }]}>{t("signOut")}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 24, marginBottom: 2 },
  sub: { fontFamily: FONT.body, fontSize: 13 },
  notice: { fontFamily: FONT.bodyBold, fontSize: 13, minHeight: 20, marginTop: 8, marginBottom: 4 },
  signOut: { marginTop: 18, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  signOutText: { fontFamily: FONT.bodyBold, fontSize: 16 },
  section: { borderWidth: 1.5, borderRadius: RADIUS.lg, padding: 14, marginBottom: 12, ...shadow(2) },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  sectionTitle: { fontFamily: FONT.heading, fontSize: 16 },
  sectionBody: { fontFamily: FONT.body, fontSize: 12.5, marginTop: 2 },
  floorBadge: {
    fontFamily: FONT.bodyBold, fontSize: 10.5, color: C.learnerFloorFg,
    backgroundColor: C.learnerFloorBg, borderRadius: 999,
    paddingHorizontal: 8, paddingVertical: 3, overflow: "hidden",
  },
  sessionBadge: {
    fontFamily: FONT.bodyBold, fontSize: 10.5, color: C.primary,
    backgroundColor: C.primaryWash, borderRadius: 999,
    paddingHorizontal: 8, paddingVertical: 3, overflow: "hidden",
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  floorChip: {
    backgroundColor: C.learnerFloorBg, borderWidth: 1, borderColor: C.learnerFloorBorder,
    borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8,
  },
  floorChipText: { fontFamily: FONT.bodyBold, fontSize: 12.5, color: C.learnerFloorFg },
  stateLine: { fontFamily: FONT.bodyBold, fontSize: 13, marginTop: 10 },
  retryBtn: {
    marginTop: 8, alignSelf: "flex-start", borderWidth: 1.5, borderColor: C.border,
    borderRadius: 999, paddingHorizontal: 16, alignItems: "center", justifyContent: "center",
  },
  retryText: { fontFamily: FONT.bodyBold, fontSize: 13, color: C.ink },
  prefRow: {
    flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1,
    borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10,
  },
  prefIcon: { minWidth: 24, textAlign: "center", fontSize: 16, fontWeight: "700" },
  prefLabel: { fontFamily: FONT.bodyBold, fontSize: 13.5 },
  prefSub: { fontFamily: FONT.body, fontSize: 11.5, marginTop: 1 },
  adultSetLine: { fontFamily: FONT.bodyBold, fontSize: 11, color: C.learnerFloorFg, marginTop: 3 },
  pendingLine: { fontFamily: FONT.bodyBold, fontSize: 11, color: C.stateDegradedFg, marginTop: 3 },
  stateWord: { fontFamily: FONT.bodyBold, fontSize: 12.5 },
  stateOn: { color: C.primary },
  stateOff: { color: C.muted },
  methodPill: {
    borderWidth: 1.5, borderColor: C.border, borderRadius: 999,
    paddingHorizontal: 12, paddingVertical: 8, alignItems: "center", justifyContent: "center",
  },
  methodPillText: { fontFamily: FONT.bodyBold, fontSize: 12.5, color: C.ink },
  scanRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10, flexWrap: "wrap" },
  stepBtn: {
    borderWidth: 1.5, borderColor: C.border, borderRadius: 999,
    paddingHorizontal: 16, alignItems: "center", justifyContent: "center",
  },
  stepBtnText: { fontFamily: FONT.bodyBold, fontSize: 13, color: C.ink },
  scanValue: { fontFamily: FONT.bodyBold, fontSize: 13.5 },
  sessionChip: {
    borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md,
    paddingHorizontal: 14, paddingVertical: 8, alignItems: "center", justifyContent: "center",
  },
  sessionChipText: { fontFamily: FONT.bodyBold, fontSize: 13, color: C.ink },
  sessionChipState: { fontFamily: FONT.body, fontSize: 10.5, color: C.muted, marginTop: 1 },
  adultRow: {
    flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1,
    borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, flexWrap: "wrap",
  },
  smallBtn: {
    borderWidth: 1.5, borderColor: C.border, borderRadius: 999,
    paddingHorizontal: 14, alignItems: "center", justifyContent: "center",
  },
  smallBtnPrimary: { backgroundColor: C.primary, borderColor: C.primary },
  smallBtnText: { fontFamily: FONT.bodyBold, fontSize: 12.5, color: C.ink },
});
