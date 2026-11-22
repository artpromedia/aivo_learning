// @vitest-environment jsdom
/**
 * W5 §6.12 documents & history — ships exactly the family-readable slices
 * (active version + parent-package download, notices, meetings, full consent
 * record) and says honestly what is absent (older versions, signature
 * record) instead of faking rows for them.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { CanonicalFamilyOverview, ConsentWire } from "@/lib/api/iepCanonical";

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

import { FamilyDocumentsHistory } from "./FamilyDocumentsHistory";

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

const overview: CanonicalFamilyOverview = {
  learnerId: "l1",
  learnerName: "Jordan Mills",
  version: { id: "v3", versionNumber: 3, effectiveStart: "2026-09-08", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [
    { id: "n1", noticeType: "prior_written_notice", deliveryState: "delivered", issuedAt: "2026-08-12T00:00:00Z" },
    { id: "n2", noticeType: "meeting_notice", deliveryState: "draft", issuedAt: null },
  ],
  meetings: [
    { id: "m1", planId: "p1", meetingType: "annual_review", status: "held", agreedTime: "2026-03-12T15:30:00Z", purpose: "Annual review" },
  ],
};

const consentBase: Omit<ConsentWire, "id" | "kind" | "state"> = {
  learnerId: "l1",
  planId: "p1",
  consentText: "text",
  requestedAt: "2026-08-01T00:00:00Z",
  decidedAt: null,
  decidedByPersonId: null,
  decisionMethod: null,
  revokedAt: null,
  revocationReason: null,
  language: "en",
};

describe("FamilyDocumentsHistory — family-readable slices only", () => {
  it("renders the active plan row with its real download, released notices only (filtering out drafts), and meeting history", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(overview));
    api.listConsents.mockResolvedValue(ok([]));
    await render(<FamilyDocumentsHistory learnerId="l1" />);

    expect(text()).toContain("IEP — version 3");
    expect(text()).toContain("Active");
    const download = Array.from(container!.querySelectorAll("button")).find((b) => b.textContent === "Download");
    expect(download).toBeTruthy();

    // Released notice renders with plain-language "Received"; draft notice NEVER renders.
    expect(text()).toContain("Notice about a proposed or refused change (PWN)");
    expect(text()).toContain("Received");
    expect(text()).not.toContain("Meeting notice");
    expect(text()).not.toContain("Being prepared — not sent yet");

    expect(text()).toContain("Annual review");
    expect(text()).toContain("Held");
  });

  it("explains delivery_failed notices clearly while keeping them available", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...overview,
        notices: [
          { id: "n-fail", noticeType: "prior_written_notice", deliveryState: "delivery_failed", issuedAt: "2026-08-12T00:00:00Z" },
        ],
      }),
    );
    api.listConsents.mockResolvedValue(ok([]));
    await render(<FamilyDocumentsHistory learnerId="l1" />);

    expect(container!.querySelector('[data-delivery-failed-note="n-fail"]')).toBeTruthy();
    expect(text()).toContain("official notice was issued by the school and is still available here despite a channel delivery failure");
  });

  it("renders lapsed plan as 'Lapsed / Expired' (never 'Active') and renders scheduledVersion separately", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...overview,
        planStatus: "lapsed",
        version: { id: "v3", versionNumber: 3, effectiveStart: "2025-09-01", effectiveEnd: "2026-08-31" },
        scheduledVersion: { id: "v4", versionNumber: 4, effectiveStart: "2026-10-01" },
      }),
    );
    api.listConsents.mockResolvedValue(ok([]));
    await render(<FamilyDocumentsHistory learnerId="l1" />);

    expect(text()).toContain("Lapsed / Expired");
    expect(text()).not.toContain("Active");
    expect(container!.querySelector('[data-scheduled-version="v4"]')).toBeTruthy();
    expect(text()).toContain("Upcoming scheduled");
  });

  it("says honestly what this view does not carry (older versions, signature record) instead of inventing rows", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(overview));
    api.listConsents.mockResolvedValue(ok([]));
    await render(<FamilyDocumentsHistory learnerId="l1" />);
    expect(text()).toContain("Older plan versions and the signature record aren't shown on this page yet");
    // No fabricated superseded-version row.
    expect(text()).not.toContain("IEP — version 2");
  });

  it("renders the full consent record with dates; a pending consent links into the consent center with Action needed", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(overview));
    api.listConsents.mockResolvedValue(
      ok([
        { ...consentBase, id: "c1", kind: "initial_services", state: "granted", decidedAt: "2026-08-03T00:00:00Z" },
        { ...consentBase, id: "c2", kind: "amendment", state: "pending" },
      ] as ConsentWire[]),
    );
    await render(<FamilyDocumentsHistory learnerId="l1" />);
    expect(text()).toContain("Consent to begin services");
    expect(text()).toContain("Consent given");
    expect(text()).toContain("Consent for a plan change");
    expect(text()).toContain("Action needed");
    expect(text()).toContain("Waiting for your decision");
    const cta = Array.from(container!.querySelectorAll("a")).find(
      (a) => a.textContent === "Decide in the consent center",
    );
    expect(cta?.getAttribute("href")).toBe("/family/l1/iep");
  });

  it("no active version → honest empty plan section while the rest still renders", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok({ ...overview, version: null }));
    api.listConsents.mockResolvedValue(ok([]));
    await render(<FamilyDocumentsHistory learnerId="l1" />);
    expect(text()).toContain("No active plan version yet");
    expect(text()).toContain("Notices sent to you");
    expect(text()).toContain("Meetings");
  });
});
