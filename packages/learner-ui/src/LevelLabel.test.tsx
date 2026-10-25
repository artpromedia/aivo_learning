// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { LevelLabel } from "./LevelLabel.js";
import { createHarness, type Harness } from "./test-utils.js";

let h: Harness;
beforeEach(() => { h = createHarness(); });
afterEach(() => h.destroy());

describe("LevelLabel", () => {
  it("renders the label and qualifier words", () => {
    h.render(<LevelLabel label="Level 3" qualifier="from observations" data-testid="lvl" />);
    const el = h.container.querySelector('[data-testid="lvl"]')!;
    expect(el.textContent).toBe("Level 3from observations");
    expect(el.getAttribute("data-caught-up")).toBe("false");
  });
  it("omits an empty qualifier and marks caught up", () => {
    h.render(<LevelLabel label="Working at grade 5" caughtUp data-testid="lvl" />);
    const el = h.container.querySelector('[data-testid="lvl"]')!;
    expect(el.children).toHaveLength(1);
    expect(el.getAttribute("data-caught-up")).toBe("true");
  });
});
