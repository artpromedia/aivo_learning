// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
}));
const api = vi.hoisted(() => ({
  requestExpandedExplanation: vi.fn(),
  getExpandedExplanation: vi.fn(),
  explainerMediaHref: (e?: string) => (e && e.startsWith("/api/learning/lesson-shell/") ? `/m${e}` : null),
}));
vi.mock("@/lib/api/profile-visibility", () => api);
import { ExpandedExplanation, pickVideo } from "./ExpandedExplanation";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  vi.clearAllMocks();
});
async function openWith(data: unknown) {
  api.requestExpandedExplanation.mockResolvedValue({ status: "success", data });
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<ExpandedExplanation sessionId="s1" purpose="preview" />));
  expect(host.querySelector("video")).toBeNull();
  await act(async () => (host.querySelector("button") as HTMLButtonElement).click());
  return host;
}
const base = {
  schemaVersion: "lesson-explainer-expanded/1",
  format: "expanded",
  purpose: "preview",
  status: "ready",
  lessonTemplateId: "t",
  lessonVersion: 1,
  contentHash: "h",
  sections: [{ id: "a", kind: "intro", title: "Intro", startMs: 0, durationMs: 10000 }],
  transcript: [{ sceneId: "a", label: "Intro", startMs: 0, text: "Fractions are parts.", description: "A pie" }],
  canSkip: true,
};

describe("ExpandedExplanation", () => {
  it("is offered, never autoplayed, and keeps text usable while the render is pending", async () => {
    const el = await openWith({ ...base, render: { status: "running", pending: true, narration: "synthetic_voice" }, media: [] });
    expect(el.querySelector("video")).toBeNull();
    expect(el.querySelector('[data-testid="expanded-render-state"]')!.getAttribute("data-status")).toBe("running");
    expect(el.textContent).toContain("Fractions are parts.");
    expect(el.textContent).toContain("syntheticVoice");
  });

  it("a failed render shows no player and no fake progress", async () => {
    const el = await openWith({ ...base, render: { status: "failed", pending: false, narration: null }, media: [{ kind: "mp4", endpoint: "/api/learning/lesson-shell/s1/explainer/media/r1", renditionId: "r1" }] });
    expect(el.querySelector("video")).toBeNull();
    expect(el.textContent).toContain("render.failed");
    expect(el.textContent).not.toMatch(/%/);
  });

  it("renders the real rendition only when ready, through the authorized media route", async () => {
    const el = await openWith({ ...base, durationSec: 240, language: "en", render: { status: "ready", pending: false, narration: "synthetic_voice" }, media: [{ kind: "mp4", endpoint: "/api/learning/lesson-shell/s1/explainer/media/r1", renditionId: "r1", durationMs: 238000 }] });
    const v = el.querySelector("video")!;
    expect(v.getAttribute("src")).toBe("/m/api/learning/lesson-shell/s1/explainer/media/r1");
    expect(v.hasAttribute("autoplay")).toBe(false);
  });

  it("not_applicable is honest, never padded", async () => {
    const el = await openWith({ ...base, status: "not_applicable" });
    expect(el.querySelector('[data-testid="expanded-not-ready"]')!.getAttribute("data-status")).toBe("not_applicable");
  });

  it("pickVideo prefers mp4 and ignores renditions without an id", () => {
    expect(pickVideo([{ kind: "mp4", endpoint: "/a" }, { kind: "low_data_mp4", endpoint: "/api/learning/lesson-shell/s1/explainer/media/b", renditionId: "b" }] as never)?.renditionId).toBe("b");
  });
});
