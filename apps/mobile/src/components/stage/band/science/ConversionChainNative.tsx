import * as React from "react";
import { View } from "react-native";
import { Text } from "../../../ApprovedType";
import { cancelUnitFractions, convertUnit, UNIT_TABLE } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { KitNativeButton } from "../../kit/kitNativeUi";
import { NativeScienceCheck, NativeScienceFrame, NativeScienceQuantity } from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

/** Cancelled units are struck through; a style value, not copy, so it lives outside the JSX expression. */
const struck = { textDecorationLine: "line-through" as const };

export function ConversionChainNative({ scene, activity, register, locked, onSubmit }: NativeScienceProps<"stoich">) {
  const t = useTranslations("learningPatterns.science");
  const [chain, setChain] = React.useState<Array<{ index: number; flip: boolean }>>([]);
  const [quantity, setQuantity] = React.useState("");
  const [quantityUnit, setQuantityUnit] = React.useState(activity.targetUnit);
  const targetDefinition = UNIT_TABLE[activity.targetUnit];
  const unitOptions = Object.entries(UNIT_TABLE)
    .filter(([, definition]) => definition.dimension === targetDefinition?.dimension)
    .map(([unit]) => unit);
  const fractions = chain.map(({ index, flip }) => {
    const factor = activity.factors[index]!;
    return flip
      ? { numerator: factor.denominator.unit, denominator: factor.numerator.unit }
      : { numerator: factor.numerator.unit, denominator: factor.denominator.unit };
  });
  const cancellation = cancelUnitFractions(fractions);
  const description = `${t("conversionDescription", { start: activity.start.unit, target: activity.targetUnit, factors: chain.length })} ${t("startingQuantity", { value: activity.start.value, unit: activity.start.unit })}${activity.start.formula ? ` ${activity.start.formula}` : ""} ${fractions.map(({ numerator, denominator }) => `${numerator} / ${denominator}`).join("; ")}`;
  return (
    <NativeScienceFrame register={register} title={t("stoich.title")} prompt={scene.prompt} description={description}>
      <Text>{t("startingQuantity", { value: activity.start.value, unit: activity.start.unit })}</Text>
      {activity.factors.map((factor, index) => <KitNativeButton key={factor.id} register={register} label={`${factor.numerator.value} ${factor.numerator.unit}${factor.numerator.formula ? ` ${factor.numerator.formula}` : ""} / ${factor.denominator.value} ${factor.denominator.unit}${factor.denominator.formula ? ` ${factor.denominator.formula}` : ""}`} testID={`factor-${index}`} onPress={() => setChain((current) => [...current, { index, flip: false }])} />)}
      <View accessibilityLabel={t("factorChain")}>{chain.map(({ index, flip }, position) => {
        const factor = activity.factors[index]!;
        const numerator = flip ? factor.denominator.unit : factor.numerator.unit;
        const denominator = flip ? factor.numerator.unit : factor.denominator.unit;
        return (
          <Text key={`${factor.id}-${position}`}>
            {cancellation.cancelledNumerators.has(position) ? <Text style={struck}>{numerator}</Text> : numerator}
            {" / "}
            {cancellation.cancelledDenominators.has(position) ? <Text style={struck}>{denominator}</Text> : denominator}
          </Text>
        );
      })}</View>
      <KitNativeButton register={register} label={t("flipFactor")} testID="factor-flip" disabled={!chain.length} onPress={() => setChain((current) => current.map((item, index) => index === current.length - 1 ? { ...item, flip: !item.flip } : item))} />
      <KitNativeButton register={register} label={t("removeLast")} testID="factor-remove" disabled={!chain.length} onPress={() => setChain((current) => current.slice(0, -1))} />
      <Text accessibilityLiveRegion="polite">{t("unitCancellation", { units: cancellation.units.join(", ") || t("noneYet") })}</Text>
      <NativeScienceQuantity register={register} label={t("finalQuantity")} unit={quantityUnit} value={quantity} onChange={setQuantity} />
      <Text>{t("finalUnit")}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t("finalUnit")} style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {unitOptions.map((unit) => (
          <KitNativeButton
            key={unit}
            register={register}
            label={unit}
            testID={`quantity-unit-${unit}`}
            selected={quantityUnit === unit}
            onPress={() => setQuantityUnit(unit)}
          />
        ))}
      </View>
      <NativeScienceCheck
        register={register}
        disabled={locked}
        onPress={() => {
          const q = Number(
            convertUnit(Number(quantity) || 0, quantityUnit, activity.targetUnit).toPrecision(12),
          );
          onSubmit(
            scene.answer.kind === "values"
              ? { values: { quantity: q } }
              : { value: q },
          );
        }}
      />
    </NativeScienceFrame>
  );
}
