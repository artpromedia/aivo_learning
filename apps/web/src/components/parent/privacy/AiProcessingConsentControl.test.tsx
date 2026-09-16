// @vitest-environment jsdom
/**
 * AiProcessingConsentControl — the web "revocable in Settings" control for the
 * third-party-AI permission (WS6). What is pinned:
 *   • the box is NEVER pre-checked: it renders unchecked while loading and stays
 *     unchecked unless the ledger says the adult opted in;
 *   • checking is the affirmative act and calls setAiProcessingConsent(id, true)
 *     with the Settings evidenceRef; unchecking calls (id, false);
 *   • with no active base consent the control is disabled and says why;
 *   • the disclosure copy and the policy link are rendered beside the control;
 *   • a server "updated: false" is surfaced, never shown as success.
 *
 * Translations resolve from the REAL messages/en.json so the shipped copy is
 * what the test locks.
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
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => React.createElement("a", { href, ...rest }, children),
}));

let statusResult: unknown = { status: "success", data: { learnerId: "l1", active: true, thirdPartyAi: false } };
let setResult: unknown = { status: "success", data: { updated: true, id: "c2", allowed: true } };
const mockGetStatus = vi.fn(async () => statusResult);
const mockSet = vi.fn(async (..._args: unknown[]) => setResult);
vi.mock("@/lib/api", () => ({
  getConsentStatus: (...args: unknown[]) => mockGetStatus(...(args as [])),
  setAiProcessingConsent: (...args: unknown[]) => mockSet(...args),
}));

import { AiProcessingConsentControl, AI_PROCESSING_EVIDENCE_REF, AI_PROCESSING_POLICY_HREF } from "./AiProcessingConsentControl";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
beforeEach(() => {
  mockGetStatus.mockClear();
  mockSet.mockClear();
  statusResult = { status: "success", data: { learnerId: "l1", active: true, thirdPartyAi: false } };
  setResult = { status: "success", data: { updated: true, id: "c2", allowed: true } };
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(el));
}
const box = () => document.body.querySelector('input[type="checkbox"]') as HTMLInputElement;
const bodyText = () => document.body.textContent ?? "";
const toggle = async () =>
  act(async () => {
    box().click();
  });

describe("AiProcessingConsentControl", () => {
  it("renders unchecked + disabled while loading, then from the ledger", async () => {
    let resolve!: (v: unknown) => void;
    mockGetStatus.mockImplementationOnce(() => new Promise((r) => { resolve = r; }));
    await render(<AiProcessingConsentControl learnerId="l1" learnerName="Ari" />);
    expect(box().checked).toBe(false);
    expect(box().disabled).toBe(true);
    expect(bodyText()).toContain("Checking current setting");
    await act(async () => { resolve({ status: "success", data: { learnerId: "l1", active: true, thirdPartyAi: true } }); });
    expect(box().checked).toBe(true);
    expect(box().disabled).toBe(false);
    expect(bodyText()).toContain("Partner AI is on");
  });

  it("shows disclosure copy and the policy link next to the control", async () => {
    await render(<AiProcessingConsentControl learnerId="l1" learnerName="Ari" />);
    expect(bodyText()).toContain("Allow partner AI to process Ari's lesson context");
    expect(bodyText()).toContain("Controls whether outside AI helpers may process this learner's lesson context");
    const link = document.body.querySelector("a") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe(AI_PROCESSING_POLICY_HREF);
    expect(link.textContent).toContain("How AIVO uses partner AI");
    expect(box().getAttribute("aria-describedby")).toBe("ai-processing-l1-hint");
  });

  it("checking is the affirmative act: calls set(true) with the Settings evidenceRef and reports success", async () => {
    const onSaved = vi.fn();
    await render(<AiProcessingConsentControl learnerId="l1" learnerName="Ari" onSaved={onSaved} />);
    expect(box().checked).toBe(false);
    expect(bodyText()).toContain("Partner AI is off");
    await toggle();
    expect(mockSet).toHaveBeenCalledWith("l1", true, AI_PROCESSING_EVIDENCE_REF);
    expect(box().checked).toBe(true);
    expect(bodyText()).toContain("Partner AI turned on.");
    expect(onSaved).toHaveBeenCalledWith(true);
  });

  it("unchecking revokes only the token (set(false))", async () => {
    statusResult = { status: "success", data: { learnerId: "l1", active: true, thirdPartyAi: true } };
    setResult = { status: "success", data: { updated: true, id: "c3", allowed: false } };
    await render(<AiProcessingConsentControl learnerId="l1" learnerName="Ari" />);
    expect(box().checked).toBe(true);
    await toggle();
    expect(mockSet).toHaveBeenCalledWith("l1", false, AI_PROCESSING_EVIDENCE_REF);
    expect(box().checked).toBe(false);
    expect(bodyText()).toContain("Partner AI turned off.");
  });

  it("is disabled with a reason when no base consent is active, and never calls set", async () => {
    statusResult = { status: "success", data: { learnerId: "l1", active: false, thirdPartyAi: false } };
    await render(<AiProcessingConsentControl learnerId="l1" learnerName="Ari" />);
    expect(box().checked).toBe(false);
    expect(box().disabled).toBe(true);
    expect(bodyText()).toContain("Grant consent for this learner first");
    await toggle();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it("surfaces a server no-op (updated:false) instead of claiming success", async () => {
    setResult = { status: "success", data: { updated: false } };
    await render(<AiProcessingConsentControl learnerId="l1" learnerName="Ari" />);
    // Ledger changed underneath us: the re-read now reports no base consent.
    statusResult = { status: "success", data: { learnerId: "l1", active: false, thirdPartyAi: false } };
    await toggle();
    expect(box().checked).toBe(false);
    expect(bodyText()).toContain("Grant consent for this learner first");
    expect(bodyText()).not.toContain("Partner AI turned on.");
    expect(mockGetStatus).toHaveBeenCalledTimes(2);
  });

  it("reports a transport/server error through onError and keeps the prior state", async () => {
    setResult = { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-NET" } };
    const onError = vi.fn();
    await render(<AiProcessingConsentControl learnerId="l1" learnerName="Ari" onError={onError} />);
    await toggle();
    expect(onError).toHaveBeenCalledWith("NETWORK");
    expect(box().checked).toBe(false);
  });

  it("renders unavailable (still unchecked, disabled) when the status read fails", async () => {
    statusResult = { status: "error", error: { code: "HTTP_503", message: "down", ref: "x" } };
    await render(<AiProcessingConsentControl learnerId="l1" learnerName="Ari" />);
    expect(box().checked).toBe(false);
    expect(box().disabled).toBe(true);
    expect(bodyText()).toContain("couldn't load this setting");
  });
});
