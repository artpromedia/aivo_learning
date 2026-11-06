"use client";

import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import {
  dataTableToSeries,
  describeChart,
  type DataRow,
} from "@aivo/lesson-shell/client";
import { registerSurface } from "./kitStyles";

export interface DataTableChartProps {
  register: AgeBand;
  rows: readonly DataRow[];
  showTable?: boolean;
}

export function DataTableChart({
  register,
  rows,
  showTable = true,
}: DataTableChartProps) {
  const t = useTranslations("learner.lesson.stage.kit");
  const series = dataTableToSeries(rows);
  const maximum = Math.max(1, ...series.values);
  const description = describeChart(rows, t("chartDescription"));
  return (
    <section style={registerSurface(register)}>
      {showTable && (
        <table
          aria-label={t("table")}
          style={{ borderCollapse: "collapse", width: "100%" }}
        >
          <thead>
            <tr>
              <th scope="col">{t("table")}</th>
              <th scope="col">{t("value")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row" style={{ textAlign: "start" }}>
                  {row.label}
                </th>
                <td>{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div role="img" aria-label={description}>
        <p>{t("chart")}</p>
        {rows.map((row) => (
          <div
            key={row.label}
            style={{
              display: "grid",
              gridTemplateColumns: "max-content minmax(0, 1fr) max-content",
              alignItems: "center",
              gap: "4px",
              minWidth: 0,
            }}
          >
            <span style={{ minWidth: 0, whiteSpace: "nowrap" }}>
              {row.label}
            </span>
            <span
              data-register-target={register}
              style={{
                height: "12px",
                minHeight: 0,
                width: `${(row.value / maximum) * 100}%`,
                minWidth: 0,
                maxWidth: "100%",
                flex: "none",
                backgroundColor: "var(--brand-600)",
                borderRadius: "var(--radius-row)",
              }}
            />
            <span style={{ whiteSpace: "nowrap" }}>{row.value}</span>
          </div>
        ))}
      </div>
      <p aria-live="polite" role="status">
        {description}
      </p>
    </section>
  );
}
