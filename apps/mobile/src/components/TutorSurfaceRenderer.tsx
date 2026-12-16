import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { C, FONT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import type {
  RenderableStageBeat,
  StageSurfaceResponse,
} from "@/lib/tutor-stage/beatAdapter";
import { useSurfaceSubmission } from "@/lib/tutor-stage/useSurfaceSubmission";
import { scoringTarget, stageResponseArtifact, type SurfaceScope } from "@/lib/tutor-stage/surfaceScoring";
import { SurfaceReceiptReview } from "./SurfaceReceiptReview";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { applyMathKeypadKey, hasUnfilledMathSlot } from "@aivo/learner-ui/math-keypad";
import { MathKeypadNative } from "./MathKeypadNative";

export function TutorSurfaceRenderer(props: {
  beat: RenderableStageBeat;
  disabled?: boolean;
  onCapture: (response: StageSurfaceResponse) => void;
  scope?: SurfaceScope;
}) {
  const review = useSurfaceSubmission(props.beat.isFallback ? undefined : scoringTarget(props.beat.surface.servedSurfaceId, props.beat.surface.id, props.beat.surface.scoring?.mode), props.scope, undefined, secureKeyValueStore);
  return <View>
    <TutorSurfaceInputs {...props} onCapture={(response) => { void review.submit(stageResponseArtifact(response)); props.onCapture(response); }} />
    <SurfaceReceiptReview key={JSON.stringify([props.scope, props.beat.surface.servedSurfaceId])} review={review} />
  </View>;
}

function TutorSurfaceInputs({
  beat,
  disabled,
  onCapture,
}: {
  beat: RenderableStageBeat;
  disabled?: boolean;
  onCapture: (response: StageSurfaceResponse) => void;
}) {
  const t = useTranslations("mobile.components.tutorSurface");
  switch (beat.renderMode) {
    case "choice_grid":
      return <ChoiceGrid beat={beat} disabled={disabled} onCapture={onCapture} />;
    case "math_expression":
      return <MathExpressionNative beat={beat} disabled={disabled} onCapture={(value) => onCapture({ kind: "math", value })} />;
    case "voice_response":
      return <TextAnswer beat={beat} disabled={disabled} onCapture={(value) => onCapture({ kind: "voice", transcript: value })} icon="mic" placeholder={t("sayOrType")} />;
    case "number_line":
      return <NumberLine beat={beat} disabled={disabled} onCapture={onCapture} />;
    case "free_text":
    default:
      return <TextAnswer beat={beat} disabled={disabled} onCapture={(value) => onCapture({ kind: "free_text", value })} icon="send" placeholder={t("typeAnswer")} multiline />;
  }
}

function SurfaceFrame({ beat, children }: { beat: RenderableStageBeat; children: React.ReactNode }) {
  return (
    <View style={s.frame} accessibilityLabel={beat.surface.accessibility.altText}>
      <Text style={s.prompt}>{beat.surface.prompt}</Text>
      {beat.surface.instructions ? <Text style={s.instructions}>{beat.surface.instructions}</Text> : null}
      {children}
    </View>
  );
}

function ChoiceGrid({
  beat,
  disabled,
  onCapture,
}: {
  beat: RenderableStageBeat;
  disabled?: boolean;
  onCapture: (response: StageSurfaceResponse) => void;
}) {
  const t = useTranslations("mobile.components.tutorSurface");
  const [picked, setPicked] = React.useState<string | null>(null);
  const choices = beat.surface.choices?.length
    ? beat.surface.choices
    : [
        { id: "yes", label: t("choiceYes") },
        { id: "not_yet", label: t("choiceNotYet") },
      ];
  return (
    <SurfaceFrame beat={beat}>
      <View style={s.choiceWrap}>
        {choices.map((choice) => {
          const active = picked === choice.id;
          return (
            <Pressable
              key={choice.id}
              disabled={disabled}
              accessibilityRole="button"
              onPress={() => {
                setPicked(choice.id);
                onCapture({ kind: "choice", choiceId: choice.id, label: choice.label, correct: choice.correct });
              }}
              style={[s.choice, active && s.choiceActive, disabled && s.disabled]}
            >
              <Text style={s.choiceText}>{choice.label}</Text>
              {active ? (
                <View style={s.check}>
                  <Icon name="check" size={14} color="#fff" strokeWidth={2.6} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </SurfaceFrame>
  );
}

function TextAnswer({
  beat,
  disabled,
  onCapture,
  icon,
  placeholder,
  multiline,
}: {
  beat: RenderableStageBeat;
  disabled?: boolean;
  onCapture: (value: string) => void;
  icon: "hash" | "mic" | "send";
  placeholder: string;
  multiline?: boolean;
}) {
  const t = useTranslations("mobile.components.tutorSurface");
  const [value, setValue] = React.useState("");
  const submit = () => {
    const trimmed = value.trim();
    if (trimmed || icon === "mic") onCapture(trimmed);
  };
  return (
    <SurfaceFrame beat={beat}>
      <View style={[s.inputRow, multiline && s.inputRowMulti]}>
        <View style={s.circleBtn}>
          <Icon name={icon} size={17} color="#fff" />
        </View>
        <TextInput
          value={value}
          onChangeText={setValue}
          editable={!disabled}
          placeholder={placeholder}
          placeholderTextColor={C.muted}
          multiline={multiline}
          style={[s.input, multiline && s.inputMulti]}
          onSubmitEditing={submit}
          returnKeyType="send"
        />
        <Pressable
          disabled={disabled || (!value.trim() && icon !== "mic")}
          accessibilityRole="button"
          accessibilityLabel={t("submit")}
          onPress={submit}
          style={[s.circleBtn, (disabled || (!value.trim() && icon !== "mic")) && s.disabled]}
        >
          <Icon name="send" size={17} color={C.white} />
        </Pressable>
      </View>
    </SurfaceFrame>
  );
}

function MathExpressionNative({
  beat,
  disabled,
  onCapture,
}: {
  beat: RenderableStageBeat;
  disabled?: boolean;
  onCapture: (value: string) => void;
}) {
  const t = useTranslations("mobile.components.tutorSurface");
  const tStage = useTranslations("learner.lesson.stage");
  const [value, setValue] = React.useState("");
  const trimmedValue = value.trim();
  const canSubmit = !disabled && trimmedValue.length > 0 && !hasUnfilledMathSlot(trimmedValue);
  const submit = () => {
    const trimmed = value.trim();
    if (trimmed && !hasUnfilledMathSlot(trimmed)) onCapture(trimmed);
  };
  return (
    <SurfaceFrame beat={beat}>
      <View style={s.mathWrap}>
        <View style={s.inputRow}>
          <View style={s.circleBtn}>
            <Icon name="hash" size={17} color={C.white} />
          </View>
          <TextInput
            testID="tutor-math-input"
            value={value}
            onChangeText={setValue}
            editable={!disabled}
            accessibilityLabel={tStage("mathExpressionLabel")}
            placeholder="2/4"
            placeholderTextColor={C.muted}
            style={s.input}
            onSubmitEditing={submit}
            returnKeyType="send"
          />
          <Pressable
            testID="tutor-math-submit"
            disabled={!canSubmit}
            accessibilityRole="button"
            accessibilityLabel={t("submit")}
            onPress={submit}
            style={[s.circleBtn, !canSubmit && s.disabled]}
          >
            <Icon name="send" size={17} color={C.white} />
          </Pressable>
        </View>
        <Text style={s.mathHint}>{tStage("mathExpressionHint")}</Text>
        <MathKeypadNative
          audience="learner"
          disabled={disabled}
          testIdPrefix="tutor-math-key"
          testID="tutor-math-keypad-native"
          onKey={(key) => setValue((prev) => applyMathKeypadKey(prev, key))}
        />
      </View>
    </SurfaceFrame>
  );
}

function NumberLine({
  beat,
  disabled,
  onCapture,
}: {
  beat: RenderableStageBeat;
  disabled?: boolean;
  onCapture: (response: StageSurfaceResponse) => void;
}) {
  const nl = beat.surface.numberLine;
  const ticks = nl?.ticks?.length
    ? nl.ticks
    : Array.from({ length: Math.max(2, Math.round((nl?.max ?? 10) - (nl?.min ?? 0)) + 1) }).map(
        (_, index) => (nl?.min ?? 0) + index,
      );
  const [picked, setPicked] = React.useState<string | null>(null);
  return (
    <SurfaceFrame beat={beat}>
      <View style={s.line}>
        {ticks.map((tick) => {
          const id = String(tick);
          const active = picked === id;
          return (
            <Pressable
              key={id}
              disabled={disabled}
              accessibilityRole="button"
              onPress={() => {
                setPicked(id);
                onCapture({ kind: "number_line", value: tick });
              }}
              style={[s.tickBtn, disabled && s.disabled]}
            >
              <View style={[s.tickDot, active && s.tickDotActive]} />
              <Text style={[s.tickLabel, active && s.tickLabelActive]}>{id}</Text>
            </Pressable>
          );
        })}
      </View>
    </SurfaceFrame>
  );
}

const s = StyleSheet.create({
  frame: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 16,
    ...shadow(3),
  },
  prompt: {
    fontFamily: FONT.headingMd,
    fontWeight: "700",
    fontSize: 18,
    color: C.ink,
    lineHeight: 24,
    marginBottom: 10,
  },
  instructions: {
    fontFamily: FONT.body,
    fontSize: 13,
    color: C.muted,
    marginBottom: 12,
  },
  choiceWrap: { gap: 10 },
  choice: {
    minHeight: 54,
    borderWidth: 1.5,
    borderColor: C.primaryWash8,
    borderRadius: RADIUS.md,
    backgroundColor: "#fff",
    paddingHorizontal: 15,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  choiceActive: { borderColor: C.green, backgroundColor: C.successWashTint },
  choiceText: {
    flex: 1,
    fontFamily: FONT.headingMd,
    fontWeight: "700",
    fontSize: 17,
    color: C.ink,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: C.green,
    alignItems: "center",
    justifyContent: "center",
  },
  inputRow: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: C.primaryBorderMuted,
    backgroundColor: C.primaryWash2,
    borderRadius: RADIUS.pill,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 6,
  },
  inputRowMulti: { alignItems: "flex-start", borderRadius: RADIUS.lg },
  input: {
    flex: 1,
    minHeight: 38,
    fontFamily: FONT.body,
    fontSize: 14,
    color: C.ink,
  },
  inputMulti: { minHeight: 86, textAlignVertical: "top", paddingTop: 8 },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    ...shadowPurple(4),
  },
  line: {
    minHeight: 88,
    borderRadius: RADIUS.md,
    backgroundColor: C.primaryWash2,
    paddingHorizontal: 10,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  tickBtn: { alignItems: "center", gap: 7, minWidth: 34 },
  tickDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 3,
    borderColor: C.primary,
    backgroundColor: "#fff",
  },
  tickDotActive: { width: 23, height: 23, borderRadius: 12, borderColor: C.green, backgroundColor: C.green },
  tickLabel: { fontFamily: FONT.headingMd, fontSize: 12, color: C.muted, fontWeight: "700" },
  tickLabelActive: { color: C.green },
  mathWrap: { gap: 10 },
  mathHint: { fontFamily: FONT.body, fontSize: 12, color: C.muted },
  disabled: { opacity: 0.55 },
});
