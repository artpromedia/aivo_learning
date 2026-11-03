"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { SCIENCE_NOTATION } from "@aivo/lesson-shell";
import { elementByAtomicNumber } from "@aivo/lesson-shell";
import {
  QuantityInput,
  ScienceCheck,
  ScienceFrame,
  ScienceStepper,
} from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

export function AtomBuilder({
  scene,
  activity,
  register,
  locked,
  onSubmit,
  presentationLevel,
}: SciencePatternProps<"atom">) {
  const t = useTranslations("learningPatterns.science");
  const [parts, setParts] = React.useState({
    p: activity.start?.p ?? 6,
    n: activity.start?.n ?? 6,
    e: activity.start?.e ?? 6,
  });
  const element = elementByAtomicNumber(parts.p);
  const shells = [2, 8, 8, 18];
  const electrons = Array.from({ length: Math.min(parts.e, 36) }, (_, i) => i);
  const charge = parts.p - parts.e;
  const elementName = element
    ? t(`elementNames.${element.symbol}`)
    : t("unknownElement");
  const mass = parts.p + parts.n;
  const isotopeLabel = t("isotopeSpokenLabel", {
    element: elementName,
    mass,
    protons: parts.p,
  });
  const description = t("atomStateDescription", {
    element: elementName,
    p: parts.p,
    n: parts.n,
    e: parts.e,
    mass,
    charge,
  });
  return (
    <ScienceFrame
      title={t("atom.title")}
      prompt={scene.prompt}
      description={description}
      register={register}
    >
      <div className="grid gap-2 sm:grid-cols-3">
        {(["p", "n", "e"] as const).map((key) => (
          <ScienceStepper
            key={key}
            register={register}
            label={t(`particle.${key}`)}
            value={parts[key]}
            min={key === "p" ? 1 : 0}
            max={36}
            onChange={(value) =>
              setParts((current) => ({ ...current, [key]: value }))
            }
          />
        ))}
      </div>
      <svg
        viewBox="0 0 240 240"
        role="img"
        aria-label={description}
        className="mx-auto block w-full max-w-[20rem]"
      >
        {[30, 55, 80, 105].map((radius) => (
          <circle
            key={radius}
            cx="120"
            cy="120"
            r={radius}
            fill="none"
            stroke="currentColor"
          />
        ))}
        <circle cx="120" cy="120" r="20" fill="currentColor" />
        {electrons.map((electron) => {
          const shellIndex = shells.findIndex(
            (capacity, index) =>
              electron <
              shells.slice(0, index + 1).reduce((sum, item) => sum + item, 0),
          );
          const within =
            electron -
            shells.slice(0, shellIndex).reduce((sum, item) => sum + item, 0);
          const count = Math.min(shells[shellIndex] ?? 1, parts.e);
          const angle = (within / count) * Math.PI * 2;
          const radius = 30 + shellIndex * 25;
          return (
            <circle
              key={electron}
              cx={120 + Math.cos(angle) * radius}
              cy={120 + Math.sin(angle) * radius}
              r="4"
              fill="currentColor"
            />
          );
        })}
      </svg>
      <p>{element ? `${element.symbol} · ${elementName}` : t("unknownElement")}</p>
      <p>
        {t("isotope")}:{" "}
        <span role="img" aria-label={isotopeLabel} dir="ltr" className="inline-grid grid-cols-[auto_auto] grid-rows-2 items-center leading-none">
          <sup className="col-start-1 row-start-1 text-xs">{mass}</sup>
          <sub className="col-start-1 row-start-2 text-xs">{parts.p}</sub>
          <span className="col-start-2 row-span-2 text-lg">{element?.symbol}</span>
        </span>{" "}
        · {t("chargeState", { state: charge === 0 ? t("neutral") : t("ion") })}
      </p>
      {activity.modelNote && (
        <QuantityInput
          register={register}
          label={t("mass")}
          unit="u"
          value={parts.p + parts.n}
          onChange={() => undefined}
        />
      )}
      <ScienceCheck
        disabled={locked}
        onClick={() => onSubmit({ values: parts })}
      />
    </ScienceFrame>
  );
}
