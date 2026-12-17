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
// Navigation CTAs render as real <a href> links; choice/no-href CTAs stay
// buttons — the helpers cover both so state tests assert absence honestly.
const ctas = () => Array.from(document.body.querySelectorAll<HTMLElement>("button, a"));
const ctaByText = (text: string) =>
  ctas().find((b) => (b.textContent ?? "").trim() === text) ?? null;

describe("TodayPlanCard", () => {
  it("renders kind eyebrow, title, subject-only meta and the Start CTA as a real link", () => {
    const onStart = vi.fn();
    render(<TodayPlanCard item={base} onStart={onStart} onWhyThis={vi.fn()} />);
    const card = document.body.querySelector('[data-testid="plan-card-review"]')!;
    expect(card).toBeTruthy();
    expect(card.textContent).toContain("Water cycle quick check");
    expect(card.textContent).toContain("Keep it fresh");
    expect(card.textContent).toContain("Science · about 3 min");
    expect(card.textContent).not.toContain("Spark");
    // Keyboard/AT contract: the navigation CTA is an anchor with the honest
    // destination; clicking hands off to the start handler (telemetry + nav).
    const cta = ctaByText("Start")!;
    expect(cta).toBeTruthy();
    expect(cta.tagName).toBe("A");
    expect(cta.getAttribute("href")).toBe("/learner/review/rc1");
    act(() => cta.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    expect(onStart).toHaveBeenCalledWith(base);
  });

  it("hides per-card why-this disclosure from the learner card (P4)", () => {
    render(<TodayPlanCard item={base} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    expect(buttons().find((b) => (b.textContent ?? "").includes("Why this next?"))).toBeUndefined();
  });

  it("REGRESSION: the CTA target comes from the learner's density, never a hardcoded 44px", () => {
    render(
      <TodayPlanCard
        item={base}
        onStart={vi.fn()}
        onWhyThis={vi.fn()}
        density={{ hitTarget: 96, motionBudget: 0 }}
      />,
    );
    const cta = ctaByText("Start")!;
    expect(cta.style.minHeight).toBe("96px");
    expect(cta.className).not.toContain("min-h-[44px]");
  });

  it("a phone-width CTA is at least the 64px D11/D13 learner floor even at the lowest density", () => {
    render(
      <TodayPlanCard
        item={base}
        onStart={vi.fn()}
        onWhyThis={vi.fn()}
        density={{ hitTarget: 48, motionBudget: 8 }}
      />,
    );
    // The floor may RAISE a target, never lower one: 48 → 64.
    expect(ctaByText("Start")!.style.minHeight).toBe("64px");
  });

  it("with no density it uses the safe-unknown floor, not the least-supported rendering", () => {
    render(<TodayPlanCard item={base} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    // A read that has not landed is not evidence that a learner needs less.
    expect(ctaByText("Start")!.style.minHeight).toBe("72px");
  });

  it("REGRESSION: no hover lift when the learner's motion budget is zero", () => {
    render(
      <TodayPlanCard
        item={base}
        onStart={vi.fn()}
        onWhyThis={vi.fn()}
        density={{ hitTarget: 96, motionBudget: 0 }}
      />,
    );
    expect(ctaByText("Start")!.className).not.toContain("hover:-translate-y-0.5");

    render(
      <TodayPlanCard
        item={base}
        onStart={vi.fn()}
        onWhyThis={vi.fn()}
        density={{ hitTarget: 48, motionBudget: 8 }}
      />,
    );
    const lifted = ctaByText("Start")!;
    expect(lifted.className).toContain("hover:-translate-y-0.5");
    expect(lifted.className).toContain("motion-reduce:transform-none");
  });

  it("REGRESSION: the card stacks at phone width instead of squeezing the title", () => {
    render(<TodayPlanCard item={base} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    const card = document.body.querySelector('[data-testid="plan-card-review"]')!;
    expect(card.className).toContain("flex-col");
    expect(card.className).toContain("sm:flex-row");
    const title = card.querySelector("h3")!;
    expect(title.className).toContain("break-words");
    expect(title.className).not.toContain("truncate");
    const cta = ctaByText("Start")!;
    expect(cta.className).toContain("w-full");
    expect(cta.className).toContain("sm:w-auto");
  });

  it("REGRESSION: an unknown estimate renders NO minutes, never 'about 0 min'", () => {
    render(
      <TodayPlanCard
        item={{ ...base, estMinutes: null }}
        onStart={vi.fn()}
        onWhyThis={vi.fn()}
      />,
    );
    const card = document.body.querySelector('[data-testid="plan-card-review"]')!;
    expect(card.textContent).toContain("Science");
    expect(card.textContent).not.toContain("Spark");
    expect(card.textContent).not.toContain("0 min");
    expect(card.textContent).not.toContain("about");
    expect(card.textContent).not.toContain("null");
  });

  it("an unknown estimate with no subject omits the tutor name and null", () => {
    render(
      <TodayPlanCard
        item={{ ...base, estMinutes: null, tutor: { ...base.tutor!, id: "unknown", subjectLabel: "" } }}
        onStart={vi.fn()}
        onWhyThis={vi.fn()}
      />,
    );
    const card = document.body.querySelector('[data-testid="plan-card-review"]')!;
    expect(card.textContent).not.toContain("Spark");
    expect(card.textContent).not.toContain("null");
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
    expect(ctaByText("Start")).toBeNull();
    expect(ctaByText("Revisit")).toBeNull();
  });

  it("completed items downgrade to ghost Revisit (still a link)", () => {
    render(<TodayPlanCard item={{ ...base, itemState: "completed" }} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    const revisit = ctaByText("Revisit")!;
    expect(revisit).toBeTruthy();
    expect(revisit.tagName).toBe("A");
  });

  it("chrome titles resolve through the catalog without tutor names (titleKey path)", () => {
    render(
      <TodayPlanCard
        item={{
          ...base,
          kind: "build",
          title: undefined,
          titleKey: "buildNext",
        }}
        onStart={vi.fn()}
        onWhyThis={vi.fn()}
      />,
    );
    expect(document.body.textContent).toContain("Next step");
    expect(document.body.textContent).not.toContain("Nova");
  });
});
