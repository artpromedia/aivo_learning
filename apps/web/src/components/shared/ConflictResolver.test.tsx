// @vitest-environment jsdom
/**
 * ConflictResolver (AC-10): changed-field diffing + the two honest ways out.
 *   • only fields the user edited AND that differ from the server render;
 *   • Take theirs / Apply anyway invoke their callbacks;
 *   • pending disables both (the caller enforces apply-ONCE semantics — see
 *     AssignmentEditModal.test.tsx for that end of the contract);
 *   • formatting is delegated (null → "—", custom formatters honored).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { ConflictResolver, changedFields, type ConflictField } from "./ConflictResolver";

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
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const buttonByText = (text: string) =>
  [...container!.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes(text))!;

const FIELDS: ConflictField[] = [
  { key: "name", label: "Name" },
  { key: "weight", label: "Weight" },
  { key: "dueDate", label: "Due date", format: (v) => (v ? String(v).slice(0, 10) : "—") },
];

describe("changedFields", () => {
  it("keeps only edited fields whose rendered values differ", () => {
    const yours = { name: "Labs", weight: 40 };
    const theirs = { name: "Labs", weight: 55, dueDate: "2026-08-01T00:00:00.000Z" };
    const diff = changedFields(FIELDS, yours, theirs);
    expect(diff.map((f) => f.key)).toEqual(["weight"]); // name equal, dueDate not edited
  });

  it("formats through the field formatter before comparing", () => {
    const yours = { dueDate: "2026-08-01" };
    const theirs = { dueDate: "2026-08-01T00:00:00.000Z" };
    expect(changedFields(FIELDS, yours, theirs)).toEqual([]); // same rendered day
  });
});

describe("rendering + actions", () => {
  const base = {
    fields: FIELDS,
    yours: { name: "Mine", weight: 40 },
    theirs: { name: "Theirs", weight: 55 },
    serverUpdatedAt: "2026-07-31T12:00:00.000Z",
  };

  it("renders the two-column diff for changed fields only, with both values", () => {
    render(<ConflictResolver {...base} onTakeTheirs={() => {}} onApplyAnyway={() => {}} />);
    const panel = container!.querySelector('[data-testid="conflict-resolver"]')!;
    expect(panel.textContent).toContain("Changed while you were editing");
    expect(panel.textContent).toContain("Mine");
    expect(panel.textContent).toContain("Theirs");
    expect(panel.textContent).toContain("40");
    expect(panel.textContent).toContain("55");
    expect(panel.getAttribute("role")).toBe("alert");
  });

  it("Take theirs and Apply anyway invoke their callbacks; pending disables", () => {
    const onTake = vi.fn();
    const onApply = vi.fn();
    render(<ConflictResolver {...base} onTakeTheirs={onTake} onApplyAnyway={onApply} />);
    click(buttonByText("Take theirs"));
    expect(onTake).toHaveBeenCalledTimes(1);
    click(buttonByText("Apply my edit anyway"));
    expect(onApply).toHaveBeenCalledTimes(1);

    render(<ConflictResolver {...base} pending onTakeTheirs={onTake} onApplyAnyway={onApply} />);
    expect((buttonByText("Take theirs") as HTMLButtonElement).disabled).toBe(true);
    expect((buttonByText("Apply my edit anyway") as HTMLButtonElement).disabled).toBe(true);
  });

  it("names the server author when provided", () => {
    render(
      <ConflictResolver {...base} serverUpdatedBy="Ms. Rivera" onTakeTheirs={() => {}} onApplyAnyway={() => {}} />,
    );
    expect(container!.textContent).toContain("Updated by Ms. Rivera");
  });
});
