// @vitest-environment jsdom
/**
 * SpecialNeedsExperience — SLP (speech) panel honesty gate.
 *
 * Closes the Day-One speech-evidence honesty gap: this practice surface must
 * never let the learner "record" a pronunciation trial that silently
 * produces a fabricated score. `scoringAvailable` (server/services/special-
 * needs/service.ts) is the single source of truth for whether a genuine
 * score can be produced; the panel renders accordingly:
 *   - scoringAvailable:false → no mic/"My turn" action, an honest
 *     practice-only (nothing-is-scored) state, no privacy line about
 *     recorded trials;
 *   - scoringAvailable:true  → the existing practice flow (mic action,
 *     feedback banner) renders and posts a real trial through the API.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result } from "@/lib/contracts/types";
import type { SpecialNeedsData, SlpDetail, SlpSession } from "@/lib/contracts/types";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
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

const getSpecialNeeds = vi.fn<(learnerId: string) => Promise<Result<SpecialNeedsData | null>>>();
const getSlpDetail = vi.fn<(learnerId: string) => Promise<Result<SlpDetail | null>>>();
const recordSpecialNeeds = vi.fn<(learnerId: string, payload: unknown) => Promise<Result<Partial<SpecialNeedsData>>>>();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    getSpecialNeeds: (...args: [string]) => getSpecialNeeds(...args),
    getSlpDetail: (...args: [string]) => getSlpDetail(...args),
    recordSpecialNeeds: (...args: [string, unknown]) => recordSpecialNeeds(...args),
  };
});

import { SpecialNeedsExperience } from "./SpecialNeedsExperience";

function slpSession(overrides: Partial<SlpSession> = {}): SlpSession {
  return { target: "/sh/", word: "ship", trials: 2, lastScore: 82, feedback: "", scoringAvailable: false, ...overrides };
}

function specialNeedsData(slp: SlpSession): SpecialNeedsData {
  return {
    dyslexia: {
      skillLabel: "Reading", skillCode: "reading_og", level: "L3", sound: "/sh/", word: "ship", letters: ["sh", "i", "p"],
      vakt: [], masteryPct: 71, gate: 80, gateReached: false, adapts: [],
    },
    slp,
    ef: { title: "Book report", dueLabel: "due Friday", steps: [] },
    sel: { options: [], picked: undefined, message: undefined },
  };
}

function slpDetail(overrides: Partial<SlpDetail> = {}): SlpDetail {
  return {
    target: "/sh/", word: "ship", ageOfAcquisition: 6, placementCue: "Round your lips.",
    cueLevel: "independent", errorType: "none", lastScore: 82, trials: 2, masteredCount: 0,
    inventorySize: 14, commonErrors: [], cueingHierarchy: ["independent"], feedback: "",
    scoringAvailable: false, ...overrides,
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getSpecialNeeds.mockReset();
  getSlpDetail.mockReset();
  recordSpecialNeeds.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(el));
  // useResult's fetch promise resolves on a microtask after the initial
  // render commits; flush once more so the "success" state has landed.
  await act(async () => {});
}

const text = () => container!.textContent ?? "";
const findButton = (label: string) =>
  [...container!.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes(label));
const goToSlpTab = async () => {
  await act(async () => findButton("Speech (SLP)")!.click());
  await act(async () => {});
};

describe("SpecialNeedsExperience — SLP honesty gate", () => {
  it("scoringAvailable:false — hides the mic action and shows the honest unavailable state, never a record affordance", async () => {
    getSpecialNeeds.mockResolvedValue({ status: "success", data: specialNeedsData(slpSession({ scoringAvailable: false })) });
    getSlpDetail.mockResolvedValue({ status: "success", data: slpDetail({ scoringAvailable: false }) });

    await render(<SpecialNeedsExperience learnerId="liam" />);
    await goToSlpTab();

    expect(findButton("My turn")).toBeUndefined();
    expect(text()).toContain("Practice mode: no scoring");
    expect(text()).toContain("nothing here is being scored");
    // The "recorded for your therapist" privacy line implies real recording — must not show when nothing is recorded.
    expect(text()).not.toContain("Recorded only for your therapist");
    // Rendering must never itself call the record endpoint.
    expect(recordSpecialNeeds).not.toHaveBeenCalled();
  });

  it("scoringAvailable:true — shows the mic action and posts a real trial on click", async () => {
    getSpecialNeeds.mockResolvedValue({ status: "success", data: specialNeedsData(slpSession({ scoringAvailable: true, feedback: "Great job!" })) });
    getSlpDetail.mockResolvedValue({ status: "success", data: slpDetail({ scoringAvailable: true }) });
    recordSpecialNeeds.mockResolvedValue({ status: "success", data: { slp: slpSession({ scoringAvailable: true, trials: 3 }) } });

    await render(<SpecialNeedsExperience learnerId="liam" />);
    await goToSlpTab();

    expect(text()).not.toContain("Practice mode: no scoring");
    const tryButton = findButton("My turn");
    expect(tryButton).toBeTruthy();
    expect(text()).toContain("Great job!");
    expect(text()).toContain("Recorded only for your therapist");

    await act(async () => tryButton!.click());
    expect(recordSpecialNeeds).toHaveBeenCalledWith("liam", { mode: "slp" });
  });
});
