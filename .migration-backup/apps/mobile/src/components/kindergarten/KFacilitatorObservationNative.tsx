import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { K_LADDER, type KLadderLevel, type KResult } from "./kModel";
import { kStyles as s } from "./kStyles";

/**
 * K-L11 — do-it-together (PRE_SYMBOLIC) adult observation on the
 * prek-observation/1 ladder; adult-reported. Fails closed without `onSave` (K6).
 */
export interface KFacilitatorObservationNativeProps {
  learnerName: string;
  setup: string;
  onSave?: (level: KLadderLevel) => Promise<KResult<unknown>>;
}

export function KFacilitatorObservationNative({ learnerName, setup, onSave }: KFacilitatorObservationNativeProps) {
  const t = useTranslations("learner.kindergarten");
  const [level, setLevel] = React.useState<KLadderLevel | null>(null);
  const [state, setState] = React.useState<"idle" | "saving" | "saved" | "failed">("idle");

  if (!onSave) {
    return (
      <View style={s.page} testID="k-facilitator">
        <Text style={s.h} accessibilityRole="header">{t("facilitator.title")}</Text>
        <View style={s.warn} testID="k-facilitator-unavailable"><Text style={s.noteText}>{t("facilitator.unavailable")}</Text></View>
      </View>
    );
  }

  async function save() {
    if (!level || !onSave) return;
    setState("saving");
    const r = await onSave(level);
    setState(r.ok ? "saved" : "failed");
  }
  const canSave = Boolean(level) && state !== "saving";

  return (
    <View style={s.page} testID="k-facilitator">
      <Text style={s.h} accessibilityRole="header">{t("facilitator.title")}</Text>
      <View style={s.info}><Text style={s.noteText}>{setup}</Text></View>
      <Text style={s.h}>{t("facilitator.question", { name: learnerName })}</Text>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {K_LADDER.map((l) => (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityState={{ checked: level === l, disabled: state === "saved" }}
            disabled={state === "saved"}
            testID={`k-ladder-${l}`}
            style={[s.option, level === l && s.optionOn]}
            onPress={() => setLevel(l)}
          >
            <Text style={s.pillText}>{t(`ladder.${l}`)}</Text>
          </Pressable>
        ))}
      </View>
      {state === "failed" ? <View style={s.warn} accessibilityRole="alert"><Text style={s.noteText}>{t("submitFailed")}</Text></View> : null}
      {state === "saved" ? (
        <View style={s.ok} testID="k-facilitator-saved"><Text style={s.noteText}>{t("facilitator.saved")}</Text></View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canSave }} disabled={!canSave} testID="k-facilitator-save" style={[s.cta, !canSave && s.ctaOff]} onPress={() => void save()}>
          <Text style={s.ctaText}>{state === "failed" ? t("retry") : t("facilitator.save")}</Text>
        </Pressable>
      )}
    </View>
  );
}
