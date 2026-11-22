import * as React from "react";
import { ScrollView, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { SCIENCE_NOTATION } from "@aivo/lesson-shell/client";
import { KitNativeButton } from "../../kit/kitNativeUi";
import {
  NativeScienceCheck,
  NativeScienceFrame,
} from "./SciencePrimitivesNative";
import type { NativeScienceProps } from "./types";

const BASES = ["A", "U", "G", "C"];
const AMINO_ACIDS = [
  "Alanine",
  "Arginine",
  "Asparagine",
  "Aspartic acid",
  "Cysteine",
  "Glutamine",
  "Glutamic acid",
  "Glycine",
  "Histidine",
  "Isoleucine",
  "Leucine",
  "Lysine",
  "Methionine",
  "Phenylalanine",
  "Proline",
  "Serine",
  "Threonine",
  "Tryptophan",
  "Tyrosine",
  "Valine",
  "Stop",
];
const CODON_CHART: Record<string, string> = {
  UUU: "Phenylalanine",
  UUC: "Phenylalanine",
  UUA: "Leucine",
  UUG: "Leucine",
  UCU: "Serine",
  UCC: "Serine",
  UCA: "Serine",
  UCG: "Serine",
  UAU: "Tyrosine",
  UAC: "Tyrosine",
  UAA: "Stop",
  UAG: "Stop",
  UGU: "Cysteine",
  UGC: "Cysteine",
  UGA: "Stop",
  UGG: "Tryptophan",
  CUU: "Leucine",
  CUC: "Leucine",
  CUA: "Leucine",
  CUG: "Leucine",
  CCU: "Proline",
  CCC: "Proline",
  CCA: "Proline",
  CCG: "Proline",
  CAU: "Histidine",
  CAC: "Histidine",
  CAA: "Glutamine",
  CAG: "Glutamine",
  CGU: "Arginine",
  CGC: "Arginine",
  CGA: "Arginine",
  CGG: "Arginine",
  AUU: "Isoleucine",
  AUC: "Isoleucine",
  AUA: "Isoleucine",
  AUG: "Methionine",
  ACU: "Threonine",
  ACC: "Threonine",
  ACA: "Threonine",
  ACG: "Threonine",
  AAU: "Asparagine",
  AAC: "Asparagine",
  AAA: "Lysine",
  AAG: "Lysine",
  AGU: "Serine",
  AGC: "Serine",
  AGA: "Arginine",
  AGG: "Arginine",
  GUU: "Valine",
  GUC: "Valine",
  GUA: "Valine",
  GUG: "Valine",
  GCU: "Alanine",
  GCC: "Alanine",
  GCA: "Alanine",
  GCG: "Alanine",
  GAU: "Aspartic acid",
  GAC: "Aspartic acid",
  GAA: "Glutamic acid",
  GAG: "Glutamic acid",
  GGU: "Glycine",
  GGC: "Glycine",
  GGA: "Glycine",
  GGG: "Glycine",
};
export function CodonChainNative({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: NativeScienceProps<"genetics"> & {
  activity: Extract<
    NativeScienceProps<"genetics">["activity"],
    { mode: "codon" }
  >;
}) {
  const t = useTranslations("learningPatterns.science");
  const [mrna, setMrna] = React.useState<string[]>(
    Array(activity.template.length).fill(""),
  );
  const [amino, setAmino] = React.useState<string[]>([]);
  const codons = mrna.join("").match(/.{1,3}/g) ?? [];
  const fullMrna = mrna.join("");
  const mrnaDescription = mrna.some(Boolean)
    ? `${fullMrna.match(/.{1,3}/g)?.join(" ") ?? fullMrna} (${fullMrna})`
    : t("noneYet");
  const description =
    t("codonChainDescription", {
      template: activity.template,
      mrna: mrnaDescription,
      mrnaLabel: SCIENCE_NOTATION.mrna,
    }) +
    (amino.some(Boolean)
      ? ` ${amino
          .filter(Boolean)
          .map(
            (name, index) =>
              `${t("codon", { n: index + 1 })}: ${t(`aminoAcids.${name}`)}`,
          )
          .join("; ")}`
      : "");
  return (
    <NativeScienceFrame
      register={register}
      title={t("genetics.codon")}
      prompt={scene.prompt}
      description={description}
    >
      {Array.from(
        { length: Math.ceil(activity.template.length / 3) },
        (_, group) => {
          const start = group * 3;
          const bases = activity.template.slice(start, start + 3).split("");
          return (
            <View
              key={group}
              testID={`template-codon-${group}`}
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 4,
                borderWidth: 1,
                padding: 8,
              }}
              accessibilityLabel={t("buildMrna", {
                mrnaLabel: SCIENCE_NOTATION.mrna,
              })}
            >
              <Text style={{ width: "100%", textAlign: "center" }}>
                {t("codon", { n: group + 1 })}: {bases.join("")}
              </Text>
              {bases.map((base, offset) => {
                const index = start + offset;
                return (
                  <View key={index} style={{ alignItems: "center" }}>
                    <Text>{base}</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                      {BASES.map((candidate) => (
                        <KitNativeButton
                          key={candidate}
                          register={register}
                          label={candidate}
                          testID={`mrna-${index}-${candidate}`}
                          selected={mrna[index] === candidate}
                          onPress={() =>
                            setMrna((current) =>
                              current.map((value, i) =>
                                i === index ? candidate : value,
                              ),
                            )
                          }
                        />
                      ))}
                    </View>
                  </View>
                );
              })}
            </View>
          );
        },
      )}
      <Text style={{ writingDirection: "ltr" }}>
        {SCIENCE_NOTATION.mrna}: {mrnaDescription}
      </Text>
      <Text>{t("scrollChart")}</Text>
      <ScrollView
        accessible
        style={{ maxHeight: 180, borderWidth: 1, padding: 8 }}
        accessibilityLabel={t("searchCodonChart")}
        testID="codon-chart"
      >
        {Object.entries(CODON_CHART).map(([codon, name]) => (
          <Text key={codon} style={{ writingDirection: "ltr" }}>
            {codon} — {t(`aminoAcids.${name}`)}
          </Text>
        ))}
      </ScrollView>
      {codons.map((codon, index) => (
        <View key={`${codon}-${index}`}>
          <Text>
            {t("codon", { n: index + 1 })}: {codon} · {t("searchCodonChart")}
          </Text>
          {AMINO_ACIDS.map((name) => (
            <KitNativeButton
              key={name}
              register={register}
              label={t(`aminoAcids.${name}`)}
              testID={`amino-${index}-${name}`}
              selected={amino[index] === name}
              onPress={() =>
                setAmino((current) => {
                  const next = Array.from(
                    { length: codons.length },
                    (_, i) => current[i] ?? "",
                  );
                  next[index] = name;
                  return next;
                })
              }
            />
          ))}
        </View>
      ))}
      <NativeScienceCheck
        register={register}
        disabled={locked || amino.length === 0 || amino.some((item) => !item)}
        onPress={() =>
          onSubmit({
            values: Object.fromEntries(
              amino.map((name, index) => [
                `aa${index}`,
                AMINO_ACIDS.indexOf(name),
              ]),
            ),
          })
        }
      />
    </NativeScienceFrame>
  );
}
