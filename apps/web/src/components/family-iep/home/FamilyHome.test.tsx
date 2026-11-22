// @vitest-environment jsdom
/**
 * W5 family home — composition tests: every home "state" must derive from a
 * REAL field of the mocked family-overview payload (see familyHomeState.ts
 * for the wire→state contract), the error state must be truthful (a real
 * ErrorState with retry, never a blank or a fake success), and no numeric
 * progress is ever invented around the server's worded strings.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { CanonicalFamilyOverview } from "@/lib/api/iepCanonical";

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
    useLocale: () => "en",
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
    <a href={href} {...(rest as object)}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  getCanonicalFamilyOverview: vi.fn(),
  listConsents: vi.fn(),
}));

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getCanonicalFamilyOverview: api.getCanonicalFamilyOverview,
    listConsents: api.listConsents,
    createAgentSession: vi.fn(async () => ({ status: "error", error: { code: "TEST", message: "not under test" } })),
    createAgentTurn: vi.fn(async () => ({ status: "error", error: { code: "TEST", message: "not under test" } })),
  };
});

import { FamilyHome } from "./FamilyHome";
import { isNoPlanError, upcomingMeeting } from "./familyHomeState";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});
async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
  });
}
const text = () => container!.textContent ?? "";
const ok = <T,>(data: T) => ({ status: "success" as const, data });
const err = (code: string, message: string, ref?: string) => ({
  status: "error" as const,
  error: { code, message, ref },
});

const activeOverview: CanonicalFamilyOverview = {
  learnerId: "l1",
  learnerName: "Jordan Mills",
  version: { id: "v3", versionNumber: 3, effectiveStart: "2026-09-08", effectiveEnd: null },
  goals: [
    { id: "g1", statement: "Read grade-level text with fluency", domain: "reading", progress: "on track" },
    {
      id: "g2",
      statement: "Write a structured paragraph",
      domain: "written_expression",
      progress: "not enough data has been collected yet to say",
    },
  ],
  consentsPending: [],
  notices: [],
  meetings: [],
};

describe("FamilyHome — states derive only from real overview fields", () => {
  it("active version + no pending consents → 'nothing needed' home with journey at 'Signed and active'", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(activeOverview));
    await render(<FamilyHome learnerId="l1" />);

    expect(text()).toContain("Jordan Mills's IEP");
    expect(text()).toContain("Nothing here needs a decision right now");
    expect(text()).toContain("Version 3 of the plan is active");
    // Journey placement comes from `version !== null`, nothing else.
    const step3 = container!.querySelector('[data-journey-step="3"]');
    expect(step3?.getAttribute("data-state")).toBe("current");
    // No consent CTA when consentsPending is empty.
    expect(text()).not.toContain("Review and decide");
  });

  it("renders the server's WORDED progress verbatim — including the honest insufficient-data wording — and invents no numbers", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(activeOverview));
    await render(<FamilyHome learnerId="l1" />);
    expect(text()).toContain("on track");
    expect(text()).toContain("not enough data has been collected yet to say");
    // The prototype's fabricated metrics must never appear.
    expect(text()).not.toMatch(/words\s*\/?\s*min/i);
  });

  it("pending consents (real consentsPending rows) → consent-needed card with kind, date and a CTA into the consent center", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...activeOverview,
        consentsPending: [{ id: "c1", kind: "initial_services", requestedAt: "2026-08-20T00:00:00Z" }],
      }),
    );
    await render(<FamilyHome learnerId="l1" />);
    expect(text()).toContain("A consent decision is waiting for you");
    expect(text()).toContain("Consent to begin services");
    const cta = Array.from(container!.querySelectorAll("a")).find((a) => a.textContent === "Review and decide");
    expect(cta?.getAttribute("href")).toBe("/family/l1/iep");
  });

  it("version === null → honest 'being prepared' home: no claimed sub-step, no goals, no agent entry (it needs an active version)", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok({ ...activeOverview, version: null, goals: [] }));
    await render(<FamilyHome learnerId="l1" />);
    const step2 = container!.querySelector('[data-journey-step="2"]');
    expect(step2?.getAttribute("data-state")).toBe("current");
    expect(text()).toContain("we can't show exactly which step the team is on");
    expect(text()).not.toContain("The goals, in plain language");
    expect(text()).not.toContain("Ask about this plan");
  });

  it("overview 404 (no sped_iep_plans row) → the no-plan STATE, not an error screen", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(err("SVC_404", "Not found", "AIVO-IEP-CANONICAL-404"));
    await render(<FamilyHome learnerId="l1" />);
    expect(text()).toContain("No IEP with us yet");
    expect(text()).not.toContain("We couldn't load the plan");
    const step1 = container!.querySelector('[data-journey-step="1"]');
    expect(step1?.getAttribute("data-state")).toBe("current");
  });

  it("any other error → truthful ErrorState with a working retry", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(err("SVC_500", "boom", "AIVO-IEP-CANONICAL-500"));
    await render(<FamilyHome learnerId="l1" />);
    expect(text()).toContain("We couldn't load the plan");
    expect(container!.querySelector('[role="alert"]')).toBeTruthy();
    const retry = Array.from(container!.querySelectorAll("button")).find((b) => /try again/i.test(b.textContent ?? ""));
    expect(retry).toBeTruthy();
    await act(async () => {
      retry!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(api.getCanonicalFamilyOverview).toHaveBeenCalledTimes(2);
  });

  it("meeting card renders ONLY for a real future agreedTime; held/past meetings never fabricate a 'next meeting'", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...activeOverview,
        meetings: [
          { id: "m1", planId: "p1", meetingType: "annual_review", status: "scheduled", agreedTime: "2099-09-03T15:30:00Z", purpose: "Annual review" },
          { id: "m0", planId: "p1", meetingType: "amendment", status: "held", agreedTime: "2020-01-01T15:30:00Z", purpose: "Old" },
        ],
      }),
    );
    await render(<FamilyHome learnerId="l1" />);
    expect(text()).toContain("Next meeting");
    expect(text()).toContain("Annual review");
    expect(text()).toContain("2099");

    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...activeOverview,
        meetings: [
          { id: "m0", planId: "p1", meetingType: "amendment", status: "held", agreedTime: "2020-01-01T15:30:00Z", purpose: "Old" },
        ],
      }),
    );
    await render(<FamilyHome learnerId="l2" />);
    expect(text()).not.toContain("Next meeting");
  });

  it("goal rows link to the goal explanation route", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(activeOverview));
    await render(<FamilyHome learnerId="l1" />);
    const link = Array.from(container!.querySelectorAll("a")).find((a) =>
      (a.textContent ?? "").includes("Read grade-level text with fluency"),
    );
    expect(link?.getAttribute("href")).toBe("/family/l1/goals/g1");
  });

  it("planStatus === 'lapsed' never labels the plan 'Active' or 'Signed and active' while still showing the plan record", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...activeOverview,
        planStatus: "lapsed",
        version: { id: "v3", versionNumber: 3, effectiveStart: "2025-09-01", effectiveEnd: "2026-08-31" },
      }),
    );
    await render(<FamilyHome learnerId="l1" />);
    expect(text()).toContain("Plan lapsed / expired");
    expect(text()).not.toContain("Signed and active");
    expect(text()).not.toContain("Version 3 of the plan is active");
    // Plan record (goals) remains visible for reference.
    expect(text()).toContain("Read grade-level text with fluency");
  });

  it("distinguishes scheduled_only and in_force + scheduledVersion with effectiveStart shown separately", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...activeOverview,
        planStatus: "scheduled_only",
        version: null,
        scheduledVersion: { id: "v4", versionNumber: 4, effectiveStart: "2027-01-15" },
        goals: [],
      }),
    );
    await render(<FamilyHome learnerId="l1" />);
    expect(text()).toContain("Upcoming agreed plan — Version 4");
    expect(text()).toContain("2027");
    expect(text()).not.toContain("Signed and active");

    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...activeOverview,
        planStatus: "in_force",
        scheduledVersion: { id: "v4", versionNumber: 4, effectiveStart: "2027-01-15" },
      }),
    );
    await render(<FamilyHome learnerId="l1" />);
    expect(text()).toContain("Version 3 of the plan is active");
    expect(text()).toContain("Upcoming scheduled replacement — Version 4");
    expect(container!.querySelector('[data-scheduled-version="v4"]')).toBeTruthy();
  });

  it("displays goal snapshotAsOf, latestObservationAt, stale indicator, and 'No released progress yet'", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...activeOverview,
        goals: [
          {
            id: "g1",
            statement: "Read grade-level text with fluency",
            domain: "reading",
            progress: "on track",
            snapshotAsOf: "2026-09-10T00:00:00Z",
            latestObservationAt: "2026-09-25T00:00:00Z",
            snapshotStale: true,
          },
          {
            id: "g2",
            statement: "Write a structured paragraph",
            domain: "written_expression",
            progress: "no progress data has been recorded yet",
            snapshotAsOf: null,
            latestObservationAt: null,
            snapshotStale: false,
          },
        ],
      }),
    );
    await render(<FamilyHome learnerId="l1" />);
    expect(container!.querySelector('[data-snapshot-as-of="2026-09-10T00:00:00Z"]')).toBeTruthy();
    expect(container!.querySelector('[data-latest-observation-at="2026-09-25T00:00:00Z"]')).toBeTruthy();
    expect(container!.querySelector('[data-snapshot-stale="true"]')).toBeTruthy();
    expect(text()).toContain("No released progress yet");
  });

  it("displays downloaded copy contentHash and redacted receipt ID after downloading parent package", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(activeOverview));
    const origFetch = globalThis.fetch;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:test");
    URL.revokeObjectURL = vi.fn();
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({
        "content-type": "application/json",
        "x-iep-content-hash": "sha256-deadbeef1234567890",
        "x-export-receipt-id": "rcpt-1234567890-abcd",
      }),
      text: async () => JSON.stringify({ activeVersion: { contentHash: "sha256-deadbeef1234567890" }, receiptId: "rcpt-1234567890-abcd" }),
    })) as unknown as typeof fetch;

    try {
      await render(<FamilyHome learnerId="l1" />);
      const downloadBtn = Array.from(container!.querySelectorAll("button")).find((b) =>
        (b.textContent ?? "").includes("Download your records"),
      );
      expect(downloadBtn).toBeTruthy();
      await act(async () => {
        downloadBtn!.click();
      });
      expect(text()).toContain("sha256-deadbeef1234567890");
      expect(text()).toContain("rcpt…abcd");
      expect(text()).not.toContain("rcpt-1234567890-abcd");
    } finally {
      globalThis.fetch = origFetch;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it("distinguishes 401 session expired, 403 access revoked, and 503 service unavailable", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(err("SVC_401", "Unauthorized", "AIVO-IEP-CANONICAL-401"));
    await render(<FamilyHome learnerId="l1" />);
    expect(container!.querySelector('[data-error-kind="session-expired"]')).toBeTruthy();
    expect(text()).toContain("Sign in again");

    api.getCanonicalFamilyOverview.mockResolvedValue(err("SVC_403", "Forbidden", "AIVO-IEP-CANONICAL-403"));
    await render(<FamilyHome learnerId="l1" />);
    expect(container!.querySelector('[data-error-kind="access-denied"]')).toBeTruthy();
    expect(text()).toContain("Access not permitted");

    api.getCanonicalFamilyOverview.mockResolvedValue(err("SERVICE_UNREACHABLE", "Down", "AIVO-IEP-CANONICAL-503"));
    await render(<FamilyHome learnerId="l1" />);
    expect(container!.querySelector('[data-error-kind="service-unavailable"]')).toBeTruthy();
    expect(text()).toContain("Service temporarily unavailable");
  });
});

describe("familyHomeState pure derivations", () => {
  it("isNoPlanError matches only the overview's 404 shape", () => {
    expect(isNoPlanError({ code: "SVC_404" })).toBe(true);
    expect(isNoPlanError({ code: "X", ref: "AIVO-IEP-CANONICAL-404" })).toBe(true);
    expect(isNoPlanError({ code: "SVC_500" })).toBe(false);
    expect(isNoPlanError(undefined)).toBe(false);
  });

  it("upcomingMeeting: no agreedTime / cancelled / held never count; earliest future wins", () => {
    const mk = (id: string, status: string, agreedTime: string | null) => ({
      id,
      planId: "p1",
      meetingType: "annual_review",
      status,
      agreedTime,
      purpose: "",
    });
    const now = new Date("2026-08-25T00:00:00Z");
    expect(upcomingMeeting([mk("a", "proposed", null)], now)).toBeNull();
    expect(upcomingMeeting([mk("a", "cancelled", "2099-01-01T00:00:00Z")], now)).toBeNull();
    expect(upcomingMeeting([mk("a", "held", "2099-01-01T00:00:00Z")], now)).toBeNull();
    const first = mk("first", "scheduled", "2026-09-01T00:00:00Z");
    const later = mk("later", "scheduled", "2026-10-01T00:00:00Z");
    expect(upcomingMeeting([later, first], now)?.id).toBe("first");
  });
});
