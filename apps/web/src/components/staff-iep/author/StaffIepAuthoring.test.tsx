// @vitest-environment jsdom
/**
 * W4 §6.4 — every canonical authoring refusal iep-svc answers on a save names
 * what is actually blocking the author (its own reviewed copy), never the
 * generic "The save did not go through."
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import en from "../../../../messages/en.json";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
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

vi.mock("../decide/usePlanVersions", () => ({
  usePlanVersions: () => ({
    state: {
      status: "ready",
      plan: { id: "plan-1", learnerId: "l1", lifecycleState: "drafting" },
      versions: [{ id: "v1", versionNumber: 1, state: "draft" }],
    },
    reload: () => {},
  }),
}));

vi.mock("@/lib/api/iepCanonical", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getVersion: () => Promise.resolve({ status: "success", data: { id: "v1", versionNumber: 1, state: "draft", content: {} } }),
}));

const updatePresentLevel = vi.fn();

vi.mock("../decide/canonicalWire", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listVersionPresentLevels: () => Promise.resolve({ status: "success", data: [{ id: "pl1", area: "Reading", narrative: "Reads at grade 2." }] }),
  listVersionGoals: () => Promise.resolve({ status: "success", data: [] }),
  updatePresentLevel: (...a: unknown[]) => updatePresentLevel(...a),
}));

import { StaffIepAuthoring } from "./StaffIepAuthoring";

const refusal = en.staffIep.author.edit.refusal;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function saveRefusedWith(status: number, code: string): Promise<string> {
  updatePresentLevel.mockResolvedValue({ status: "error", error: { code, message: `HTTP ${status} engineer-facing text`, status } });
  await act(async () => {
    root.render(<StaffIepAuthoring learnerId="l1" />);
  });
  const narrative = container.querySelector("textarea") as HTMLTextAreaElement;
  expect(narrative).toBeTruthy();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(narrative, "Reads at grade 3.");
    narrative.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const save = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === en.staffIep.author.edit.presentLevels.save)!;
  await act(async () => {
    save.click();
  });
  expect(updatePresentLevel).toHaveBeenCalledWith("pl1", { area: "Reading", narrative: "Reads at grade 3." });
  const alerts = Array.from(container.querySelectorAll('[role="alert"]')).map((a) => a.textContent ?? "");
  expect(alerts.join(" ")).not.toContain("engineer-facing");
  expect(alerts.join(" ")).not.toContain(en.staffIep.author.edit.saveFailed);
  return alerts.join(" ");
}

describe("StaffIepAuthoring refusal copy", () => {
  it("404 no_plan_head tells the author a school admin or SPED lead must assign a case manager first", async () => {
    const text = await saveRefusedWith(404, "no_plan_head");
    expect(text).toContain(refusal.noPlanHead);
    expect(refusal.noPlanHead).toMatch(/school admin or SPED lead must assign a case manager first/);
  });

  it("409 plan_in_force names the amendment path", async () => {
    expect(await saveRefusedWith(409, "plan_in_force")).toContain(refusal.planInForce);
  });

  it("409 draft_under_review says the draft is with the team", async () => {
    expect(await saveRefusedWith(409, "draft_under_review")).toContain(refusal.underReview);
  });

  it("403 IEP_CAPABILITY_REQUIRED says the author is not authorized", async () => {
    expect(await saveRefusedWith(403, "IEP_CAPABILITY_REQUIRED")).toContain(refusal.notAuthorized);
  });

  it("an unmapped failure still falls back to the screen's own save message", async () => {
    updatePresentLevel.mockResolvedValue({ status: "error", error: { code: "SOMETHING_ELSE", message: "x" } });
    await act(async () => {
      root.render(<StaffIepAuthoring learnerId="l1" />);
    });
    const narrative = container.querySelector("textarea") as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(narrative, "changed");
      narrative.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const save = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === en.staffIep.author.edit.presentLevels.save)!;
    await act(async () => {
      save.click();
    });
    const alerts = Array.from(container.querySelectorAll('[role="alert"]')).map((a) => a.textContent ?? "").join(" ");
    for (const copy of Object.values(refusal)) expect(alerts).not.toContain(copy);
  });

  it("every locale carries the four refusal messages", async () => {
    for (const loc of ["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"]) {
      const m = (await import(`../../../../messages/${loc}.json`)).default as typeof en;
      const r = m.staffIep.author.edit.refusal;
      for (const key of ["noPlanHead", "planInForce", "underReview", "notAuthorized"] as const) {
        expect(typeof r[key] === "string" && r[key].length > 0, `${loc}.${key}`).toBe(true);
      }
    }
  });
});
