// @vitest-environment jsdom
/**
 * D03 — corrections are EXCEPTIONS ONLY:
 *   • picking a readable unit label sends ONE class-scope-authorized edit
 *     (alignmentId + unitId + the syllabus version — IDs are never typed);
 *   • success shows the reviewed "matched" note; failure says nothing
 *     changed and offers retry — raw backend text never renders;
 *   • the empty state states there is no approval queue.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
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
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      return fn;
    },
  };
});

const reviewItemAlignment = vi.fn();
vi.mock("@/lib/api/classroom-sync", () => ({
  reviewItemAlignment: (...args: unknown[]) => reviewItemAlignment(...args),
}));

import { OptionalMatchCorrection } from "./OptionalMatchCorrection";

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(el));
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => reviewItemAlignment.mockReset());

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

const EXCEPTION = {
  alignmentId: "align-9",
  itemId: "item-9",
  title: "Fraction strips — hands-on lab",
  rationale: "Two units share this vocabulary.",
  machineState: "UNRESOLVED",
};
const UNITS = [
  { id: "unit-3", title: "Fractions & number sense", hint: null },
  { id: "unit-4", title: "Measurement", hint: null },
];

describe("OptionalMatchCorrection", () => {
  it("picking a unit sends one edit with alignmentId + unitId + version, then shows the matched note", async () => {
    reviewItemAlignment.mockResolvedValue({ status: "success", data: { id: "align-9" } });
    render(
      <OptionalMatchCorrection exceptions={[EXCEPTION]} units={UNITS} versionId="v-7" />,
    );
    expect(host!.textContent).toContain("Fraction strips — hands-on lab");
    expect(host!.textContent).toContain("Pick one and Aivo takes it from there.");

    const button = [...host!.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Fractions & number sense"),
    )!;
    await act(async () => {
      button.click();
    });
    await flush();

    expect(reviewItemAlignment).toHaveBeenCalledTimes(1);
    expect(reviewItemAlignment).toHaveBeenCalledWith("align-9", {
      action: "edit",
      edit: { unitId: "unit-3", curriculumVersionId: "v-7" },
    });
    expect(host!.textContent).toContain("Matched. Future practice for this item now targets the unit you picked.");
  });

  it("a failed save says nothing changed and keeps the choices; raw error text never renders", async () => {
    reviewItemAlignment.mockResolvedValue({
      status: "error",
      error: { code: "SVC_500", message: "TypeError: internal stack" },
    });
    render(
      <OptionalMatchCorrection exceptions={[EXCEPTION]} units={UNITS} versionId="v-7" />,
    );
    const button = [...host!.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Measurement"),
    )!;
    await act(async () => {
      button.click();
    });
    await flush();

    expect(host!.textContent).toContain("That didn't save. Nothing changed — try again.");
    expect(host!.textContent).not.toContain("TypeError");
    expect(host!.textContent).not.toContain("SVC_500");
    // Choices are still there for the retry.
    expect(host!.textContent).toContain("Fractions & number sense");
  });

  it("empty state says there is no approval queue", () => {
    render(<OptionalMatchCorrection exceptions={[]} units={[]} versionId={null} />);
    expect(host!.textContent).toContain("Nothing needs a look right now.");
    expect(host!.textContent).toContain("There is no approval queue.");
  });
});
