"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ELEMENTS } from "@aivo/lesson-shell/client";
import { ScienceCheck, ScienceFrame } from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

export function PeriodicTable({
  scene,
  activity,
  register,
  locked,
  onSubmit,
  presentationLevel,
}: SciencePatternProps<"periodic">) {
  const t = useTranslations("learningPatterns.science");
  const [selected, setSelected] = React.useState(1);
  const [trend, setTrend] = React.useState<
    "radius" | "electronegativity" | "ionization"
  >("radius");
  const [tableView, setTableView] = React.useState(false);
  const [scanIndex, setScanIndex] = React.useState(0);
  const selectedElement =
    ELEMENTS.find((element) => element.atomicNumber === selected) ??
    ELEMENTS[0]!;
  const value =
    trend === "radius"
      ? selectedElement.atomicRadiusPm
      : trend === "electronegativity"
        ? (selectedElement.electronegativity ?? 0)
        : selectedElement.firstIonizationKJmol;
  const description = t("periodicDescription", {
    element: selectedElement.symbol,
    symbol: selectedElement.symbol,
    atomicNumber: selectedElement.atomicNumber,
    period: selectedElement.period,
    group: selectedElement.group,
    trend: t(`trends.${trend}`),
    value,
  });
  const cell = (atomicNumber: number) => ELEMENTS[atomicNumber - 1];
  const keyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    z: number,
  ) => {
    const element = cell(z);
    if (!element) return;
    let next: number | undefined;
    if (event.key === "ArrowLeft") next = z - 1;
    if (event.key === "ArrowRight") next = z + 1;
    if (event.key === "ArrowUp") next = z - 18;
    if (event.key === "ArrowDown") next = z + 18;
    if (event.key === "Home") next = 1;
    if (event.key === "End") next = 36;
    if (!next || next < 1 || next > 36) return;
    event.preventDefault();
    setSelected(next);
    document
      .querySelector<HTMLButtonElement>(`[data-element="${next}"]`)
      ?.focus();
  };
  if (presentationLevel === "PRE_SYMBOLIC") {
    return <p role="note">{t("preSymbolicFallback")}</p>;
  }
  return (
    <ScienceFrame
      title={t("periodicGrid")}
      prompt={scene.prompt}
      description={description}
      register={register}
    >
      <div className="flex flex-wrap gap-2">
        {(["radius", "electronegativity", "ionization"] as const).map(
          (item) => (
            <button
              key={item}
              type="button"
              aria-pressed={trend === item}
              className="min-h-11 rounded-md border px-3"
              onClick={() => setTrend(item)}
            >
              {t(`trends.${item}`)}
            </button>
          ),
        )}
        <button
          type="button"
          className="min-h-11 rounded-md border px-3"
          onClick={() => setTableView((open) => !open)}
        >
          {t("tableView")}
        </button>
      </div>
      {presentationLevel === "NON_VERBAL" && (
        <div className="flex gap-2">
          <button
            type="button"
            className="min-h-11 rounded-md border px-3"
            onClick={() => setScanIndex((i) => (i + 1) % 36)}
          >
            {t("scanNext")}
          </button>
          <button
            type="button"
            className="min-h-11 rounded-md border px-3"
            onClick={() => setSelected(scanIndex + 1)}
          >
            {t("select")}
          </button>
        </div>
      )}
      <div
        role="region"
        aria-label={t("periodicGrid")}
        className="min-w-0 overflow-x-auto"
        tabIndex={0}
      >
        <p className="sticky left-0 w-fit bg-card px-2 py-1 text-xs">
          {t("scrollHorizontally")}
        </p>
        <div
          role="grid"
          aria-label={t("periodicGrid")}
          aria-rowcount={5}
          aria-colcount={18}
          className="w-fit"
        >
          <div
            role="row"
            aria-rowindex={1}
            className="grid min-w-[42rem] grid-cols-[repeat(18,minmax(2.3rem,1fr))] gap-1"
          >
            {Array.from({ length: 18 }, (_, index) => (
              <div
                key={index}
                role="columnheader"
                className="text-center text-xs"
              >
                {index + 1}
              </div>
            ))}
          </div>
          {Array.from(new Set(ELEMENTS.map((element) => element.period))).map(
            (period) => (
              <div
                key={period}
                role="row"
                aria-rowindex={period + 1}
                className="grid min-w-[42rem] grid-cols-[repeat(18,minmax(2.3rem,1fr))] gap-1"
              >
                {ELEMENTS.filter((element) => element.period === period).map(
                  (element) => (
                    <button
                      key={element.atomicNumber}
                      type="button"
                      role="gridcell"
                      data-element={element.atomicNumber}
                      aria-label={`${element.symbol}, ${element.atomicNumber}, ${element.symbol}, ${t(`trends.${trend}`)} ${trend === "radius" ? element.atomicRadiusPm : trend === "electronegativity" ? (element.electronegativity ?? 0) : element.firstIonizationKJmol}`}
                      aria-selected={selected === element.atomicNumber}
                      tabIndex={selected === element.atomicNumber ? 0 : -1}
                      onKeyDown={(event) =>
                        keyDown(event, element.atomicNumber)
                      }
                      onClick={() => setSelected(element.atomicNumber)}
                      style={{ gridColumn: element.group }}
                      className="min-h-11 rounded border border-border-default p-1 text-xs"
                    >
                      <span className="block">{element.atomicNumber}</span>
                      <strong>{element.symbol}</strong>
                      <span className="block">
                        {trend === "radius"
                          ? element.atomicRadiusPm
                          : trend === "electronegativity"
                            ? (element.electronegativity ?? "—")
                            : element.firstIonizationKJmol}
                      </span>
                    </button>
                  ),
                )}
              </div>
            ),
          )}
        </div>
      </div>
      <p>{description}</p>
      {tableView && (
        <table className="w-full">
          <caption>{t("periodicGrid")}</caption>
          <tbody>
            {ELEMENTS.map((element) => (
              <tr key={element.symbol}>
                <th>
                  {element.atomicNumber} · {element.symbol}
                </th>
                <td>{element.symbol}</td>
                <td>{element.atomicRadiusPm} pm</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {presentationLevel === "NON_VERBAL" && <p>{t("partnerNote")}</p>}
      <ScienceCheck
        disabled={locked}
        onClick={() => onSubmit({ value: selected })}
      />
    </ScienceFrame>
  );
}
