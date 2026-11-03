// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import type { ReactNode } from "react";
import { clientMessages, loadMessages } from "@/i18n/messages";
import { AccessibleBarsChart, AccessibleDonutChart, AccessibleTrendChart } from "@/components/ui/charts";
import { Drawer, DrawerHeader } from "@/components/ui/Drawer";

async function render(children: ReactNode) {
  const messages = await loadMessages("de") as typeof import("../../../messages/en.json");
  const element = document.createElement("div");
  element.innerHTML = renderToStaticMarkup(
    <NextIntlClientProvider locale="de" timeZone="UTC" messages={clientMessages(messages) as AbstractIntlMessages} onError={error => { throw error; }}>
      {children}
    </NextIntlClientProvider>,
  );
  return { element, copy: messages.platformB.common };
}

describe("shared copy from the globally delivered client payload", () => {
  it("translates trend table controls, captions, headers and dashed-series text", async () => {
    const { element, copy } = await render(<AccessibleTrendChart id="trend" title="Verlauf" description="Messwerte" unit="Werte" labels={["Montag"]} series={[{ label: "Erste", values: [1] }, { label: "Zweite", values: [2] }]} />);
    expect(element.querySelector("summary")?.textContent).toBe(copy.charts.viewTable);
    expect(element.querySelector("caption")?.textContent).toBe(copy.charts.exactValues.replace("{title}", "Verlauf"));
    expect(element.querySelector("th")?.textContent).toBe(copy.charts.day);
    expect(element.textContent).toContain(copy.charts.dashed);
    expect(element.querySelector("svg")?.getAttribute("aria-labelledby")).toBe("trend-title trend-desc");
    expect(element.querySelector("desc")?.textContent).toBe("Messwerte");
  });
  it("keeps incomplete trend data unavailable rather than presenting zero", async () => {
    const { element, copy } = await render(<AccessibleTrendChart id="incomplete" title="Verlauf" description="Messwerte" unit="Werte" labels={["Montag"]} series={[{ label: "Erste", values: [] }]} />);
    expect(element.querySelector('[role="status"]')?.textContent).toBe(copy.charts.incomplete);
    expect(element.querySelector("svg")).toBeNull();
  });
  it("keeps missing observations absent in the localized exact-values table", async () => {
    const { element } = await render(<AccessibleTrendChart id="missing" title="Verlauf" description="Messwerte" unit="Werte" labels={["Montag"]} series={[{ label: "Erste", values: [null] }]} />);
    expect(element.querySelector("tbody tr td:last-child")?.textContent).toBe("—");
  });
  it("localizes category headers for empty bar charts without inventing rows", async () => {
    const { element, copy } = await render(<AccessibleBarsChart id="bars" title="Kategorien" description="Messwerte" unit="Werte" data={[]} />);
    expect(element.querySelector("th")?.textContent).toBe(copy.charts.category);
    expect(element.querySelector("caption")?.textContent).toBe(copy.charts.exactValues.replace("{title}", "Kategorien"));
    expect(element.querySelectorAll("tbody tr")).toHaveLength(0);
  });
  it("localizes donut table headers without altering measured values", async () => {
    const { element, copy } = await render(<AccessibleDonutChart id="donut" title="Anteile" description="Messwerte" centerLabel="Gesamt" slices={[{ label: "Erste", value: 4 }]} />);
    expect(Array.from(element.querySelectorAll("th"), th => th.textContent)).toEqual([copy.charts.category, copy.charts.count, copy.charts.share]);
    expect(element.querySelector("tbody tr td:nth-child(2)")?.textContent).toBe("4");
  });
  it("localizes default drawer naming and its close control", async () => {
    const { element, copy } = await render(<Drawer open onClose={() => {}}><DrawerHeader onClose={() => {}}>Datensatz</DrawerHeader></Drawer>);
    expect(element.querySelector('[role="dialog"]')?.getAttribute("aria-label")).toBe(copy.drawer.details);
    expect(element.querySelector("button")?.getAttribute("aria-label")).toBe(copy.drawer.close);
  });
  it("preserves supplied drawer names and the closed state", async () => {
    const { element } = await render(<Drawer open label="Datensatz" onClose={() => {}}>Inhalt</Drawer>);
    expect(element.querySelector('[role="dialog"]')?.getAttribute("aria-label")).toBe("Datensatz");
    const closed = await render(<Drawer open={false} onClose={() => {}}>Inhalt</Drawer>);
    expect(closed.element.childElementCount).toBe(0);
  });
});
