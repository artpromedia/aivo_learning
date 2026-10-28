import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { BackToHome } from "@mobile/components/LearnerBits";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { Baseline } from "@mobile/screens/Baseline";

/**
 * Learner-context warm-up entry — the mobile counterpart of web's
 * `/learner/baseline` (design handoff README §2).
 *
 * The adaptive runner itself is unchanged and unforked: this screen only
 * supplies the LEARNER's own identity to `Baseline` and sends them back to
 * their tutor shelf when it finishes. Before this existed the runner was
 * reachable only from parent `Onboarding`, so a learner who hit the
 * `baseline_required` gate on mobile had no way forward — exactly the gap
 * web closed with its own learner route.
 *
 * Identity is fail-closed (the mobile identity contract): no authenticated
 * learner session ⇒ the honest "account is resting" state and a way home,
 * never a baseline run against a guessed or defaulted learner id.
 */
export function LearnerBaseline({ tablet }: { tablet?: boolean }) {
  const { currentUser, setScreen } = useApp();
  const t = useTranslations("learner.lesson");
  const learnerId = currentUser?.userId ?? null;
  // The runner greets by name; the first token is what the greeting wants.
  const who = currentUser?.firstName ?? currentUser?.name ?? "";

  if (!learnerId) {
    return (
      <View testID="learner-baseline-root">
        <BackToHome />
        <View style={s.gate}>
          <Text style={s.gateTitle}>{t("states.inactiveTitle")}</Text>
          <Text style={s.gateBody}>{t("states.inactiveSub")}</Text>
          <ScanTarget onActivate={() => setScreen("home")} label={t("states.inactiveCta")} radius={RADIUS.md}>
            <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={s.gateBtn}>
              <Text style={s.gateBtnText}>{t("states.inactiveCta")}</Text>
            </Pressable>
          </ScanTarget>
        </View>
      </View>
    );
  }

  return (
    <View style={tablet ? s.padWrap : undefined} testID="learner-baseline-root">
      <BackToHome />
      {/* Finishing lands on the tutor shelf, matching web's /learner/stages. */}
      <Baseline learnerId={learnerId} name={who} audience="learner" onComplete={() => setScreen("tutors")} />
    </View>
  );
}

const s = StyleSheet.create({
  padWrap: { maxWidth: 820, width: "100%", alignSelf: "center" },
  gate: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.lg,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  gateTitle: { fontWeight: "800", fontSize: 16, color: C.ink, fontFamily: FONT.heading, textAlign: "center" },
  gateBody: { fontSize: 13, color: C.muted, fontFamily: FONT.body, textAlign: "center" },
  gateBtn: {
    marginTop: 6,
    backgroundColor: C.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: 18,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: "center",
  },
  gateBtnText: { color: C.white, fontWeight: "800", fontSize: 14, fontFamily: FONT.body },
});
