"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  ChemFormula,
  ScienceCheck,
  ScienceFrame,
  ScienceStepper,
} from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

const SHAPES: Record<number, { name: string; angle: string }> = {
  2: { name: "linear", angle: "180°" },
  3: { name: "trigonal planar", angle: "120°" },
  4: { name: "tetrahedral", angle: "109.5°" },
  5: { name: "trigonal bipyramidal", angle: "90° / 120°" },
  6: { name: "octahedral", angle: "90°" },
};

export function BondingBuilder({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: SciencePatternProps<"bonding">) {
  const t = useTranslations("learningPatterns.science");
  const [bonding, setBonding] = React.useState(4);
  const [lone, setLone] = React.useState(0);
  const domains = Math.min(6, Math.max(2, bonding + lone));
  const shape = SHAPES[domains] ?? SHAPES[4]!;
  const description = t("bondingStateDescription", {
    central: activity.central,
    bonds: bonding,
    lone,
    shape: t(`shapes.${shape.name}`),
    angle: shape.angle,
    ligands: activity.ligands.join(", "),
  });
  const needed = activity.ligands.length * 2 + lone * 2;
  const used = bonding * 2 + lone * 2;
  return (
    <ScienceFrame
      title={t("bonding.title")}
      prompt={scene.prompt}
      description={description}
      register={register}
    >
      <p>
        {t("centralAtom")}: <ChemFormula formula={activity.central} />
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <ScienceStepper
          label={t("bonds")}
          register={register}
          value={bonding}
          min={1}
          max={6}
          onChange={setBonding}
        />
        <ScienceStepper
          label={t("lonePairs")}
          register={register}
          value={lone}
          min={0}
          max={4}
          onChange={setLone}
        />
      </div>
      <svg viewBox="0 0 180 140" role="img" aria-label={description}>
        <circle cx="90" cy="70" r="15" fill="none" stroke="currentColor" />
        {Array.from({ length: bonding }, (_, index) => {
          const angle = (index / bonding) * Math.PI * 2;
          const x = 90 + Math.cos(angle) * 55;
          const y = 70 + Math.sin(angle) * 45;
          const dx = Math.cos(angle);
          const dy = Math.sin(angle);
          const labelX = x + dx * 5;
          const labelY = y + dy * 5;
          return (
            <g key={index}>
              <line
                x1="90"
                y1="70"
                x2={x - dx * 10}
                y2={y - dy * 10}
                stroke="currentColor"
                strokeWidth="2"
              />
              <text x={labelX} y={labelY} textAnchor="middle">
                {activity.ligands[index] ?? "X"}
              </text>
            </g>
          );
        })}
        {Array.from({ length: lone }, (_, index) => (
          <g key={`pair-${index}`}>
            <circle cx={74 + index * 32} cy="22" r="2" fill="currentColor" />
            <circle cx={80 + index * 32} cy="22" r="2" fill="currentColor" />
          </g>
        ))}
      </svg>
      <p>{t("valenceTally", { needed, used })}</p>
      <div className="h-3 rounded bg-surface-muted">
        <div
          className="h-full rounded bg-action-primary"
          style={{
            width: `${Math.min(100, (used / Math.max(needed, used, 1)) * 100)}%`,
          }}
        />
      </div>
      <p>
        {t("projectedShape", {
          shape: t(`shapes.${shape.name}`),
          angle: shape.angle,
        })}
      </p>
      <ScienceCheck
        disabled={locked}
        onClick={() => onSubmit({ values: { bonding, lone } })}
      />
    </ScienceFrame>
  );
}
