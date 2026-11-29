/**
 * The mobile language settings section.
 *
 * Settings previously had no language control at all: the app followed the device language,
 * or whatever had been written to SecureStore, and a parent who had chosen Spanish on the web
 * had no way to see or change that choice here. This section is the mobile half of the same
 * account-scoped record the web writes — three user scopes, plus the family cascade for
 * guardians (offered only when the server-computed capability says so) and the actionable
 * RTL restart flow.
 *
 * Behaviours that are contractual rather than cosmetic:
 *
 *   • **A server change applies to the running app immediately.** No "restart to see this",
 *     except the one case the OS genuinely requires — the native RTL flip, which is now an
 *     ACTIONABLE prompt (components/RestartPrompt) plus a discoverable reminder banner, never
 *     inert text.
 *   • **Every touch target is at least 44×44** and every row states its status in WORDS —
 *     including the new per-row disabled reasons (`disabledReason` → `language.status.*`).
 *   • **Exactly one announcement per change**: the polite "Saved" line (in the NEW language,
 *     because the app already switched) on success, the assertive error box (in the OLD
 *     language, because the app did not switch) on failure. No toasts.
 *   • **Scope isolation**: each row writes only its own field; nothing here can touch
 *     another scope.
 */
import * as React from "react";
import { View, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Card } from "@mobile/components/ui";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useAccountLocale } from "@mobile/useAccountLocale";
import { publicLocaleOptions, type LocaleOption, type SupportedLocale } from "@aivo/i18n-contract";
import type { UserLocaleField } from "@/lib/api/locale";
import { LanguageSheet, PreAuthLanguageControl } from "@mobile/components/LanguageSheet";
import {
  RestartPrompt,
  clearStaleRestartPending,
  restartNeededFor,
} from "@mobile/components/RestartPrompt";
import { LiteracyLanguageSettingsNote } from "@mobile/components/LiteracyLanguageNote";
import { showsLiteracyLanguageInSettings } from "@/lib/literacy/literacy-language";

/** Minimum accessible target, per WCAG 2.2 AA. Applied to every row and button below. */
const TAP = 44;

const ROWS: Array<{ field: UserLocaleField; labelKey: string; helpKey: string; nullable: boolean }> = [
  { field: "uiLocale", labelKey: "interfaceLabel", helpKey: "interfaceHelp", nullable: false },
  { field: "notificationLocale", labelKey: "notificationLabel", helpKey: "notificationHelp", nullable: true },
  { field: "preferredContentLocale", labelKey: "contentLabel", helpKey: "contentHelp", nullable: true },
];

const ERROR_CODES = new Set([
  "LOCALE_UNSUPPORTED",
  "LOCALE_NOT_ENABLED_FOR_ORG",
  "LOCALE_NOT_CERTIFIED_FOR_SCOPE",
  "LOCKED_BY_ORG_POLICY",
  "LANGUAGE_PREFERENCE_FORBIDDEN",
  "LEARNER_NOT_IN_FAMILY",
  "CASCADE_UNDO_EXPIRED",
  "CASCADE_BATCH_NOT_FOUND",
  "CASCADE_ALREADY_UNDONE",
  "ORG_POLICY_INVALID",
  "NETWORK",
]);

export function LanguageSettings({
  userId,
  /** Opens the family cascade flow. Absent = the action is not offered. */
  onOpenFamilyLanguage,
  /** Mirrors the chosen locale into SecureStore. */
  cacheLocale,
}: {
  userId?: string | null;
  onOpenFamilyLanguage?: (locale: SupportedLocale) => void;
  cacheLocale?: (locale: SupportedLocale) => Promise<void>;
}) {
  const t = useTranslations("language");
  const { locale: activeLocale, setLocale, needsRestart, layoutDirection } = useLocale();
  const account = useAccountLocale({ userId, setLocale, activeLocale, cacheLocale });
  const [openSheet, setOpenSheet] = React.useState<UserLocaleField | null>(null);
  const [restartOpen, setRestartOpen] = React.useState(false);

  // Rows exist BEFORE the account answers and can never be empty: the bundled
  // registry is the floor, the authenticated payload overlays it.
  const options: readonly LocaleOption[] = account.data?.options?.length
    ? account.data.options
    : publicLocaleOptions(activeLocale);
  const nameOf = (locale: string | null | undefined) =>
    options.find((o) => o.tag === locale)?.nativeName ?? locale ?? "";
  const currentName = nameOf(account.data?.effective.uiLocale ?? activeLocale);

  // The pending-direction reminder self-heals: once the native layout matches
  // the active locale again (the restart happened), clear the stale flag.
  React.useEffect(() => {
    if (!needsRestart) void clearStaleRestartPending(layoutDirection);
  }, [needsRestart, layoutDirection]);

  const errorText = account.errorCode
    ? t(`error.${ERROR_CODES.has(account.errorCode) ? account.errorCode : "UNKNOWN"}`, {
        locale: currentName,
      })
    : null;

  // E2E-13: literacy lessons stay in English whatever is chosen here. Say so to anyone
  // whose effective languages are not all English; before the account answers, the app's
  // own language stands in.
  const effective = account.data?.effective;
  const showLiteracyNote = showsLiteracyLanguageInSettings(
    effective
      ? [effective.uiLocale, effective.notificationLocale, effective.preferredContentLocale]
      : [activeLocale],
  );

  const commitOption = async (field: UserLocaleField, option: LocaleOption) => {
    setOpenSheet(null);
    const flips = field === "uiLocale" && restartNeededFor(option.tag, layoutDirection);
    const ok = await account.save(field, option.tag);
    // Prompt only after the preference is PERSISTED (server first, cache after).
    if (ok && flips) setRestartOpen(true);
  };

  return (
    <Card style={{ marginTop: 14 }}>
      <Text style={s.cardTitle}>{t("prefs.title")}</Text>
      <Text style={s.cardSub}>{t("prefs.intro")}</Text>

      {account.loading && !account.data ? (
        <View style={s.loadingRow}>
          <ActivityIndicator color={C.primary} />
          <Text style={s.rowSub}>{t("switcher.applying")}</Text>
        </View>
      ) : null}

      {/* Signed out / account unreachable: the device cache is the only store
          available — say so, and still offer a WORKING interface-language
          control (the same anonymous picker the pre-auth surfaces mount). */}
      {!account.loading && !account.data ? (
        <View style={s.note} accessibilityRole="text">
          <Text style={s.noteText}>{t("prefs.signedOutNote")}</Text>
          <View style={s.noteControl}>
            <PreAuthLanguageControl
              testIdPrefix="settings-device-language"
              testID="settings-device-language-trigger"
            />
          </View>
        </View>
      ) : null}

      {account.data
        ? ROWS.map((row, i) => {
            const raw = account.data!.preferences[row.field] as SupportedLocale | null;
            const saving = account.savingField === row.field;
            const saved = account.savedField === row.field;
            const open = openSheet === row.field;
            const shownValue = raw
              ? nameOf(raw)
              : row.nullable
                ? t("prefs.useInterface")
                : currentName;
            return (
              <View key={row.field} style={i > 0 ? s.rowSpaced : undefined}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open, busy: saving }}
                  // Names the setting AND its current value, so a screen-reader user knows
                  // what this row holds before opening it.
                  accessibilityLabel={`${t(`prefs.${row.labelKey}`)}. ${shownValue}`}
                  accessibilityHint={t(`prefs.${row.helpKey}`)}
                  onPress={() => setOpenSheet(open ? null : row.field)}
                  style={s.row}
                  testID={`language-row-${row.field}`}
                >
                  <View style={s.rowText}>
                    <Text style={s.rowTitle}>{t(`prefs.${row.labelKey}`)}</Text>
                    <Text style={s.rowSub}>{t(`prefs.${row.helpKey}`)}</Text>
                  </View>
                  <View style={s.rowValue}>
                    {saving ? (
                      <ActivityIndicator color={C.primary} />
                    ) : (
                      <Text style={s.valueText} numberOfLines={2}>
                        {shownValue}
                      </Text>
                    )}
                  </View>
                </Pressable>

                {/* Status in WORDS, never colour alone. ONE polite announcement
                    per completed change — in the new language, because the app
                    has already switched. */}
                {saved ? (
                  <Text style={s.savedText} accessibilityLiveRegion="polite">
                    {t("prefs.saved")}
                  </Text>
                ) : row.nullable && raw === null ? (
                  <Text style={s.hintText}>{t("prefs.followsInterface")}</Text>
                ) : null}

                <LanguageSheet
                  visible={open}
                  onClose={() => setOpenSheet(null)}
                  currentLocale={raw}
                  options={options}
                  onSelect={(option) => void commitOption(row.field, option)}
                  title={t(`prefs.${row.labelKey}`)}
                  followInterfaceRow={
                    row.nullable
                      ? {
                          selected: raw === null,
                          onSelect: () => {
                            setOpenSheet(null);
                            void account.save(row.field, null);
                          },
                        }
                      : null
                  }
                  testIdPrefix={`language-sheet-${row.field}`}
                />
              </View>
            );
          })
        : null}

      {errorText ? (
        <View style={s.errorBox} accessibilityLiveRegion="assertive">
          <Text style={s.errorText}>{errorText}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void account.reload()}
            style={s.retry}
          >
            <Text style={s.retryText}>{t("error.retry")}</Text>
          </Pressable>
        </View>
      ) : null}

      {showLiteracyNote ? <LiteracyLanguageSettingsNote /> : null}

      {/* The family learning language is its own action with its own verb — choosing what
          language a child is TAUGHT in is a different decision from choosing the language of
          your own menus. Offered ONLY on the server-computed guardianship capability
          (absent capabilities = deny), never on a client role string. */}
      {account.capabilities.canManageFamilyLanguage && account.data && onOpenFamilyLanguage ? (
        <View style={s.familyBlock}>
          <Text style={s.rowTitle}>{t("family.title")}</Text>
          <Text style={s.rowSub}>{t("family.help")}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpenFamilyLanguage(account.data!.effective.uiLocale)}
            style={s.primaryButton}
            testID="family-language-action"
          >
            <Text style={s.primaryButtonText}>{t("family.action")}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* The one case a restart is genuinely unavoidable: React Native applies the native RTL
          flip only on relaunch. The prompt is ACTIONABLE (components/RestartPrompt); until the
          direction matches, this discoverable reminder re-offers it. The UI meanwhile keeps
          rendering in the CURRENT direction — that is exactly what laterNote says. */}
      {needsRestart && !restartOpen ? (
        <View style={s.restartBox} testID="restart-reminder">
          <Text style={s.restartTitle}>{t("restart.title", { locale: currentName })}</Text>
          <Text style={s.restartBody}>{t("restart.laterNote")}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setRestartOpen(true)}
            style={s.restartButton}
            testID="restart-reoffer"
          >
            <Text style={s.restartButtonText}>{t("restart.now")}</Text>
          </Pressable>
        </View>
      ) : null}

      <RestartPrompt visible={restartOpen} onDismiss={() => setRestartOpen(false)} />
    </Card>
  );
}

const s = StyleSheet.create({
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  cardSub: { fontSize: 12.5, color: C.muted, marginTop: 2, marginBottom: 12, lineHeight: 18 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 },
  row: {
    minHeight: TAP,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  rowSpaced: { borderTopWidth: 1, borderTopColor: C.border, marginTop: 4, paddingTop: 4 },
  rowText: { flex: 1, minWidth: 0 },
  // flex-end is LOGICAL in React Native — it mirrors under RTL.
  rowValue: { minWidth: 96, alignItems: "flex-end" },
  rowTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  rowSub: { fontSize: 12.2, color: C.muted, marginTop: 2, lineHeight: 16 },
  valueText: { fontWeight: "700", fontSize: 13.5, color: C.primary },
  savedText: { fontSize: 12, fontWeight: "700", color: C.successInk, marginTop: 2 },
  hintText: { fontSize: 12, color: C.muted, marginTop: 2 },
  note: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 12,
  },
  noteText: { fontSize: 13, color: C.slateMuted, lineHeight: 18 },
  noteControl: { marginTop: 10, alignItems: "flex-start" },
  errorBox: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: C.dangerBorder,
    backgroundColor: C.dangerWash,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  errorText: { fontSize: 13, color: C.dangerInk, lineHeight: 18 },
  retry: { minHeight: TAP, justifyContent: "center", marginTop: 4 },
  retryText: { fontWeight: "800", fontSize: 13.5, color: C.dangerInk },
  familyBlock: { marginTop: 16, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 14 },
  primaryButton: {
    minHeight: TAP,
    marginTop: 12,
    borderRadius: RADIUS.pill,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  primaryButtonText: { color: C.white, fontWeight: "800", fontSize: 14.5 },
  restartBox: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: C.primary,
    backgroundColor: C.primaryWash2,
    borderRadius: RADIUS.md,
    padding: 14,
  },
  restartTitle: { fontWeight: "800", fontSize: 14.5, color: C.ink },
  restartBody: { fontSize: 13, color: C.slateMuted, marginTop: 4, lineHeight: 18 },
  restartButton: { minHeight: TAP, justifyContent: "center", marginTop: 6 },
  restartButtonText: { fontWeight: "800", fontSize: 13.5, color: C.primary },
});

export default LanguageSettings;
