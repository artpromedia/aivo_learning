import * as React from "react";
import { View } from "react-native";
import { Text, TextInput } from "../ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { SPEECH_ALTERNATIVE_MAX_LENGTH, SPEECH_SAID_ALOUD } from "@aivo/stage-runtime/learner";
import type { WorkspaceDraft } from "@aivo/tutor-surface-protocol";
import type { StagePreferences } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { useTranslations } from "@mobile/i18n";
import { RADIUS } from "@mobile/theme";
import { StageAction } from "./StageAction.native";

/**
 * Native speech-surface alternatives: typed text and the self-attested "I said it out loud", both recorded
 * as `typed_fallback`. In-app talk-to-type is honestly unavailable: there is no on-device recognizer in the
 * shipped build and the default build blocks the microphone.
 */
export function StageSpeechAlternativesNative({ surfaceId, locale, draft, disabled, preferences, minimumTarget, style, onDraft }: {
  surfaceId: string; locale: string; draft: WorkspaceDraft | null; disabled?: boolean; preferences: StagePreferences; minimumTarget?: number; style: object; onDraft(draft: WorkspaceDraft): void;
}) {
  const t = useTranslations("stageAudio");
  const palette = T.themes[preferences.theme];
  const text = draft?.kind === "text" && draft.surfaceId === surfaceId ? draft.value : "";
  const attested = draft?.kind === "selection" && draft.surfaceId === surfaceId && draft.ids[0] === SPEECH_SAID_ALOUD;
  return <View testID="stage-speech-alternatives" style={{ gap: T.geometry.gap }}>
    <Text accessibilityRole="header" style={style}>{t("alternatives")}</Text>
    <Text style={style}>{t("typeLabel")}</Text>
    <TextInput testID="stage-speech-typed" accessibilityLabel={t("typeLabel")} editable={!disabled} multiline maxLength={SPEECH_ALTERNATIVE_MAX_LENGTH} value={text}
      autoCapitalize="none" autoCorrect={false} {...{ lang: locale }}
      style={{ ...style, minHeight: Math.max(T.geometry.target, minimumTarget ?? 0), borderWidth: 2, borderColor: palette.border, borderRadius: RADIUS.lg, padding: 12 }}
      onChangeText={(value) => onDraft({ kind: "text", surfaceId, value })} />
    <StageAction actionId="stage-said-aloud" label={t("saidAloud")} selected={attested} disabled={disabled} preferences={preferences} minimumTarget={minimumTarget} onPress={() => onDraft({ kind: "selection", surfaceId, ids: [SPEECH_SAID_ALOUD] })}>{t("saidAloud")}</StageAction>
    <Text style={style} accessibilityLiveRegion="polite">{attested ? t("saidAloudChosen") : t("dictationUnavailable")}</Text>
  </View>;
}
