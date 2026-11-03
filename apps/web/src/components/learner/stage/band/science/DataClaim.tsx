"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  DataTableChart,
  ScienceCheck,
  ScienceFrame,
} from "./SciencePrimitives";
import type { SciencePatternProps } from "./types";

export function DataClaim({
  scene,
  activity,
  register,
  locked,
  onSubmit,
}: SciencePatternProps<"datasets">) {
  const t = useTranslations("learningPatterns.science");
  const [claim, setClaim] = React.useState(0);
  const [evidence, setEvidence] = React.useState(0);
  const description = `${t("datasetDescription", {
    columns: activity.columns
      .map((column) => `${column.label} (${column.unit})`)
      .join(", "),
    rows: activity.rows.length,
  })} ${t("evidence")}: ${t("observation")} ${evidence + 1}; ${t("claim")}: ${activity.claims[claim]}.`;
  const chartRows = activity.rows.map((row, index) => ({
    label: `${t("observation")} ${index + 1}`,
    value: Number(row[row.length - 1] ?? 0),
  }));
  return (
    <ScienceFrame
      title={t("dataTable")}
      prompt={scene.prompt}
      description={description}
      register={register}
    >
      <DataTableChart register={register} rows={chartRows} />
      <table className="w-full border-collapse">
        <caption>{t("dataTable")}</caption>
        <thead>
          <tr>
            {activity.columns.map((column) => (
              <th key={column.key}>
                {column.label} ({column.unit})
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {activity.rows.map((row, index) => (
            <tr key={index}>
              {row.map((value, cell) => (
                <td key={cell} dir="ltr" className="border p-2">
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div role="group" aria-label={t("evidence")} className="grid gap-2">
        {activity.rows.map((row, index) => (
          <button
            key={index}
            type="button"
            aria-pressed={evidence === index}
            className="min-h-11 rounded border px-3"
            onClick={() => setEvidence(index)}
          >
            {t("observation")} {index + 1}: {row.join(" · ")}
          </button>
        ))}
      </div>
      <div role="group" aria-label={t("claim")} className="grid gap-2">
        {activity.claims.map((item, index) => (
          <button
            key={item}
            type="button"
            aria-pressed={claim === index}
            className="min-h-11 rounded border px-3 text-start"
            onClick={() => setClaim(index)}
          >
            {item}
          </button>
        ))}
      </div>
      <label className="grid gap-1">
        <span>{t("reasoning")}</span>
        <textarea className="min-h-20 rounded border p-2" />
      </label>
      <ScienceCheck
        disabled={locked}
        onClick={() => onSubmit({ values: { claim, evidence } })}
      />
    </ScienceFrame>
  );
}
