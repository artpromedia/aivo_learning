/**
 * The mobile language settings section.
 *
 * Settings previously had no language control at all: the app followed the device language,
 * or whatever had been written to SecureStore, and a parent who had chosen Spanish on the web
 * had no way to see or change that choice here. This section is the mobile half of the same
 * account-scoped record the web writes — three user scopes, plus the family cascade for
 * guardians and a per-learner list showing which children carry their own language.
 *
 * Two behaviours are contractual rather than cosmetic:
 *
 *   • **A server change applies to the running app immediately.** No "restart to see this",
 *     except for the one case the OS genuinely requires — the native RTL flip, which is
 *     surfaced as its own explained, actionable prompt rather than a silent half-applied
 *     layout.
 *   • **Every touch target is at least 44×44** and every row states its status in WORDS, not
 *     colour alone.
 */
import * as React from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Card } from "@mobile/components/ui";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useAccountLocale } from "@mobile/useAccountLocale";
import type { SupportedLocale } from "@aivo/i18n-contract";
import type { UserLocaleField } from "@/lib/api/locale";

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
  /** True for a guardian — only they see the family learning language action. */
  canSetFamilyLanguage = false,
  /** Opens the family cascade flow. Absent = the action is not offered. */
  onOpenFamilyLanguage,
  /** Mirrors the chosen locale into SecureStore. */
  cacheLocale,
}: {
  userId?: string | null;
  canSetFamilyLanguage?: boolean;
  onOpenFamilyLanguage?: (locale: SupportedLocale) => void;
  cacheLocale?: (locale: SupportedLocale) => Promise<void>;
}) {
  const t = useTranslations("language");
  const { locale: activeLocale, setLocale, dir, needsRestart } = useLocale();
  const account = useAccountLocale({ userId, setLocale, cacheLocale });
  const [expanded, setExpanded] = React.useState<UserLocaleField | null>(null);

  const options = account.data?.options ?? [];
  const nameOf = (locale: string | null | undefined) =>
    options.find((o) => o.tag === locale)?.nativeName ?? locale ?? "";
  const currentName = nameOf(account.data?.effective.uiLocale ?? activeLocale);

  const errorText = account.errorCode
    ? t(`error.${ERROR_CODES.has(account.errorCode) ? account.errorCode : "UNKNOWN"}`, {
        locale: currentName,
      })
    : null;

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

      {/* Signed out: the device cache is the only store available, and the section says so
          rather than implying the choice will follow the person to another device. */}
      {!account.loading && !account.data ? (
        <View style={s.note} accessibilityRole="text">
          <Text style={s.noteText}>{t("prefs.signedOutNote")}</Text>
        </View>
      ) : null}

      {account.data
        ? ROWS.map((row, i) => {
            const raw = account.data!.preferences[row.field] as SupportedLocale | null;
            const saving = account.savingField === row.field;
            const saved = account.savedField === row.field;
            const open = expanded === row.field;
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
                  onPress={() => setExpanded(open ? null : row.field)}
                  style={s.row}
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

                {/* Status in WORDS, never colour alone. */}
                {saved ? (
                  <Text style={s.savedText} accessibilityLiveRegion="polite">
                    {t("prefs.saved")}
                  </Text>
                ) : row.nullable && raw === null ? (
                  <Text style={s.hintText}>{t("prefs.followsInterface")}</Text>
                ) : null}

                {open ? (
                  <ScrollView style={s.picker} nestedScrollEnabled>
                    {row.nullable ? (
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ selected: raw === null }}
                        onPress={() => {
                          void account.save(row.field, null);
                          setExpanded(null);
                        }}
                        style={[s.option, raw === null && s.optionSelected]}
                      >
                        <Text style={s.optionName}>{t("prefs.useInterface")}</Text>
                      </Pressable>
                    ) : null}
                    {options.map((option) => {
                      const selected = option.tag === raw;
                      return (
                        <Pressable
                          key={option.tag}
                          accessibilityRole="radio"
                          accessibilityState={{ selected, disabled: !option.enabledForOrg }}
                          disabled={!option.enabledForOrg}
                          onPress={() => {
                            void account.save(row.field, option.tag);
                            setExpanded(null);
                          }}
                          style={[
                            s.option,
                            selected && s.optionSelected,
                            !option.enabledForOrg && s.optionDisabled,
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            {/* Native name is primary and never localized. No flags. */}
                            <Text style={s.optionName}>{option.nativeName}</Text>
                            <Text style={s.optionMeta}>
                              {option.displayName} · {option.tag}
                            </Text>
                          </View>
                          <Text style={s.optionStatus}>
                            {selected
                              ? t("switcher.current")
                              : !option.enabledForOrg
                                ? t("status.unavailableForOrg")
                                : option.readiness === "certified"
                                  ? t("status.certified")
                                  : option.readiness === "lessons_only"
                                    ? t("status.lessonsOnly")
                                    : t("status.beingAdded")}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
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

      {/* The family learning language is its own action with its own verb — choosing what
          language a child is TAUGHT in is a different decision from choosing the language of
          your own menus, and one control doing both is how the two get confused. */}
      {canSetFamilyLanguage && account.data && onOpenFamilyLanguage ? (
        <View style={s.familyBlock}>
          <Text style={s.rowTitle}>{t("family.title")}</Text>
          <Text style={s.rowSub}>{t("family.help")}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpenFamilyLanguage(account.data!.effective.uiLocale)}
            style={s.primaryButton}
          >
            <Text style={s.primaryButtonText}>{t("family.action")}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* The one case a restart is genuinely unavoidable: React Native applies the native RTL
          flip only on relaunch. Explained and actionable, in the language just chosen — never
          a silent half-applied layout, and never an untranslated "Restart required". */}
      {needsRestart ? (
        <View style={s.restartBox} accessibilityLiveRegion="polite">
          <Text style={s.restartTitle}>{t("restart.title", { locale: currentName })}</Text>
          <Text style={s.restartBody}>{t("restart.body", { locale: currentName })}</Text>
          <Text style={s.restartHint} accessibilityRole="text">
            {dir === "rtl" ? t("restart.action") : t("restart.later")}
          </Text>
        </View>
      ) : null}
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
  rowValue: { minWidth: 96, alignItems: "flex-end" },
  rowTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  rowSub: { fontSize: 12.2, color: C.muted, marginTop: 2, lineHeight: 16 },
  valueText: { fontWeight: "700", fontSize: 13.5, color: C.primary, textAlign: "right" },
  savedText: { fontSize: 12, fontWeight: "700", color: C.successInk, marginTop: 2 },
  hintText: { fontSize: 12, color: C.muted, marginTop: 2 },
  picker: { maxHeight: 260, marginTop: 6 },
  option: {
    minHeight: TAP,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 8,
  },
  optionSelected: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  optionDisabled: { opacity: 0.6, borderStyle: "dashed" },
  optionName: { fontWeight: "800", fontSize: 14.5, color: C.ink },
  optionMeta: { fontSize: 12, color: C.muted, marginTop: 1, writingDirection: "ltr" },
  optionStatus: { fontSize: 11.5, fontWeight: "700", color: C.muted, maxWidth: 120, textAlign: "right" },
  note: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 12,
  },
  noteText: { fontSize: 13, color: C.slateMuted, lineHeight: 18 },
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
  primaryButtonText: { color: "#fff", fontWeight: "800", fontSize: 14.5 },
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
  restartHint: { fontWeight: "700", fontSize: 13, color: C.primary, marginTop: 8, minHeight: 22 },
});

export default LanguageSettings;
