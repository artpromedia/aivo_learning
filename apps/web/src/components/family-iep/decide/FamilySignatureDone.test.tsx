// @vitest-environment jsdom
/**
 * W5 §6.11 — confirmation truthfulness: the screen renders ONLY facts from
 * the capture call's server response (who / when / bound-to), and renders
 * the honest "nothing to show" state when no response was handed off —
 * never an invented record.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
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

const getCanonicalFamilyOverview = vi.fn();
const listConsents = vi.fn();
const getFamilySignatureStatus = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a),
    listConsents: (...a: unknown[]) => listConsents(...a),
    getFamilySignatureStatus: (...a: unknown[]) => getFamilySignatureStatus(...a),
  };
});

import { FamilySignatureDone } from "./FamilySignatureDone";
import { signatureHandoffKey } from "./shared";

const L1 = "11111111-1111-1111-1111-111111111111";

const SIGNATURE_ROW = {
  id: "sig1",
  versionId: "v1",
  versionHash: "abc123def4567890abc123def4567890",
  signerPersonId: "guardian-1",
  signerRole: "parent_guardian",
  authorityBasis: "guardian_relationship",
  intent: "agreement",
  consentEstablishing: false,
  signedText: "…",
  signatureKind: "typed",
  typedName: "Tanya Mills",
  signedAt: "2026-08-25T16:41:00.000Z",
  validity: "valid",
  stepUpVerified: false,
};

const PERSISTED_STATUS = {
  versionId: "v1",
  versionNumber: 3,
  versionState: "active",
  contentHash: "abc123def4567890abc123def4567890",
  relationship: "guardian" as const,
  signerRole: "parent_guardian",
  signatureRequired: true,
  signable: false,
  notSignableReason: "already_signed" as const,
  signed: true,
  mySignatures: [
    {
      id: "sig1",
      signerRole: "parent_guardian",
      intent: "agreement",
      signatureKind: "typed",
      consentEstablishing: false,
      signedAt: "2026-08-25T16:41:00.000Z",
      validity: "valid",
      versionHash: "abc123def4567890abc123def4567890",
    },
  ],
  asOf: "2026-08-25T16:45:00.000Z",
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  sessionStorage.clear();
  getCanonicalFamilyOverview.mockResolvedValue({
    status: "success",
    data: {
      learnerId: L1,
      learnerName: "Jordan Mills",
      version: { id: "v1", versionNumber: 3, effectiveStart: "2026-01-01", effectiveEnd: null },
      goals: [],
      consentsPending: [],
      notices: [],
      meetings: [],
    },
  });
  listConsents.mockResolvedValue({ status: "success", data: [] });
  getFamilySignatureStatus.mockResolvedValue({ status: "success", data: PERSISTED_STATUS });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function render() {
  await act(async () => {
    root.render(<FamilySignatureDone learnerId={L1} />);
  });
}

describe("FamilySignatureDone", () => {
  it("re-reads the persisted signature receipt from getFamilySignatureStatus and combines matching handoff typedName", async () => {
    sessionStorage.setItem(
      signatureHandoffKey(L1),
      JSON.stringify({ signature: SIGNATURE_ROW, versionNumber: 3, learnerName: "Jordan Mills" }),
    );
    await render();
    const text = container.textContent ?? "";
    expect(getFamilySignatureStatus).toHaveBeenCalledWith("v1");
    expect(text).toContain("Signed and recorded");
    expect(text).toContain("Tanya Mills");
    expect(text).toContain(new Date(SIGNATURE_ROW.signedAt).toLocaleString());
    expect(text).toContain("abc123def456");
    expect(text).toContain("Version 3");
    expect(text).toContain("Parent / guardian");
    expect(container.querySelector('[data-receipt-confirmed="server"]')).toBeTruthy();
  });

  it("re-reads the persisted signature receipt on refresh even when sessionStorage is empty", async () => {
    await render();
    const text = container.textContent ?? "";
    expect(getFamilySignatureStatus).toHaveBeenCalledWith("v1");
    expect(text).toContain("Signed and recorded");
    expect(text).toContain("abc123def456");
    expect(text).toContain("Version 3");
    expect(text).not.toContain("can't re-read");
  });

  it("when server reports no signatures recorded yet, renders honest empty state without claiming families cannot re-read", async () => {
    getFamilySignatureStatus.mockResolvedValue({
      status: "success",
      data: { ...PERSISTED_STATUS, signed: false, signable: true, notSignableReason: null, mySignatures: [] },
    });
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain("No signature record to show here");
    expect(text).not.toContain("Signed and recorded");
    expect(text).not.toContain("family accounts can't re-read");
    const hrefs = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain(`/family/${L1}/signature`);
  });

  it("purges sessionStorage handoff on 403 and distinguishes 401 session expired", async () => {
    sessionStorage.setItem(
      signatureHandoffKey(L1),
      JSON.stringify({ signature: SIGNATURE_ROW, versionNumber: 3, learnerName: "Jordan Mills" }),
    );
    getFamilySignatureStatus.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render();
    expect(sessionStorage.getItem(signatureHandoffKey(L1))).toBeNull();
    expect(container.querySelector('[data-error-kind="access-denied"]')).toBeTruthy();
    expect(container.textContent).not.toContain("Tanya Mills");

    getFamilySignatureStatus.mockResolvedValue({
      status: "error",
      error: { code: "SVC_401", message: "Unauthorized", ref: "AIVO-IEP-CANONICAL-401" },
    });
    await act(async () => {
      root.render(<FamilySignatureDone key="401-case" learnerId={L1} />);
    });
    expect(container.querySelector('[data-error-kind="session-expired"]')).toBeTruthy();
    expect(container.textContent).toContain("Sign in again");
  });
});
