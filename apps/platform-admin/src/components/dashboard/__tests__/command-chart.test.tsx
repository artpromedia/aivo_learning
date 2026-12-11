import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { METRIC_FORMATS } from "@aivo/admin-contracts";
import { chartModel } from "@/lib/charts/command";
import type { PanelView } from "@/lib/dashboard/types";
import { Chart } from "../CommandChart";

const base = {
  id:"daily",title:"Daily series",periodLabel:"Last seven days",unit:"People",format:METRIC_FORMATS.count,
  state:"ok" as const,source:"admin-svc",readAt:"2026-12-10T15:04:00Z",insight:"",
};
function render(panel:PanelView) {
  const model=chartModel(panel,"en");
  if (!model) throw Error("Missing geometry");
  return renderToStaticMarkup(<Chart model={model} title={panel.title} unit={panel.unit} period={panel.periodLabel}
    expand="Expand" collapse="Collapse" table="View as table" day="Day" category="Category">
    <span>{panel.source}</span>
  </Chart>);
}
describe("command chart server render",() => {
  it("includes both series, the latest scrubber text, and exact values without hydration",() => {
    const html=render({...base,kind:"trend",labels:["12-09","12-10"],series:[
      {label:"Learners",values:[38,52]},{label:"Users",values:[20,31]},
    ]});
    expect(html).toContain("<svg");
    expect(html).toContain('type="range"');
    expect(html).toContain('aria-valuetext="12-10 · Learners 52 · Users 31"');
    expect(html).toContain("<table");
    expect(html).toContain('data-column="Learners">38</td>');
    expect(html).toContain('stroke-dasharray="6 5"');
  });
  it("renders visible counts for the ring and scaled SVG bars and escapes labels",() => {
    const data=[{label:"A & B",value:1},{label:"C",value:4}];
    const ring=render({...base,kind:"donut",slices:data,centerLabel:"Cases"});
    const bars=render({...base,kind:"bars",data});
    expect(ring).toContain('stroke-dasharray="20 80"');
    expect(ring).toContain("<b>5</b>");
    expect(bars).toContain('width="25%"');
    expect(bars).toContain("A &amp; B");
    for (const html of [ring,bars]) {
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain("View as table");
      expect(html).toContain('data-column="People">4</td>');
    }
  });
});
