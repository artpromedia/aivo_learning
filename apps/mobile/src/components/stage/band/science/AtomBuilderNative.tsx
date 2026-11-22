import * as React from "react";
import { View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Circle } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { elementByAtomicNumber } from "@aivo/lesson-shell/client";
import { NativeScienceCheck, NativeScienceFrame, NativeScienceStepper } from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

export function AtomBuilderNative({ scene, activity, register, locked, onSubmit }: NativeScienceProps<"atom">) {
  const t = useTranslations("learningPatterns.science");
  const size = NATIVE_TOKENS.register[register];
  const [parts, setParts] = React.useState({ p: activity.start?.p ?? 6, n: activity.start?.n ?? 6, e: activity.start?.e ?? 6 });
  const element = elementByAtomicNumber(parts.p);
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
  const description = t("atomStateDescription", { element: elementName, p: parts.p, n: parts.n, e: parts.e, mass, charge });
  const shells = [2, 8, 8, 18];
  const electrons = Array.from({ length: Math.min(parts.e, 36) }, (_, index) => index);
  return (
    <NativeScienceFrame register={register} title={t("atom.title")} prompt={scene.prompt} description={description}>
      {(["p", "n", "e"] as const).map((key) => <NativeScienceStepper key={key} register={register} label={t(`particle.${key}`)} value={parts[key]} min={key === "p" ? 1 : 0} max={36} onChange={(value) => setParts((current) => ({ ...current, [key]: value }))} />)}
      <View style={{ alignSelf: "center", width: "100%", maxWidth: 320 }}>
        <Svg width="100%" height={240} viewBox="0 0 240 240" accessibilityRole="image" accessibilityLabel={description}>
          {[30, 55, 80, 105].map((radius) => (
            <Circle key={radius} cx={120} cy={120} r={radius} fill="none" stroke="currentColor" />
          ))}
          <Circle cx={120} cy={120} r={20} fill="currentColor" />
          {electrons.map((electron) => {
            const shellIndex = shells.findIndex(
              (_capacity, index) =>
                electron < shells.slice(0, index + 1).reduce((sum, item) => sum + item, 0),
            );
            const within = electron - shells.slice(0, shellIndex).reduce((sum, item) => sum + item, 0);
            const count = Math.min(shells[shellIndex] ?? 1, parts.e);
            const angle = (within / count) * Math.PI * 2;
            const radius = 30 + shellIndex * 25;
            return <Circle key={electron} cx={120 + Math.cos(angle) * radius} cy={120 + Math.sin(angle) * radius} r={4} fill="currentColor" />;
          })}
        </Svg>
      </View>
      <Text>{element ? `${element.symbol} · ${elementName}` : t("unknownElement")}</Text>
      <View accessibilityRole="image" accessibilityLabel={isotopeLabel} style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ alignItems: "flex-end", marginRight: 2 }}>
          <Text style={{ fontSize: size.typeLabel }}>{mass}</Text>
          <Text style={{ fontSize: size.typeLabel }}>{parts.p}</Text>
        </View>
        <Text style={{ fontSize: size.typeBody }}>{element?.symbol}</Text>
        {charge !== 0 && <Text style={{ fontSize: size.typeLabel, alignSelf: "flex-start" }}>{`${Math.abs(charge)}${charge > 0 ? "+" : "−"}`}</Text>}
      </View>
      <NativeScienceCheck register={register} disabled={locked} onPress={() => onSubmit({ values: parts })} />
    </NativeScienceFrame>
  );
}
