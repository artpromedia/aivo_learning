// @vitest-environment jsdom
/**
 * ProviderWorkspace — truthfulness invariants:
 *   1. NO-BILLING-AMOUNTS: no dollar sign, fee, or cost figure ever renders.
 *   2. Missed-learner-absent vs missed-provider-cancelled render as
 *      DISTINCT chips/copy — never merged into one "missed" bucket.
 *   3. A logged provider-cancelled session's make-up obligation is read
 *      back from the SERVER response, not inferred from the form.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ProviderServicesWire } from "@/lib/api/iepCanonical";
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

const getProviderServices = vi.fn();
const logServiceDelivery = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getProviderServices: (...a: unknown[]) => getProviderServices(...a),
    logServiceDelivery: (...a: unknown[]) => logServiceDelivery(...a),
  };
});

const L1 = "11111111-1111-1111-1111-111111111111";
const L2 = "22222222-2222-2222-2222-222222222222";

// Client-side learner-name resolution (CaregiverScope/TherapistScope pattern) is exercised in its own
// unit tests; here it is stubbed so ProviderWorkspace's own rendering logic — never the truncated id,
// always the real name or the localized fallback — is what's under test.
const NAMES: Record<string, string> = { [L1]: "Priya Nair" };
vi.mock("@/lib/api/useLearnerNames", () => ({
  useLearnerNames: () => (learnerId: string) => NAMES[learnerId] ?? null,
}));

import { ProviderWorkspace } from "./ProviderWorkspace";
const RX1 = "rx-1";
const RX2 = "rx-2";

const DATA: ProviderServicesWire = {
  prescriptions: [
    {
      id: RX1, tenantId: "t1", learnerId: L1, planId: "p1", versionId: "v1",
      serviceType: "Speech therapy", category: "related_service", providerRole: "slp", providerId: "me",
      frequencyCount: 2, frequencyPeriod: "weekly", sessionMinutes: 30, location: "resource room",
      groupSize: "individual", startDate: "2026-01-01", endDate: "2026-06-01", goalIds: [],
    },
    {
      id: RX2, tenantId: "t1", learnerId: L2, planId: "p2", versionId: "v2",
      serviceType: "Occupational therapy", category: "related_service", providerRole: "ot", providerId: "me",
      frequencyCount: 1, frequencyPeriod: "weekly", sessionMinutes: 45, location: "OT room",
      groupSize: "individual", startDate: "2026-01-01", endDate: "2026-06-01", goalIds: [],
    },
  ],
  sessions: [
    {
      id: "d1", tenantId: "t1", learnerId: L1, planId: "p1", versionId: "v1", servicePrescriptionId: RX1,
      providerId: "me", supervisorId: null, scheduledFor: "2026-08-10T14:00:00Z", outcome: "missed_learner_absent",
      deliveredMinutes: 0, learnerAttended: false, providerAttended: true, cancellationReason: "learner sick",
      makeupRequired: false, makeupOfDeliveryId: null, note: null, goalIds: [], sourceEventId: "e1", createdAt: "2026-08-10T14:00:00Z",
    },
    {
      id: "d2", tenantId: "t1", learnerId: L2, planId: "p2", versionId: "v2", servicePrescriptionId: RX2,
      providerId: "me", supervisorId: null, scheduledFor: "2026-08-11T14:00:00Z", outcome: "missed_provider_cancelled",
      deliveredMinutes: 0, learnerAttended: true, providerAttended: false, cancellationReason: "provider illness",
      makeupRequired: true, makeupOfDeliveryId: null, note: null, goalIds: [], sourceEventId: "e2", createdAt: "2026-08-11T14:00:00Z",
    },
  ],
  makeupLedger: [
    {
      id: "d2", tenantId: "t1", learnerId: L2, planId: "p2", versionId: "v2", servicePrescriptionId: RX2,
      providerId: "me", supervisorId: null, scheduledFor: "2026-08-11T14:00:00Z", outcome: "missed_provider_cancelled",
      deliveredMinutes: 0, learnerAttended: true, providerAttended: false, cancellationReason: "provider illness",
      makeupRequired: true, makeupOfDeliveryId: null, note: null, goalIds: [], sourceEventId: "e2", createdAt: "2026-08-11T14:00:00Z",
    },
  ],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getProviderServices.mockReset();
  logServiceDelivery.mockReset();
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
function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function setSelectValue(el: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("ProviderWorkspace — rendering", () => {
  beforeEach(() => {
    getProviderServices.mockResolvedValue({ status: "success", data: DATA });
  });

  it("NO-BILLING-AMOUNTS: never renders a dollar figure and states plainly that no fee schedule exists", async () => {
    await render(<ProviderWorkspace />);
    expect(text()).not.toMatch(/\$\d/);
    expect(text()).toMatch(/no fee schedule exists/i);
  });

  it("lists assigned learners derived from prescriptions", async () => {
    await render(<ProviderWorkspace />);
    expect(text()).toContain("Your assigned learners (2)");
    expect(text()).toContain("Speech therapy");
    expect(text()).toContain("Occupational therapy");
  });

  it("renders the real learner name — never a truncated id — falling back to the localized placeholder when unresolved", async () => {
    await render(<ProviderWorkspace />);
    expect(text()).toContain("Priya Nair");
    expect(text()).toContain(enMessages.iep.canonical.nameUnavailable);
    expect(text()).not.toContain(L1.slice(0, 8));
    expect(text()).not.toContain(L2.slice(0, 8));
  });

  it("renders missed-learner-absent and missed-provider-cancelled as DISTINCT chips, never merged", async () => {
    await render(<ProviderWorkspace />);
    expect(text()).toContain("Missed — learner absent");
    expect(text()).toContain("Missed — provider cancelled");
  });

  it("shows delivered-vs-prescribed minutes per session, not a blended score", async () => {
    await render(<ProviderWorkspace />);
    expect(text()).toContain("Delivered 0 min of 30 prescribed");
    expect(text()).toContain("Delivered 0 min of 45 prescribed");
  });

  it("renders the make-up ledger with real owed entries, distinct from delivered sessions", async () => {
    await render(<ProviderWorkspace />);
    expect(text()).toContain("Make-up ledger (1 owed)");
    expect(text()).toContain("Owed");
  });
});

describe("ProviderWorkspace — log session flow", () => {
  beforeEach(() => {
    getProviderServices.mockResolvedValue({ status: "success", data: DATA });
  });

  it("a provider-cancelled log reads the make-up obligation back from the SERVER response, not the form", async () => {
    logServiceDelivery.mockResolvedValue({
      status: "success",
      data: { ...DATA.sessions[1], id: "d3", makeupRequired: true },
    });
    await render(<ProviderWorkspace />);

    const rx = container!.querySelector<HTMLSelectElement>("#pw-rx")!;
    const scheduled = container!.querySelector<HTMLInputElement>("#pw-scheduled")!;
    const outcome = container!.querySelector<HTMLSelectElement>("#pw-outcome")!;
    await act(async () => {
      setSelectValue(rx, RX1);
      setInputValue(scheduled, "2026-08-12T09:00");
      setSelectValue(outcome, "missed_provider_cancelled");
    });

    const form = container!.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    expect(logServiceDelivery).toHaveBeenCalledWith(
      expect.objectContaining({ servicePrescriptionId: RX1, outcome: "missed_provider_cancelled" }),
    );
    expect(text()).toMatch(/make-up session is now owed/i);
  });

  it("a failed log surfaces the server's own error message", async () => {
    logServiceDelivery.mockResolvedValue({ status: "error", error: { code: "SVC_404", message: "Not found" } });
    await render(<ProviderWorkspace />);

    const rx = container!.querySelector<HTMLSelectElement>("#pw-rx")!;
    const scheduled = container!.querySelector<HTMLInputElement>("#pw-scheduled")!;
    await act(async () => {
      setSelectValue(rx, RX1);
      setInputValue(scheduled, "2026-08-12T09:00");
      setInputValue(container!.querySelector<HTMLInputElement>("#pw-minutes")!, "25");
    });
    const form = container!.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    expect(text()).toContain('We couldn’t find this. It may have been moved or removed.');
    // The service's own "Not found" is engineer-facing English and must not
    // reach a provider as product copy.
    expect(text()).not.toContain("Not found");
  });
});

describe("ProviderWorkspace — global states", () => {
  it("renders NotEnabledState honestly when the tenant hasn't cut over", async () => {
    getProviderServices.mockResolvedValue({
      status: "error",
      error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "not enabled", ref: "x" },
    });
    await render(<ProviderWorkspace />);
    expect(text()).toMatch(/isn't turned on here yet/i);
  });

  it("renders an honest empty state with zero prescriptions", async () => {
    getProviderServices.mockResolvedValue({
      status: "success",
      data: { prescriptions: [], sessions: [], makeupLedger: [] },
    });
    await render(<ProviderWorkspace />);
    expect(text()).toMatch(/no prescriptions assigned to you yet/i);
  });

  it("handles 403, 401, and 410 distinctly", async () => {
    getProviderServices.mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<ProviderWorkspace />);
    expect(text()).toMatch(/don't have access to the provider service workspace/i);
    if (root) act(() => root!.unmount());

    getProviderServices.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<ProviderWorkspace />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getProviderServices.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Route retired" } });
    await render(<ProviderWorkspace />);
    expect(text()).toMatch(/retired/i);
  });
});

describe("ProviderWorkspace — scheduled prescriptions, goals, make-up linking, receipt & learner links", () => {
  const RX_SCHED = "rx-sched-1";
  const WITH_SCHEDULED: ProviderServicesWire = {
    ...DATA,
    prescriptions: [
      { ...DATA.prescriptions[0], goalIds: ["goal-a", "goal-b"] },
      DATA.prescriptions[1],
      {
        id: RX_SCHED,
        tenantId: "t1",
        learnerId: L1,
        planId: "p1",
        versionId: "v2-sched",
        appliesFromScheduledVersion: true,
        serviceType: "Speech therapy (intensive)",
        category: "related_service",
        providerRole: "slp",
        providerId: "me",
        frequencyCount: 3,
        frequencyPeriod: "weekly",
        sessionMinutes: 45,
        location: "resource room",
        groupSize: "individual",
        startDate: "2027-01-15",
        endDate: "2027-06-30",
        goalIds: ["goal-a"],
      },
    ],
  };

  it("separates in-force and scheduled prescriptions with dates/badges and links each learner to /learners/:id/iep", async () => {
    getProviderServices.mockResolvedValue({ status: "success", data: WITH_SCHEDULED });
    await render(<ProviderWorkspace />);
    expect(text()).toContain("Current (in force)");
    expect(text()).toContain("Upcoming (scheduled version)");
    expect(text()).toContain("2027-01-15 – 2027-06-30");
    expect(container!.querySelector(`a[href="/learners/${L1}/iep"]`)).toBeTruthy();
    expect(container!.querySelector(`a[href="/learners/${L2}/iep"]`)).toBeTruthy();

    // Selecting a scheduled prescription warns the provider.
    const rx = container!.querySelector<HTMLSelectElement>("#pw-rx")!;
    const optgroups = Array.from(rx.querySelectorAll("optgroup")).map((g) => g.label);
    expect(optgroups.some((l) => /Current \(in-force\)/i.test(l))).toBe(true);
    expect(optgroups.some((l) => /Upcoming \(scheduled version/i.test(l))).toBe(true);
    await act(async () => {
      setSelectValue(rx, RX_SCHED);
    });
    expect(text()).toMatch(/Session logging opens when this version takes effect/i);
  });

  it("submits selected goalIds and makeupOfDeliveryId and renders the server delivery receipt ID", async () => {
    getProviderServices.mockResolvedValue({
      status: "success",
      data: {
        ...WITH_SCHEDULED,
        makeupLedger: [
          ...DATA.makeupLedger,
          {
            id: "deliv-owed-99",
            tenantId: "t1",
            learnerId: L1,
            planId: "p1",
            versionId: "v1",
            servicePrescriptionId: RX1,
            providerId: "me",
            supervisorId: null,
            scheduledFor: "2026-08-05T14:00:00Z",
            outcome: "missed_provider_cancelled",
            deliveredMinutes: 0,
            learnerAttended: true,
            providerAttended: false,
            cancellationReason: "provider illness",
            makeupRequired: true,
            makeupOfDeliveryId: null,
            note: null,
            goalIds: [],
            sourceEventId: "e99",
            createdAt: "2026-08-05T14:00:00Z",
          },
        ],
      },
    });
    logServiceDelivery.mockResolvedValue({
      status: "success",
      data: { ...DATA.sessions[0], id: "deliv-receipt-777", makeupRequired: false, createdAt: "2026-08-12T09:30:00Z" },
    });
    await render(<ProviderWorkspace />);

    const rx = container!.querySelector<HTMLSelectElement>("#pw-rx")!;
    const scheduled = container!.querySelector<HTMLInputElement>("#pw-scheduled")!;
    await act(async () => {
      setSelectValue(rx, RX1);
      setInputValue(scheduled, "2026-08-12T09:00");
      setInputValue(container!.querySelector<HTMLInputElement>("#pw-minutes")!, "25");
    });

    const goalCheckbox = container!.querySelector<HTMLInputElement>('input[type="checkbox"][value="goal-b"]')!;
    expect(goalCheckbox).toBeTruthy();
    const makeupSelect = container!.querySelector<HTMLSelectElement>("#pw-makeup-of")!;
    expect(makeupSelect).toBeTruthy();
    await act(async () => {
      goalCheckbox.click();
      setSelectValue(makeupSelect, "deliv-owed-99");
    });

    const form = container!.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    expect(logServiceDelivery).toHaveBeenCalledWith(
      expect.objectContaining({
        servicePrescriptionId: RX1,
        goalIds: ["goal-b"],
        makeupOfDeliveryId: "deliv-owed-99",
      }),
    );
    expect(text()).toContain("Delivery receipt");
    expect(text()).toContain("deliv-receipt-777");
    // The S12 staging journey finds the receipt by this hook.
    const receipt = container!.querySelector('[data-testid="delivery-receipt"]');
    expect(receipt?.getAttribute("role")).toBe("status");
    expect(receipt?.textContent).toContain("deliv-receipt-777");
  });
});
