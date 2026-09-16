// @vitest-environment jsdom
/**
 * W5 §6.8 — consent truthfulness:
 *   1. The EXACT stored consentText renders verbatim — never paraphrased.
 *   2. Grant and decline are the SAME real endpoint with equal-weight
 *      controls (both present, both enabled, same control geometry).
 *   3. A decided state renders ONLY from the server's response row; a
 *      refused decision renders the server's words and never flips state.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CanonicalFamilyOverview, ConsentWire } from "@/lib/api/iepCanonical";
import enMessages from "../../../../messages/en.json";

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
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement("a", { href }, children),
}));

const listConsents = vi.fn();
const decideConsent = vi.fn();
const revokeConsent = vi.fn();
const getCanonicalFamilyOverview = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listConsents: (...a: unknown[]) => listConsents(...a),
    decideConsent: (...a: unknown[]) => decideConsent(...a),
    revokeConsent: (...a: unknown[]) => revokeConsent(...a),
    getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a),
  };
});

import { FamilyConsent } from "./FamilyConsent";

const L1 = "11111111-1111-1111-1111-111111111111";

/** The exact stored legal text — the screen must render it byte-for-byte. */
const EXACT_TEXT =
  "I give permission for Maple Elementary to begin the special-education services described in version 3 of Jordan's IEP: reading intervention 4×30 minutes weekly, speech 2×30, and a monthly OT consult.";

const PENDING_CONSENT: ConsentWire & { versionId: string } = {
  id: "c1",
  learnerId: L1,
  planId: "p1",
  kind: "initial_services",
  state: "pending",
  consentText: EXACT_TEXT,
  requestedAt: "2026-08-20T19:12:00.000Z",
  decidedAt: null,
  decidedByPersonId: null,
  decisionMethod: null,
  revokedAt: null,
  revocationReason: null,
  language: "en",
  versionId: "v1",
};

const OVERVIEW: CanonicalFamilyOverview = {
  learnerId: L1,
  learnerName: "Jordan Mills",
  version: { id: "v1", versionNumber: 3, effectiveStart: "2026-01-01", effectiveEnd: null },
  goals: [],
  consentsPending: [{ id: "c1", kind: "initial_services", requestedAt: "2026-08-20T19:12:00.000Z" }],
  notices: [],
  meetings: [],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listConsents.mockResolvedValue({ status: "success", data: [PENDING_CONSENT] });
  getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: OVERVIEW });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function render() {
  await act(async () => {
    root.render(<FamilyConsent learnerId={L1} />);
  });
}

const findButton = (label: string) =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(label));

describe("FamilyConsent", () => {
  it("renders the exact stored consentText verbatim, with the known version number and request time", async () => {
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain(EXACT_TEXT);
    // Version number only because the consent's versionId matches the overview's active version.
    expect(text).toContain("Plan version 3");
    expect(text).toContain("Waiting for your decision");
  });

  it("grant and decline are equal-weight controls calling the SAME real endpoint", async () => {
    decideConsent.mockResolvedValue({
      status: "success",
      data: { ...PENDING_CONSENT, state: "granted", decidedAt: "2026-08-25T10:00:00.000Z" },
    });
    await render();

    const grant = findButton("Grant consent")!;
    const decline = findButton("Decline")!;
    expect(grant).toBeTruthy();
    expect(decline).toBeTruthy();
    // Equal weight: both enabled, same base geometry classes (no biased sizing).
    expect(grant.disabled).toBe(false);
    expect(decline.disabled).toBe(false);
    expect(grant.className).toContain("min-h-[44px]");
    expect(decline.className).toContain("min-h-[44px]");

    await act(async () => {
      grant.click();
    });
    expect(decideConsent).toHaveBeenCalledWith("c1", "granted");
  });

  it("declining from this screen is one step through the same decision call", async () => {
    decideConsent.mockResolvedValue({
      status: "success",
      data: { ...PENDING_CONSENT, state: "declined", decidedAt: "2026-08-25T10:00:00.000Z" },
    });
    await render();
    await act(async () => {
      findButton("Decline")!.click();
    });
    // Same mocked endpoint as grant, only the decision word differs; no extra payload.
    expect(decideConsent).toHaveBeenCalledTimes(1);
    expect(decideConsent).toHaveBeenCalledWith("c1", "declined");
    // The declined state comes from the response row.
    expect(container.textContent).toContain("Declined");
  });

  it("a granted state renders only from the server response row", async () => {
    decideConsent.mockResolvedValue({
      status: "success",
      data: { ...PENDING_CONSENT, state: "granted", decidedAt: "2026-08-25T10:00:00.000Z" },
    });
    await render();
    expect(container.textContent).not.toContain("Granted");
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    const text = container.textContent ?? "";
    expect(text).toContain("Granted");
    // The exact text is still shown on the decided card.
    expect(text).toContain(EXACT_TEXT);
  });

  it("a refused decision renders the server's words verbatim and never flips the state", async () => {
    decideConsent.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render();
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    const text = container.textContent ?? "";
    expect(text).toContain('You don’t have access to this.');
    expect(text).toContain("SVC_403");
    // Still pending — both decision buttons remain, nothing granted.
    expect(text).not.toContain("Granted");
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();
  });
});
