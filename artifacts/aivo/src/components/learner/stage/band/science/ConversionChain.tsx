"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cancelUnitFractions, convertUnit, UNIT_TABLE } from "@aivo/lesson-shell/client";
import { QuantityInput, ScienceCheck, ScienceFrame } from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

export function ConversionChain({ scene, activity, register, locked, onSubmit }: SciencePatternProps<"stoich">) {
  const t = useTranslations("learningPatterns.science");
  const [chain, setChain] = React.useState<Array<{ factor: number; flipped: boolean }>>([]);
  const [quantity, setQuantity] = React.useState(0);
  const [quantityUnit, setQuantityUnit] = React.useState(activity.targetUnit);
  const append = (factor: number) => setChain((current) => [...current, { factor, flipped: false }]);
  const toggleLast = () => setChain((current) => current.map((item, index) =>
    index === current.length - 1 ? { ...item, flipped: !item.flipped } : item,
  ));
  const removeLast = () => setChain((current) => current.slice(0, -1));
  const fractions = chain.map(({ factor, flipped }) => {
    const item = activity.factors[factor]!;
    return flipped
      ? { numerator: item.denominator.unit, denominator: item.numerator.unit }
      : { numerator: item.numerator.unit, denominator: item.denominator.unit };
  });
  const cancellation = cancelUnitFractions(fractions);
  const targetDefinition = UNIT_TABLE[activity.targetUnit];
  const unitOptions = Object.entries(UNIT_TABLE)
    .filter(([, definition]) => definition.dimension === targetDefinition?.dimension)
    .map(([unit]) => unit);
  const description = t("conversionDescription", {
    start: activity.start.unit,
    target: activity.targetUnit,
    factors: chain.length,
  }) +
    ` ${t("startingQuantity", { value: activity.start.value, unit: activity.start.unit })}${activity.start.formula ? ` ${activity.start.formula}` : ""} ` +
    fractions
      .map(({ numerator, denominator }) => `${numerator} / ${denominator}`)
      .join("; ");
  return (
    <ScienceFrame title={t("stoich.title")} prompt={scene.prompt} description={description} register={register}>
      <p>{t("startingQuantity", { value: activity.start.value, unit: activity.start.unit })}</p>
      <div className="flex flex-wrap gap-2">
        {activity.factors.map((factor, index) => (
          <button key={factor.id} type="button" data-testid={`factor-${index}`} className="min-h-11 rounded-md border px-3" onClick={() => append(index)}>
            {factor.numerator.value} {factor.numerator.unit}{factor.numerator.formula ? ` ${factor.numerator.formula}` : ""} / {factor.denominator.value} {factor.denominator.unit}{factor.denominator.formula ? ` ${factor.denominator.formula}` : ""}
          </button>
        ))}
      </div>
      <ol className="grid gap-2" aria-label={t("factorChain")}>
        {chain.map(({ factor, flipped }, index) => {
          const item = activity.factors[factor]!;
          const numerator = flipped ? item.denominator.unit : item.numerator.unit;
          const denominator = flipped ? item.numerator.unit : item.denominator.unit;
          return (
            <li key={`${item.id}-${index}`} className="rounded border border-border-default p-2">
              <span>{cancellation.cancelledNumerators.has(index) ? <s>{numerator}</s> : numerator}</span>
              {" / "}
              <span>{cancellation.cancelledDenominators.has(index) ? <s>{denominator}</s> : denominator}</span>
            </li>
          );
        })}
      </ol>
      <p>{fractions.map(({ numerator, denominator }, index) => (
        <span key={index}>{index ? " × " : ""}{numerator} / {denominator}</span>
      ))}</p>
      <p aria-live="polite">{t("unitCancellation", { units: cancellation.units.join(", ") || t("noneYet") })}</p>
      <div className="flex gap-2">
        <button type="button" disabled={!chain.length} className="min-h-11 rounded-md border px-3" onClick={toggleLast}>{t("flipFactor")}</button>
        <button type="button" disabled={!chain.length} className="min-h-11 rounded-md border px-3" onClick={removeLast}>{t("removeLast")}</button>
      </div>
      <QuantityInput register={register} label={t("finalQuantity")} unit={quantityUnit} value={quantity} onChange={setQuantity} />
      <label className="grid gap-1">
        <span>{t("finalUnit")}</span>
        <select
          aria-label={`${activity.targetUnit} ${t("finalUnit")}`}
          className="min-h-11 rounded-md border border-border-default px-3"
          value={quantityUnit}
          onChange={(event) => setQuantityUnit(event.currentTarget.value)}
        >
          {unitOptions.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
        </select>
      </label>
      <ScienceCheck
        disabled={locked}
        onClick={() => {
          const q = Number(
            convertUnit(quantity, quantityUnit, activity.targetUnit).toPrecision(12),
          );
          onSubmit(
            scene.answer.kind === "values"
              ? { values: { quantity: q } }
              : { value: q },
          );
        }}
      />
    </ScienceFrame>
  );
}
