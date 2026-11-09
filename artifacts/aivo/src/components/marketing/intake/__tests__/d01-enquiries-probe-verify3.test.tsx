// @vitest-environment jsdom
/**
 * D01 §5 verification probes — round 3 (contract C12). Same harness as
 * IntakeForm.test.tsx: the REAL component, the shipped English catalog, the
 * api boundary mocked. These probes cover paths no shipped test or earlier
 * probe drives:
 *
 *   · Test 1: a server-side VALIDATION refusal (400, `details.fields`) lands
 *     as field errors wired for AT (aria-invalid + aria-describedby → the
 *     FieldError id), never as a banner, never rotates the key, and keeps
 *     every input.
 *   · Test 2: the BROWSER-side bound (15 s, AbortController) → timeout state,
 *     then the retry under the SAME key answers `duplicate:true` → the
 *     duplicate receipt with the original reference (a stalled connection that
 *     had in fact landed never becomes a second lead).
 *   · Test 3: while the conflict alert is on screen the inputs stay enabled
 *     and editable, the ordinary submit stays usable, both correction actions
 *     are ≥44px hit targets, and the conflict alert is the only live region.
 *   · Test 4: RATE_LIMITED without a usable `retryAfterSeconds` falls to the
 *     generic failed arm — no "NaN seconds" is ever rendered.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../../messages/en.json";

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
vi.mock("@/lib/marketing/analytics", () => ({ track: () => undefined }));

import { IntakeForm } from "../IntakeForm";

const copy = enMessages.marketing.gtm.discovery.intake;
const ok = (reference: string, duplicate = false): Outcome => ({ status: "success", data: { success: true, reference, duplicate } });
const err = (code: string, details?: Record<string, unknown>): Outcome => ({ status: "error", error: { code, message: code, ...(details ? { details } : {}) } });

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
const mount = () => render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);

async function fillValidDraft() {
  await typeInto(q("#intake-name"), "Jordan Ellis");
  await typeInto(q("#intake-email"), "jordan@district.example");
  await typeInto(q("#intake-organization"), "Lincoln Unified School District");
  await choose(q("#intake-role"), "district");
  await typeInto(q("#intake-message"), "Exploring a readiness pilot.");
}

describe("D01 enquiries probe (round 3) — IntakeForm", () => {
  it("a server-side VALIDATION refusal is field errors wired for AT (aria-invalid + aria-describedby → FieldError), no banner, same key, inputs kept", async () => {
    submitMock
      .mockResolvedValueOnce(err("VALIDATION", { fields: ["email", "organization"] }))
      .mockResolvedValueOnce(ok("AIVO-1A2B3C4D"));
    mount();
    await fillValidDraft();
    await click(submitButton());
    expect(submitMock).toHaveBeenCalledTimes(1);
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("idle");
    expect(maybe('[data-testid="intake-banner"]')).toBeNull();
    const summary = q('[role="alert"]');
    expect(summary.querySelector('a[href="#intake-email"]')).not.toBeNull();
    expect(summary.querySelector('a[href="#intake-organization"]')).not.toBeNull();
    for (const field of ["email", "organization"] as const) {
      const input = q<HTMLInputElement>(`#intake-${field}`);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(input.getAttribute("aria-describedby")).toBe(`intake-${field}-error`);
      const error = q(`#intake-${field}-error`);
      expect(error.textContent).toContain(copy.validation[field]);
      expect(input.disabled).toBe(false);
    }
    for (const field of ["name", "role", "message"] as const) {
      expect(q(`#intake-${field}`).getAttribute("aria-invalid")).toBe("false");
      expect(q(`#intake-${field}`).getAttribute("aria-describedby")).toBeNull();
    }
    // Every input is kept exactly as typed.
    expect(q<HTMLInputElement>("#intake-email").value).toBe("jordan@district.example");
    expect(q<HTMLInputElement>("#intake-organization").value).toBe("Lincoln Unified School District");
    expect(q<HTMLTextAreaElement>("#intake-message").value).toBe("Exploring a readiness pilot.");
    // Fixing a field clears its own error; the resend goes out under the SAME key.
    await typeInto(q("#intake-email"), "jordan.ellis@district.example");
    expect(q("#intake-email").getAttribute("aria-invalid")).toBe("false");
    await typeInto(q("#intake-organization"), "Lincoln Unified School District (K-8)");
    await click(submitButton());
    expect(submitMock).toHaveBeenCalledTimes(2);
    expect(submitted(1).idempotencyKey).toBe(submitted(0).idempotencyKey);
    expect(q('[data-testid="intake-received"]').getAttribute("data-duplicate")).toBe("false");
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-1A2B3C4D");
  });

  it("browser-side bound → timeout; the retry under the SAME key answers duplicate:true → the original receipt, never a second lead", async () => {
    vi.useFakeTimers();
    submitMock.mockImplementationOnce(
      (_input, init) =>
        new Promise<Outcome>((resolve) => {
          init?.signal?.addEventListener("abort", () => resolve(err("NETWORK")));
        }),
    );
    mount();
    await fillValidDraft();
    await click(submitButton());
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("sending");
    expect(submitButton().disabled).toBe(true);
    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("timeout");
    expect(banner().getAttribute("role")).toBe("alert");
    expect(banner().textContent).toContain(copy.timeout.title);
    expect(banner().textContent).not.toMatch(/nothing was sent/i); // outcome unknown: not claimed either way
    expect(document.body.querySelectorAll('a[href^="mailto:"]')).toHaveLength(1); // pipeline may be down → email fallback
    expect(submitButton().disabled).toBe(false); // no spinner left running
    expect(document.activeElement).toBe(q('[data-testid="intake-retry"]'));
    vi.useRealTimers();
    submitMock.mockResolvedValueOnce(ok("AIVO-0R161NA1", true));
    await click(q('[data-testid="intake-retry"]'));
    expect(submitMock).toHaveBeenCalledTimes(2);
    expect(submitted(1).idempotencyKey).toBe(submitted(0).idempotencyKey);
    expect(submitted(1)).toMatchObject({ name: "Jordan Ellis", organization: "Lincoln Unified School District" });
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("true");
    expect(card.textContent).toContain(copy.duplicate.title);
    expect(card.textContent).toContain("We didn't create a second one.");
    expect(card.textContent).not.toContain(copy.received.title);
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-0R161NA1");
    expect(maybe('a[href^="mailto:"]')).toBeNull();
  });

  it("with the conflict alert on screen the inputs stay enabled and editable, the ordinary submit stays usable, both actions are ≥44px, and the alert is the only live region", async () => {
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" }));
    mount();
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — edited");
    await click(q('[data-testid="intake-retry"]'));
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("conflict");
    expect(banner().getAttribute("data-state")).toBe("conflict");
    expect(banner().getAttribute("role")).toBe("alert");
    expect(document.body.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(document.body.querySelectorAll('[role="status"]')).toHaveLength(0);
    expect(banner().querySelector("svg")).toBeTruthy(); // glyph + words, never colour alone
    for (const id of ["intake-name", "intake-email", "intake-organization", "intake-role", "intake-message"]) {
      expect((q(`#${id}`) as HTMLInputElement).disabled).toBe(false);
    }
    expect(q<HTMLInputElement>("#intake-organization").value).toBe("Lincoln Unified — edited");
    expect(submitButton().disabled).toBe(false);
    const restore = q<HTMLButtonElement>('[data-testid="intake-restore-original"]');
    const asNew = q<HTMLButtonElement>('[data-testid="intake-send-as-new"]');
    expect(restore.className).toContain("hit-target");
    expect(asNew.className).toContain("hit-target");
    expect(document.activeElement).toBe(restore);
    // Editing while the conflict is shown is allowed and does not touch the key or the banner.
    await typeInto(q("#intake-message"), "Edited while the conflict is shown.");
    expect(banner().getAttribute("data-state")).toBe("conflict");
    expect(submitMock).toHaveBeenCalledTimes(2);
    expect(new Set(submitMock.mock.calls.map((c) => c[0].idempotencyKey)).size).toBe(1);
  });

  it("RATE_LIMITED without a usable retryAfterSeconds falls to the generic failed arm — never 'NaN seconds'", async () => {
    submitMock.mockResolvedValueOnce(err("RATE_LIMITED")).mockResolvedValueOnce(err("RATE_LIMITED", { retryAfterSeconds: "soon" }));
    mount();
    await fillValidDraft();
    await click(submitButton());
    expect(banner().getAttribute("data-state")).toBe("failed");
    expect(document.body.textContent).not.toMatch(/NaN/);
    expect(document.activeElement).toBe(q('[data-testid="intake-retry"]'));
    await click(q('[data-testid="intake-retry"]'));
    expect(banner().getAttribute("data-state")).toBe("failed");
    expect(document.body.textContent).not.toMatch(/NaN/);
    expect(new Set(submitMock.mock.calls.map((c) => c[0].idempotencyKey)).size).toBe(1);
  });
});
