import * as React from "react";
import { ScrollView, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { KitNativeButton } from "../../kit/kitNativeUi";
import {
  NativeScienceCheck,
  NativeScienceFrame,
} from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

type PunnettActivity = Extract<
  NativeScienceProps<"genetics">["activity"],
  { mode: "punnett" }
>;

function genesIn(parent: string) {
  return [...new Set([...parent].map((allele) => allele.toUpperCase()))];
}

function gametesFor(parent: string, genes: string[]) {
  const choices = genes.map((gene) => {
    const alleles = [
      ...new Set([...parent].filter((item) => item.toUpperCase() === gene)),
    ];
    return alleles.length ? alleles : [gene];
  });
  return choices.reduce<string[]>(
    (partial, pair) =>
      partial.flatMap((prefix) => pair.map((allele) => `${prefix}${allele}`)),
    [""],
  );
}

function combineGametes(left: string, right: string, genes: string[]) {
  return genes
    .map((_, index) =>
      [left[index] ?? "", right[index] ?? ""]
        .sort(
          (a, b) =>
            Number(b === b.toUpperCase()) - Number(a === a.toUpperCase()),
        )
        .join(""),
    )
    .join("");
}

function responseCounts(filled: Record<number, string>, genes: string[]) {
  if (genes.length === 1) {
    const counts = { dominant: 0, recessive: 0 };
    for (const genotype of Object.values(filled)) {
      const pair = [...genotype.slice(0, 2)];
      counts[
        pair.some((allele) => allele === allele.toUpperCase())
          ? "dominant"
          : "recessive"
      ] += 1;
    }
    return counts;
  }
  const counts = {
    bothDominant: 0,
    dominantRecessive: 0,
    recessiveDominant: 0,
    bothRecessive: 0,
  };
  for (const genotype of Object.values(filled)) {
    const dominant = genes.map((_, index) =>
      genotype
        .slice(index * 2, index * 2 + 2)
        .split("")
        .some((allele) => allele === allele.toUpperCase()),
    );
    const key = dominant[0]
      ? dominant[1]
        ? "bothDominant"
        : "dominantRecessive"
      : dominant[1]
        ? "recessiveDominant"
        : "bothRecessive";
    counts[key] += 1;
  }
  return counts;
}

export function PunnettSquareNative({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: NativeScienceProps<"genetics"> & { activity: PunnettActivity }) {
  const t = useTranslations("learningPatterns.science");
  const genes = genesIn(activity.parents[0]);
  const columnGametes = gametesFor(activity.parents[0], genes);
  const rowGametes = gametesFor(activity.parents[1], genes);
  const size = columnGametes.length;
  const [filled, setFilled] = React.useState<Record<number, string>>({});
  const counts = responseCounts(filled, genes);
  const countLabel = (key: string, value: number) => {
    if (genes.length === 1)
      return `${key === "dominant" ? t("dominantCount") : t("recessiveCount")}: ${value}`;
    const traitLabels = activity.traits.map((trait) => ({
      dominant: trait.dominantLabel,
      recessive: trait.recessiveLabel,
    }));
    const labels: Record<string, string> = {
      bothDominant: `${traitLabels[0]?.dominant} · ${traitLabels[1]?.dominant}`,
      dominantRecessive: `${traitLabels[0]?.dominant} · ${traitLabels[1]?.recessive}`,
      recessiveDominant: `${traitLabels[0]?.recessive} · ${traitLabels[1]?.dominant}`,
      bothRecessive: `${traitLabels[0]?.recessive} · ${traitLabels[1]?.recessive}`,
    };
    return `${labels[key]}: ${value}`;
  };
  const description = `${t("punnettDescription", { parents: activity.parents.join(" × ") })} ${Object.entries(
    counts,
  )
    .map(([key, value]) => countLabel(key, value))
    .join(". ")}.`;
  return (
    <NativeScienceFrame
      register={register}
      title={t("genetics.punnett")}
      prompt={scene.prompt}
      description={description}
    >
      <Text>{t("punnettScrollHorizontally")}</Text>
      <ScrollView
        horizontal
        accessible
        accessibilityLabel={t("punnettGrid")}
        accessibilityRole="scrollbar"
      >
        <View testID="punnett-grid" accessibilityLabel={t("punnettGrid")}>
          <Text style={{ textAlign: "center" }}>
            {t("parentGametes", { parent: activity.parents[0] })}
          </Text>
          <View style={{ flexDirection: "row" }}>
            <Text
              testID="punnett-parent-2-axis"
              style={{
                width: 32,
                alignSelf: "center",
                transform: [{ rotate: "-90deg" }],
              }}
            >
              {t("parentGametes", { parent: activity.parents[1] })}
            </Text>
            <View>
              <View
                testID="punnett-grid-header-row"
                style={{ flexDirection: "row" }}
              >
                <View
                  testID="punnett-grid-corner"
                  style={{ width: 44, height: 48 }}
                />
                {columnGametes.map((gamete, column) => (
                  <Text
                    key={`column-${column}`}
                    testID={`punnett-column-header-${column}`}
                    accessibilityLabel={t("gameteLabel", { gamete })}
                    style={{ width: 44, textAlign: "center", padding: 4 }}
                  >
                    {gamete}
                  </Text>
                ))}
              </View>
              {rowGametes.map((rowGamete, row) => (
                <View
                  key={`row-${row}`}
                  testID={`punnett-grid-row-${row}`}
                  style={{ flexDirection: "row", alignItems: "center" }}
                >
                  <Text
                    testID={`punnett-row-header-${row}`}
                    accessibilityLabel={t("gameteLabel", { gamete: rowGamete })}
                    style={{ width: 44, textAlign: "center" }}
                  >
                    {rowGamete}
                  </Text>
                  {columnGametes.map((columnGamete, column) => {
                    const index = row * size + column;
                    const genotype = filled[index];
                    return (
                      <KitNativeButton
                        key={`cell-${index}`}
                        register={register}
                        label={genotype ?? "+"}
                        testID={`punnett-cell-${index}`}
                        selected={!!genotype}
                        minimumTarget={44}
                        accessibilityLabel={t("punnettCell", {
                          n: index + 1,
                          alleles: genotype ?? t("emptyCell"),
                        })}
                        onPress={() =>
                          setFilled((current) => {
                            const next = { ...current };
                            if (next[index]) delete next[index];
                            else
                              next[index] = combineGametes(
                                rowGamete,
                                columnGamete,
                                genes,
                              );
                            return next;
                          })
                        }
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
      {Object.entries(counts).map(([key, value]) => (
        <Text key={key}>{countLabel(key, value)}</Text>
      ))}
      <NativeScienceCheck
        register={register}
        disabled={locked}
        onPress={() => onSubmit({ values: counts })}
      />
    </NativeScienceFrame>
  );
}
