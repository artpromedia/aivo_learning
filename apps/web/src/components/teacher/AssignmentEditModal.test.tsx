// @vitest-environment jsdom
/**
 * AssignmentEditModal (design board 1d, AC-08/09/10/12):
 *   • saves ONLY the changed fields, with If-Match = the seeded version;
 *   • max-points change with existing scores demands the explicit ack —
 *     Save stays disabled until checked, reverting the value clears it;
 *   • 412 → ConflictResolver replaces the footer; Take theirs reseeds the
 *     form from serverRecord (dirty resets); Apply anyway re-sends EXACTLY
 *     once with the fresh version token;
 *   • success (server envelope only) closes + onSaved; failure keeps the
 *     draft and shows the assertive error.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { GradeAssignment } from "@/lib/contracts/types";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useFormatter: () => ({ number: (value: number) => value.toLocaleString("en-US") }),
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      let out = raw;
      // Minimal ICU: resolve {var, plural, ...} to the other-branch with # replaced.
      out = out.replace(/\{(\w+),\s*plural,[^{]*other\s*\{([^}]*)\}\s*\}/g, (_m, name: string, other: string) =>
        other.replace(/#/g, String(vals?.[name] ?? "#")));
      return out.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const updateGradeAssignment = vi.fn();
vi.mock("@/lib/api", () => ({ updateGradeAssignment: (...args: unknown[]) => updateGradeAssignment(...args) }));

import { AssignmentEditModal } from "./AssignmentEditModal";

const ASSIGNMENT: GradeAssignment = {
  id: "a1",
  title: "Lab report",
  categoryId: null,
  maxPoints: 20,
  dueDate: null,
  status: "published",
  scoredCount: 2,
  updatedAt: "2026-07-30T10:00:00.000Z",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => updateGradeAssignment.mockReset());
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
const flush = () => act(async () => { await Promise.resolve(); });
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const buttonByText = (text: string) =>
  [...document.body.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim() === text) as HTMLButtonElement;
const inputById = (id: string) => document.body.querySelector(`#${id}`) as HTMLInputElement;
const typeInto = (input: HTMLInputElement, value: string) =>
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

function mount(over: Partial<GradeAssignment> = {}, hooks: { onClose?: () => void; onSaved?: () => void } = {}) {
  render(
    <AssignmentEditModal
      assignment={{ ...ASSIGNMENT, ...over }}
      categories={[{ id: "cat-1", name: "Labs" }]}
      onClose={hooks.onClose ?? (() => {})}
      onSaved={hooks.onSaved ?? (() => {})}
    />,
  );
}

describe("save contract", () => {
  it("PATCHes only the changed fields with If-Match = seeded version; closes on success", async () => {
    const onClose = vi.fn();
    const onSaved = vi.fn();
    updateGradeAssignment.mockResolvedValue({ status: "success", data: { ...ASSIGNMENT, title: "Lab report v2" } });
    mount({}, { onClose, onSaved });
    typeInto(inputById("ae-title"), "Lab report v2");
    click(buttonByText("Save"));
    await flush();
    expect(updateGradeAssignment).toHaveBeenCalledTimes(1);
    expect(updateGradeAssignment).toHaveBeenCalledWith("a1", { title: "Lab report v2" }, { ifMatch: ASSIGNMENT.updatedAt });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("failure keeps the draft byte-identical and shows the assertive error", async () => {
    updateGradeAssignment.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "family request failed" } });
    const onClose = vi.fn();
    mount({}, { onClose });
    typeInto(inputById("ae-title"), "Renamed");
    click(buttonByText("Save"));
    await flush();
    expect(inputById("ae-title").value).toBe("Renamed");
    expect(onClose).not.toHaveBeenCalled();
    const live = document.body.querySelector('[role="alert"][aria-live="assertive"]');
    expect(live?.textContent).toContain("family request failed");
  });
});

describe("max-points ack (AC-09)", () => {
  it("requires the ack when maxPoints changed and scores exist; reverting clears it", async () => {
    mount();
    typeInto(inputById("ae-max"), "40");
    expect(document.body.querySelector('[data-testid="max-points-warning"]')).toBeTruthy();
    expect(document.body.textContent).toContain("Entered points are never re-scaled");
    expect(buttonByText("Save").disabled).toBe(true);

    click(buttonByText("Save"));
    await flush();
    expect(updateGradeAssignment).not.toHaveBeenCalled(); // no ack, no write

    const ack = document.body.querySelector('input[type="checkbox"]') as HTMLInputElement;
    click(ack);
    expect(buttonByText("Save").disabled).toBe(false);

    typeInto(inputById("ae-max"), "20"); // revert → warning gone, ack reset
    expect(document.body.querySelector('[data-testid="max-points-warning"]')).toBeNull();
  });

  it("no ack needed when nothing is scored yet", () => {
    mount({ scoredCount: 0 });
    typeInto(inputById("ae-max"), "40");
    expect(document.body.querySelector('[data-testid="max-points-warning"]')).toBeNull();
    expect(buttonByText("Save").disabled).toBe(false);
  });
});

describe("412 conflict (AC-10)", () => {
  const conflict = {
    status: "error",
    error: {
      code: "VERSION_CONFLICT",
      message: "version_conflict",
      details: {
        serverRecord: { assignment: { ...ASSIGNMENT, title: "Lab report (server)", updatedAt: "2026-07-31T09:00:00.000Z" } },
        serverUpdatedAt: "2026-07-31T09:00:00.000Z",
      },
    },
  };

  it("renders the resolver; Take theirs reseeds the form and resets dirty", async () => {
    updateGradeAssignment.mockResolvedValue(conflict);
    const onClose = vi.fn();
    mount({}, { onClose });
    typeInto(inputById("ae-title"), "Mine");
    click(buttonByText("Save"));
    await flush();
    expect(document.body.querySelector('[data-testid="conflict-resolver"]')).toBeTruthy();

    click(buttonByText("Take theirs"));
    expect(inputById("ae-title").value).toBe("Lab report (server)"); // reseeded
    expect(document.body.querySelector('[data-testid="conflict-resolver"]')).toBeNull();

    // Dirty reset: closing now needs no guard and no further api call.
    click(buttonByText("Cancel"));
    await flush();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(updateGradeAssignment).toHaveBeenCalledTimes(1);
  });

  it("Apply anyway re-sends EXACTLY once with the fresh version token", async () => {
    let resolveSecond: (v: unknown) => void = () => {};
    updateGradeAssignment
      .mockResolvedValueOnce(conflict)
      .mockImplementationOnce(() => new Promise((r) => { resolveSecond = r; }));
    const onSaved = vi.fn();
    mount({}, { onSaved });
    typeInto(inputById("ae-title"), "Mine");
    click(buttonByText("Save"));
    await flush();

    const apply = buttonByText("Apply my edit anyway");
    click(apply);
    click(apply); // double-click while pending — must NOT re-send
    await flush();
    expect(updateGradeAssignment).toHaveBeenCalledTimes(2);
    expect(updateGradeAssignment).toHaveBeenLastCalledWith("a1", { title: "Mine" }, { ifMatch: "2026-07-31T09:00:00.000Z" });

    await act(async () => { resolveSecond({ status: "success", data: ASSIGNMENT }); await Promise.resolve(); });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
});
