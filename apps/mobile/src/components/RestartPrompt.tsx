/**
 * The actionable RTL/LTR restart prompt (unified-i18n Wave 8).
 *
 * React Native applies the native layout flip (`I18nManager.forceRTL`) only after
 * recreating the root. Until now the app showed inert copy ("Restart now" rendered
 * as plain text); this modal makes the restart real:
 *
 *   • It renders IN THE NEW LANGUAGE — the commit already applied the locale
 *     app-wide, so `useTranslations` resolves against it by construction.
 *   • Body copy is chosen by the TARGET direction (`bodyToRtl` / `bodyToLtr`).
 *   • "Restart now": await the committed preference, write a resume marker,
 *     then recreate Android's native root (or reload via Updates on iOS).
 *     Dev bundles, disabled updates, unavailable native binaries
 *     and a throwing restart all fall back to the honest `restart.dev`
 *     instruction — never a pretend restart.
 *   • "Later": a pending-direction flag is persisted so Settings can show the
 *     discoverable reminder (`restart.laterNote`) until the direction matches.
 *
 * The decision logic lives in ../restartMachine (pure, node-tested); this file
 * only binds it to expo-updates + SecureStore and renders it.
 */
import * as React from "react";
import { AccessibilityInfo, I18nManager, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import { requireOptionalNativeModule } from "expo-modules-core";
import * as SecureStore from "expo-secure-store";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useLocale, useTranslations } from "@mobile/i18n";
import {
  RESTART_PENDING_KEY,
  RESTART_RESUME_KEY,
  pendingFlagStillRelevant,
  pendingFlagValue,
  performRestart,
  planRestart,
  type Direction,
} from "@mobile/restartMachine";

/** Minimum accessible target, per WCAG 2.2 AA. */
const TAP = 44;

/** The CURRENT native layout direction (false when I18nManager is unavailable). */
export function nativeIsRTL(): boolean {
  try {
    return I18nManager.isRTL;
  } catch {
    return false;
  }
}

/** Whether committing `locale` needs a relaunch to finish the layout flip. */
export function restartNeededFor(locale: string, layoutDirection?: Direction): boolean {
  return planRestart(locale, layoutDirection ? layoutDirection === "rtl" : nativeIsRTL()).needed;
}

/** Persist the "later" reminder flag. Best-effort. */
export async function markRestartPending(direction: Direction): Promise<void> {
  try {
    await SecureStore.setItemAsync(RESTART_PENDING_KEY, direction);
  } catch {
    /* best-effort */
  }
}

/** Clear a pending flag that no longer applies (the restart happened). */
export async function clearStaleRestartPending(layoutDirection?: Direction): Promise<void> {
  try {
    const stored = await SecureStore.getItemAsync(RESTART_PENDING_KEY);
    const renderedRTL = layoutDirection ? layoutDirection === "rtl" : nativeIsRTL();
    if (stored && !pendingFlagStillRelevant(stored, renderedRTL)) {
      await SecureStore.deleteItemAsync(RESTART_PENDING_KEY);
    }
  } catch {
    /* best-effort */
  }
}

/** Is `Updates.reloadAsync` actually available in this bundle? Guarded require —
 *  same convention as crashReport.ts / buildInfo.ts. */
function updatesAvailable(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Updates = require("expo-updates");
    return Updates?.isEnabled === true && typeof Updates?.reloadAsync === "function";
  } catch {
    return false;
  }
}

async function reloadWithDirection(direction: Direction): Promise<void> {
  if (Platform.OS === "android") {
    const restart = requireOptionalNativeModule<{ restartAsync: (wantRTL: boolean) => Promise<void> }>(
      "AivoLocaleRestart",
    );
    if (!restart) throw new Error("Native locale restart is unavailable in this binary");
    await restart.restartAsync(direction === "rtl");
    return;
  }
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const Updates = require("expo-updates");
  await Updates.reloadAsync();
}

export function RestartPrompt({
  visible,
  onDismiss,
}: {
  visible: boolean;
  /** Called on "Later" (and after the dev instruction is acknowledged). */
  onDismiss: () => void;
}) {
  const t = useTranslations("language");
  const { locale, nativeName, layoutDirection, awaitPersistedLocale } = useLocale();
  const [devNotice, setDevNotice] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [restarting, setRestarting] = React.useState(false);

  const plan = planRestart(locale, layoutDirection ? layoutDirection === "rtl" : nativeIsRTL());
  const localeLabel = nativeName(locale);

  const onRestartNow = React.useCallback(async () => {
    if (working) return;
    setWorking(true);
    setRestarting(true);
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    const outcome = await performRestart({
      reload: async () => {
        await awaitPersistedLocale();
        await reloadWithDirection(plan.targetDirection);
      },
      updatesEnabled: updatesAvailable(),
      isDev: typeof __DEV__ !== "undefined" && __DEV__,
      setResumeFlag: async () => {
        await SecureStore.setItemAsync(RESTART_RESUME_KEY, new Date().toISOString());
      },
    });
    if (outcome === "dev-instruction") {
      // The honest path: nothing restarted. Say so — in the new language —
      // and keep the pending reminder alive for the manual relaunch.
      await markRestartPending(pendingFlagValue(plan));
      setDevNotice(true);
      try {
        AccessibilityInfo.announceForAccessibility(t("restart.dev"));
      } catch {
        /* announcement is best-effort */
      }
      setRestarting(false);
    }
    setWorking(false);
  }, [plan, t, working, awaitPersistedLocale]);

  const onLater = React.useCallback(async () => {
    await markRestartPending(pendingFlagValue(plan));
    onDismiss();
  }, [onDismiss, plan]);

  if (!visible) return null;
  return (
    <Modal visible={!restarting} transparent animationType="fade" onRequestClose={() => void onLater()}>
      <View style={s.backdrop}>
        <View style={s.card} testID="restart-prompt">
          <Text style={s.title} accessibilityRole="header" accessibilityLanguage={locale}>
            {t("restart.title", { locale: localeLabel })}
          </Text>
          <Text style={s.body} accessibilityLanguage={locale}>
            {t(plan.bodyKey === "bodyToRtl" ? "restart.bodyToRtl" : "restart.bodyToLtr", {
              locale: localeLabel,
            })}
          </Text>
          {/* Until the relaunch the UI stays in the CURRENT direction — that is
              exactly what laterNote explains, so it is part of the prompt. */}
          <Text style={s.note} accessibilityLanguage={locale}>
            {t("restart.laterNote")}
          </Text>
          {devNotice ? (
            <Text style={s.devNotice} testID="restart-dev-instruction" accessibilityLanguage={locale}>
              {t("restart.dev")}
            </Text>
          ) : null}
          <View style={s.buttons}>
            {devNotice ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ busy: working }}
                disabled={working}
                onPress={() => void onRestartNow()}
                style={[s.primary, working && s.busy]}
                testID="restart-now"
              >
                <Text style={s.primaryText}>{t("restart.now")}</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => void onLater()}
              style={s.secondary}
              testID="restart-later"
            >
              <Text style={s.secondaryText}>{t("restart.later")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(20,16,40,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    backgroundColor: C.card,
    borderRadius: RADIUS.lg,
    padding: 20,
    width: "100%",
    maxWidth: 420,
  },
  title: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  body: { fontSize: 14, color: C.slateMuted, marginTop: 8, lineHeight: 20 },
  note: { fontSize: 12.5, color: C.muted, marginTop: 8, lineHeight: 18 },
  devNotice: {
    marginTop: 12,
    fontSize: 13.5,
    fontWeight: "700",
    color: C.ink,
    backgroundColor: C.primaryWash2,
    borderRadius: RADIUS.md,
    padding: 12,
    lineHeight: 19,
  },
  buttons: { marginTop: 16, gap: 8 },
  primary: {
    minHeight: TAP,
    borderRadius: RADIUS.pill,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  busy: { opacity: 0.7 },
  primaryText: { color: C.white, fontWeight: "800", fontSize: 14.5 },
  secondary: {
    minHeight: TAP,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  secondaryText: { color: C.ink, fontWeight: "800", fontSize: 14.5 },
});

export default RestartPrompt;
