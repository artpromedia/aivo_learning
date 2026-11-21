import { useScienceTranslations } from "../mathMessagesNative";
import * as React from "react";
import { View } from "react-native";
import { Text } from "../../../ApprovedType";
import { atomCounts } from "@aivo/lesson-shell/client";
import { NativeScienceCheck, NativeScienceFrame, NativeScienceStepper } from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

export function EquationBalancerNative({ scene, activity, register, locked, onSubmit }: NativeScienceProps<"balance-eq">) {
  const t = useScienceTranslations();
  const formulas = [...activity.reactants, ...activity.products];
  const [coefficients, setCoefficients] = React.useState<Record<string, number>>(() => Object.fromEntries(formulas.map((_, i) => [`c${i}`, 1])));
  const description = t("equationDescription", { equation: formulas.map((formula, index) => `${coefficients[`c${index}`] ?? 1}${formula}`).join(" + ") });
  const elementKeys = [...new Set(formulas.flatMap((formula) => Object.keys(atomCounts(formula))))];
  const counts = formulas.map((formula, index) =>
    Object.fromEntries(
      Object.entries(atomCounts(formula)).map(([element, count]) => [
        element,
        count * (coefficients[`c${index}`] ?? 1),
      ]),
    ),
  );
  const totals = elementKeys.map((element) => ({
    element,
    left: counts.slice(0, activity.reactants.length).reduce((sum, item) => sum + (item[element] ?? 0), 0),
    right: counts.slice(activity.reactants.length).reduce((sum, item) => sum + (item[element] ?? 0), 0),
  }));
  const maximum = Math.max(1, ...totals.flatMap((item) => [item.left, item.right]));
  return (
    <NativeScienceFrame register={register} title={t("balance.title")} prompt={scene.prompt} description={description}>
      <Text style={{ writingDirection: "ltr" }}>{activity.reactants.map((formula, index) => `${coefficients[`c${index}`] ?? 1}${formula}`).join(" + ")} → {activity.products.map((formula, index) => `${coefficients[`c${activity.reactants.length + index}`] ?? 1}${formula}`).join(" + ")}</Text>
      <View style={{ gap: 8 }}>{formulas.map((formula, index) => <NativeScienceStepper key={`${formula}-${index}`} register={register} label={t("coefficient", { formula })} value={coefficients[`c${index}`] ?? 1} min={1} max={12} onChange={(value) => setCoefficients((current) => ({ ...current, [`c${index}`]: value }))} />)}</View>
      <View accessibilityLiveRegion="polite" accessibilityLabel={t("atomCounts", { left: totals.map((item) => `${item.element} ${item.left}`).join(", "), right: totals.map((item) => `${item.element} ${item.right}`).join(", ") })}>
        <Text>{t("atomCounts", { left: totals.map((item) => `${item.element} ${item.left}`).join(", "), right: totals.map((item) => `${item.element} ${item.right}`).join(", ") })}</Text>
        {totals.map((item) => (
          <View key={item.element} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text>{item.element}</Text>
            <View style={{ width: `${(item.left / maximum) * 100}%`, minWidth: 12, height: 10, backgroundColor: "currentColor" }} />
            <Text>{item.left} ↔ {item.right}</Text>
            <View style={{ width: `${(item.right / maximum) * 100}%`, minWidth: 12, height: 10, borderWidth: 1, borderColor: "currentColor" }} />
          </View>
        ))}
      </View>
      <NativeScienceCheck register={register} disabled={locked} onPress={() => onSubmit({ values: coefficients })} />
    </NativeScienceFrame>
  );
}
