import * as React from "react";
import { View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Circle, Defs, Line, Path, Pattern, Polygon, Rect, Text as SvgText } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { KitNativeButton } from "../../kit/kitNativeUi";
import { NativeScienceCheck, NativeScienceFrame } from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

const ROMAN_GENERATIONS = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

function romanGeneration(generation: number) {
  return ROMAN_GENERATIONS[generation] ?? String(generation);
}

export function PedigreeChartNative({ scene, activity, register, locked, onSubmit }: NativeScienceProps<"genetics"> & { activity: Extract<NativeScienceProps<"genetics">["activity"], { mode: "pedigree" }> }) {
  const t = useTranslations("learningPatterns.science");
  const [selected, setSelected] = React.useState(activity.options[0] ?? "");
  const generations = [...new Set(activity.individuals.map((person) => person.gen))].sort((a, b) => a - b);
  const groups = generations.map((generation) => activity.individuals.filter((person) => person.gen === generation));
  const width = Math.max(320, Math.max(...groups.map((people) => people.length)) * 112 + 32);
  const height = Math.max(160, generations.length * 120 + 20);
  const positions = new Map<string, { x: number; y: number }>();
  const labels = new Map<string, string>();
  generations.forEach((generation, generationIndex) => {
    const people = groups[generationIndex] ?? [];
    people.forEach((person, index) => {
      positions.set(person.id, { x: (width / people.length) * (index + 0.5), y: 42 + generationIndex * 120 });
      labels.set(person.id, `${romanGeneration(generation)}-${index + 1}`);
    });
  });
  const summaries = activity.individuals.map((person) =>
    t("individualSummary", {
      id: labels.get(person.id) ?? person.id,
      generation: romanGeneration(person.gen),
      state: person.affected ? t("affected") : t("unaffected"),
      parents: person.parents?.map((parent) => labels.get(parent) ?? parent).join(", ") ?? t("none"),
    }),
  );
  const description = `${t("pedigreeDescription", { individuals: activity.individuals.length, generations: generations.length })} ${summaries.join(" ")} ${t("claim")}: ${selected}.`;
  const sibships = new Map<string, typeof activity.individuals>();
  const singleParentChildren: Array<{ parent: string; child: (typeof activity.individuals)[number] }> = [];
  activity.individuals.forEach((child) => {
    const parents = child.parents?.filter((parent) => positions.has(parent)) ?? [];
    if (parents.length > 1) {
      const key = [...parents].sort().join("|");
      sibships.set(key, [...(sibships.get(key) ?? []), child]);
    } else if (parents.length === 1) singleParentChildren.push({ parent: parents[0]!, child });
  });
  return (
    <NativeScienceFrame register={register} title={t("genetics.pedigree")} prompt={scene.prompt} description={description}>
      <Svg
        accessibilityRole="image"
        accessibilityLabel={description}
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        testID="pedigree-diagram"
      >
        <Defs>
          <Pattern id="affected-pattern" width="6" height="6" patternUnits="userSpaceOnUse">
            <Path d="M-1 1 L1 -1 M0 6 L6 0 M5 7 L7 5" stroke="currentColor" strokeWidth="1" />
          </Pattern>
        </Defs>
        {[...sibships.entries()].map(([key, children]) => {
          const parentPositions = key.split("|").map((id) => positions.get(id)).filter((position): position is { x: number; y: number } => Boolean(position));
          const childPositions = children.map((child) => positions.get(child.id)).filter((position): position is { x: number; y: number } => Boolean(position));
          if (parentPositions.length < 2 || !childPositions.length) return null;
          const parentY = Math.max(...parentPositions.map((position) => position.y));
          const middle = parentPositions.reduce((sum, position) => sum + position.x, 0) / parentPositions.length;
          const siblingY = childPositions[0]!.y - 28;
          return (
            <React.Fragment key={`family-${key}`}>
              <Line x1={Math.min(...parentPositions.map((position) => position.x)) + 12} y1={parentY} x2={Math.max(...parentPositions.map((position) => position.x)) - 12} y2={parentY} stroke="currentColor" />
              <Line x1={middle} y1={parentY} x2={middle} y2={siblingY} stroke="currentColor" />
              {childPositions.length > 1 && <Line x1={Math.min(...childPositions.map((position) => position.x))} y1={siblingY} x2={Math.max(...childPositions.map((position) => position.x))} y2={siblingY} stroke="currentColor" />}
              {childPositions.map((position, index) => <Line key={index} x1={position.x} y1={siblingY} x2={position.x} y2={position.y - 13} stroke="currentColor" />)}
            </React.Fragment>
          );
        })}
        {singleParentChildren.map(({ parent, child }) => {
          const parentPosition = positions.get(parent);
          const childPosition = positions.get(child.id);
          if (!parentPosition || !childPosition) return null;
          return <Line key={`${parent}-${child.id}`} x1={parentPosition.x} y1={parentPosition.y + 13} x2={childPosition.x} y2={childPosition.y - 13} stroke="currentColor" />;
        })}
        {activity.individuals.map((person) => {
          const { x, y } = positions.get(person.id)!;
          return (
            <React.Fragment key={person.id}>
              {person.sex === "female" ? (
                <Circle
                  cx={x}
                  cy={y}
                  r={11}
                  fill={person.affected ? "url(#affected-pattern)" : "none"}
                  stroke="currentColor"
                />
              ) : person.sex === "male" ? (
                <Rect
                  x={x - 11}
                  y={y - 11}
                  width={22}
                  height={22}
                  fill={person.affected ? "url(#affected-pattern)" : "none"}
                  stroke="currentColor"
                />
              ) : (
                <Polygon points={`${x},${y - 14} ${x + 14},${y} ${x},${y + 14} ${x - 14},${y}`} fill={person.affected ? "url(#affected-pattern)" : "none"} stroke="currentColor" />
              )}
              <SvgText x={x} y={y + 34} fontSize={11} textAnchor="middle">
                {labels.get(person.id)}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
      <View accessibilityRole="list" testID="pedigree-individuals">{activity.individuals.map((person, index) => <Text key={`summary-${person.id}`}>{summaries[index]}</Text>)}</View>
      {activity.options.map((option) => <KitNativeButton key={option} register={register} label={option} testID={`pedigree-${option}`} selected={selected === option} onPress={() => setSelected(option)} />)}
      <NativeScienceCheck register={register} disabled={locked} onPress={() => onSubmit({ value: selected })} />
    </NativeScienceFrame>
  );
}
