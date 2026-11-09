"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { atomCounts } from "@aivo/lesson-shell/client";
import {
  ChemFormula,
  ScienceCheck,
  ScienceFrame,
  ScienceStepper,
} from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

export function EquationBalancer({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: SciencePatternProps<"balance-eq">) {
  const t = useTranslations("learningPatterns.science");
  const formulas = [...activity.reactants, ...activity.products];
  const [coefficients, setCoefficients] = React.useState<
    Record<string, number>
  >(() => Object.fromEntries(formulas.map((_, index) => [`c${index}`, 1])));
  const description = t("equationDescription", {
    equation: formulas
      .map((formula, index) => `${coefficients[`c${index}`] ?? 1} ${formula}`)
      .join(" + "),
  });
  return (
    <ScienceFrame
      title={t("balance.title")}
      prompt={scene.prompt}
      description={description}
      register={register}
    >
      <div dir="ltr" className="flex flex-wrap items-center gap-2">
        {activity.reactants.map((formula, index) => (
          <React.Fragment key={`r-${index}`}>
            <strong>{coefficients[`c${index}`]}</strong>
            <ChemFormula formula={formula} />
            {index < activity.reactants.length - 1 && <span>+</span>}
          </React.Fragment>
        ))}
        <span>→</span>
        {activity.products.map((formula, index) => {
          const position = activity.reactants.length + index;
          return (
            <React.Fragment key={`p-${index}`}>
              {index > 0 && <span>+</span>}
              <strong>{coefficients[`c${position}`]}</strong>
              <ChemFormula formula={formula} />
            </React.Fragment>
          );
        })}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {formulas.map((formula, index) => (
          <ScienceStepper
            key={`${formula}-${index}`}
            register={register}
            label={t("coefficient", { formula })}
            value={coefficients[`c${index}`] ?? 1}
            min={1}
            max={12}
            onChange={(value) =>
              setCoefficients((current) => ({
                ...current,
                [`c${index}`]: value,
              }))
            }
          />
        ))}
      </div>
      <AtomBalanceBars
        formulas={formulas}
        reactantCount={activity.reactants.length}
        coefficients={coefficients}
        t={t}
      />
      <ScienceCheck
        disabled={locked}
        onClick={() => onSubmit({ values: coefficients })}
      />
    </ScienceFrame>
  );
}

function AtomBalanceBars({
  formulas,
  reactantCount,
  coefficients,
  t,
}: {
  formulas: string[];
  reactantCount: number;
  coefficients: Record<string, number>;
  t: ReturnType<typeof useTranslations>;
}) {
  const elements = [...new Set(formulas.flatMap((formula) => Object.keys(atomCounts(formula))))];
  const left = Object.fromEntries(elements.map((element) => [element, 0]));
  const right = Object.fromEntries(elements.map((element) => [element, 0]));
  formulas.forEach((formula, index) => {
    const target = index < reactantCount ? left : right;
    for (const [element, count] of Object.entries(atomCounts(formula))) {
      target[element] += count * (coefficients[`c${index}`] ?? 1);
    }
  });
  const balanced = elements.every((element) => left[element] === right[element]);
  const maximum = Math.max(1, ...elements.flatMap((element) => [left[element], right[element]]));
  return (
    <div className="grid gap-2">
      <p>{t(balanced ? "balanced" : "notBalanced")}</p>
      {elements.map((element) => (
        <div key={element} className="grid grid-cols-[2rem_1fr_1fr] items-center gap-2">
          <span>{element}</span>
          <span>{left[element]}</span>
          <span>{right[element]}</span>
          <div className="h-3 rounded bg-action-primary" style={{ width: `${(left[element] / maximum) * 100}%` }} />
          <div className="h-3 rounded border border-border-default" style={{ width: `${(right[element] / maximum) * 100}%` }} />
        </div>
      ))}
    </div>
  );
}
