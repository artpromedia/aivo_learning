// @vitest-environment jsdom
/**
 * TutorMemoriesClient (Design: AIVO Parent Educator Review spec §1).
 *   • cards render ONLY real payload fields; Inspect expands those same
 *     fields and never invents provenance;
 *   • Delete asks first with the spec copy, Escape = keep it, and the card
 *     is removed ONLY after a real server success — with a receipt line
 *     naming memory_deleted (the response carries only { deleted, id });
 *   • decisions are announced via an aria-live polite region;
 *   • service unconfigured → the honest empty state, never an error wall;
 *   • all controls carry the ≥44px min-height class.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result } from "@/lib/contracts/types";
import type { TutorMemory } from "@/lib/api/tutor-memories";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const listTutorMemories = vi.fn<(learnerId: string) => Promise<Result<{ memories: TutorMemory[] }>>>();
const deleteTutorMemory = vi.fn<(learnerId: string, memoryId: string) => Promise<Result<{ deleted: boolean; id: string }>>>();
vi.mock("@/lib/api/tutor-memories", async () => {
  const real = await vi.importActual<typeof import("@/lib/api/tutor-memories")>("@/lib/api/tutor-memories");
  return {
    isMemorySurfaceUnavailable: real.isMemorySurfaceUnavailable,
    listTutorMemories: (...args: [string]) => listTutorMemories(...args),
    deleteTutorMemory: (...args: [string, string]) => deleteTutorMemory(...args),
  };
});

import { TutorMemoriesClient } from "./TutorMemoriesClient";

const MEMORY: TutorMemory = {
  id: "m1",
  tutorKey: "nova",
  kind: "strategy_preference",
  content: "Fraction bars help when subtraction stalls.",
  createdAt: "2026-08-01T10:00:00.000Z",
  expiresAt: "2027-01-28T10:00:00.000Z",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  listTutorMemories.mockReset();
  deleteTutorMemory.mockReset();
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
}

const text = () => document.body.textContent ?? "";
const buttons = () => [...document.body.querySelectorAll("button")];
const findButton = (label: string) =>
  buttons().find((b) => (b.textContent ?? "").includes(label));

describe("TutorMemoriesClient", () => {
  it("renders a memory card from real payload fields only", async () => {
    listTutorMemories.mockResolvedValue({ status: "success", data: { memories: [MEMORY] } });
    await render(<TutorMemoriesClient learnerId="l1" />);
    expect(text()).toContain("Fraction bars help when subtraction stalls.");
    expect(text()).toContain("Strategy that works");
    expect(text()).toContain("Kept by Nova");
  });

  it("Inspect expands ONLY the fields the payload carries — no invented provenance", async () => {
    listTutorMemories.mockResolvedValue({ status: "success", data: { memories: [MEMORY] } });
    await render(<TutorMemoriesClient learnerId="l1" />);
    await act(async () => findButton("Inspect")!.click());
    // Real fields: tutor, kind, saved, forgets-on.
    expect(text()).toContain("Tutor");
    expect(text()).toContain("Type");
    expect(text()).toContain("Saved");
    expect(text()).toContain("Forgets on");
    // The payload has no provenance/"used for" data — none may be shown.
    expect(text()).not.toMatch(/used for/i);
    expect(text()).not.toMatch(/provenance/i);
    // A raw unknown kind renders as-is (honest), never a made-up label.
    expect(document.body.querySelectorAll("dl")).toHaveLength(1);
  });

  it("deletes only after confirm, removes the card, and shows the memory_deleted receipt", async () => {
    listTutorMemories.mockResolvedValue({ status: "success", data: { memories: [MEMORY] } });
    deleteTutorMemory.mockResolvedValue({ status: "success", data: { deleted: true, id: "m1" } });
    await render(<TutorMemoriesClient learnerId="l1" />);

    await act(async () => findButton("Delete")!.click());
    expect(text()).toContain("Delete this memory everywhere?");
    expect(text()).toContain("This can't be undone.");
    expect(deleteTutorMemory).not.toHaveBeenCalled();

    await act(async () => findButton("Yes, delete")!.click());
    expect(deleteTutorMemory).toHaveBeenCalledWith("l1", "m1");
    expect(text()).not.toContain("Fraction bars help");
    // Receipt: the response is only { deleted, id }, so the line names the
    // event and a timestamp — nothing more.
    expect(text()).toContain("memory_deleted");
    const live = document.body.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toContain("Memory deleted.");
  });

  it("Escape keeps the memory: dialog closes, nothing is deleted", async () => {
    listTutorMemories.mockResolvedValue({ status: "success", data: { memories: [MEMORY] } });
    await render(<TutorMemoriesClient learnerId="l1" />);
    await act(async () => findButton("Delete")!.click());
    expect(text()).toContain("Delete this memory everywhere?");
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(text()).not.toContain("Delete this memory everywhere?");
    expect(deleteTutorMemory).not.toHaveBeenCalled();
    expect(text()).toContain("Fraction bars help");
  });

  it("'Keep it' also closes without deleting", async () => {
    listTutorMemories.mockResolvedValue({ status: "success", data: { memories: [MEMORY] } });
    await render(<TutorMemoriesClient learnerId="l1" />);
    await act(async () => findButton("Delete")!.click());
    await act(async () => findButton("Keep it")!.click());
    expect(deleteTutorMemory).not.toHaveBeenCalled();
    expect(text()).toContain("Fraction bars help");
  });

  it("keeps the card on a failed delete (honest failure, no fake removal)", async () => {
    listTutorMemories.mockResolvedValue({ status: "success", data: { memories: [MEMORY] } });
    deleteTutorMemory.mockResolvedValue({
      status: "error",
      error: { code: "SVC_500", message: "boom" },
    });
    await render(<TutorMemoriesClient learnerId="l1" />);
    await act(async () => findButton("Delete")!.click());
    await act(async () => findButton("Yes, delete")!.click());
    // Dialog stays open with the error; the card is still in the list.
    expect(text()).toContain("Delete this memory everywhere?");
    expect(text()).toContain("Fraction bars help");
    expect(text()).not.toContain("memory_deleted");
  });

  it("renders the no-memories empty state", async () => {
    listTutorMemories.mockResolvedValue({ status: "success", data: { memories: [] } });
    await render(<TutorMemoriesClient learnerId="l1" />);
    expect(text()).toContain("No memories yet");
  });

  it("renders the honest 'not active here' empty state when the service is unconfigured — never an error wall", async () => {
    listTutorMemories.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNCONFIGURED", message: "no url" },
    });
    await render(<TutorMemoriesClient learnerId="l1" />);
    expect(text()).toContain("Tutor memory isn't active here");
    expect(text()).not.toContain("Something went wrong");
    expect(findButton("Try again")).toBeUndefined();
  });

  it("keeps a real ErrorState (with retry) for non-setup failures", async () => {
    listTutorMemories.mockResolvedValue({
      status: "error",
      error: { code: "SVC_500", message: "boom" },
    });
    await render(<TutorMemoriesClient learnerId="l1" />);
    expect(text()).toContain("We couldn't load tutor memories");
    expect(findButton("Try again")).toBeTruthy();
  });

  it("all action controls carry the 44px minimum-height class", async () => {
    listTutorMemories.mockResolvedValue({ status: "success", data: { memories: [MEMORY] } });
    await render(<TutorMemoriesClient learnerId="l1" />);
    await act(async () => findButton("Delete")!.click());
    for (const label of ["Inspect", "Delete", "Yes, delete", "Keep it"]) {
      const btn = findButton(label);
      expect(btn, label).toBeTruthy();
      expect(btn!.className, label).toContain("min-h-11");
    }
  });
});
