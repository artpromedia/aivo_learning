import { ACCESS } from "@mobile/components/auth/accessStyles";
/**
 * The reusable native interface-language picker (unified-i18n Wave 7).
 *
 * One bottom-sheet listbox for every mobile surface that offers a language:
 * the pre-auth screens (via `PreAuthLanguageControl` / `PreAuthLanguageOverlay`)
 * and the authenticated Language & region rows (LanguageSettings).
 *
 * Contract points (non-negotiable in review):
 *   • Options derive from the CONTRACT registry (`publicLocaleOptions`) or the
 *     authenticated payload's overlay rows — never a literal array. Public rows
 *     exist synchronously, before any account request, and are never empty.
 *   • Native names (endonyms) are primary; the localized exonym + tag line is
 *     pinned LTR. No flags.
 *   • Disabled locales stay VISIBLE with a worded, translated reason
 *     (`language.status.*`) — never colour alone, never hidden.
 *   • Every row is at least 48pt tall and uses logical layout (row +
 *     start/end margins) so RTL mirrors correctly; no fixed heights, so
 *     Dynamic Type at fontScale 2 wraps instead of clipping.
 *   • VoiceOver/TalkBack: role radio, state {selected, disabled}, label =
 *     native name + the same worded status, hint = `switcher.footer`.
 */
import * as React from "react";
import { AccessibilityInfo, Modal, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useLocale, useTranslations, type TFn } from "@mobile/i18n";
import {
  publicLocaleOptions,
  type LocaleOption,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import { Icon } from "@mobile/icons";
import { planRestart } from "@mobile/restartMachine";
import { RestartPrompt, nativeIsRTL } from "@mobile/components/RestartPrompt";
import { recordLocaleDecision } from "@mobile/localeTelemetry";
import { setAnonymousChoice } from "@mobile/anonymousChoice";

/** Minimum accessible target (44pt) and row height (48pt) per the design spec. */
const TAP = 44;
const ROW = 48;

/** A row that cannot be committed right now, for any reason. */
export function optionDisabled(option: LocaleOption): boolean {
  return option.disabledReason !== null || !option.enabledForOrg;
}

/** The WORDED status a row shows — current, a disabled reason, or readiness. */
export function optionStatusText(option: LocaleOption, selected: boolean, t: TFn): string {
  if (selected) return t("switcher.current");
  switch (option.disabledReason) {
    case "released":
      return t("status.notReleased");
    case "org":
      return t("status.unavailableForOrg");
    case "account":
      return t("status.accountRestricted");
    case "temp":
      return t("status.tempUnavailable");
    default:
      break;
  }
  if (!option.enabledForOrg) return t("status.unavailableForOrg");
  if (option.readiness === "certified") return t("status.certified");
  if (option.readiness === "lessons_only") return t("status.lessonsOnly");
  return t("status.beingAdded");
}

export interface LanguageSheetProps {
  visible: boolean;
  onClose: () => void;
  /** The locale currently in effect for the scope being edited (null = follows interface). */
  currentLocale: SupportedLocale | string | null;
  options: readonly LocaleOption[];
  onSelect: (option: LocaleOption) => void;
  /** Sheet heading; defaults to `language.switcher.title`. */
  title?: string;
  /** Optional line under the title (e.g. `language.auth.keep` pre-auth). */
  subtitle?: string | null;
  /** Optional "Follow my interface language" row for nullable account scopes. */
  followInterfaceRow?: { selected: boolean; onSelect: () => void } | null;
  testIdPrefix?: string;
}

/** Modal bottom-sheet listbox of locale rows. Presentation-only: the caller
 *  supplies options and owns the commit (persist + announce + restart). */
export function LanguageSheet({
  visible,
  onClose,
  currentLocale,
  options,
  onSelect,
  title,
  subtitle,
  followInterfaceRow,
  testIdPrefix = "language-sheet",
}: LanguageSheetProps) {
  const t = useTranslations("language");
  const ta = useTranslations("mobile.actions");
  const pressStart = React.useRef<{ pageX: number; pageY: number } | null>(null);
  const onBackdropPressIn = (event: GestureResponderEvent) => {
    const { pageX, pageY } = event.nativeEvent;
    pressStart.current = { pageX, pageY };
  };
  const onBackdropPress = (event: GestureResponderEvent) => {
    const start = pressStart.current;
    pressStart.current = null;
    if (!start) return;
    const { pageX, pageY } = event.nativeEvent;
    if (Math.hypot(pageX - start.pageX, pageY - start.pageY) > 12) return;
    onClose();
  };
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable
          style={s.backdropTouch}
          onPressIn={onBackdropPressIn}
          onPress={onBackdropPress}
          accessibilityRole="button"
          accessibilityLabel={ta("close")}
          testID={`${testIdPrefix}-backdrop`}
        />
        <View style={s.sheet} testID={testIdPrefix}>
          <Text style={s.title} accessibilityRole="header">
            {title ?? t("switcher.title")}
          </Text>
          {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
          <ScrollView style={s.list} contentContainerStyle={s.listContent}>
            {followInterfaceRow ? (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: followInterfaceRow.selected }}
                accessibilityLabel={t("prefs.useInterface")}
                onPress={followInterfaceRow.onSelect}
                style={[s.row, followInterfaceRow.selected && s.rowSelected]}
                testID="language-option-follow-interface"
              >
                <View style={s.rowText}>
                  <Text style={s.rowName}>{t("prefs.useInterface")}</Text>
                </View>
                {followInterfaceRow.selected ? (
                  <Icon name="check" size={18} color={C.primary} />
                ) : null}
              </Pressable>
            ) : null}
            {options.map((option) => {
              const selected = option.tag === currentLocale;
              const disabled = optionDisabled(option);
              const status = optionStatusText(option, selected, t);
              return (
                <Pressable
                  key={option.tag}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled }}
                  // Native name first, then the same worded status the row
                  // shows — a screen-reader user hears WHY a row is off.
                  accessibilityLabel={`${option.nativeName}. ${status}`}
                  accessibilityHint={t("switcher.footer")}
                  accessibilityLanguage={option.tag}
                  disabled={disabled}
                  onPress={() => onSelect(option)}
                  style={[s.row, selected && s.rowSelected, disabled && s.rowDisabled]}
                  // Static "language-option-" stem: exactly one sheet is open
                  // at a time, so rows need no per-instance prefix — and the
                  // Maestro id audit can verify the stem statically.
                  testID={`language-option-${option.tag}`}
                >
                  <View style={s.rowText}>
                    {/* Endonym is primary and never localized. No flags. */}
                    <Text style={s.rowName} accessibilityLanguage={option.tag}>
                      {option.nativeName}
                    </Text>
                    {/* Exonym + tag secondary line, pinned LTR in every layout. */}
                    <Text style={s.rowMeta}>
                      {option.displayName} · {option.tag}
                    </Text>
                  </View>
                  {/* Status in WORDS, never colour alone. */}
                  <View style={s.rowEnd}>
                    <Text style={s.rowStatus}>{status}</Text>
                    {selected ? <Icon name="check" size={18} color={C.primary} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          <Text style={s.footer}>{t("switcher.footer")}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={s.close}
            testID="language-sheet-close"
          >
            <Text style={s.closeText}>{ta("close")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** The compact globe trigger — pill with the current native name, or icon-only
 *  where space demands it. Always at least 44pt. */
export function LanguageTrigger({
  onPress,
  iconOnly = false,
  testID = "language-trigger",
}: {
  onPress: () => void;
  iconOnly?: boolean;
  testID?: string;
}) {
  const t = useTranslations("language");
  const { locale, nativeName } = useLocale();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("switcher.triggerLabel", { locale: nativeName(locale) })}
      hitSlop={6}
      style={[s.trigger, iconOnly && s.triggerIconOnly]}
      testID={testID}
    >
      <Icon name="globe" size={18} color={C.primary} />
      {iconOnly ? null : (
        <Text style={s.triggerText} accessibilityLanguage={locale} numberOfLines={1}>
          {nativeName(locale)}
        </Text>
      )}
    </Pressable>
  );
}

/**
 * The shared ANONYMOUS control state: options, sheet/restart visibility and
 * the commit path. One hook so the inline control and the floating overlay
 * cannot drift.
 */
function usePreAuthLanguage() {
  const t = useTranslations("language");
  const { locale, setLocale, nativeName, layoutDirection } = useLocale();
  const [open, setOpen] = React.useState(false);
  const [restartOpen, setRestartOpen] = React.useState(false);
  const announceFor = React.useRef<SupportedLocale | null>(null);

  // Contract registry rows — synchronous, never empty, no network.
  const options = React.useMemo(() => publicLocaleOptions(locale as SupportedLocale), [locale]);

  // Announce AFTER the provider re-rendered in the new language, so the
  // sentence is spoken in the language just chosen.
  React.useEffect(() => {
    if (announceFor.current === locale) {
      announceFor.current = null;
      try {
        AccessibilityInfo.announceForAccessibility(
          t("switcher.announceChanged", { locale: nativeName(locale) }),
        );
      } catch {
        /* announcement is best-effort */
      }
    }
  }, [locale, nativeName, t]);

  const commit = React.useCallback(
    (option: LocaleOption) => {
      setOpen(false);
      if (option.tag === locale) return;
      const plan = planRestart(option.tag, layoutDirection ? layoutDirection === "rtl" : nativeIsRTL());
      announceFor.current = option.tag;
      // Applies immediately + persists via the provider's SecureStore contract.
      setLocale(option.tag);
      // The promotion MARKER, distinct from the locale cache: only this explicit signed-out
      // pick may be promoted to the account after sign-in — never a hydrated resolution.
      void setAnonymousChoice(option.tag).catch(() => {});
      recordLocaleDecision("anonymous-cache", option.tag);
      if (plan.needed) setRestartOpen(true);
    },
    [locale, setLocale, layoutDirection],
  );

  return {
    locale,
    nativeName,
    subtitle: t("auth.keep", { locale: nativeName(locale) }),
    options,
    open,
    setOpen,
    restartOpen,
    setRestartOpen,
    commit,
  };
}

/**
 * The complete ANONYMOUS language control: trigger + sheet + restart prompt.
 *
 * Mounted on every pre-auth surface. Behavior:
 *   • Options come synchronously from the bundled registry
 *     (`publicLocaleOptions`) — present before any request, never empty,
 *     fully offline. No account call is made.
 *   • Selection applies immediately via the LocaleProvider's `setLocale`,
 *     which persists through the existing SecureStore contract
 *     (LOCALE_STORAGE_KEY) — the same value sign-in reconciliation promotes.
 *   • Exactly ONE screen-reader announcement per completed change, spoken in
 *     the NEW language (`switcher.announceChanged`). No toast.
 *   • A direction flip opens the actionable RestartPrompt.
 */
export function PreAuthLanguageControl({
  iconOnly = false,
  testIdPrefix = "preauth-language",
  testID = "preauth-language-trigger",
}: {
  iconOnly?: boolean;
  testIdPrefix?: string;
  /** The trigger's testID — a stable, statically-auditable literal per mount. */
  testID?: string;
}) {
  const ctl = usePreAuthLanguage();
  return (
    <>
      <LanguageTrigger onPress={() => ctl.setOpen(true)} iconOnly={iconOnly} testID={testID} />
      <LanguageSheet
        visible={ctl.open}
        onClose={() => ctl.setOpen(false)}
        currentLocale={ctl.locale}
        options={ctl.options}
        onSelect={ctl.commit}
        subtitle={ctl.subtitle}
        testIdPrefix={`${testIdPrefix}-sheet`}
      />
      <RestartPrompt visible={ctl.restartOpen} onDismiss={() => ctl.setRestartOpen(false)} />
    </>
  );
}

/** Absolutely-positioned pre-auth mount — floats at the top-end of a surface
 *  without disturbing its layout. Logical `end` inset, so RTL mirrors.
 *
 *  Only the TRIGGER lives inside the absolute wrapper. The sheet and restart
 *  Modals mount as normal-flow siblings: on the Android emulator a Modal
 *  hosted under this `position:absolute` wrapper opened its window and
 *  painted the backdrop but never laid out the sheet itself (every nightly
 *  since 08-30, all five pre-auth language flows; hierarchy shows only the
 *  full-screen backdrop button), while the SAME LanguageSheet mounted in
 *  normal flow (LanguageSettings) renders on the same device. A Modal's
 *  window does not depend on where it sits in the tree, so normal flow is
 *  free — and provably the working configuration. */
export function PreAuthLanguageOverlay({
  iconOnly = false,
  top = 6,
}: {
  iconOnly?: boolean;
  top?: number;
}) {
  const ctl = usePreAuthLanguage();
  return (
    <>
      <View style={[s.overlay, { top }]} pointerEvents="box-none">
        <LanguageTrigger
          onPress={() => ctl.setOpen(true)}
          iconOnly={iconOnly}
          testID="preauth-language-trigger"
        />
      </View>
      <LanguageSheet
        visible={ctl.open}
        onClose={() => ctl.setOpen(false)}
        currentLocale={ctl.locale}
        options={ctl.options}
        onSelect={ctl.commit}
        subtitle={ctl.subtitle}
        testIdPrefix="preauth-language-sheet"
      />
      <RestartPrompt visible={ctl.restartOpen} onDismiss={() => ctl.setRestartOpen(false)} />
    </>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.45)", justifyContent: "flex-end" },
  backdropTouch: { flex: 1 },
  sheet: {
    backgroundColor: C.card,
    borderTopStartRadius: 22,
    borderTopEndRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 24,
    maxHeight: "80%",
  },
  title: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  subtitle: { fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 18 },
  list: { marginTop: 10 },
  listContent: { paddingBottom: 4 },
  row: {
    minHeight: ROW,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingStart: 12,
    paddingEnd: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 8,
  },
  rowSelected: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  // Disabled rows stay visible; the wording carries the reason (never colour alone).
  rowDisabled: { opacity: 0.6, borderStyle: "dashed" },
  rowText: { flex: 1, minWidth: 0 },
  rowName: { fontWeight: "800", fontSize: 15.5, color: C.ink },
  rowMeta: { fontSize: 12, color: C.muted, marginTop: 1, writingDirection: "ltr" },
  // flex-end is LOGICAL in React Native — it mirrors under RTL.
  rowEnd: { alignItems: "flex-end", gap: 2, maxWidth: 140 },
  rowStatus: { fontSize: 11.5, fontWeight: "700", color: C.muted },
  footer: { fontSize: 11.5, color: C.muted, marginTop: 4, lineHeight: 16 },
  close: {
    minHeight: TAP,
    marginTop: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontWeight: "800", fontSize: 14.5, color: C.ink },
  trigger: {
    minHeight: TAP,
    minWidth: TAP,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: 999,
    paddingStart: 12,
    paddingEnd: 12,
  },
  triggerIconOnly: { minWidth: ACCESS.learnerTarget, minHeight: ACCESS.learnerTarget, paddingStart: 0, paddingEnd: 0 },
  triggerText: { fontWeight: "800", fontSize: 13.5, color: C.ink, maxWidth: 140 },
  overlay: { position: "absolute", end: 12, zIndex: 40 },
});

export default LanguageSheet;
