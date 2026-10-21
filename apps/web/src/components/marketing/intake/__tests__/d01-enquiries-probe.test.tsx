// @vitest-environment jsdom
/**
 * D01 §5 verification probes for IntakeForm (contract C12). Same harness as
 * IntakeForm.test.tsx (real component, shipped English catalog, the api
 * boundary mocked). Each probe drives an interleaving the shipped suite does
 * not exercise and asserts the honesty rules of the handoff:
 *   · a receipt renders only from the server's answer, never from a click;
 *   · every retry under an unknown outcome reuses the SAME idempotency key
 *     (a lost response comes back as the original reference, not a second lead);
 *   · "Restore original" can only be a client-side snapshot — after a chain of
 *     unknown-outcome sends it may not be what the server holds, so a second
 *     409 must fall to "Send as new" only (no loop, no fabricated receipt);
 *   · "Send as new" mints a fresh key and every later retry keeps THAT key;
 *   · the sending spinner is gated for reduced motion; ≥44px actions.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../../messages/en.json";
import { IDEMPOTENCY_KEY_RE } from "../enquiry-contract";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../../messages/en.json")).default as Record<string, unknown>;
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

type Submission = Record<string, unknown>;
type Outcome = { status: "success"; data: Record<string, unknown> } | { status: "error"; error: { code: string; message: string; details?: Record<string, unknown> } };
type SubmitInit = { signal?: AbortSignal } | undefined;
const submitMock = vi.fn<(input: Submission, init?: SubmitInit) => Promise<Outcome>>();
vi.mock("@/lib/api", () => ({ submitEnquiry: (input: Submission, init?: SubmitInit) => submitMock(input, init) }));
const trackMock = vi.fn();
vi.mock("@/lib/marketing/analytics", () => ({ track: (e: unknown) => trackMock(e) }));

import { IntakeForm } from "../IntakeForm";

const copy = enMessages.marketing.gtm.discovery.intake;
const ok = (reference: string, duplicate = false): Outcome => ({ status: "success", data: { success: true, reference, duplicate } });
const err = (code: string, details?: Record<string, unknown>): Outcome => ({ status: "error", error: { code, message: code, ...(details ? { details } : {}) } });
const conflict = (reference: string | null) => err("ENQUIRY_CONFLICT", { reference, correction: "resubmit_with_new_key" });

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.useRealTimers();
});
beforeEach(() => {
  submitMock.mockReset();
  trackMock.mockReset();
});

function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}
const q = <T extends Element>(sel: string) => document.body.querySelector(sel) as T;
const maybe = (sel: string) => document.body.querySelector(sel);
const click = async (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
const typeInto = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  act(async () => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
const choose = async (el: HTMLSelectElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
const submitButton = () => q<HTMLButtonElement>('form button[type="submit"]');
const banner = () => q('[data-testid="intake-banner"]');
const submitted = (n = 0) => submitMock.mock.calls[n]![0];

async function fillValidDraft() {
  await typeInto(q("#intake-name"), "Jordan Ellis");
  await typeInto(q("#intake-email"), "jordan@district.example");
  await typeInto(q("#intake-organization"), "Lincoln Unified School District");
  await choose(q("#intake-role"), "district");
  await typeInto(q("#intake-message"), "Exploring a readiness pilot.");
}
const mount = () => render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);

describe("D01 enquiries probe — IntakeForm", () => {
  it("two unknown-outcome sends with edits between: Restore original is a snapshot guess, so a second 409 falls to Send as new only — no loop, no fabricated receipt, one key throughout", async () => {
    // A → response lost; B → upstream timeout (B actually landed); C → 409 with B's reference.
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "timeout" }))
      .mockResolvedValueOnce(conflict("AIVO-B0B0B0B0"))
      // Restore (replays A under the same key) → the server holds B, so A is refused again.
      .mockResolvedValueOnce(conflict("AIVO-B0B0B0B0"))
      // Send as new (fresh key) → new receipt.
      .mockResolvedValueOnce(ok("AIVO-C0C0C0C0"));
    mount();
    await fillValidDraft();
    await click(submitButton());
    expect(banner().getAttribute("data-state")).toBe("unavailable");

    await typeInto(q("#intake-organization"), "Lincoln Unified — B");
    await click(q('[data-testid="intake-retry"]'));
    expect(banner().getAttribute("data-state")).toBe("timeout");

    await typeInto(q("#intake-organization"), "Lincoln Unified — C");
    await click(q('[data-testid="intake-retry"]'));
    expect(banner().getAttribute("data-state")).toBe("conflict");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-B0B0B0B0");
    // The offered "original" is the FIRST draft under the key (A) — a guess; the server holds B.
    const restore = q<HTMLButtonElement>('[data-testid="intake-restore-original"]');
    expect(restore).toBeTruthy();
    await click(restore);

    // Replayed A under the same key; the server refused it again.
    expect(submitMock).toHaveBeenCalledTimes(4);
    expect(submitted(3).idempotencyKey).toBe(submitted(0).idempotencyKey);
    expect(submitted(3).organization).toBe("Lincoln Unified School District");
    expect(banner().getAttribute("data-state")).toBe("conflict");
    expect(maybe('[data-testid="intake-received"]')).toBeNull(); // never a fabricated receipt
    // Honest fallback: no second "restore" (it would 409 forever); only Send as new, focused.
    expect(maybe('[data-testid="intake-restore-original"]')).toBeNull();
    const asNew = q<HTMLButtonElement>('[data-testid="intake-send-as-new"]');
    expect(document.activeElement).toBe(asNew);
    // Inputs kept (the restored A), reference still shown.
    expect(q<HTMLInputElement>("#intake-organization").value).toBe("Lincoln Unified School District");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-B0B0B0B0");

    await click(asNew);
    expect(submitMock).toHaveBeenCalledTimes(5);
    expect(submitted(4).idempotencyKey).not.toBe(submitted(0).idempotencyKey);
    expect(String(submitted(4).idempotencyKey)).toMatch(IDEMPOTENCY_KEY_RE);
    // Every send before "Send as new" carried ONE key: no second lead from a retry.
    expect(new Set([0, 1, 2, 3].map((i) => submitted(i).idempotencyKey)).size).toBe(1);
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("false");
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-C0C0C0C0");
  });

  it("the main submit pressed while a conflict is shown reuses the SAME key and keeps the reference — no second lead through the side door", async () => {
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(conflict("AIVO-1A2B3C4D"))
      .mockResolvedValueOnce(conflict("AIVO-1A2B3C4D"));
    mount();
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — edited");
    await click(q('[data-testid="intake-retry"]'));
    expect(banner().getAttribute("data-state")).toBe("conflict");

    await typeInto(q("#intake-message"), "Edited once more.");
    await click(submitButton());
    expect(submitMock).toHaveBeenCalledTimes(3);
    expect(submitted(2).idempotencyKey).toBe(submitted(0).idempotencyKey);
    expect(banner().getAttribute("data-state")).toBe("conflict");
    expect(banner().getAttribute("role")).toBe("alert");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-1A2B3C4D");
    expect(maybe('[data-testid="intake-received"]')).toBeNull();
    // Both correction paths are still there (the first draft under the key differs from the refused one).
    expect(maybe('[data-testid="intake-restore-original"]')).toBeTruthy();
    expect(maybe('[data-testid="intake-send-as-new"]')).toBeTruthy();
    expect(q<HTMLTextAreaElement>("#intake-message").value).toBe("Edited once more.");
  });

  it("after Send as new fails, the retry keeps the FRESH key (never the conflicted one) and the receipt is the server's", async () => {
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(conflict("AIVO-1A2B3C4D"))
      .mockResolvedValueOnce(err("NETWORK")) // send-as-new lost
      .mockResolvedValueOnce(ok("AIVO-5E6F7A8B", true)); // retry under the fresh key → it had landed
    mount();
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — edited");
    await click(q('[data-testid="intake-retry"]'));
    await click(q('[data-testid="intake-send-as-new"]'));
    expect(banner().getAttribute("data-state")).toBe("unavailable");
    expect(document.activeElement).toBe(q('[data-testid="intake-retry"]'));
    await click(q('[data-testid="intake-retry"]'));
    expect(submitMock).toHaveBeenCalledTimes(4);
    const fresh = submitted(2).idempotencyKey;
    expect(fresh).not.toBe(submitted(0).idempotencyKey);
    expect(submitted(3).idempotencyKey).toBe(fresh);
    expect(submitted(3)).toEqual(submitted(2));
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("true");
    expect(card.textContent).toContain(copy.duplicate.title);
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-5E6F7A8B");
  });

  it("timeout then a retry that answers a NEW receipt renders 'Request received' — the server decides duplicate, not the client", async () => {
    submitMock.mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "timeout" })).mockResolvedValueOnce(ok("AIVO-9F8E7D6C", false));
    mount();
    await fillValidDraft();
    await click(submitButton());
    expect(banner().getAttribute("data-state")).toBe("timeout");
    // The email fallback is offered while the pipeline may be down; the retry is the primary path.
    expect(q('[data-testid="intake-email-fallback"]')).toBeTruthy();
    await click(q('[data-testid="intake-retry"]'));
    expect(submitted(1).idempotencyKey).toBe(submitted(0).idempotencyKey);
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("false");
    expect(card.textContent).toContain(copy.received.title);
    expect(card.textContent).not.toContain(copy.duplicate.title);
    expect(card.textContent).not.toMatch(/meeting booked|booked meeting\b(?! yet)/i);
  });

  it("sending: the spinner is reduced-motion gated and hidden from AT; controls are ≥44px hit targets", async () => {
    let resolve!: (o: Outcome) => void;
    submitMock.mockReturnValueOnce(new Promise<Outcome>((r) => (resolve = r)));
    mount();
    await fillValidDraft();
    await click(submitButton());
    const spinner = submitButton().querySelector("svg");
    expect(spinner).toBeTruthy();
    expect(spinner!.getAttribute("class")).toContain("animate-spin");
    expect(spinner!.getAttribute("class")).toContain("motion-reduce:animate-none");
    expect(spinner!.getAttribute("aria-hidden")).toBe("true");
    expect(q("form").getAttribute("aria-busy")).toBe("true");
    await act(async () => resolve(conflict(null)));
    for (const b of document.body.querySelectorAll('[data-testid="intake-banner"] button')) {
      expect(b.className).toContain("hit-target");
    }
    expect(submitButton().className).toContain("hit-target");
  });
});
