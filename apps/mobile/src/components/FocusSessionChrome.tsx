import * as React from "react";
import { View, Text, Pressable, Modal, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { useFocusAgent, useFocusSession } from "@mobile/focus/FocusDeviceAgentProvider";

/**
 * Learner-facing Focus chrome (Phase 16, boards 1h/1i), mounted once inside
 * the learner shell:
 *
 *  - FocusStatusChip — capability-accurate status + time remaining. The label
 *    comes from the VERIFIED capability, never the requested one, so it can
 *    never claim more protection than the OS actually confirmed.
 *  - FocusBlockedCard — the ONE supportive intercept card every blocked
 *    navigation target shows ("Keep going" / "Ask an adult"). Never punitive.
 *  - Degraded banner — honest reduced-protection note when the platform
 *    protection dropped and policy allowed the session to continue.
 *
 * Copy lives in learner.focus.* (shared catalog with the web lesson shell).
 * Technical capability ids are never shown to a child — the chip claims only
 * what the truth matrix allows for the verified tier.
 */

const PROTECTED = new Set(["active", "degraded", "break", "release_requested", "release_delivered"]);

export function FocusStatusChip() {
  const t = useTranslations("learner.focus");
  const { snapshot } = useFocusSession();
  const [, forceTick] = React.useReducer((n: number) => n + 1, 0);

  // Re-render each minute while protected so the minutes-left stays honest.
  React.useEffect(() => {
    if (!PROTECTED.has(snapshot.state)) return;
    const timer = setInterval(forceTick, 30_000);
    return () => clearInterval(timer);
  }, [snapshot.state]);

  if (!PROTECTED.has(snapshot.state) || !snapshot.session) return null;
  const minutes = Math.max(0, Math.ceil((snapshot.session.localDeadline - Date.now()) / 60_000));
  return (
    <View
      style={s.chip}
      accessibilityRole="text"
      accessibilityLabel={t("chip.a11y", { tier: "", minutes })}
      accessibilityLiveRegion="polite"
    >
      <View style={s.chipDot} />
      <Text style={s.chipText}>{t("chip.on")}</Text>
      <Text style={s.chipMinutes}>{t("chip.minutesLeft", { minutes })}</Text>
    </View>
  );
}

export function FocusDegradedBanner() {
  const t = useTranslations("learner.focus");
  const { snapshot } = useFocusSession();
  if (snapshot.state !== "degraded") return null;
  return (
    <View style={s.degraded} accessibilityLiveRegion="polite">
      <Text style={s.degradedText}>{t("degraded")}</Text>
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

  if (!visible) return null;
  return (
    <Modal transparent animationType="fade" onRequestClose={dismiss}>
      <View style={s.scrim}>
        <View style={s.cardBox} accessibilityViewIsModal accessibilityLiveRegion="polite">
          <Text style={s.cardTitle} accessibilityRole="header">{t("guard.title")}</Text>
          <Text style={s.cardBody}>{t("guard.body")}</Text>
          {askAdult ? <Text style={s.cardHint}>{t("guard.askAdultHint")}</Text> : null}
          <Pressable onPress={dismiss} accessibilityRole="button" style={s.primaryBtn}>
            <Text style={s.primaryBtnText}>{t("guard.keepGoing")}</Text>
          </Pressable>
          {!askAdult ? (
            <Pressable
              onPress={() => setAskAdult(true)}
              accessibilityRole="button"
              style={s.secondaryBtn}
            >
              <Text style={s.secondaryBtnText}>{t("guard.askAdult")}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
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
  chipText: { fontFamily: FONT.adult, fontWeight: "800", fontSize: 12, color: C.primary },
  chipMinutes: { fontFamily: FONT.adult, fontSize: 12, color: C.ink2 },
  degraded: {
    backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderGoldSoft,
    borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 8, marginHorizontal: 12, marginTop: 6,
  },
  degradedText: { fontFamily: FONT.adult, fontSize: 13, color: C.warnInk, lineHeight: 18 },
  scrim: { flex: 1, backgroundColor: "rgba(20,20,40,0.45)", alignItems: "center", justifyContent: "center", padding: 24 },
  cardBox: { backgroundColor: "#fff", borderRadius: RADIUS.card, padding: 20, gap: 10, width: "100%", maxWidth: 380, ...shadow(4) },
  cardTitle: { fontFamily: FONT.heading, fontSize: 18, color: C.ink, textAlign: "center" },
  cardBody: { fontFamily: FONT.adult, fontSize: 15, color: C.ink2, textAlign: "center", lineHeight: 21 },
  cardHint: { fontFamily: FONT.adult, fontSize: 13, color: C.muted, textAlign: "center", lineHeight: 18 },
  primaryBtn: {
    backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: 48,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 16,
  },
  primaryBtnText: { fontFamily: FONT.adult, fontWeight: "800", fontSize: 15, color: "#fff" },
  secondaryBtn: {
    borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, minHeight: 48,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 16, backgroundColor: "#fff",
  },
  secondaryBtnText: { fontFamily: FONT.adult, fontWeight: "700", fontSize: 15, color: C.ink },
});
