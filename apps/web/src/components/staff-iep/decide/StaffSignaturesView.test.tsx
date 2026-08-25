// @vitest-environment jsdom
/**
 * W4 §7.3 — signature binding truthfulness: a 409 `version_hash_mismatch`
 * from the capture call renders the server's message and code verbatim, the
 * line is NEVER shown as signed, and signed states only ever come from the
 * signature-status read.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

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

const listLearnerPlans = vi.fn();
const listPlanVersions = vi.fn();
const getSignatureStatus = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listLearnerPlans: (...a: unknown[]) => listLearnerPlans(...a),
    listPlanVersions: (...a: unknown[]) => listPlanVersions(...a),
    getSignatureStatus: (...a: unknown[]) => getSignatureStatus(...a),
  };
});

const listVersionSignatures = vi.fn();
const createVersionSignature = vi.fn();

vi.mock("./canonicalWire", async () => {
  const actual = await vi.importActual<typeof import("./canonicalWire")>("./canonicalWire");
  return {
    ...actual,
    listVersionSignatures: (...a: unknown[]) => listVersionSignatures(...a),
    createVersionSignature: (...a: unknown[]) => createVersionSignature(...a),
  };
});

import { StaffSignaturesView } from "./StaffSignaturesView";

const PLAN = {
  id: "plan1",
  learnerId: "l1",
  lifecycleState: "signature_pending",
  activeVersionId: null,
  effectiveStart: null,
  effectiveEnd: null,
  annualReviewDue: null,
  reevaluationDue: null,
  rightsTransferredAt: null,
};

const VERSION = {
  id: "v3",
  planId: "plan1",
  versionNumber: 3,
  state: "draft",
  reason: "annual_review",
  effectiveStart: null,
  effectiveEnd: null,
  activatedAt: null,
  supersededAt: null,
  amendmentOfVersionId: null,
  contentHash: "abc123def4567890",
};

const STATUS = {
  versionId: "v3",
  contentHash: "abc123def4567890",
  required: [
    { personId: "me-1", role: "case_manager", signed: false },
    { personId: "guardian-1", role: "parent_guardian", signed: false },
  ],
  complete: false,
  collectedCount: 0,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listLearnerPlans.mockResolvedValue({ status: "success", data: [PLAN] });
  listPlanVersions.mockResolvedValue({ status: "success", data: [VERSION] });
  getSignatureStatus.mockResolvedValue({ status: "success", data: STATUS });
  listVersionSignatures.mockResolvedValue({ status: "success", data: [] });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function renderView() {
  await act(async () => {
    root.render(<StaffSignaturesView learnerId="l1" viewer={{ id: "me-1", name: "R. Alvarez" }} />);
  });
}

describe("StaffSignaturesView", () => {
  it("renders every required line from the wire, marks only the viewer's own line signable", async () => {
    await renderView();
    const text = container.textContent ?? "";
    expect(text).toContain("Case manager");
    expect(text).toContain("Parent / guardian");
    expect(text).toContain("Your line");
    // Exactly ONE sign control — the viewer's own line; the guardian line has none.
    const signButtons = Array.from(container.querySelectorAll("button")).filter((b) => b.textContent?.includes("Sign my line"));
    expect(signButtons).toHaveLength(1);
  });

  it("renders a 409 version_hash_mismatch truthfully — code + server message, line stays unsigned", async () => {
    createVersionSignature.mockResolvedValue({
      status: "error",
      error: {
        code: "version_hash_mismatch",
        message: "The version's content has changed since it was presented for signature.",
        ref: "AIVO-IEP-CANONICAL-409",
      },
    });
    await renderView();

    const nameInput = container.querySelector("input") as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      setter.call(nameInput, "R. Alvarez");
      nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const signButton = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Sign my line"))!;
    await act(async () => {
      signButton.click();
    });

    // The capture was attempted against the exact presented hash…
    expect(createVersionSignature).toHaveBeenCalledWith(
      "v3",
      expect.objectContaining({ versionHash: "abc123def4567890", signerRole: "case_manager", signatureKind: "typed" }),
    );
    const text = container.textContent ?? "";
    // …and the server's refusal renders verbatim, code included.
    expect(text).toContain("The version's content has changed since it was presented for signature.");
    expect(text).toContain("version_hash_mismatch");
    // The line is still pending — never optimistically signed.
    expect(text).toContain("Pending");
    expect(text).not.toContain("Signed 20");
    // The status was re-read after the mismatch (initial load + refetch).
    expect(getSignatureStatus.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("shows signed state only from the signature-status read", async () => {
    getSignatureStatus.mockResolvedValue({
      status: "success",
      data: {
        ...STATUS,
        required: [
          { personId: "me-1", role: "case_manager", signed: true },
          { personId: "guardian-1", role: "parent_guardian", signed: false },
        ],
        collectedCount: 1,
      },
    });
    listVersionSignatures.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "sig1",
          versionId: "v3",
          versionHash: "abc123def4567890",
          signerPersonId: "me-1",
          signerRole: "case_manager",
          authorityBasis: "active_team_membership:case_manager",
          intent: "agreement",
          consentEstablishing: false,
          signedText: "…",
          signatureKind: "typed",
          typedName: "R. Alvarez",
          signedAt: "2026-08-25T09:58:00.000Z",
          validity: "valid",
          stepUpVerified: false,
        },
      ],
    });
    await renderView();
    const text = container.textContent ?? "";
    expect(text).toContain("Signed");
    // No sign control remains on an already-signed line.
    expect(Array.from(container.querySelectorAll("button")).some((b) => b.textContent?.includes("Sign my line"))).toBe(false);
  });
});
