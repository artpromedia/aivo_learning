// @vitest-environment jsdom
/**
 * EducationContextSection — the Parent Assessment's education-context
 * section (CTX program). Pins the UI half of the non-duplication mandate:
 *   • the embedded school form runs in COLLECT mode with the mode SUPPLIED —
 *     NO second schooling-mode selector renders anywhere in the section;
 *   • homeschool / not_in_school never see a district search — they get the
 *     honest no-school note and the school/subject cells become explicit
 *     `not_applicable`, never silently skipped;
 *   • the hybrid subject grid writes the structured EDU-SUBJECTS cell
 *     (closed vocabulary) and shows its completion progress;
 *   • confirmation is an explicit act with a first-class "not ready yet".
 *
 * Translations resolve from the REAL messages/en.json so the test locks the
 * shipped copy, not a mocked key echo.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

vi.mock("@/lib/api", () => ({
  resolveAffiliation: vi.fn(async () => ({ status: "success", data: { requiresConfirmation: true, queryKind: "zip", candidates: [], frameworkFallback: { framework: null, status: "unresolved", jurisdiction: null } } })),
  confirmAffiliation: vi.fn(),
}));

import { roleInstrument, type ConstructAnswer } from "@/lib/assessment/constructs";
import { EducationContextSection } from "./EducationContextSection";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

const buttonByText = (text: string) =>
  [...document.body.querySelectorAll("button")].find(
    (b) => (b.textContent ?? "").trim() === text,
  ) as HTMLButtonElement;
const click = async (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
const bodyText = () => document.body.textContent ?? "";

function Harness({ onCells }: { onCells?: (cells: Record<string, ConstructAnswer>) => void }) {
  const [answers, setAnswers] = React.useState<Record<string, ConstructAnswer>>({});
  onCells?.(answers);
  const section = roleInstrument("parent", "Ana")[0];
  return (
    <EducationContextSection
      section={section}
      learnerId="l1"
      learnerName="Ana"
      getCell={(s, q) => answers[`${s}.${q}`] ?? {}}
      setCell={(s, q, patch) =>
        setAnswers((prev) => ({ ...prev, [`${s}.${q}`]: { ...(prev[`${s}.${q}`] ?? {}), ...patch } }))
      }
      renderQuestion={(q) => <div key={q.id} data-testid={`std-${q.id}`} />}
    />
  );
}

function render(onCells?: (cells: Record<string, ConstructAnswer>) => void) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  let latest: Record<string, ConstructAnswer> = {};
  act(() => root!.render(<Harness onCells={(c) => { latest = c; onCells?.(c); }} />));
  return () => latest;
}

describe("education-context section (parent assessment)", () => {
  it("parent instrument OPENS with educationContext — the one mode-ask surface", () => {
    const sections = roleInstrument("parent", "Ana");
    expect(sections[0].key).toBe("educationContext");
    // No other role gets the section (caregiver/teacher/therapist never ask).
    for (const role of ["caregiver", "teacher", "therapist"] as const) {
      expect(roleInstrument(role, "Ana").some((s) => s.key === "educationContext")).toBe(false);
    }
  });

  it("in_school embeds the school form WITHOUT a second mode selector", async () => {
    render();
    await click(buttonByText("Enrolled in a school"));
    // The embedded collect form's location search renders…
    expect(bodyText()).toContain("Find school districts");
    // …but the editor's own mode selector must NOT (non-duplication gate:
    // the embedded form never asks the schooling mode again).
    expect(buttonByText("Attends a school")).toBeUndefined();
    expect(bodyText()).not.toContain("Does Ana attend school right now?");
  });

  it("homeschool: no district search, honest note, explicit not_applicable cells", async () => {
    const cells = render();
    await click(buttonByText("Homeschooled"));
    expect(bodyText()).not.toContain("Find school districts");
    expect(bodyText()).toContain("No school connection is needed for this choice.");
    expect(cells()["educationContext.EDU-SCHOOL"]).toMatchObject({ k: "not_applicable" });
    expect(cells()["educationContext.EDU-SUBJECTS"]).toMatchObject({ k: "not_applicable" });
  });

  it("hybrid: the subject grid writes the structured cell and tracks progress", async () => {
    const cells = render();
    await click(buttonByText("A mix of school and home"));
    expect(bodyText()).toContain("0 of 8 subjects mapped");

    // Map Math → School and Reading → Home via the per-subject toggles.
    const mathRow = [...document.body.querySelectorAll('[role="group"]')].find(
      (g) => g.getAttribute("aria-label") === "Math",
    )!;
    await click([...mathRow.querySelectorAll("button")].find((b) => b.textContent === "School")!);
    const readingRow = [...document.body.querySelectorAll('[role="group"]')].find(
      (g) => g.getAttribute("aria-label") === "Reading",
    )!;
    await click([...readingRow.querySelectorAll("button")].find((b) => b.textContent === "Home")!);

    expect(bodyText()).toContain("2 of 8 subjects mapped");
    const cell = cells()["educationContext.EDU-SUBJECTS"];
    expect(JSON.parse(String(cell.v))).toEqual([
      { subject: "math", source: "school" },
      { subject: "reading", source: "home" },
    ]);
  });

  it("confirmation is explicit, with a first-class not-ready state", async () => {
    const cells = render();
    await click(buttonByText("Homeschooled"));
    const checkbox = document.body.querySelector('input[type="checkbox"]') as HTMLInputElement;
    await click(checkbox);
    expect(cells()["educationContext.EDU-CONFIRM"]).toMatchObject({ v: "confirm_accurate" });
    await click(buttonByText("I'm not ready to confirm yet"));
    expect(cells()["educationContext.EDU-CONFIRM"]).toMatchObject({ k: "unsure", v: null });
  });
});
