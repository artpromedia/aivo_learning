import * as React from "react";
import { Platform, View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { MobileButton } from "@mobile/components/mobile-foundation";
import {
  getBaselineAccessModes,
  saveBaselineAccessPreferences,
  accessModeErrorDetails,
  ACCESS_MODE_NOT_AVAILABLE,
  ACCESS_PREFERENCES_STALE_VERSION,
  type AccessModeStatus,
  type BaselineAccessModesResult,
  type BaselineResponseMode,
} from "@/lib/api/baseline-access-modes";
import type { AccessPreferences } from "@/lib/api/baseline-new";

/**
 * The pre-run access check intersects the server's access states with the
 * response surfaces the runner actually implements. Writes echo the version
 * read, and stale writes reload the current preference. ADR 0009 Rule A.
 */
type RunnerResponseMode = "touch" | "partner" | "keyboard";

export interface BaselineAccessSelection {
  responseMode: RunnerResponseMode | null;
  readAloud: NonNullable<AccessPreferences["readAloud"]>;
}

function supportsResponseMode(mode: BaselineResponseMode): mode is RunnerResponseMode {
  // Partner assistance uses the same choice buttons. Expo web supports
  // standard keyboard activation of those buttons.
  return mode === "touch" || mode === "partner" || (mode === "keyboard" && Platform.OS === "web");
}

const RESPONSE_MODES: ReadonlyArray<{ id: BaselineResponseMode; labelKey: string }> = [
  { id: "touch", labelKey: "modeTouch" },
  { id: "keyboard", labelKey: "modeKeyboard" },
  { id: "speech", labelKey: "modeSpeech" },
  { id: "partner", labelKey: "modePartner" },
  { id: "aac", labelKey: "modeAac" },
];
const READ_ALOUD_OPTIONS: ReadonlyArray<{ id: NonNullable<AccessPreferences["readAloud"]>; labelKey: string }> = [
  { id: "always", labelKey: "readAloudAlways" },
  { id: "onRequest", labelKey: "readAloudOnRequest" },
  { id: "off", labelKey: "readAloudOff" },
];

/** Device-default fallback when the state check itself cannot be made. */
const FALLBACK_MODES: AccessModeStatus[] = [
  { mode: "touch", state: "available", reason: null, source: "device_default", retryable: false, required: false },
  { mode: "keyboard", state: "available", reason: null, source: "device_default", retryable: false, required: false },
  { mode: "partner", state: "unavailable", reason: "not_evaluated", source: "device_default", retryable: true, required: false },
];

type Load = { status: "loading" } | { status: "ready"; data: BaselineAccessModesResult } | { status: "unavailable" };

function AccessChip({ label, selected, disabled, onPress, testID, sub }: {
  label: string; selected: boolean; disabled?: boolean; onPress: () => void; testID: string; sub?: string | null;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      aria-checked={selected}
      accessibilityLabel={sub ? `${label}. ${sub}` : label}
      testID={testID}
      style={[s.chip, selected && s.chipOn, disabled && s.chipOff]}
    >
      <Text style={[s.chipText, selected && s.chipTextOn, disabled && s.chipTextOff]}>{label}</Text>
      {sub ? <Text style={s.chipSub}>{sub}</Text> : null}
    </Pressable>
  );
}

export function BaselineAccessCheck({ learnerId, onSelection, startNotice }: {
  learnerId: string;
  onSelection: (selection: BaselineAccessSelection) => void;
  /** A typed start refusal the parent screen wants shown here (mode_not_available). */
  startNotice?: string | null;
}) {
  const tae = useTranslations("assessmentEcosystem.baseline");
  const tas = useTranslations("assessmentEcosystem.baseline.accessStates");
  const t = useTranslations("mobile.pages.baseline");
  const [load, setLoad] = React.useState<Load>({ status: "loading" });
  const [responseMode, setResponseMode] = React.useState<RunnerResponseMode | null>(null);
  const [readAloud, setReadAloud] = React.useState<NonNullable<AccessPreferences["readAloud"]>>("onRequest");
  const [notice, setNotice] = React.useState<string | null>(null);
  const version = React.useRef(0);
  const alive = React.useRef(true);
  React.useEffect(() => () => { alive.current = false; }, []);

  const modes = load.status === "ready" ? load.data.modes : FALLBACK_MODES;
  const byMode = React.useMemo(() => Object.fromEntries(modes.map((m) => [m.mode, m])) as Partial<Record<BaselineResponseMode, AccessModeStatus>>, [modes]);
  const activeMode = responseMode && byMode[responseMode]?.state === "available" ? responseMode : null;
  const readAloudRestricted = load.status === "ready" && load.data.constructRestrictions.restrictions.some((r) => r.refuses.includes("readAloud"));

  const fetchModes = React.useCallback(async () => {
    setLoad({ status: "loading" });
    const res = await getBaselineAccessModes(learnerId);
    if (!alive.current) return null;
    if (res.status !== "success" || !res.data) {
      setLoad({ status: "unavailable" });
      return null;
    }
    version.current = res.data.preferencesVersion;
    setLoad({ status: "ready", data: res.data });
    return res.data;
  }, [learnerId]);

  const restorePreferences = React.useCallback((data: BaselineAccessModesResult | null) => {
    if (!data || !alive.current) return;
    const stored = data.preferences;
    if (stored?.readAloud) setReadAloud(stored.readAloud);
    const mode = stored?.responseMode;
    setResponseMode(mode && supportsResponseMode(mode) && data.modes.some((m) => m.mode === mode && m.state === "available") ? mode : null);
  }, []);

  React.useEffect(() => {
    void fetchModes().then(restorePreferences);
  }, [fetchModes, restorePreferences]);

  React.useEffect(() => {
    onSelection({ responseMode: activeMode, readAloud });
  }, [activeMode, readAloud, onSelection]);

  /** Best-effort persist with the version this screen read; stale → reload the live choice. */
  const persist = React.useCallback(
    async (patch: { responseMode?: RunnerResponseMode; readAloud?: NonNullable<AccessPreferences["readAloud"]> }) => {
      if (load.status !== "ready") return;
      const res = await saveBaselineAccessPreferences(learnerId, { expectedVersion: version.current, ...patch });
      if (!alive.current) return;
      if (res.status === "success" && res.data) {
        version.current = res.data.preferencesVersion;
        setNotice(null);
        return;
      }
      const err = res.status === "error" ? res.error : undefined;
      const detail = accessModeErrorDetails(err);
      if (detail.code === ACCESS_PREFERENCES_STALE_VERSION) {
        const data = await fetchModes();
        if (!alive.current) return;
        restorePreferences(data);
        setNotice(tas("staleVersion"));
        return;
      }
      if (detail.code === ACCESS_MODE_NOT_AVAILABLE) {
        setResponseMode(null);
        await fetchModes();
        if (!alive.current) return;
        setNotice(tas("modeNotAvailable"));
        return;
      }
      setNotice(tas("saveFailed"));
    },
    [fetchModes, learnerId, load.status, restorePreferences, tas],
  );

  const chooseMode = (mode: BaselineResponseMode) => {
    if (!supportsResponseMode(mode) || byMode[mode]?.state !== "available") return;
    if (activeMode === mode) {
      setResponseMode(null);
      return;
    }
    setResponseMode(mode);
    void persist({ responseMode: mode });
  };

  const chooseReadAloud = (value: NonNullable<AccessPreferences["readAloud"]>) => {
    setReadAloud(value);
    void persist({ readAloud: value });
  };

  const reasonFor = (status: AccessModeStatus): string | null => {
    if (status.state === "available") return status.required ? tas("required") : null;
    if (status.state === "requires_permission") return tas("unavailableFixed");
    if (status.state === "pending_review") return status.reason === "awaiting_adult_review" ? tas("awaitingReview") : tas("pendingReview");
    return status.retryable ? tas("unavailableRetry") : tas("unavailableFixed");
  };

  const anyRetryable = RESPONSE_MODES.some(({ id }) => supportsResponseMode(id) && byMode[id]?.state === "unavailable" && byMode[id]?.retryable);
  const anyPending = RESPONSE_MODES.some(({ id }) => supportsResponseMode(id) && byMode[id]?.state === "pending_review");

  return (
    <View style={s.wrap} testID="baseline-access-check">
      <Text style={s.head} accessibilityRole="header">{tae("accessTitle")}</Text>
      {load.status === "loading" ? (
        <Text style={s.body} accessibilityLiveRegion="polite" testID="baseline-access-loading">{tas("loading")}</Text>
      ) : null}
      {load.status === "unavailable" ? (
        <View style={s.noticeBox} testID="baseline-access-unavailable" accessibilityLiveRegion="polite">
          <Text style={s.noticeTitle} accessibilityRole="header">{tas("unavailableTitle")}</Text>
          <MobileButton label={tas("retryCheck")} variant="outline" onPress={() => void fetchModes()} testID="baseline-access-retry" />
        </View>
      ) : null}
      <View style={s.chipRow} accessibilityRole="radiogroup">
        {RESPONSE_MODES.map((m) => {
          const status = byMode[m.id];
          const supported = supportsResponseMode(m.id);
          const state = supported ? status?.state ?? "unavailable" : "unavailable";
          const disabled = state !== "available";
          const reason = !supported
            ? (m.id === "speech" ? t("speechCaptureUnavailable") : tas("unavailableFixed"))
            : status && reasonFor(status);
          return (
            <AccessChip
              key={m.id}
              label={tae(m.labelKey)}
              sub={reason}
              selected={activeMode === m.id}
              disabled={disabled}
              onPress={() => chooseMode(m.id)}
              testID={`baseline-access-${m.id}${disabled ? `-${state}` : ""}`}
            />
          );
        })}
      </View>
      {anyPending ? <Text style={s.body} testID="baseline-access-pending-note">{tas("pendingReviewBody")}</Text> : null}
      {load.status === "ready" && anyRetryable ? (
        <MobileButton label={tas("retryCheck")} variant="outline" onPress={() => void fetchModes()} testID="baseline-access-retry" />
      ) : null}
      <Text style={s.head} accessibilityRole="header">{tae("readAloudTitle")}</Text>
      <View style={s.chipRow} accessibilityRole="radiogroup">
        {READ_ALOUD_OPTIONS.map((o) => (
          <AccessChip
            key={o.id}
            label={tae(o.labelKey)}
            selected={readAloud === o.id}
            onPress={() => chooseReadAloud(o.id)}
            testID={`baseline-read-aloud-${o.id}`}
          />
        ))}
      </View>
      {readAloudRestricted && readAloud !== "off" ? (
        <Text style={s.body} testID="baseline-access-construct-note">{tas("constructNote")}</Text>
      ) : null}
      {notice ? <Text style={s.alert} accessibilityLiveRegion="polite" testID="baseline-access-notice">{notice}</Text> : null}
      {startNotice ? <Text style={s.alert} accessibilityRole="alert" testID="baseline-access-start-notice">{startNotice}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: SPACE.sm },
  head: { fontFamily: FONT.bodyBold, fontSize: 15, color: C.ink, marginTop: SPACE.sm },
  body: { fontFamily: FONT.bodyMd, fontSize: 14, lineHeight: 20, color: C.ink2 },
  alert: { fontFamily: FONT.bodyBold, fontSize: 14, lineHeight: 20, color: C.dangerInk },
  noticeBox: { gap: SPACE.sm, padding: SPACE.md, borderRadius: RADIUS.row, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  noticeTitle: { fontFamily: FONT.bodyBold, fontSize: 15, color: C.ink },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm },
  chip: { minHeight: TARGET.min, justifyContent: "center", paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: C.ink2, backgroundColor: C.card, maxWidth: "100%" },
  chipOn: { borderColor: C.actionBg, borderWidth: 2 },
  chipOff: { opacity: 0.55, borderStyle: "dashed" },
  chipText: { fontFamily: FONT.bodyMd, fontSize: 15, color: C.ink },
  chipTextOn: { fontFamily: FONT.bodyBold, color: C.actionBg },
  chipTextOff: { color: C.ink2 },
  chipSub: { fontFamily: FONT.bodyMd, fontSize: 12, lineHeight: 16, color: C.ink2, marginTop: 2 },
});
