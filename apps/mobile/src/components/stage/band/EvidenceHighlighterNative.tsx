import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../../ApprovedType";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { useTranslations, type TFn } from "@mobile/i18n";
import type { useSupportLadderCore } from "@/components/learner/stage/band/useSupportLadderCore";

type SupportLadder = ReturnType<typeof useSupportLadderCore>;

export interface EvidenceHighlighterNativeProps {
  scene: ClientSceneSpec;
  register: AgeBand;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  ladder: SupportLadder;
  sound: { cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void };
}

export function EvidenceHighlighterNative({
  scene,
  register,
  tutor,
  awaitingNext,
  ladder,
  sound,
}: EvidenceHighlighterNativeProps) {
  const t = useTranslations("learner.lesson.stage.band") as TFn;
  const candidate = scene.bandActivity;
  const activity =
    candidate?.kind === "evidence" &&
    typeof candidate.claim === "string" &&
    candidate.claim.length > 0 &&
    Array.isArray(candidate.sentences) &&
    candidate.sentences.length >= 2 &&
    candidate.sentences.every((sentence) => typeof sentence === "string" && sentence.length > 0)
      ? candidate
      : null;
  const [selected, setSelected] = React.useState(-1);
  const [tried, setTried] = React.useState<number[]>([]);
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  const [checking, setChecking] = React.useState(false);
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  const size = NATIVE_TOKENS.register[register];
  const theme = NATIVE_TOKENS.workspace;
  const locked = ladder.resolved || awaitingNext || ladder.pending || checking;

  React.useEffect(() => {
    if (ladder.hostLanding) setStatus(ladder.hostLanding.message);
  }, [hostLandingSeq]);

  const confirm = async () => {
    if (!activity || selected < 0 || locked) return;
    const picked = selected;
    const before = status;
    const wrongMessage = scene.oops ?? t("missEvidence");
    setChecking(true);
    setStatus(t("checking"));
    try {
      const response = { value: picked } as Parameters<SupportLadder["landed"]>[0];
      const landing = await ladder.landed(response, { wrongMessage });
      if (landing === "dropped") setStatus(before);
      else if (landing === "right") setStatus(ladder.serverFeedback() ?? scene.prompt);
      else if (landing === "unverified") setStatus(ladder.unverifiedMessage);
      else {
        setTried((current) => (current.includes(picked) ? current : [...current, picked]));
        setStatus(wrongMessage);
      }
    } finally {
      setChecking(false);
    }
  };

  if (!activity) return null;
  return (
    <View
      accessibilityLabel={`${tutor.name}: ${activity.claim}`}
      style={{ gap: size.gap, padding: size.pad, backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1, borderRadius: NATIVE_TOKENS.radius.lg }}
    >
      <Text style={{ color: theme.ink, fontSize: size.typeLabel, fontWeight: "700" }}>{t("claimLabel")}: {activity.claim}</Text>
      <Text>{t("tapSentence")}</Text>
      <View style={{ gap: size.gap }}>
        {activity.sentences.map((sentence, index) => {
          const isSelected = selected === index;
          const isTried = tried.includes(index);
          return (
            <Pressable
              key={index}
              testID={`band-evidence-option-${index}`}
              accessibilityRole="radio"
              accessibilityLabel={sentence}
              accessibilityState={{ checked: isSelected, disabled: locked }}
              disabled={locked}
              onPress={() => {
                setSelected(index);
                sound.cue("pick");
              }}
              style={{
                minHeight: size.target,
                minWidth: size.target,
                justifyContent: "center",
                paddingHorizontal: size.pad,
                borderWidth: 1,
                borderColor: isSelected ? theme.primary : theme.border,
                borderRadius: NATIVE_TOKENS.radius.md,
                backgroundColor: isSelected ? NATIVE_TOKENS.color.primaryWash : theme.card,
                opacity: isTried && !isSelected ? 0.55 : 1,
              }}
            >
              <Text style={{ color: theme.ink, fontSize: size.typeBody }}>{sentence}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text testID="band-evidence-status" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: theme.ink }}>
        {status}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>
        <Pressable
          testID="band-evidence-hint"
          accessibilityRole="button"
          accessibilityLabel={t("hint")}
          disabled={locked}
          onPress={() => void ladder.stuck()}
          style={{ minHeight: size.target, minWidth: size.target, justifyContent: "center", paddingHorizontal: size.pad, borderColor: theme.border, borderWidth: 1, borderRadius: NATIVE_TOKENS.radius.md }}
        >
          <Text style={{ color: theme.primary }}>{t("hint")}</Text>
        </Pressable>
        <Pressable
          testID="band-check"
          accessibilityRole="button"
          accessibilityLabel={t("evidenceConfirm")}
          accessibilityState={{ disabled: selected < 0 || locked }}
          disabled={selected < 0 || locked}
          onPress={() => void confirm()}
          style={{ minHeight: size.target, minWidth: size.target, justifyContent: "center", paddingHorizontal: size.pad, backgroundColor: theme.primary, borderRadius: NATIVE_TOKENS.radius.md, opacity: selected < 0 || locked ? 0.6 : 1 }}
        >
          <Text style={{ color: theme.card }}>{t("evidenceConfirm")}</Text>
        </Pressable>
      </View>
    </View>
  );
}
