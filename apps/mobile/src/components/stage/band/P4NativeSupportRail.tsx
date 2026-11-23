import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../../ApprovedType";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { useTranslations } from "@mobile/i18n";
import type { SupportLadder } from "@/components/learner/stage/band/useSupportLadderCore";

const rungLabels = {
  hint: "hintLabel",
  another: "anotherLabel",
  encourage: "encourageLabel",
} as const;

const feedbackLabels = {
  miss: "missLabel",
  support: "supportLabel",
  win: "winLabel",
  unverified: "unverifiedLabel",
} as const;

export function P4NativeSupportRail({
  ladder,
  tutor,
  register,
  online,
}: {
  ladder: SupportLadder;
  tutor: TutorShellIdentity;
  register: AgeBand;
  online?: boolean;
}) {
  const t = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");
  const theme = NATIVE_TOKENS.workspace;
  const size = NATIVE_TOKENS.register[register];
  const feedback = ladder.feedback;
  const buttonStyle = {
    minHeight: size.target,
    minWidth: size.target,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: size.pad,
    borderRadius: NATIVE_TOKENS.radius.pill,
    borderWidth: 1,
  };

  return (
    <View style={{ gap: size.gap, marginTop: size.gap, width: "100%" }}>
      <View accessibilityLiveRegion="polite" style={{ gap: size.gap }}>
        {ladder.cards.map((card, index) => (
          <View
            key={`${card.rung}-${index}`}
            style={{
              backgroundColor: theme.card,
              borderColor: theme.border,
              borderRadius: NATIVE_TOKENS.radius.md,
              borderWidth: 1,
              padding: size.pad,
            }}
          >
            <Text style={{ color: theme.ink, fontSize: size.typeBody }}>
              {t(rungLabels[card.rung])}: {card.text}
            </Text>
          </View>
        ))}
        {feedback ? (
          <View
            testID="band-feedback"
            style={{
              backgroundColor: theme.panelStrong,
              borderColor: theme.border,
              borderRadius: NATIVE_TOKENS.radius.md,
              borderWidth: 1,
              gap: size.gap,
              padding: size.pad,
            }}
          >
            <Text style={{ color: theme.ink, fontSize: size.typeBody, fontWeight: "700" }}>
              {t(feedbackLabels[feedback.tone])}
            </Text>
            <Text style={{ color: theme.ink, fontSize: size.typeBody }}>
              {feedback.tone === "unverified" && online === true
                ? t("unverifiedOnline")
                : feedback.tone === "unverified"
                  ? ladder.unverifiedMessage
                  : feedback.message}
            </Text>
            {feedback.tone === "support" && feedback.revealed ? (
              <Text testID="band-revealed-answer" style={{ color: theme.ink, fontSize: size.typeBody }}>
                {tStage("revealedAnswer", { value: feedback.revealed })}
              </Text>
            ) : null}
            {feedback.tone === "unverified" && feedback.retry ? (
              <Pressable
                testID="band-retry"
                accessibilityRole="button"
                accessibilityLabel={t("retrySend")}
                accessibilityState={{ disabled: ladder.pending }}
                disabled={ladder.pending}
                onPress={feedback.retry}
                style={[buttonStyle, { backgroundColor: tutor.tint, borderColor: tutor.border }]}
              >
                <Text style={{ color: tutor.color, fontSize: size.typeBody }}>{t("retrySend")}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : ladder.pending ? (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: theme.ink, fontSize: size.typeBody }}>
            {t("checking")}
          </Text>
        ) : null}
      </View>
      <Pressable
        testID="band-stuck"
        accessibilityRole="button"
        accessibilityLabel={t("imStuck")}
        accessibilityState={{ disabled: ladder.resolved }}
        disabled={ladder.resolved}
        onPress={() => void ladder.stuck()}
        style={[buttonStyle, { alignSelf: "flex-start", backgroundColor: tutor.tint, borderColor: tutor.border }]}
      >
        <Text style={{ color: tutor.color, fontSize: size.typeBody, fontWeight: "700" }}>
          {`💡 ${t("imStuck")}`}
        </Text>
      </Pressable>
    </View>
  );
}
