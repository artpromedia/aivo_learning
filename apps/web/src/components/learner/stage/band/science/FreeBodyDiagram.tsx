"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { SCIENCE_UNIT_NOTATION } from "@aivo/lesson-shell/client";
import {
  ScienceCheck,
  ScienceFrame,
  ScienceStepper,
} from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

const DIRECTIONS = [
  { key: "up", vertical: "up", horizontal: undefined, angle: 90, arrow: "↑" },
  {
    key: "upRight",
    vertical: "up",
    horizontal: "right",
    angle: 45,
    arrow: "↗",
  },
  {
    key: "right",
    vertical: undefined,
    horizontal: "right",
    angle: 0,
    arrow: "→",
  },
  {
    key: "downRight",
    vertical: "down",
    horizontal: "right",
    angle: -45,
    arrow: "↘",
  },
  {
    key: "down",
    vertical: "down",
    horizontal: undefined,
    angle: -90,
    arrow: "↓",
  },
  {
    key: "downLeft",
    vertical: "down",
    horizontal: "left",
    angle: -135,
    arrow: "↙",
  },
  {
    key: "left",
    vertical: undefined,
    horizontal: "left",
    angle: 180,
    arrow: "←",
  },
  {
    key: "upLeft",
    vertical: "up",
    horizontal: "left",
    angle: 135,
    arrow: "↖",
  },
] as const;

function forceGeometry(angleDeg: number, magnitude: number, index: number) {
  const center = { x: 160, y: 120 };
  const halfObject = 26;
  const radians = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(radians);
  const dy = -Math.sin(radians);
  const edge = Math.min(
    Math.abs(dx) < 0.001 ? Infinity : halfObject / Math.abs(dx),
    Math.abs(dy) < 0.001 ? Infinity : halfObject / Math.abs(dy),
  );
  const length = Math.min(100, Math.max(20, magnitude * 2.4));
  const start = { x: center.x + dx * edge, y: center.y + dy * edge };
  const tip = {
    x: center.x + dx * (edge + length),
    y: center.y + dy * (edge + length),
  };
  const perpendicular = { x: -dy, y: dx };
  const labelOffset = index % 2 === 0 ? 9 : -9;
  const label = {
    x: tip.x + dx * 14 + perpendicular.x * labelOffset,
    y: tip.y + dy * 14 + perpendicular.y * labelOffset,
  };
  const head = {
    left: {
      x: tip.x - dx * 10 + perpendicular.x * 5,
      y: tip.y - dy * 10 + perpendicular.y * 5,
    },
    right: {
      x: tip.x - dx * 10 - perpendicular.x * 5,
      y: tip.y - dy * 10 - perpendicular.y * 5,
    },
  };
  return { center, start, tip, label, head, dx };
}

export function FreeBodyDiagram({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: SciencePatternProps<"vectors">) {
  const t = useTranslations("learningPatterns.science");
  const [components, setComponents] = React.useState({ netX: 0, netY: 0 });
  const [magnitude, setMagnitude] = React.useState(10);
  const [direction, setDirection] = React.useState<(typeof DIRECTIONS)[number]>(
    DIRECTIONS[0],
  );
  const [forces, setForces] = React.useState(activity.forces ?? []);
  const description = t("vectorStateDescription", {
    mode: activity.mode,
    forces: forces
      .map(
        (force) =>
          `${force.label} ${force.magnitude} ${SCIENCE_UNIT_NOTATION.force} ${force.angleDeg}°`,
      )
      .join("; "),
    mass: activity.mass,
    massUnit: SCIENCE_UNIT_NOTATION.mass,
    forceUnit: SCIENCE_UNIT_NOTATION.force,
    netX: components.netX,
    netY: components.netY,
  });
  const addForce = () =>
    setForces((current) => [
      ...current,
      {
        label: t("forceLabel", { n: current.length + 1 }),
        magnitude,
        angleDeg: direction.angle,
      },
    ]);
  const directionLabel = (item: (typeof DIRECTIONS)[number]) =>
    [
      item.vertical ? t(`directions.${item.vertical}`) : null,
      item.horizontal ? t(`directions.${item.horizontal}`) : null,
    ]
      .filter(Boolean)
      .join(" ");
  return (
    <ScienceFrame
      title={t("vectors.title")}
      prompt={scene.prompt}
      description={description}
      register={register}
    >
      <svg
        viewBox="0 0 320 240"
        role="img"
        aria-label={description}
        className="mx-auto h-64 w-full"
      >
        <line
          x1="24"
          y1="120"
          x2="296"
          y2="120"
          stroke="currentColor"
          opacity="0.18"
        />
        <line
          x1="160"
          y1="22"
          x2="160"
          y2="218"
          stroke="currentColor"
          opacity="0.18"
        />
        <rect
          x="134"
          y="94"
          width="52"
          height="52"
          fill="none"
          stroke="currentColor"
        />
        {forces.map((force, index) => {
          const geometry = forceGeometry(
            force.angleDeg,
            force.magnitude,
            index,
          );
          const { start, tip, label, head, dx } = geometry;
          return (
            <g
              key={`${force.label}-${index}`}
              aria-label={`${force.label}: ${force.magnitude} N`}
            >
              <line
                x1={start.x}
                y1={start.y}
                x2={tip.x}
                y2={tip.y}
                stroke="currentColor"
                strokeWidth="3"
              />
              <path
                d={`M ${head.left.x} ${head.left.y} L ${tip.x} ${tip.y} L ${head.right.x} ${head.right.y}`}
                fill="none"
                stroke="currentColor"
              />
              {activity.mode === "components" && (
                <>
                  <line
                    x1={tip.x}
                    y1={tip.y}
                    x2={tip.x}
                    y2={geometry.center.y}
                    stroke="currentColor"
                    strokeDasharray="4 3"
                    opacity="0.75"
                  />
                  <line
                    x1={geometry.center.x}
                    y1={tip.y}
                    x2={tip.x}
                    y2={tip.y}
                    stroke="currentColor"
                    strokeDasharray="4 3"
                    opacity="0.75"
                  />
                </>
              )}
              <text
                x={label.x}
                y={label.y}
                textAnchor={dx < -0.2 ? "end" : dx > 0.2 ? "start" : "middle"}
                fontSize="12"
                fontWeight="600"
                paintOrder="stroke"
                stroke="var(--surface-card)"
                strokeWidth="4"
                strokeLinejoin="round"
              >
                {force.magnitude} {SCIENCE_UNIT_NOTATION.force}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-2">
        {DIRECTIONS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-label={`${directionLabel(item)} ${item.arrow}`}
            aria-pressed={direction === item}
            className="min-h-11 rounded border px-3"
            onClick={() => setDirection(item)}
          >
            {directionLabel(item)} {item.arrow}
          </button>
        ))}
      </div>
      <ScienceStepper
        register={register}
        label={t("magnitude")}
        value={magnitude}
        min={1}
        max={100}
        onChange={setMagnitude}
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="min-h-11 rounded border px-3"
          onClick={addForce}
        >
          {t("addForce")}
        </button>
        <button
          type="button"
          className="min-h-11 rounded border px-3"
          onClick={() => setForces((current) => current.slice(0, -1))}
        >
          {t("removeLastForce")}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <ScienceStepper
          register={register}
          label={t("netForceX")}
          value={components.netX}
          min={-100}
          max={100}
          onChange={(netX) =>
            setComponents((current) => ({ ...current, netX }))
          }
        />
        <ScienceStepper
          register={register}
          label={t("netForceY")}
          value={components.netY}
          min={-100}
          max={100}
          onChange={(netY) =>
            setComponents((current) => ({ ...current, netY }))
          }
        />
      </div>
      <ScienceCheck
        disabled={locked}
        onClick={() => onSubmit({ values: components })}
      />
    </ScienceFrame>
  );
}
