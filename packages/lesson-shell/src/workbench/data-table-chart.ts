export interface DataRow {
  label: string;
  value: number;
}

export interface ChartSeries {
  labels: string[];
  values: number[];
}

export function dataTableToSeries(rows: readonly DataRow[]): ChartSeries {
  return { labels: rows.map((row) => row.label), values: rows.map((row) => row.value) };
}

export function describeChart(rows: readonly DataRow[], label = "Chart"): string {
  return `${label}: ${rows.map((row) => `${row.label}, ${row.value}`).join("; ")}`;
}
