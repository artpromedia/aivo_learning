// @vitest-environment jsdom
/**
 * Contract tests for TutorAvatar.
 * Design: Aivo redesign handoff W1 §5.2/§7.3 and W6 §13 — the identity family.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TutorAvatar, type TutorAvatarProps } from "./TutorAvatar.js";
import { createHarness, type Harness } from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.clearAllMocks();
});

const baseProps: TutorAvatarProps = {
  name: "Nova",
  src: "https://cdn.example.com/tutors/nova.webp",
  tintColor: "#DCEBFB",
};

function render(props: Partial<TutorAvatarProps> = {}) {
  h.render(<TutorAvatar {...baseProps} {...props} />);
}

function tile(): HTMLElement {
  const el = h.container.querySelector('[role="img"]');
  expect(el).toBeTruthy();
  return el as HTMLElement;
}

function badge(): HTMLElement | null {
  // The 🔒 badge is aria-hidden (state lives in the tile's aria-label).
  return tile().querySelector('[aria-hidden="true"]');
}

describe("TutorAvatar — tutor identity tile", () => {
  it("renders a role=img box: tint background, art center/cover, default 56px tile (24% radius)", () => {
    render();
    const el = tile();
    expect(el.tagName).toBe("SPAN");
    expect(el.getAttribute("aria-label")).toBe("Nova");
    // jsdom normalizes the hex; #DCEBFB === rgb(220, 235, 251).
    expect(el.style.backgroundColor).toBe("rgb(220, 235, 251)");
    expect(el.style.backgroundImage).toContain(baseProps.src);
    expect(el.style.backgroundSize).toBe("cover");
    expect(el.style.backgroundPosition).toContain("center");
    expect(el.style.width).toBe("56px");
    expect(el.style.height).toBe("56px");
    expect(el.style.borderRadius).toBe("24%");
  });

  it("aria-label carries the state in words: locked", () => {
    render({ locked: true, lockBadgeLabel: "Locked" });
    expect(tile().getAttribute("aria-label")).toBe("Nova, locked");
  });

  it("aria-label carries the state in words: unavailable", () => {
    render({ unavailable: true });
    expect(tile().getAttribute("aria-label")).toBe("Nova, unavailable");
  });

  it("locked wins over unavailable in the accessible name", () => {
    render({ locked: true, unavailable: true, lockBadgeLabel: "Locked" });
    expect(tile().getAttribute("aria-label")).toBe("Nova, locked");
  });

  it("applies the dim filter when locked and when unavailable — and never otherwise", () => {
    render({ locked: true, lockBadgeLabel: "Locked" });
    expect(tile().style.filter).toBe("grayscale(0.4) opacity(0.8)");

    render({ unavailable: true });
    expect(tile().style.filter).toBe("grayscale(0.4) opacity(0.8)");

    render();
    expect(tile().style.filter).toBe("");
  });

  it("overlays the 🔒 badge ONLY when locked: aria-hidden, white bg, warm control border", () => {
    render({ locked: true, lockBadgeLabel: "Locked" });
    const b = badge();
    expect(b).toBeTruthy();
    expect(b!.textContent).toBe("🔒");
    expect(b!.getAttribute("aria-label")).toBe("Locked");
    expect(b!.style.background).toContain("--aivo-bg");
    expect(b!.style.background).toContain("#FFFFFF");
    expect(b!.style.border).toContain("--learner-warm-control-border");
    expect(b!.style.border).toContain("#E4DCD2");
    expect(b!.style.borderRadius).toBe("999px");
  });

  it("renders no badge when merely unavailable, and none by default", () => {
    render({ unavailable: true });
    expect(badge()).toBeNull();

    render();
    expect(badge()).toBeNull();
  });

  it("circle shape gives the pill radius", () => {
    render({ shape: "circle" });
    expect(tile().style.borderRadius).toBe("999px");
  });

  it("honors the design size ramp via the size prop", () => {
    render({ size: 26 });
    expect(tile().style.width).toBe("26px");
    expect(tile().style.height).toBe("26px");

    render({ size: 110 });
    expect(tile().style.width).toBe("110px");
    expect(tile().style.height).toBe("110px");
  });

  it("passes className and style through (style wins over defaults)", () => {
    render({ className: "picker-avatar", style: { marginRight: 8 } });
    const el = tile();
    expect(el.className).toBe("picker-avatar");
    expect(el.style.marginRight).toBe("8px");
    // Defaults survive alongside the passthrough.
    expect(el.style.backgroundSize).toBe("cover");
  });
});
