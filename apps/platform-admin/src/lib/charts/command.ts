import { formatMetric, isReadable } from "@aivo/admin-contracts";
import type { PanelView } from "@/lib/dashboard/types";

/** The slider changes a row index only. Scale, geometry, totals, exact text and
 * the accessible table all derive from this one server projection. */
export function chartModel(panel: PanelView, locale: string) {
  if (!isReadable(panel.state) || panel.state === "empty") return null;
  const format = (n: number) => panel.id === "ai-cost-by-tenant"
    ? new Intl.NumberFormat(locale,{style:"currency",currency:"USD",maximumFractionDigits:6}).format(n)
    : formatMetric(n,panel.format,locale) ?? "—";
  const valid = (value:number) => Number.isFinite(value) && value >= 0;
  if (panel.kind === "trend") {
    const { labels,series } = panel;
    if (!labels.length || !series.length || series.some(s => s.values.length !== labels.length || !s.values.every(valid))) return null;
    const max = Math.max(1,...series.flatMap(s => s.values));
    const step = Math.ceil(max/4);
    const end = labels.length-1;
    const x = (i:number) => end === 0 ? 282 : 44 + (i/end)*478;
    const y = (value:number) => 176 - 156*value/(step*4);
    const guides = [0,1,2,3,4].map(i => ({label:format(step*i), y:y(step*i)}));
    const rows = labels.map((label,i) => ({
      label, x:x(i), values:series.map(s => ({label:s.label, value:format(s.values[i]), y:y(s.values[i])})),
      text:[label,...series.map(s => s.label + " " + format(s.values[i]))].join(" · "),
    }));
    const ticks = [...new Set([0,.25,.5,.75,1].map(part => Math.round(part*end)))].map(index => rows[index]);
    const lines = series.map(s => {
      const path = s.values.map((v,i) => (i ? "L" : "M") + x(i) + " " + y(v)).join(" ");
      return { label:s.label,total:format(s.values.reduce((sum,v) => sum + v,0)),path,
        area:path + " L" + x(end) + " 176 L" + x(0) + " 176Z" };
    });
    return {kind:panel.kind,rows,end,guides,ticks,lines} as const;
  }
  const items = panel.kind === "bars" ? panel.data : panel.slices;
  if (!items.length || items.some(row => !valid(row.value))) return null;
  const max = Math.max(...items.map(item => item.value));
  const sum = items.reduce((total,row) => total+row.value,0);
  let offset = 0;
  const rows = items.map(item => {
    const part = sum ? item.value/sum*100 : 0;
    const row = { label:item.label,value:format(item.value),width:(max ? item.value/max*100 : 0)+"%",
      offset:-offset,arc:part+" "+(100-part) };
    offset += part;
    return row;
  });
  return {kind:panel.kind, rows, total:format(sum), center:panel.kind === "donut" ? panel.centerLabel : ""} as const;
}
export type CommandChart = NonNullable<ReturnType<typeof chartModel>>;
