// @vitest-environment jsdom
/**
 * TeacherHome (`/staff/teacher`, W4 §4.2) + ProviderHome (`/staff/provider`,
 * W4 §4.3) — composition over the REAL reads each home is built on:
 *   - TeacherHome: `api.listStudentsForTeacher()` (the same read as
 *     `/teacher/iep`), KPI counts derived only from the returned roster.
 *   - ProviderHome: `getProviderServices()` (the same read as
 *     `/providers/me/services`), per-session delivered-vs-prescribed only.
 *   - Error reads render truthful error states; no count is ever invented.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { RosterStudent } from "@/lib/contracts/types";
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

const listStudentsForTeacher = vi.fn();
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listStudentsForTeacher: (...a: unknown[]) => listStudentsForTeacher(...a),
    // ProviderHome resolves learner names one getLearner read at a time.
    getLearner: vi.fn().mockResolvedValue({ status: "success", data: { firstName: "Jordan", lastName: "Mills" } }),
  };
});

const getProviderServices = vi.fn();
vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getProviderServices: (...a: unknown[]) => getProviderServices(...a),
  };
});

import { TeacherHome } from "./TeacherHome";
import { ProviderHome } from "./ProviderHome";

const ROSTER: RosterStudent[] = [
  { id: "s1", name: "Jordan Mills", initials: "JM", avatarColor: "#7C3AED", focus: "Reading fluency", hasIep: true, masteryPct: 60, masteryLevel: "developing" as RosterStudent["masteryLevel"], lastActive: "2h ago", flag: { note: "Below 40% mastery", tag: "attention", tone: "warn" } },
  { id: "s2", name: "Priya Tan", initials: "PT", avatarColor: "#0891B2", focus: "Written expression", hasIep: false, masteryPct: 82, masteryLevel: "strong" as RosterStudent["masteryLevel"], lastActive: "1d ago" },
];

const L1 = "11111111-1111-1111-1111-111111111111";
const PROVIDER_DATA: ProviderServicesWire = {
  prescriptions: [
    {
      id: "rx1", tenantId: "t1", learnerId: L1, planId: "p1", versionId: "v1",
      serviceType: "Speech therapy", category: "related_service", providerRole: "slp", providerId: "me",
      frequencyCount: 2, frequencyPeriod: "weekly", sessionMinutes: 30, location: "school",
      groupSize: "individual", startDate: "2026-01-01", endDate: "2026-12-31", goalIds: [],
    },
  ],
  sessions: [
    {
      id: "d1", tenantId: "t1", learnerId: L1, planId: "p1", versionId: "v1",
      servicePrescriptionId: "rx1", providerId: "me", supervisorId: null,
      scheduledFor: "2026-08-24T09:00:00Z", outcome: "delivered", deliveredMinutes: 30,
      learnerAttended: true, providerAttended: true, cancellationReason: null,
      makeupRequired: false, makeupOfDeliveryId: null, note: null, goalIds: [], sourceEventId: "e1",
      createdAt: "2026-08-24T09:35:00Z",
    },
  ],
  makeupLedger: [
    {
      id: "d2", tenantId: "t1", learnerId: L1, planId: "p1", versionId: "v1",
      servicePrescriptionId: "rx1", providerId: "me", supervisorId: null,
      scheduledFor: "2026-08-18T09:00:00Z", outcome: "missed_provider_cancelled", deliveredMinutes: 0,
      learnerAttended: false, providerAttended: false, cancellationReason: "provider ill",
      makeupRequired: true, makeupOfDeliveryId: null, note: null, goalIds: [], sourceEventId: "e2",
      createdAt: "2026-08-18T10:00:00Z",
    },
  ],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  listStudentsForTeacher.mockReset();
  getProviderServices.mockReset();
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

describe("TeacherHome — composes the real /teacher/iep roster read", () => {
  it("derives every KPI from the returned roster and deep-links each learner's IEP record", async () => {
    listStudentsForTeacher.mockResolvedValue({ status: "success", data: ROSTER });
    await render(<TeacherHome />);
    expect(container!.querySelector("h1")?.textContent).toBe("Teacher home");
    expect(text()).toContain("1 learners with IEP roles across your 2-learner roster");
    expect(container!.querySelector('a[aria-label^="Learners with IEP roles: 1"]')).toBeTruthy();
    expect(container!.querySelector('a[aria-label^="On your roster: 2"]')).toBeTruthy();
    expect(container!.querySelector('a[aria-label^="Flagged by the roster feed: 1"]')).toBeTruthy();
    // Row for the IEP learner links the record; the no-IEP learner links create.
    expect(container!.querySelector('a[href="/learners/s1/iep"]')).toBeTruthy();
    expect(container!.querySelector('a[href="/learners/s2/iep/create"]')).toBeTruthy();
    // The service's own flag renders verbatim — never a client-invented one.
    expect(text()).toContain("Below 40% mastery");
    // Cross-link to the untouched authoring/import workspace.
    expect(container!.querySelector('a[href="/teacher/iep"]')).toBeTruthy();
  });

  it("a confirmed-empty roster renders the empty state under its stable id", async () => {
    listStudentsForTeacher.mockResolvedValue({ status: "success", data: [] });
    await render(<TeacherHome />);
    const empty = container!.querySelector('[data-testid="staff-teacher-roster-empty"]');
    expect(empty?.getAttribute("data-state")).toBe("empty");
    expect(empty?.textContent).toContain("No learners on your roster yet");
  });

  it("a failed roster read renders the truthful error state, not an empty roster", async () => {
    listStudentsForTeacher.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "family-svc down" } });
    await render(<TeacherHome />);
    expect(text()).toContain("Could not load your roster");
    // The shared ErrorState's own reviewed, localized body. It used to be
    // OVERRIDDEN by the service's message, so a teacher was shown the string
    // "family-svc down" — an internal service name, in English, as product
    // copy. The failure is still reported; only the wording changed.
    expect(text()).toContain('We couldn’t load this right now. Your data is safe — please try again.');
    expect(text()).not.toContain("family-svc");
    expect(text()).not.toMatch(/no learners on your roster/i);
    expect(container!.querySelector('[data-testid="staff-teacher-roster-empty"]')).toBeNull();
  });
});

describe("ProviderHome — composes the real /providers/me/services read", () => {
  it("derives KPIs from the wire (sessions, summed minutes, make-up ledger) and shows per-session delivered vs prescribed", async () => {
    getProviderServices.mockResolvedValue({ status: "success", data: PROVIDER_DATA });
    await render(<ProviderHome />);
    expect(container!.querySelector("h1")?.textContent).toBe("Provider home");
    expect(container!.querySelector('a[aria-label^="Sessions logged this week: 1"]')).toBeTruthy();
    expect(container!.querySelector('a[aria-label^="Minutes logged this week: 30"]')).toBeTruthy();
    expect(container!.querySelector('a[aria-label^="Make-up sessions owed: 1"]')).toBeTruthy();
    expect(text()).toContain("30 min delivered of 30 min prescribed");
    expect(text()).toContain("Make-up owed");
    // The one write CTA is a real link to the workspace form — no duplicated form here.
    expect(container!.querySelector('a[href="/providers/me/services"]')).toBeTruthy();
    expect(container!.querySelector("form")).toBeNull();
    // No fee/billing figure anywhere (wire carries none).
    expect(text()).not.toMatch(/\$\d/);
  });

  it("a failed services read renders the truthful error state", async () => {
    getProviderServices.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "iep-svc down" } });
    await render(<ProviderHome />);
    expect(text()).toContain("Could not load your services");
    expect(text()).toContain('We couldn’t load this right now. Your data is safe — please try again.');
    expect(text()).not.toContain("iep-svc");
  });

  it("IEP_CANONICAL_NOT_ENABLED renders the honest not-enabled state", async () => {
    getProviderServices.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "off" } });
    await render(<ProviderHome />);
    expect(text()).toMatch(/isn't turned on here yet/i);
  });

  it("renders upcoming scheduled prescriptions separately and handles 403/401/410 distinctly", async () => {
    getProviderServices.mockResolvedValueOnce({
      status: "success",
      data: {
        ...PROVIDER_DATA,
        prescriptions: [
          ...PROVIDER_DATA.prescriptions,
          {
            ...PROVIDER_DATA.prescriptions[0],
            id: "rx-sched",
            appliesFromScheduledVersion: true,
            serviceType: "Speech therapy (updated)",
            startDate: "2027-02-01",
            endDate: "2027-12-31",
          },
        ],
      },
    });
    await render(<ProviderHome />);
    expect(text()).toContain("Upcoming scheduled prescriptions");
    expect(text()).toContain("Speech therapy (updated)");
    expect(text()).toContain("2027-02-01 – 2027-12-31");
    if (root) act(() => root!.unmount());

    getProviderServices.mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<ProviderHome />);
    expect(text()).toMatch(/don't have access to provider services/i);
    if (root) act(() => root!.unmount());

    getProviderServices.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<ProviderHome />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getProviderServices.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Retired" } });
    await render(<ProviderHome />);
    expect(text()).toMatch(/retired/i);
  });
});
