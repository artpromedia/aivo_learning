"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { ScienceCheck, ScienceFrame } from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

type PunnettActivity = Extract<
  SciencePatternProps<"genetics">["activity"],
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

export function PunnettSquare({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: SciencePatternProps<"genetics"> & { activity: PunnettActivity }) {
  const t = useTranslations("learningPatterns.science");
  const genes = genesIn(activity.parents[0]);
  const columnGametes = gametesFor(activity.parents[0], genes);
  const rowGametes = gametesFor(activity.parents[1], genes);
  const [filled, setFilled] = React.useState<Record<number, string>>({});
  const counts = responseCounts(filled, genes);
  const size = columnGametes.length;
  const countLabel = (key: string, value: number) => {
    if (genes.length === 1) {
      return `${key === "dominant" ? t("dominantCount") : t("recessiveCount")}: ${value}`;
    }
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
  const description = `${t("punnettDescription", {
    parents: activity.parents.join(" × "),
  })} ${Object.entries(counts)
    .map(([key, value]) => countLabel(key, value))
    .join(". ")}.`;

  return (
    <ScienceFrame
      title={t("genetics.punnett")}
      prompt={scene.prompt}
      description={description}
      register={register}
    >
      <div
        role="region"
        aria-label={t("punnettGrid")}
        tabIndex={0}
        className="min-w-0 overflow-x-auto rounded-md border border-border-default p-2"
      >
        <p className="sticky left-0 w-fit bg-card px-2 py-1 text-xs">
          {t("punnettScrollHorizontally")}
        </p>
        <div className="flex w-max items-start gap-2">
          <div className="pt-9">
            <span
              className="block whitespace-nowrap text-xs"
              style={{
                writingMode: "vertical-rl",
                transform: "rotate(180deg)",
              }}
            >
              {t("parentGametes", { parent: activity.parents[1] })}
            </span>
          </div>
          <div>
            <p className="mb-1 text-center text-xs">
              {t("parentGametes", { parent: activity.parents[0] })}
            </p>
            <div
              role="grid"
              aria-label={t("punnettGrid")}
              aria-rowcount={size + 1}
              aria-colcount={size + 1}
              className="grid w-fit gap-1"
              style={{
                gridTemplateColumns: `repeat(${size + 1}, minmax(2.75rem, 1fr))`,
              }}
            >
              <div role="row" className="contents">
                <div
                  role="columnheader"
                  aria-label={t("emptyCell")}
                  className="min-h-12"
                />
                {columnGametes.map((gamete, column) => (
                  <div
                    key={`column-${gamete}-${column}`}
                    role="columnheader"
                    aria-label={t("gameteLabel", { gamete })}
                    className="flex min-h-12 items-center justify-center border p-2"
                  >
                    {gamete}
                  </div>
                ))}
              </div>
              {rowGametes.map((rowGamete, row) => (
                <div
                  key={`row-${rowGamete}-${row}`}
                  role="row"
                  className="contents"
                >
                  <div
                    role="rowheader"
                    aria-label={t("gameteLabel", { gamete: rowGamete })}
                    className="flex min-h-16 items-center justify-center border p-2"
                  >
                    {rowGamete}
                  </div>
                  {columnGametes.map((columnGamete, column) => {
                    const index = row * size + column;
                    const genotype = filled[index];
                    return (
                      <button
                        key={`cell-${index}`}
                        type="button"
                        role="gridcell"
                        data-testid={`punnett-cell-${index}`}
                        aria-label={t("punnettCell", {
                          n: index + 1,
                          alleles: genotype ?? t("emptyCell"),
                        })}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-border-default p-1"
                        onClick={() =>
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
                      >
                        {genotype ? (
                          genotype
                        ) : (
                          <>
                            <Plus aria-hidden="true" size={18} />
                            <span className="sr-only">{t("emptyCell")}</span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div aria-live="polite" className="grid gap-1">
        {Object.entries(counts).map(([key, value]) => (
          <p key={key}>{countLabel(key, value)}</p>
        ))}
      </div>
      <ScienceCheck
        disabled={locked}
        onClick={() => onSubmit({ values: counts })}
      />
    </ScienceFrame>
  );
}
