// @vitest-environment jsdom
/**
 * Contract tests for StageRoadmap.
 * Design: Aivo redesign handoff W2 §4.3 (lesson stage navigation) and
 * W1 §7.1 (mission stage meter).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { StageRoadmap, type StageRoadmapProps } from "./StageRoadmap.js";
import { createHarness, type Harness } from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.clearAllMocks();
});

const STAGES = [
  "Get Ready",
  "Learn",
  "Try Together",
  "Practice",
  "Show What You Know",
  "Reflect",
];

const baseProps: StageRoadmapProps = {
  stages: STAGES,
  currentIndex: 3,
  variant: "side",
  ariaLabel: "Lesson stages",
};

function render(props: Partial<StageRoadmapProps> = {}) {
  h.render(<StageRoadmap {...baseProps} {...props} />);
}

function rows(): HTMLElement[] {
  return Array.from(h.container.querySelectorAll("li"));
}

function segments(): HTMLElement[] {
  return Array.from(h.container.querySelectorAll('[role="img"] [data-stage-state]'));
}

describe("StageRoadmap — side rail (W2 §4.3)", () => {
  it("renders a <nav> carrying the given aria label with one row per stage", () => {
    render();
    const nav = h.container.querySelector("nav");
    expect(nav).toBeTruthy();
    expect(nav!.getAttribute("aria-label")).toBe("Lesson stages");
    expect(rows()).toHaveLength(6);
    for (const [i, row] of rows().entries()) {
      expect(row.textContent).toContain(STAGES[i]);
    }
  });

  it('marks aria-current="step" on the current row and ONLY that row', () => {
    render({ currentIndex: 3 });
    const current = rows().filter((r) => r.getAttribute("aria-current") === "step");
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toContain("Practice");
    expect(current[0].getAttribute("data-stage-state")).toBe("current");
  });

  it("done rows show the ✓ glyph in the saved-green circle — never color alone", () => {
    render({ currentIndex: 3 });
    const done = rows().slice(0, 3);
    for (const row of done) {
      expect(row.getAttribute("data-stage-state")).toBe("done");
      const circle = row.querySelector("span") as HTMLElement;
      expect(circle.textContent).toBe("✓");
      expect(circle.style.background).toContain("--session-saved-bg");
      expect(circle.style.background).toContain("#D1FAE5");
      expect(circle.style.color).toContain("--session-saved-fg");
      expect(circle.style.color).toContain("#047857");
    }
  });

  it("the current circle is the brand primary with a white stage number", () => {
    render({ currentIndex: 3 });
    const circle = rows()[3].querySelector("span") as HTMLElement;
    expect(circle.textContent).toBe("4");
    expect(circle.style.background).toContain("--aivo-primary");
    expect(circle.style.background).toContain("#7C3AED");
    expect(circle.style.color).toBe("rgb(255, 255, 255)");
    expect(circle.style.width).toBe("24px");
    expect(circle.style.height).toBe("24px");
  });

  it("upcoming rows show their number in the warm neutral circle", () => {
    render({ currentIndex: 3 });
    for (const i of [4, 5]) {
      const row = rows()[i];
      expect(row.getAttribute("data-stage-state")).toBe("upcoming");
      const circle = row.querySelector("span") as HTMLElement;
      expect(circle.textContent).toBe(String(i + 1));
      expect(circle.style.background).toContain("--learner-warm-card-border");
      expect(circle.style.background).toContain("#EFE8DF");
      expect(circle.style.color).toContain("--learner-warm-ink-faint");
    }
  });

  it("the current name sits on the soft primary pill at weight 800", () => {
    render({ currentIndex: 3 });
    const name = rows()[3].querySelectorAll("span")[1] as HTMLElement;
    expect(name.textContent).toBe("Practice");
    expect(name.style.fontWeight).toBe("800");
    expect(name.style.color).toContain("#5B21B6");
    expect(name.style.background).toContain("#EDE9FE");
    expect(name.style.borderRadius).toBe("12px");
    // Done and upcoming names are weight 700 in their state colors.
    const doneName = rows()[0].querySelectorAll("span")[1] as HTMLElement;
    expect(doneName.style.fontWeight).toBe("700");
    expect(doneName.style.color).toContain("#047857");
    const upName = rows()[5].querySelectorAll("span")[1] as HTMLElement;
    expect(upName.style.fontWeight).toBe("700");
    expect(upName.style.color).toContain("--learner-warm-ink-faint");
  });

  it("renders the localized footer label under the list", () => {
    render({ footerLabel: "Stage 4 of 6" });
    const nav = h.container.querySelector("nav") as HTMLElement;
    expect(nav.textContent).toContain("Stage 4 of 6");
    // Footer follows the list in DOM order.
    expect(nav.lastElementChild?.textContent).toBe("Stage 4 of 6");
  });
});

describe("StageRoadmap — top bar (W2 §4.3)", () => {
  it('wraps 6 segments in a role="img" carrying the aria label', () => {
    render({ variant: "top" });
    const img = h.container.querySelector('[role="img"]');
    expect(img).toBeTruthy();
    expect(img!.getAttribute("aria-label")).toBe("Lesson stages");
    expect(segments()).toHaveLength(6);
  });

  it("fills done/current/upcoming segments with the ratified colors", () => {
    render({ variant: "top", currentIndex: 3 });
    const segs = segments();
    for (const seg of segs.slice(0, 3)) {
      expect(seg.style.background).toContain("--aivo-success");
      expect(seg.style.background).toContain("#10B981");
    }
    expect(segs[3].style.background).toContain("--aivo-primary");
    expect(segs[3].style.background).toContain("#7C3AED");
    for (const seg of segs.slice(4)) {
      expect(seg.style.background).toContain("--learner-warm-stage-idle");
      expect(seg.style.background).toContain("#E7DFD4");
    }
  });

  it("current segment gets flex 2 against flex-1 neighbours; 8px pill geometry", () => {
    render({ variant: "top", currentIndex: 3 });
    const segs = segments();
    expect(segs[3].style.flexGrow).toBe("2");
    for (const [i, seg] of segs.entries()) {
      if (i !== 3) expect(seg.style.flexGrow).toBe("1");
      expect(seg.style.height).toBe("8px");
      expect(seg.style.borderRadius).toBe("999px");
    }
  });

  it("titles every segment with its stage name and renders the trailing label OUTSIDE the img", () => {
    render({ variant: "top", trailingLabel: "Practice — 4 of 6 stages" });
    const segs = segments();
    for (const [i, seg] of segs.entries()) {
      expect(seg.getAttribute("title")).toBe(STAGES[i]);
    }
    expect(h.container.textContent).toContain("Practice — 4 of 6 stages");
    const img = h.container.querySelector('[role="img"]') as HTMLElement;
    expect(img.textContent).not.toContain("Practice — 4 of 6 stages");
  });
});

describe("StageRoadmap — mission meter (W1 §7.1)", () => {
  it('renders the 6 mission dots in a role="img" with the aria label', () => {
    render({ variant: "meter", ariaLabel: "Stage 4 of 6, Practice" });
    const img = h.container.querySelector('[role="img"]');
    expect(img).toBeTruthy();
    expect(img!.getAttribute("aria-label")).toBe("Stage 4 of 6, Practice");
    expect(segments()).toHaveLength(6);
  });

  it("uses the same colors as the top bar but the current dot at flex 2.2", () => {
    render({ variant: "meter", currentIndex: 3 });
    const segs = segments();
    expect(segs[3].style.flexGrow).toBe("2.2");
    expect(segs[3].style.background).toContain("#7C3AED");
    expect(segs[0].style.background).toContain("#10B981");
    expect(segs[5].style.background).toContain("#E7DFD4");
    for (const [i, seg] of segs.entries()) {
      if (i !== 3) expect(seg.style.flexGrow).toBe("1");
    }
  });

  it("renders the meter trailing label as readable text", () => {
    render({ variant: "meter", trailingLabel: "Practice — 4 of 6 stages" });
    expect(h.container.textContent).toContain("Practice — 4 of 6 stages");
  });
});

describe("StageRoadmap — display-only contract", () => {
  it("renders no interactive controls in any variant", () => {
    for (const variant of ["side", "top", "meter"] as const) {
      render({ variant });
      expect(h.container.querySelectorAll("button, a, [tabindex]")).toHaveLength(0);
    }
  });
});
