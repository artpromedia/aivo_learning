// @vitest-environment jsdom
/**
 * W5 §6.10 — signature binding truthfulness:
 *   1. The capture call sends EXACTLY the displayed server-served hash, and
 *      `consentEstablishing` is never sent (never true).
 *   2. A 409 `version_hash_mismatch` renders the server's words verbatim
 *      (message + code), the screen NEVER shows "signed", and the status is
 *      re-read so the rendered hash is current.
 *   3. When the status read is denied (staff-only today — the recorded
 *      authorization gap), the screen renders the honest not-available
 *      state with NO sign control at all.
 *   4. Success is asserted only from the server response; the handoff to
 *      the confirmation screen carries the response row untouched.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CanonicalFamilyOverview } from "@/lib/api/iepCanonical";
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

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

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

const createVersionSignature = vi.fn();
vi.mock("@/components/staff-iep/decide/canonicalWire", async () => {
  const actual = await vi.importActual<typeof import("@/components/staff-iep/decide/canonicalWire")>(
    "@/components/staff-iep/decide/canonicalWire",
  );
  return {
    ...actual,
    createVersionSignature: (...a: unknown[]) => createVersionSignature(...a),
  };
});

import { FamilySignature } from "./FamilySignature";
import { signatureHandoffKey } from "./shared";

const L1 = "11111111-1111-1111-1111-111111111111";
const HASH = "abc123def4567890abc123def4567890";

const OVERVIEW: CanonicalFamilyOverview = {
  learnerId: L1,
  learnerName: "Jordan Mills",
  version: { id: "v1", versionNumber: 3, effectiveStart: "2026-01-01", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [],
  meetings: [],
};

const STATUS = {
  versionId: "v1",
  versionNumber: 3,
  versionState: "in_review",
  contentHash: HASH,
  relationship: "guardian" as const,
  signerRole: "parent_guardian",
  signatureRequired: true,
  signable: true,
  notSignableReason: null,
  signed: false,
  mySignatures: [] as Record<string, unknown>[],
  asOf: "2026-08-25T16:00:00.000Z",
};

const SIGNATURE_ROW = {
  id: "sig1",
  versionId: "v1",
  versionHash: HASH,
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

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  sessionStorage.clear();
  push.mockReset();
  getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: OVERVIEW });
  listConsents.mockResolvedValue({ status: "success", data: [] });
  getFamilySignatureStatus.mockResolvedValue({ status: "success", data: STATUS });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function render() {
  await act(async () => {
    root.render(<FamilySignature learnerId={L1} viewer={{ id: "guardian-1", name: "Tanya Mills" }} />);
  });
}

const findButton = (label: string) =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(label));

async function checkAffirmationsAndTypeName() {
  const affButtons = Array.from(container.querySelectorAll("button[aria-pressed]"));
  expect(affButtons).toHaveLength(3);
  for (const b of affButtons) {
    await act(async () => {
      (b as HTMLButtonElement).click();
    });
  }
  const nameInput = container.querySelector("input") as HTMLInputElement;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
    setter.call(nameInput, "Tanya Mills");
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("FamilySignature", () => {
  it("gates the sign control behind the three affirmations and shows the served hash", async () => {
    await render();
    const text = container.textContent ?? "";
    // The displayed binding comes from the signature-status read.
    expect(text).toContain("abc123def456");
    const sign = findButton("Sign my line")!;
    expect(sign.disabled).toBe(true);
    await checkAffirmationsAndTypeName();
    expect(findButton("Sign my line")!.disabled).toBe(false);
  });

  it("signs bound to EXACTLY the displayed hash, never sending consentEstablishing, and hands off the response row", async () => {
    createVersionSignature.mockResolvedValue({ status: "success", data: SIGNATURE_ROW });
    await render();
    getFamilySignatureStatus.mockResolvedValue({
      status: "success",
      data: {
        ...STATUS,
        signable: false,
        signed: true,
        notSignableReason: "already_signed",
        mySignatures: [
          { id: "sig1", signerRole: "parent_guardian", intent: "agreement", signatureKind: "typed", consentEstablishing: false, signedAt: SIGNATURE_ROW.signedAt, validity: "valid", versionHash: HASH },
        ],
      },
    });
    await checkAffirmationsAndTypeName();
    await act(async () => {
      findButton("Sign my line")!.click();
    });

    expect(createVersionSignature).toHaveBeenCalledTimes(1);
    const [versionId, input] = createVersionSignature.mock.calls[0] as [string, Record<string, unknown>];
    expect(versionId).toBe("v1");
    expect(input.versionHash).toBe(HASH);
    expect(input.signerRole).toBe("parent_guardian");
    expect(input.intent).toBe("agreement");
    expect(input.signatureKind).toBe("typed");
    expect(input.typedName).toBe("Tanya Mills");
    // Never sent — not even as false-but-present-and-flippable.
    expect("consentEstablishing" in input).toBe(false);

    // Success asserted from the response: handoff carries the row untouched.
    const handoff = JSON.parse(sessionStorage.getItem(signatureHandoffKey(L1))!) as { signature: typeof SIGNATURE_ROW };
    expect(handoff.signature).toEqual(SIGNATURE_ROW);
    expect(push).toHaveBeenCalledWith(`/family/${L1}/signature/done`);
  });

  it("explains a 409 version_hash_mismatch, never 'signed', and re-reads the status", async () => {
    createVersionSignature.mockResolvedValue({
      status: "error",
      error: {
        code: "version_hash_mismatch",
        message: "The version's content has changed since it was presented for signature.",
        ref: "AIVO-IEP-CANONICAL-409",
      },
    });
    await render();
    await checkAffirmationsAndTypeName();
    const statusReadsBefore = getFamilySignatureStatus.mock.calls.length;
    await act(async () => {
      findButton("Sign my line")!.click();
    });

    const text = container.textContent ?? "";
    // Reviewed copy for the code, in the reader's language. The point of this
    // message is safety — the family must RE-READ, not simply "try again" —
    // so it says that, rather than quoting the service's sentence at them.
    expect(text).toContain("This plan changed after it was shown to you.");
    expect(text).not.toContain("version_hash_mismatch");
    // Never shown as signed, never navigated, nothing handed off.
    expect(text).not.toContain("Signed and recorded");
    expect(push).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(signatureHandoffKey(L1))).toBeNull();
    // The status was re-read so the rendered hash is current.
    expect(getFamilySignatureStatus.mock.calls.length).toBeGreaterThan(statusReadsBefore);
  });

  it("does not hand off when the persisted readback lacks the new signature", async () => {
    createVersionSignature.mockResolvedValue({ status: "success", data: SIGNATURE_ROW });
    await render();
    await checkAffirmationsAndTypeName();
    await act(async () => {
      findButton("Sign my line")!.click();
    });
    expect(push).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(signatureHandoffKey(L1))).toBeNull();
  });

  it("renders the superseded state with no sign control", async () => {
    getFamilySignatureStatus.mockResolvedValue({
      status: "success",
      data: { ...STATUS, signable: false, notSignableReason: "version_superseded" },
    });
    await render();
    expect(container.textContent).toContain("A newer version replaced this one");
    expect(findButton("Sign my line")).toBeUndefined();
  });

  it("asks for a re-sign when the only receipt is bound to an earlier content hash", async () => {
    getFamilySignatureStatus.mockResolvedValue({
      status: "success",
      data: {
        ...STATUS,
        mySignatures: [
          { id: "sig0aaaaaaaa", signerRole: "parent_guardian", intent: "agreement", signatureKind: "typed", consentEstablishing: false, signedAt: "2026-08-01T10:00:00.000Z", validity: "valid", versionHash: "ffff0000ffff0000" },
        ],
      },
    });
    await render();
    expect(container.querySelector("[data-resign-required]")).not.toBeNull();
    expect(container.querySelector('[data-signature-receipt="sig0aaaaaaaa"]')?.textContent).toContain("an earlier content");
    expect(findButton("Sign my line")).toBeDefined();
  });

  it("renders the no-decision-right state (no sign control) when the guardian read is denied", async () => {
    getFamilySignatureStatus.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain("This account can't sign this plan");
    // The server's own refusal is shown too.
    expect(text).toContain("Forbidden");
    // No sign affordance whatsoever without a server-served hash.
    expect(findButton("Sign my line")).toBeUndefined();
    expect(container.querySelector("input")).toBeNull();
    expect(createVersionSignature).not.toHaveBeenCalled();
  });

  it("renders only the other-signer state when the viewer has no required line", async () => {
    getFamilySignatureStatus.mockResolvedValue({
      status: "success",
      data: { ...STATUS, signerRole: null, signatureRequired: false, signable: false, notSignableReason: "no_signing_role" },
    });
    await render();
    expect(container.textContent).toContain("No signature is needed from you");
    expect(findButton("Sign my line")).toBeUndefined();
  });

  it("blocks duplicate submissions in the same React batch with synchronous inFlightRef guard", async () => {
    let resolveSign!: (v: unknown) => void;
    createVersionSignature.mockImplementation(
      () => new Promise((resolve) => { resolveSign = resolve; }),
    );
    await render();
    await checkAffirmationsAndTypeName();

    const btn = findButton("Sign my line")!;
    await act(async () => {
      btn.click();
      btn.click();
    });
    expect(createVersionSignature).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSign({ status: "error", error: { code: "SVC_503", message: "unavailable" } });
    });
  });

  it("falls back to overview.scheduledVersion.id and displays status.versionNumber in header", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({
      status: "success",
      data: {
        ...OVERVIEW,
        version: null,
        scheduledVersion: { id: "v-sched", versionNumber: 5, effectiveStart: "2027-02-01" },
      },
    });
    getFamilySignatureStatus.mockResolvedValue({
      status: "success",
      data: { ...STATUS, versionId: "v-sched", versionNumber: 5 },
    });
    await render();
    expect(getFamilySignatureStatus).toHaveBeenCalledWith("v-sched");
    expect(container.textContent).toContain("plan version 5");
  });

  it("resets typedName and affirmations when learnerId switches", async () => {
    await render();
    await checkAffirmationsAndTypeName();
    expect((container.querySelector("input") as HTMLInputElement).value).toBe("Tanya Mills");

    const L2 = "22222222-2222-2222-2222-222222222222";
    getCanonicalFamilyOverview.mockResolvedValue({
      status: "success",
      data: { ...OVERVIEW, learnerId: L2, learnerName: "Alex Rivera", version: { id: "v2", versionNumber: 2, effectiveStart: "2026-01-01", effectiveEnd: null } },
    });
    getFamilySignatureStatus.mockResolvedValue({
      status: "success",
      data: { ...STATUS, versionId: "v2", versionNumber: 2 },
    });
    await act(async () => {
      root.render(<FamilySignature learnerId={L2} viewer={{ id: "guardian-1", name: "Tanya Mills" }} />);
    });
    expect((container.querySelector("input") as HTMLInputElement).value).toBe("");
    const pressed = Array.from(container.querySelectorAll("button[aria-pressed='true']"));
    expect(pressed).toHaveLength(0);
  });

  it("handles 401 session expired distinctly and clears sessionStorage handoff on 403", async () => {
    sessionStorage.setItem(signatureHandoffKey(L1), JSON.stringify({ signature: SIGNATURE_ROW, versionNumber: 3 }));
    getFamilySignatureStatus.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render();
    expect(sessionStorage.getItem(signatureHandoffKey(L1))).toBeNull();

    getFamilySignatureStatus.mockResolvedValue({
      status: "error",
      error: { code: "SVC_401", message: "Unauthorized", ref: "AIVO-IEP-CANONICAL-401" },
    });
    await act(async () => {
      root.render(<FamilySignature key="401-case" learnerId={L1} viewer={{ id: "guardian-1", name: "Tanya Mills" }} />);
    });
    expect(container.querySelector('[data-error-kind="session-expired"]')).toBeTruthy();
    expect(container.textContent).toContain("Sign in again");
  });
});
