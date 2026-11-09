import { useScienceTranslations } from "../mathMessagesNative";
import * as React from "react";
import { View } from "react-native";
import Svg, { Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { SCIENCE_UNIT_NOTATION } from "@aivo/lesson-shell/client";
import { KitNativeButton } from "../../kit/kitNativeUi";
import {
  NativeScienceCheck,
  NativeScienceFrame,
  NativeScienceStepper,
} from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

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

export function FreeBodyDiagramNative({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: NativeScienceProps<"vectors">) {
  const t = useScienceTranslations();
  const [net, setNet] = React.useState({ netX: 0, netY: 0 });
  const [mass, setMass] = React.useState(activity.mass);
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
    mass,
    massUnit: SCIENCE_UNIT_NOTATION.mass,
    forceUnit: SCIENCE_UNIT_NOTATION.force,
    netX: net.netX,
    netY: net.netY,
  });
  const directionLabel = (item: (typeof DIRECTIONS)[number]) =>
    [
      item.vertical ? t(`directions.${item.vertical}`) : null,
      item.horizontal ? t(`directions.${item.horizontal}`) : null,
    ]
      .filter(Boolean)
      .join(" ");
  const addForce = () =>
    setForces((current) => [
      ...current,
      {
        label: t("forceLabel", { n: current.length + 1 }),
        magnitude,
        angleDeg: direction.angle,
      },
    ]);
  return (
    <NativeScienceFrame
      register={register}
      title={t("vectors.title")}
      prompt={scene.prompt}
      description={description}
    >
      <Svg
        accessibilityRole="image"
        accessibilityLabel={description}
        viewBox="0 0 320 240"
        width="100%"
        height={240}
      >
        <Line
          x1="24"
          y1="120"
          x2="296"
          y2="120"
          stroke="currentColor"
          opacity={0.18}
        />
        <Line
          x1="160"
          y1="22"
          x2="160"
          y2="218"
          stroke="currentColor"
          opacity={0.18}
        />
        <Rect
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
            <React.Fragment key={`${force.label}-${index}`}>
              <Line
                x1={start.x}
                y1={start.y}
                x2={tip.x}
                y2={tip.y}
                stroke="currentColor"
                strokeWidth="3"
              />
              <Path
                d={`M ${head.left.x} ${head.left.y} L ${tip.x} ${tip.y} L ${head.right.x} ${head.right.y}`}
                fill="none"
                stroke="currentColor"
              />
              {activity.mode === "components" && (
                <>
                  <Line
                    x1={tip.x}
                    y1={tip.y}
                    x2={tip.x}
                    y2={geometry.center.y}
                    stroke="currentColor"
                    strokeDasharray="4 3"
                    opacity={0.75}
                  />
                  <Line
                    x1={geometry.center.x}
                    y1={tip.y}
                    x2={tip.x}
                    y2={tip.y}
                    stroke="currentColor"
                    strokeDasharray="4 3"
                    opacity={0.75}
                  />
                </>
              )}
              <SvgText
                x={label.x}
                y={label.y}
                fill="currentColor"
                fontSize="12"
                fontWeight="600"
                textAnchor={dx < -0.2 ? "end" : dx > 0.2 ? "start" : "middle"}
              >
                {force.magnitude} {SCIENCE_UNIT_NOTATION.force}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
      <View
        style={{ flexDirection: "row", flexWrap: "wrap" }}
        accessibilityRole="radiogroup"
        accessibilityLabel={t("magnitude")}
      >
        {DIRECTIONS.map((item) => (
          <KitNativeButton
            key={item.key}
            register={register}
            label={`${directionLabel(item)} ${item.arrow}`}
            testID={`force-direction-${item.key}`}
            selected={direction.key === item.key}
            onPress={() => setDirection(item)}
          />
        ))}
      </View>
      <NativeScienceStepper
        register={register}
        label={t("magnitude")}
        value={magnitude}
        min={1}
        max={100}
        onChange={setMagnitude}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        <KitNativeButton
          register={register}
          label={t("addForce")}
          testID="force-add"
          onPress={addForce}
        />
        <KitNativeButton
          register={register}
          label={t("removeLastForce")}
          testID="force-remove"
          disabled={!forces.length}
          onPress={() => setForces((current) => current.slice(0, -1))}
        />
      </View>
      <NativeScienceStepper
        register={register}
        label={t("mass")}
        value={mass}
        min={0}
        max={100}
        onChange={setMass}
      />
      <NativeScienceStepper
        register={register}
        label={t("netForceX")}
        value={net.netX}
        min={-100}
        max={100}
        onChange={(netX) => setNet((current) => ({ ...current, netX }))}
      />
      <NativeScienceStepper
        register={register}
        label={t("netForceY")}
        value={net.netY}
        min={-100}
        max={100}
        onChange={(netY) => setNet((current) => ({ ...current, netY }))}
      />
      <NativeScienceCheck
        register={register}
        disabled={locked}
        onPress={() => onSubmit({ values: net })}
      />
    </NativeScienceFrame>
  );
}
