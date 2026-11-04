"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ScienceCheck, ScienceFrame } from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

const ROMAN_GENERATIONS = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

function romanGeneration(generation: number) {
  return ROMAN_GENERATIONS[generation] ?? String(generation);
}

export function PedigreeChart({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: SciencePatternProps<"genetics"> & {
  activity: Extract<
    SciencePatternProps<"genetics">["activity"],
    { mode: "pedigree" }
  >;
}) {
  const t = useTranslations("learningPatterns.science");
  const [selected, setSelected] = React.useState(activity.options[0] ?? "");
  const generations = [...new Set(activity.individuals.map((person) => person.gen))].sort(
    (a, b) => a - b,
  );
  const byGeneration = new Map(
    generations.map((generation) => [
      generation,
      activity.individuals.filter((person) => person.gen === generation),
    ]),
  );
  const generationWidth = 112;
  const width = Math.max(
    320,
    Math.max(...[...byGeneration.values()].map((people) => people.length)) *
      generationWidth +
      32,
  );
  const rowHeight = 120;
  const height = Math.max(160, generations.length * rowHeight + 20);
  const positions = new Map<
    string,
    { x: number; y: number }
  >();
  const labels = new Map<string, string>();
  generations.forEach((generation, generationIndex) => {
    const people = byGeneration.get(generation) ?? [];
    const slotWidth = width / people.length;
    people.forEach((person, index) => {
      positions.set(person.id, {
        x: slotWidth * (index + 0.5),
        y: 42 + generationIndex * rowHeight,
      });
      labels.set(person.id, `${romanGeneration(generation)}-${index + 1}`);
    });
  });
  const summaries = activity.individuals.map((person) =>
    t("individualSummary", {
      id: labels.get(person.id) ?? person.id,
      generation: romanGeneration(person.gen),
      state: person.affected ? t("affected") : t("unaffected"),
      parents:
        person.parents?.map((parent) => labels.get(parent) ?? parent).join(", ") ??
        t("none"),
    }),
  );
  const description =
    `${t("pedigreeDescription", {
      individuals: activity.individuals.length,
      generations: generations.length,
    })} ${summaries.join(" ")} ${t("claim")}: ${selected}.`;
  const sibships = new Map<string, typeof activity.individuals>();
  const singleParentChildren: Array<{
    parent: string;
    child: (typeof activity.individuals)[number];
  }> = [];
  for (const child of activity.individuals) {
    const parents = child.parents?.filter((parent) => positions.has(parent)) ?? [];
    if (parents.length > 1) {
      const key = [...parents].sort().join("|");
      sibships.set(key, [...(sibships.get(key) ?? []), child]);
    } else if (parents.length === 1) {
      singleParentChildren.push({ parent: parents[0]!, child });
    }
  }
  return (
    <ScienceFrame
      title={t("genetics.pedigree")}
      prompt={scene.prompt}
      description={description}
      register={register}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={description}
        className="mx-auto block w-full max-w-2xl"
        data-testid="pedigree-diagram"
      >
        {[...sibships.entries()].map(([key, children]) => {
          const parentIds = key.split("|");
          const parentPositions = parentIds
            .map((id) => positions.get(id))
            .filter((position): position is { x: number; y: number } =>
              Boolean(position),
            );
          if (parentPositions.length < 2) return null;
          const parentY = Math.max(...parentPositions.map((position) => position.y));
          const middle = parentPositions.reduce((sum, position) => sum + position.x, 0) /
            parentPositions.length;
          const childPositions = children
            .map((child) => positions.get(child.id))
            .filter((position): position is { x: number; y: number } =>
              Boolean(position),
            );
          if (!childPositions.length) return null;
          const siblingY = childPositions[0]!.y - 28;
          return (
            <g key={key} fill="none" stroke="currentColor" strokeWidth="1.5">
              <line
                x1={Math.min(...parentPositions.map((position) => position.x)) + 12}
                y1={parentY}
                x2={Math.max(...parentPositions.map((position) => position.x)) - 12}
                y2={parentY}
              />
              <line x1={middle} y1={parentY} x2={middle} y2={siblingY} />
              {childPositions.length > 1 && (
                <line
                  x1={Math.min(...childPositions.map((position) => position.x))}
                  y1={siblingY}
                  x2={Math.max(...childPositions.map((position) => position.x))}
                  y2={siblingY}
                />
              )}
              {childPositions.map((position, index) => (
                <line
                  key={`${key}-child-${index}`}
                  x1={position.x}
                  y1={siblingY}
                  x2={position.x}
                  y2={position.y - 13}
                />
              ))}
            </g>
          );
        })}
        {singleParentChildren.map(({ parent, child }) => {
          const parentPosition = positions.get(parent);
          const childPosition = positions.get(child.id);
          if (!parentPosition || !childPosition) return null;
          return (
            <line
              key={`${parent}-${child.id}`}
              x1={parentPosition.x}
              y1={parentPosition.y + 13}
              x2={childPosition.x}
              y2={childPosition.y - 13}
              stroke="currentColor"
              strokeWidth="1.5"
            />
          );
        })}
        {activity.individuals.map((person, index) => (
          <g key={person.id} data-testid={`pedigree-person-${person.id}`}>
            {(() => {
              const position = positions.get(person.id)!;
              return person.sex === "female" ? (
                <circle
                  cx={position.x}
                  cy={position.y}
                  r="12"
                  fill={person.affected ? "currentColor" : "none"}
                  stroke="currentColor"
                />
              ) : person.sex === "male" ? (
                <rect
                  x={position.x - 12}
                  y={position.y - 12}
                  width="24"
                  height="24"
                  fill={person.affected ? "currentColor" : "none"}
                  stroke="currentColor"
                />
              ) : (
                <polygon
                  points={`${position.x},${position.y - 14} ${position.x + 14},${position.y} ${position.x},${position.y + 14} ${position.x - 14},${position.y}`}
                  fill={person.affected ? "currentColor" : "none"}
                  stroke="currentColor"
                />
              );
            })()}
            <text
              x={positions.get(person.id)!.x}
              y={positions.get(person.id)!.y + 34}
              textAnchor="middle"
              fontSize="11"
            >
              {labels.get(person.id)}
            </text>
          </g>
        ))}
      </svg>
      <ul>
        {activity.individuals.map((person, index) => (
          <li key={person.id}>{summaries[index]}</li>
        ))}
      </ul>
      <div
        role="group"
        aria-label={t("pedigreeOptions")}
        className="grid gap-2"
      >
        {activity.options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={selected === option}
            className="min-h-11 rounded-md border px-3"
            onClick={() => setSelected(option)}
          >
            {option}
          </button>
        ))}
      </div>
      <ScienceCheck
        disabled={locked}
        onClick={() => onSubmit({ value: selected })}
      />
    </ScienceFrame>
  );
}
