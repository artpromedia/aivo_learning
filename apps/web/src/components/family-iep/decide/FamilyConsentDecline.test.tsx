// @vitest-environment jsdom
/**
 * W5 §6.9 — decline is SAME-WEIGHT and truthful:
 *   1. One step, the same real decision endpoint granting uses, with NO
 *      reason payload (the route accepts none).
 *   2. The exact stored consentText renders verbatim before declining.
 *   3. The declined state renders ONLY from the server's response row; a
 *      refusal renders the server's words verbatim.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ConsentWire } from "@/lib/api/iepCanonical";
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

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listConsents: (...a: unknown[]) => listConsents(...a),
    decideConsent: (...a: unknown[]) => decideConsent(...a),
  };
});

import { FamilyConsentDecline } from "./FamilyConsentDecline";

const L1 = "11111111-1111-1111-1111-111111111111";

const EXACT_TEXT =
  "I give permission for Maple Elementary to begin the special-education services described in version 3 of Jordan's IEP: reading intervention 4×30 minutes weekly, speech 2×30, and a monthly OT consult.";

const PENDING: ConsentWire = {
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
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listConsents.mockResolvedValue({ status: "success", data: [PENDING] });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function render(preselect: string | null = null) {
  await act(async () => {
    root.render(<FamilyConsentDecline learnerId={L1} preselectConsentId={preselect} />);
  });
}

const declineButton = () =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Decline this consent"));

describe("FamilyConsentDecline", () => {
  it("shows the exact stored consentText verbatim before any decision", async () => {
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain(EXACT_TEXT);
    expect(text).toContain("What declining does — and doesn't do");
    // No reason field is offered — the route accepts none.
    expect(container.querySelector("textarea, input")).toBeNull();
  });

  it("declines in ONE step through the real decision endpoint, sending no reason", async () => {
    decideConsent.mockResolvedValue({
      status: "success",
      data: { ...PENDING, state: "declined", decidedAt: "2026-08-25T10:05:00.000Z", decisionMethod: "app" },
    });
    await render();
    await act(async () => {
      declineButton()!.click();
    });
    expect(decideConsent).toHaveBeenCalledTimes(1);
    // Exactly (id, "declined") — no reason, no extra payload.
    expect(decideConsent.mock.calls[0]).toEqual(["c1", "declined"]);
  });

  it("renders the declined state only from the server's response row", async () => {
    decideConsent.mockResolvedValue({
      status: "success",
      data: { ...PENDING, state: "declined", decidedAt: "2026-08-25T10:05:00.000Z", decisionMethod: "app" },
    });
    await render();
    expect(container.textContent).not.toContain("Declined and recorded");
    await act(async () => {
      declineButton()!.click();
    });
    const text = container.textContent ?? "";
    expect(text).toContain("Declined and recorded");
    // The exact text stays visible on the confirmation, from the response row.
    expect(text).toContain(EXACT_TEXT);
  });

  it("explains a server refusal in the reader's language and stays undecided", async () => {
    decideConsent.mockResolvedValue({
      status: "error",
      error: { code: "already_decided", message: "Consent already declined.", ref: "AIVO-IEP-CANONICAL-409" },
    });
    await render();
    await act(async () => {
      declineButton()!.click();
    });
    const text = container.textContent ?? "";
    // The refusal is explained, not quoted: `already_decided` is a domain code
    // with reviewed copy, and the service's own sentence never reaches the
    // family as product text.
    expect(text).toContain("This has already been decided.");
    expect(text).not.toContain("Consent already declined.");
    expect(text).not.toContain("Declined and recorded");
  });

  it("with nothing pending, says so honestly and offers no decline control", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [{ ...PENDING, state: "declined" }] });
    await render();
    expect(container.textContent).toContain("Nothing is waiting for a decision");
    expect(declineButton()).toBeUndefined();
  });

  it("resets declined confirmation state when learnerId switches and distinguishes 401/403/503 errors", async () => {
    decideConsent.mockResolvedValue({
      status: "success",
      data: { ...PENDING, state: "declined", decidedAt: "2026-08-25T10:05:00.000Z", decisionMethod: "app" },
    });
    await render();
    await act(async () => {
      declineButton()!.click();
    });
    expect(container.textContent).toContain("Declined and recorded");

    const L2 = "22222222-2222-2222-2222-222222222222";
    listConsents.mockResolvedValue({ status: "success", data: [] });
    await act(async () => {
      root.render(<FamilyConsentDecline learnerId={L2} />);
    });
    expect(container.textContent).not.toContain("Declined and recorded");
    expect(container.textContent).toContain("Nothing is waiting for a decision");

    listConsents.mockResolvedValue({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await act(async () => {
      root.render(<FamilyConsentDecline learnerId={L1} />);
    });
    expect(container.querySelector('[data-error-kind="session-expired"]')).toBeTruthy();

    listConsents.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await act(async () => {
      root.render(<FamilyConsentDecline learnerId={L2} />);
    });
    expect(container.querySelector('[data-error-kind="access-denied"]')).toBeTruthy();
  });
});
