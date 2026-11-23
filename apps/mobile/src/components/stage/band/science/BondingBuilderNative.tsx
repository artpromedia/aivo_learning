import { useScienceTranslations } from "../mathMessagesNative";
import * as React from "react";
import { Text } from "../../../ApprovedType";
import Svg, { Circle, Line, Text as SvgText } from "react-native-svg";
import {
  NativeScienceCheck,
  NativeScienceFrame,
  NativeScienceStepper,
} from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

const SHAPE: Record<number, [string, string]> = {
  2: ["linear", "180°"],
  3: ["trigonal planar", "120°"],
  4: ["tetrahedral", "109.5°"],
  5: ["trigonal bipyramidal", "90° / 120°"],
  6: ["octahedral", "90°"],
};
export function BondingBuilderNative({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: NativeScienceProps<"bonding">) {
  const t = useScienceTranslations();
  const [bonding, setBonding] = React.useState(4);
  const [lone, setLone] = React.useState(0);
  const [shape, angle] =
    SHAPE[Math.min(6, Math.max(2, bonding + lone))] ?? SHAPE[4]!;
  const description = t("bondingStateDescription", {
    central: activity.central,
    bonds: bonding,
    lone,
    shape: t(`shapes.${shape}`),
    angle,
    ligands: activity.ligands.join(", "),
  });
  return (
    <NativeScienceFrame
      register={register}
      title={t("bonding.title")}
      prompt={scene.prompt}
      description={description}
    >
      <NativeScienceStepper
        register={register}
        label={t("bonds")}
        value={bonding}
        min={1}
        max={6}
        onChange={setBonding}
      />
      <NativeScienceStepper
        register={register}
        label={t("lonePairs")}
        value={lone}
        min={0}
        max={4}
        onChange={setLone}
      />
      <Svg
        accessibilityRole="image"
        accessibilityLabel={description}
        viewBox="0 0 220 160"
        width="100%"
        height={160}
      >
        {activity.ligands.map((ligand, index) => {
          const angle =
            (Math.PI * 2 * index) / Math.max(1, activity.ligands.length) -
            Math.PI / 2;
          const x = 110 + Math.cos(angle) * 64;
          const y = 78 + Math.sin(angle) * 54;
          const directionX = Math.cos(angle);
          const directionY = Math.sin(angle);
          return (
            <React.Fragment key={`${ligand}-${index}`}>
              <Line
                x1={110}
                y1={78}
                x2={x - directionX * 18}
                y2={y - directionY * 18}
                stroke="currentColor"
                strokeWidth={2}
                strokeDasharray={index % 2 ? "5 3" : undefined}
              />
              <Circle cx={x} cy={y} r={15} fill="white" stroke="currentColor" />
              <SvgText x={x} y={y + 4} fontSize={10} textAnchor="middle">
                {ligand}
              </SvgText>
            </React.Fragment>
          );
        })}
        <Circle cx={110} cy={78} r={20} fill="none" stroke="currentColor" />
        <SvgText x={110} y={82} fontSize={12} textAnchor="middle">
          {activity.central}
        </SvgText>
        {Array.from({ length: lone * 2 }, (_, index) => (
          <Circle
            key={index}
            cx={100 + (index % 2) * 20}
            cy={52 - Math.floor(index / 2) * 7}
            r={2}
            fill="currentColor"
          />
        ))}
      </Svg>
      <Text>{activity.ligands.join(" — ")}</Text>
      <Text>
        {t("valenceTally", {
          needed: activity.ligands.length * 2 + lone * 2,
          used: bonding * 2 + lone * 2,
        })}
      </Text>
      <NativeScienceCheck
        register={register}
        disabled={locked}
        onPress={() => onSubmit({ values: { bonding, lone } })}
      />
    </NativeScienceFrame>
  );
}
