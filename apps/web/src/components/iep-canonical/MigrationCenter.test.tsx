// @vitest-environment jsdom
/**
 * MigrationCenter — truthfulness invariants:
 *   1. APPLY-GATE-LOCKED-RENDERING: with open conflicts, the gate renders
 *      "locked" and names every real reason — never a bare "locked" word.
 *   2. Resolving a conflict requires BOTH a resolution and a reason.
 *   3. No Ed-Fi/integration-svc card is fabricated — the honest fallback
 *      note is always shown.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { MigrationRunDetailWire, MigrationRunWire } from "@/lib/api/iepCanonical";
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

const listMigrationRuns = vi.fn();
const getMigrationRun = vi.fn();
const resolveMigrationConflict = vi.fn();
const applyMigrationRun = vi.fn();
const rollbackMigrationRun = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listMigrationRuns: (...a: unknown[]) => listMigrationRuns(...a),
    getMigrationRun: (...a: unknown[]) => getMigrationRun(...a),
    resolveMigrationConflict: (...a: unknown[]) => resolveMigrationConflict(...a),
    applyMigrationRun: (...a: unknown[]) => applyMigrationRun(...a),
    rollbackMigrationRun: (...a: unknown[]) => rollbackMigrationRun(...a),
  };
});

import { MigrationCenter } from "./MigrationCenter";

const RUN: MigrationRunWire = {
  id: "run-1", tenantId: "t1", districtId: "d1", sourceSystem: "LegacySIS",
  state: "conflicts_pending", dryRun: true,
  sourceFiles: [{ name: "learners.csv", digest: "sha256:abc" }],
  tallies: { inventoried: 100, mapped: 90, imported: 0, rejected: 2, conflicts: 1, reconciled: 0 },
  appliedAt: null, signedBy: null, signedAt: null, rollbackRef: null, rolledBackAt: null, rolledBackReason: null,
  createdAt: "2026-08-01T00:00:00Z",
};

const RUN_DETAIL: MigrationRunDetailWire = {
  ...RUN,
  conflicts: [
    {
      id: "c1", runId: "run-1", kind: "duplicate_learner_mapping", sourceTable: "students", sourceId: "s1",
      description: "Learner maps to two canonical ids", detail: {}, state: "open",
      resolution: null, resolvedReason: null, resolvedBy: null, resolvedAt: null, createdAt: "2026-08-01T00:00:00Z",
    },
  ],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  listMigrationRuns.mockReset();
  getMigrationRun.mockReset();
  resolveMigrationConflict.mockReset();
  applyMigrationRun.mockReset();
  rollbackMigrationRun.mockReset();
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
}
const text = () => container!.textContent ?? "";
function setValue(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function click(el: Element) {
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
}
async function openRun() {
  const button = [...container!.querySelectorAll("button")].find((b) => b.textContent?.includes("LegacySIS"))!;
  await act(async () => {
    click(button);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

describe("MigrationCenter — list + Ed-Fi honesty", () => {
  it("states plainly that no Ed-Fi card is shown and points to the ops console", async () => {
    listMigrationRuns.mockResolvedValue({ status: "success", data: [RUN] });
    await render(<MigrationCenter />);
    expect(text()).toMatch(/no ed-fi connector card is shown/i);
    expect(text()).toMatch(/ops console/i);
  });

  it("an empty run list renders an honest empty state", async () => {
    listMigrationRuns.mockResolvedValue({ status: "success", data: [] });
    await render(<MigrationCenter />);
    expect(text()).toMatch(/no migration runs yet/i);
  });
});

describe("MigrationCenter — run detail, stepper, conflicts, apply gate", () => {
  beforeEach(() => {
    listMigrationRuns.mockResolvedValue({ status: "success", data: [RUN] });
    getMigrationRun.mockResolvedValue({ status: "success", data: RUN_DETAIL });
  });

  it("APPLY-GATE-LOCKED-RENDERING: with an open conflict, the gate renders locked and names the real reason", async () => {
    await render(<MigrationCenter />);
    await openRun();
    expect(text()).toMatch(/apply gate locked/i);
    expect(text()).toMatch(/1 open conflict\(s\) must be resolved/i);
    // Apply form must NOT be offered while the gate is locked.
    expect(container!.querySelector("#mg-signer")).toBeNull();
  });

  it("renders the conflict queue with its kind label and source-file digests", async () => {
    await render(<MigrationCenter />);
    await openRun();
    expect(text()).toContain("Duplicate learner mapping");
    expect(text()).toContain("Learner maps to two canonical ids");
    expect(text()).toContain("learners.csv");
    expect(text()).toContain("sha256:abc");
  });

  it("resolving a conflict requires BOTH a resolution and a reason before it can submit", async () => {
    resolveMigrationConflict.mockResolvedValue({ status: "success", data: { ...RUN_DETAIL.conflicts[0], state: "resolved" } });
    await render(<MigrationCenter />);
    await openRun();

    const resolveButton = [...container!.querySelectorAll("button")].find((b) => b.textContent === "Resolve")!;
    expect(resolveButton.hasAttribute("disabled")).toBe(true);

    const resInput = container!.querySelector<HTMLInputElement>('input[id^="res-"]')!;
    const reasonInput = container!.querySelector<HTMLInputElement>('input[id^="reason-"]')!;
    await act(async () => {
      setValue(resInput, "keep_canonical");
      setValue(reasonInput, "Canonical record is authoritative per district decision");
    });
    expect(resolveButton.hasAttribute("disabled")).toBe(false);

    const form = resInput.closest("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(resolveMigrationConflict).toHaveBeenCalledWith("run-1", "c1", "keep_canonical", "Canonical record is authoritative per district decision");
  });

  it("once conflicts are zero and the run is ready_to_apply, the apply gate opens and offers a typed-signer form", async () => {
    getMigrationRun.mockResolvedValue({
      status: "success",
      data: { ...RUN_DETAIL, state: "ready_to_apply", conflicts: [{ ...RUN_DETAIL.conflicts[0], state: "resolved" }] },
    });
    applyMigrationRun.mockResolvedValue({ status: "success", data: { run: { ...RUN, state: "applied" }, receipt: { signedBy: "admin-1" } } });
    await render(<MigrationCenter />);
    await openRun();

    expect(text()).toMatch(/apply gate open/i);
    const signerInput = container!.querySelector<HTMLInputElement>("#mg-signer")!;
    expect(signerInput).toBeTruthy();
    expect(signerInput.value).toBe(""); // typed, never pre-filled

    await act(async () => {
      setValue(signerInput, "Jordan Lee");
    });
    const form = signerInput.closest("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    expect(applyMigrationRun).toHaveBeenCalledWith("run-1", "Jordan Lee");
    expect(text()).toContain("Receipt");
  });
});

describe("MigrationCenter — global states", () => {
  it("renders NotEnabledState honestly when the tenant hasn't cut over", async () => {
    listMigrationRuns.mockResolvedValue({
      status: "error",
      error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "not enabled", ref: "x" },
    });
    await render(<MigrationCenter />);
    expect(text()).toMatch(/canonical iep plane not enabled/i);
  });
});
