"use client";

import { SCIENCE_NOTATION } from "@aivo/lesson-shell/client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { ScienceCheck, ScienceFrame } from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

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
const AMINO_INDEX: Record<string, number> = Object.fromEntries(
  AMINO_ACIDS.map((name, index) => [name, index]),
);
const CODONS: Record<string, string> = {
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

export function CodonChain({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: SciencePatternProps<"genetics"> & {
  activity: Extract<
    SciencePatternProps<"genetics">["activity"],
    { mode: "codon" }
  >;
}) {
  const t = useTranslations("learningPatterns.science");
  const [mrna, setMrna] = React.useState<string[]>(
    Array(activity.template.length).fill(""),
  );
  const [query, setQuery] = React.useState("");
  const [amino, setAmino] = React.useState<string[]>([]);
  const codons = mrna.join("").match(/.{1,3}/g) ?? [];
  const fullMrna = mrna.join("");
  const mrnaDescription = mrna.some(Boolean)
    ? `${fullMrna.match(/.{1,3}/g)?.join(" ") ?? fullMrna} (${fullMrna})`
    : t("noneYet");
  const complement: Record<string, string> = { A: "U", T: "A", C: "G", G: "C" };
  const translation = codons.map((codon) => CODONS[codon] ?? "");
  const description =
    t("codonChainDescription", {
      template: activity.template,
      mrna: mrnaDescription,
      mrnaLabel: SCIENCE_NOTATION.mrna,
    }) +
    (amino.length
      ? ` ${amino.map((name, index) => `${t("codon", { n: index + 1 })}: ${t(`aminoAcids.${name}`)}`).join("; ")}`
      : "");
  const filtered = AMINO_ACIDS.filter((name) =>
    name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <ScienceFrame
      title={t("genetics.codon")}
      prompt={scene.prompt}
      description={description}
      register={register}
    >
      {Array.from(
        { length: Math.ceil(activity.template.length / 3) },
        (_, group) => {
          const start = group * 3;
          const bases = activity.template.slice(start, start + 3).split("");
          return (
            <div
              key={group}
              data-testid={`template-codon-${group}`}
              className="grid grid-cols-3 gap-1 rounded-md border border-border-default p-2"
              dir="ltr"
            >
              <p className="col-span-3 text-center text-xs">
                {t("codon", { n: group + 1 })}: {bases.join("")}
              </p>
              {bases.map((base, offset) => {
                const index = start + offset;
                return (
                  <div key={index} className="grid justify-items-center gap-1">
                    <span>{base}</span>
                    {(["A", "U", "G", "C"] as const).map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        data-testid={`mrna-${index}-${choice}`}
                        aria-pressed={mrna[index] === choice}
                        className="min-h-11 rounded border px-2"
                        onClick={() =>
                          setMrna((current) =>
                            current.map((item, i) =>
                              i === index ? choice : item,
                            ),
                          )
                        }
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          );
        },
      )}
      <p dir="ltr">
        {SCIENCE_NOTATION.mrna}: {mrnaDescription}
      </p>
      <label className="grid gap-1">
        <span>{t("searchCodonChart")}</span>
        <input
          className="min-h-11 rounded border px-3"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      <p>{t("scrollChart")}</p>
      <div
        role="region"
        aria-label={t("searchCodonChart")}
        className="max-h-48 overflow-auto rounded border p-2"
        tabIndex={0}
      >
        {Object.entries(CODONS)
          .filter(
            ([codon, name]) =>
              name.toLowerCase().includes(query.toLowerCase()) ||
              codon.includes(query.toUpperCase()),
          )
          .map(([codon, name]) => (
            <p key={codon} dir="ltr">
              {/* i18n-dynamic: names are the closed AMINO_ACIDS set, as on the choice buttons */}
              {codon} — {t(`aminoAcids.${name}`)}
            </p>
          ))}
      </div>
      {codons.map((codon, index) => (
        <div key={`${codon}-${index}`} className="grid gap-1">
          <p dir="ltr">
            {t("codon", { n: index + 1 })}: {codon} →{" "}
            {translation[index] || t("chooseAminoAcid")}
          </p>
          <div className="flex flex-wrap gap-1">
            {filtered.map((name) => (
              <button
                key={name}
                type="button"
                data-testid={`amino-${index}-${name}`}
                aria-pressed={amino[index] === name}
                className="min-h-11 rounded border px-2"
                onClick={() =>
                  setAmino((current) => {
                    const next = Array.from(
                      { length: codons.length },
                      (_, i) => current[i] ?? "",
                    );
                    next[index] = name;
                    return next;
                  })
                }
              >
                {t(`aminoAcids.${name}`)}
              </button>
            ))}
          </div>
        </div>
      ))}
      <ScienceCheck
        disabled={locked || amino.length === 0 || amino.some((item) => !item)}
        onClick={() =>
          onSubmit({
            values: Object.fromEntries(
              amino.map((name, index) => [
                `aa${index}`,
                AMINO_INDEX[name] ?? 20,
              ]),
            ),
          })
        }
      />
    </ScienceFrame>
  );
}
