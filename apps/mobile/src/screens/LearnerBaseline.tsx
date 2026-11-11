import * as React from "react";
import { View, StyleSheet } from "react-native";
import { RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { BackToHome } from "@mobile/components/LearnerBits";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { Baseline } from "@mobile/screens/Baseline";
import { opensProfileReview } from "@mobile/lib/baselineOutcome";
import { MobileButton, MobileCard, MobileState, MobileThemeProvider } from "@mobile/components/mobile-foundation";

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
      <MobileThemeProvider tone="learner">
        <View testID="learner-baseline-root">
          <BackToHome />
          <MobileCard style={s.gate}>
            <MobileState kind="permission" title={t("states.inactiveTitle")} reason={t("states.inactiveSub")} />
            <ScanTarget onActivate={() => setScreen("home")} label={t("states.inactiveCta")} radius={RADIUS.md}>
              <MobileButton label={t("states.inactiveCta")} onPress={() => setScreen("home")} />
            </ScanTarget>
          </MobileCard>
        </View>
      </MobileThemeProvider>
    );
  }

  return (
    <View style={tablet ? s.padWrap : undefined} testID="learner-baseline-root">
      <BackToHome />
      {/* Finishing lands on the tutor shelf, matching web's /learner/stages. */}
      <Baseline
        learnerId={learnerId}
        name={who}
        audience="learner"
        onOutcome={(outcome) => setScreen(opensProfileReview(outcome, learnerId) ? "tutors" : "home")}
      />
    </View>
  );
}

const s = StyleSheet.create({
  padWrap: { maxWidth: 820, width: "100%", alignSelf: "center" },
  gate: { alignItems: "center" },
});
