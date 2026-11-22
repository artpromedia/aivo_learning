import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../ApprovedType";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations, type TFn } from "@mobile/i18n";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import type { SupportLadder } from "@/components/learner/stage/band/useSupportLadderCore";

export interface BandRendererNativeProps {
  scene: ClientSceneSpec;
  register?: AgeBand;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  ladder: SupportLadder;
  t: TFn;
  sound: { cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void };
}

export function useBandStatus(scene: ClientSceneSpec, ladder: SupportLadder, t: TFn) {
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  const [checking, setChecking] = React.useState(false);
  const checkingRef = React.useRef(false);
  const hostLanding = ladder.hostLanding;

  React.useEffect(() => {
    if (hostLanding) setStatus(hostLanding.message);
  }, [hostLanding]);

  const check = React.useCallback(
    async (response: SceneResponse, wrongMessage: string, onWrong?: () => void) => {
      if (checkingRef.current) return;
      checkingRef.current = true;
      const before = status;
      setChecking(true);
      setStatus(t("checking"));
      try {
        const landing = await ladder.landed(response, { wrongMessage });
        if (landing === "dropped") {
          setStatus(before);
        } else if (landing === "right") {
          setStatus(ladder.serverFeedback() ?? scene.prompt);
        } else if (landing === "unverified") {
          setStatus(ladder.unverifiedMessage);
        } else {
          onWrong?.();
          setStatus(wrongMessage);
        }
      } finally {
        checkingRef.current = false;
        setChecking(false);
      }
    },
    [ladder, scene.prompt, status, t],
  );

  return { status, message: status, setStatus, checking, check };
}

export function BandStatusNative({ children }: { children: React.ReactNode }) {
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.status} testID="band-status">
      {children}
    </Text>
  );
}

export function BandStepperNative({
  testID,
  label,
  value,
  min,
  max,
  step,
  valueText,
  onChange,
  decrementLabel,
  incrementLabel,
  color,
}: {
  testID: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  valueText: string;
  onChange: (value: number) => void;
  decrementLabel: string;
  incrementLabel: string;
  color: string;
}) {
  const clamp = (next: number) => Math.max(min, Math.min(max, Number(next.toFixed(6))));
  const change = (direction: -1 | 1) => onChange(clamp(value + direction * step));
  return (
    <View style={styles.stepperRow}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <BandStepButton
        testID={`${testID}-decrement`}
        symbol="−"
        label={decrementLabel}
        color={color}
        onPress={() => change(-1)}
        disabled={value <= min}
      />
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: valueText }}
        accessibilityActions={[{ name: "increment", label: incrementLabel }, { name: "decrement", label: decrementLabel }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "increment") change(1);
          if (event.nativeEvent.actionName === "decrement") change(-1);
        }}
        testID={testID}
        style={styles.stepperValue}
      >
        <Text style={styles.stepperValueText}>{valueText}</Text>
      </View>
      <BandStepButton
        testID={`${testID}-increment`}
        symbol="+"
        label={incrementLabel}
        color={color}
        onPress={() => change(1)}
        disabled={value >= max}
      />
    </View>
  );
}

export function BandStepButton({
  testID,
  symbol,
  label,
  color,
  onPress,
  disabled,
}: {
  testID: string;
  symbol: string;
  label: string;
  color: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <ScanTarget onActivate={onPress} label={label} enabled={!disabled} radius={RADIUS.md}>
      <Pressable
        testID={testID}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        style={[styles.stepButton, { borderColor: color }, disabled && styles.disabled]}
      >
        <Text style={[styles.stepButtonText, { color }]}>{symbol}</Text>
      </Pressable>
    </ScanTarget>
  );
}

export function BandActionButton({
  testID,
  label,
  tutor,
  onPress,
  disabled,
  secondary = false,
  target,
}: {
  testID: string;
  label: string;
  tutor: TutorShellIdentity;
  onPress: () => void;
  disabled: boolean;
  secondary?: boolean;
  target?: number;
}) {
  return (
    <ScanTarget onActivate={onPress} label={label} enabled={!disabled} radius={RADIUS.pill} style={target !== undefined ? { minHeight: target, minWidth: target } : undefined}>
      <Pressable
        testID={testID}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        style={[
          styles.actionButton,
          target !== undefined ? { minHeight: target, minWidth: target } : null,
          secondary
            ? { backgroundColor: tutor.tint, borderColor: tutor.border }
            : { backgroundColor: tutor.color, borderColor: tutor.color },
          disabled && styles.disabled,
        ]}
      >
        <Text style={[styles.actionText, { color: secondary ? tutor.color : C.white }]}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );
}

export function BandNumberInput({
  testID,
  label,
  value,
  onChangeText,
  decimal = false,
  signed = false,
}: {
  testID: string;
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  decimal?: boolean;
  signed?: boolean;
}) {
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      keyboardType={signed ? "numbers-and-punctuation" : decimal ? "decimal-pad" : "number-pad"}
      value={value}
      onChangeText={onChangeText}
      style={styles.numberInput}
      returnKeyType="done"
    />
  );
}

export function useBandTranslations() {
  return useTranslations("learner.lesson.stage.band");
}

export function clampNumber(value: number, min: number, max: number, step = 1): number {
  const bounded = Math.max(min, Math.min(max, value));
  const stepped = min + Math.round((bounded - min) / step) * step;
  return Number(Math.max(min, Math.min(max, stepped)).toFixed(6));
}

export function coordinateStep(values: number[]): number {
  const places = values.reduce((maxPlaces, value) => {
    const text = String(value);
    return Math.max(maxPlaces, text.includes(".") ? text.split(".")[1].length : 0);
  }, 0);
  return 1 / 10 ** Math.min(places, 4);
}

export function safeNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatCoordinate(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(4)));
}

const styles = StyleSheet.create({
  stepperRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center", maxWidth: "100%" },
  stepperLabel: { color: C.ink, fontFamily: FONT.heading, fontSize: 16, fontWeight: "800", maxWidth: "100%" },
  stepperValue: { alignItems: "center", justifyContent: "center", minHeight: TARGET.min, minWidth: 64, paddingHorizontal: 8 },
  stepperValueText: { color: C.ink, fontFamily: FONT.heading, fontSize: 20, fontWeight: "800", textAlign: "center" },
  stepButton: { alignItems: "center", backgroundColor: C.card, borderRadius: RADIUS.md, borderWidth: 2, justifyContent: "center", minHeight: TARGET.min, minWidth: TARGET.min },
  stepButtonText: { fontFamily: FONT.heading, fontSize: 25, fontWeight: "900" },
  actionButton: { alignItems: "center", borderRadius: RADIUS.pill, borderWidth: 1, justifyContent: "center", minHeight: TARGET.min, paddingHorizontal: 20, paddingVertical: 10 },
  actionText: { fontFamily: FONT.heading, fontSize: 16, fontWeight: "900", textAlign: "center" },
  numberInput: { backgroundColor: C.card, borderColor: C.border, borderRadius: RADIUS.md, borderWidth: 1.5, color: C.ink, fontFamily: FONT.heading, fontSize: 20, minHeight: TARGET.min, minWidth: 92, paddingHorizontal: 12, paddingVertical: 8, textAlign: "center" },
  status: { color: C.ink, fontFamily: FONT.heading, fontSize: 16, fontWeight: "800", lineHeight: 24, marginBottom: 12 },
  disabled: { opacity: 0.48 },
});
