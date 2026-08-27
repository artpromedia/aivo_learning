// @vitest-environment jsdom
/**
 * TodayPlanCard (LEARNER-TODAY-01) — the plan card renders honestly:
 *   • kind eyebrow + learner-safe title + catalog CTA (no embedded English);
 *   • required work shows the Required chip; red never marks performance;
 *   • unavailable renders the calm Preparing state with NO primary CTA —
 *     never an error, never a dead button;
 *   • completed downgrades to the ghost Revisit action;
 *   • why-this exposes an accessible name and fires its handler.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { TodayPlanCard } from "./TodayPlanCard";
import type { TodayPlanItemVM } from "@aivo/adaptive-states";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

const base: TodayPlanItemVM = {
  id: "review:rc1",
  kind: "review",
  tutor: {
    id: "spark",
    name: "Spark",
    emoji: "🔬",
    color: "#F59E0B",
    tint: "#FFFBEB",
    subjectLabel: "Science",
  },
  title: "Water cycle quick check",
  estMinutes: 3,
  modes: ["type"],
  required: false,
  itemState: "ready",
  href: "/learner/review/rc1",
  whyThis: {
    sections: [{ headingKey: "whyNow", bodyKey: "reviewWhyNow", params: { days: 12 } }],
    evidence: [],
    choices: [],
    footerKey: "reviewShort",
    ctaLabelKey: "startNow",
  },
};

const buttons = () => Array.from(document.body.querySelectorAll("button"));
const buttonByText = (text: string) =>
  buttons().find((b) => (b.textContent ?? "").trim() === text) ?? null;

describe("TodayPlanCard", () => {
  it("renders kind eyebrow, title, meta and the Start CTA from the catalog", () => {
    render(<TodayPlanCard item={base} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    const card = document.body.querySelector('[data-testid="plan-card-review"]')!;
    expect(card).toBeTruthy();
    expect(card.textContent).toContain("Water cycle quick check");
    expect(card.textContent).toContain("Keep it fresh");
    expect(card.textContent).toContain("Spark · Science · about 3 min");
    expect(buttonByText("Start")).toBeTruthy();
  });

  it("exposes why-this with an accessible name and fires the handler", () => {
    const onWhy = vi.fn();
    render(<TodayPlanCard item={base} onStart={vi.fn()} onWhyThis={onWhy} />);
    const why = buttons().find((b) => b.getAttribute("aria-label") === "Why this next?")!;
    expect(why).toBeTruthy();
    act(() => why.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(onWhy).toHaveBeenCalledWith(base);
  });

  it("required items show the Required chip", () => {
    render(<TodayPlanCard item={{ ...base, required: true }} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    expect(document.body.textContent).toContain("Required");
  });

  it("unavailable renders the honest Preparing state with no primary CTA", () => {
    render(
      <TodayPlanCard
        item={{ ...base, itemState: "unavailable", href: null, whyThis: null }}
        onStart={vi.fn()}
        onWhyThis={vi.fn()}
      />,
    );
    expect(document.body.textContent).toContain("Preparing");
    expect(buttonByText("Start")).toBeNull();
    expect(buttonByText("Revisit")).toBeNull();
  });

  it("completed items downgrade to ghost Revisit", () => {
    render(<TodayPlanCard item={{ ...base, itemState: "completed" }} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    expect(buttonByText("Revisit")).toBeTruthy();
  });

  it("chrome titles resolve through the catalog (titleKey path)", () => {
    render(
      <TodayPlanCard
        item={{
          ...base,
          kind: "build",
          title: undefined,
          titleKey: "buildNext",
          titleParams: { tutor: "Nova" },
        }}
        onStart={vi.fn()}
        onWhyThis={vi.fn()}
      />,
    );
    expect(document.body.textContent).toContain("Next step with Nova");
  });
});
