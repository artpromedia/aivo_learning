import { useScienceTranslations } from "../mathMessagesNative";
import * as React from "react";
import { ScrollView, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { ELEMENTS } from "@aivo/lesson-shell/client";
import { KitNativeButton } from "../../kit/kitNativeUi";
import {
  NativeScienceCheck,
  NativeScienceFrame,
} from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

export function PeriodicTableNative({
  scene,
  activity: _activity,
  register,
  locked,
  onSubmit,
  presentationLevel,
}: NativeScienceProps<"periodic">) {
  const t = useScienceTranslations();
  const [selected, setSelected] = React.useState(1);
  const [tableView, setTableView] = React.useState(false);
  const [trend, setTrend] = React.useState<
    "radius" | "electronegativity" | "ionization"
  >("radius");
  const element = ELEMENTS[selected - 1] ?? ELEMENTS[0]!;
  const trendValue =
    trend === "radius"
      ? element.atomicRadiusPm
      : trend === "electronegativity"
        ? (element.electronegativity ?? 0)
        : element.firstIonizationKJmol;
  const description = t("periodicDescription", {
    element: element.symbol,
    symbol: element.symbol,
    atomicNumber: element.atomicNumber,
    period: element.period,
    group: element.group,
    trend: t(`trends.${trend}`),
    value: trendValue,
  });
  const moveSelection = (item: (typeof ELEMENTS)[number], action: string) => {
    let target = item;
    if (action === "home") target = ELEMENTS[0]!;
    else if (action === "end") target = ELEMENTS[ELEMENTS.length - 1]!;
    else if (action === "left" || action === "right") {
      const group = item.group + (action === "right" ? 1 : -1);
      target =
        ELEMENTS.find(
          (candidate) =>
            candidate.period === item.period && candidate.group === group,
        ) ??
        ELEMENTS[
          Math.max(
            0,
            Math.min(
              ELEMENTS.length - 1,
              item.atomicNumber + (action === "right" ? 0 : -2),
            ),
          )
        ]!;
    } else {
      const period = item.period + (action === "down" ? 1 : -1);
      target =
        ELEMENTS.find(
          (candidate) =>
            candidate.period === period && candidate.group === item.group,
        ) ??
        ELEMENTS.find((candidate) => candidate.period === period) ??
        item;
    }
    setSelected(target.atomicNumber);
  };
  if (presentationLevel === "PRE_SYMBOLIC")
    return <Text>{t("preSymbolicFallback")}</Text>;
  return (
    <NativeScienceFrame
      register={register}
      title={t("periodicGrid")}
      prompt={scene.prompt}
      description={description}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {(["radius", "electronegativity", "ionization"] as const).map(
          (item) => (
            <KitNativeButton
              key={item}
              register={register}
              label={t(`trends.${item}`)}
              testID={`periodic-trend-${item}`}
              selected={trend === item}
              onPress={() => setTrend(item)}
            />
          ),
        )}
      </View>
      <Text>{t("scrollHorizontally")}</Text>
      <ScrollView horizontal accessibilityLabel={t("periodicGrid")}>
        <View accessibilityRole="list" style={{ gap: 4, minWidth: 18 * 48 }}>
          <View style={{ flexDirection: "row", gap: 4 }}>
            {Array.from({ length: 18 }, (_, group) => (
              <Text key={group} style={{ width: 48, textAlign: "center" }}>
                {group + 1}
              </Text>
            ))}
          </View>
          {Array.from({ length: 4 }, (_, period) => (
            <View
              key={period}
              style={{ flexDirection: "row", gap: 4, minWidth: 18 * 48 }}
            >
              {Array.from({ length: 18 }, (_, group) => {
                const item = ELEMENTS.find(
                  (element) =>
                    element.period === period + 1 &&
                    element.group === group + 1,
                );
                return item ? (
                  <KitNativeButton
                    key={group}
                    register={register}
                    label={`${item.atomicNumber} ${item.symbol}`}
                    testID={`element-${item.atomicNumber}`}
                    selected={selected === item.atomicNumber}
                    accessibilityLabel={t("elementSummary", { symbol: item.symbol, atomicNumber: item.atomicNumber, period: item.period, group: item.group, radius: item.atomicRadiusPm })}
                    accessibilityActions={[
                      { name: "left", label: t("directions.left") },
                      { name: "right", label: t("directions.right") },
                      { name: "up", label: t("directions.up") },
                      { name: "down", label: t("directions.down") },
                      { name: "home", label: t("directions.left") },
                      { name: "end", label: t("directions.right") },
                    ]}
                    onAccessibilityAction={({ nativeEvent }) =>
                      moveSelection(item, nativeEvent.actionName)
                    }
                    onPress={() => setSelected(item.atomicNumber)}
                  />
                ) : (
                  <View key={group} style={{ width: 48, height: 48 }} />
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      <KitNativeButton
        register={register}
        label={t("tableView")}
        testID="periodic-table-view"
        onPress={() => setTableView((open) => !open)}
      />
      <Text>{description}</Text>
      {tableView && (
        <View accessibilityRole="list">
          {ELEMENTS.map((item) => (
            <Text key={item.symbol}>
              {item.atomicNumber} · {item.symbol} ·{" "}
              {trend === "radius"
                ? item.atomicRadiusPm
                : trend === "electronegativity"
                  ? (item.electronegativity ?? "—")
                  : item.firstIonizationKJmol}
            </Text>
          ))}
        </View>
      )}
      {presentationLevel === "NON_VERBAL" && <Text>{t("partnerNote")}</Text>}
      <NativeScienceCheck
        register={register}
        disabled={locked}
        onPress={() => onSubmit({ value: selected })}
      />
    </NativeScienceFrame>
  );
}
