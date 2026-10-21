// @vitest-environment jsdom
/**
 * D01 §5 verification probes — round 1 (contract C12). Same harness as
 * IntakeForm.test.tsx: the REAL component, the shipped English catalog, the
 * api boundary mocked. These probes attack the conflict correction paths in
 * the one interleaving the shipped suite does not exercise: the visitor makes
 * the draft INVALID after the conflict landed and then presses "Send as new".
 *
 *   · Test 1 (F1 regression test, red until fixed): `sendAsNew` rotates the
 *     idempotency key BEFORE `send()` validates, so a validation failure
 *     leaves the conflict banner (reference X, "Restore what I sent first")
 *     on screen while the form's key is already fresh. Pressing the restore
 *     action then replays the ORIGINAL draft under the FRESH key — the server
 *     has never seen that key, so it mints a SECOND lead with the original's
 *     content and answers "Request received" with a new reference. The
 *     handoff's rule is the opposite: restore → the original reference,
 *     marked duplicate; never a second lead.
 *   · Test 2 (green): the safe half — an invalid "Send as new" sends nothing,
 *     shows the field error, keeps the inputs and the conflict banner.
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
const err = (code: string, details?: Record<string, unknown>): Outcome => ({ status: "error", error: { code, message: code, ...(details ? { details } : {}) } });
const conflict = (reference: string) => err("ENQUIRY_CONFLICT", { reference, correction: "resubmit_with_new_key" });

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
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

async function fillValidDraft() {
  await typeInto(q("#intake-name"), "Jordan Ellis");
  await typeInto(q("#intake-email"), "jordan@district.example");
  await typeInto(q("#intake-organization"), "Lincoln Unified School District");
  await choose(q("#intake-role"), "district");
  await typeInto(q("#intake-message"), "Exploring a readiness pilot.");
}
const mount = () => render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);

/** Drive the form to a conflict whose restore action is offered: A lost → edited B → 409 with A's reference. */
async function reachConflictWithRestore() {
  submitMock.mockResolvedValueOnce(err("NETWORK")).mockResolvedValueOnce(conflict("AIVO-0R161NA1"));
  mount();
  await fillValidDraft();
  await click(submitButton());
  expect(banner().getAttribute("data-state")).toBe("unavailable");
  await typeInto(q("#intake-organization"), "Lincoln Unified — edited");
  await click(q('[data-testid="intake-retry"]'));
  expect(banner().getAttribute("data-state")).toBe("conflict");
  expect(q('[data-testid="intake-restore-original"]')).toBeTruthy();
}

describe("D01 enquiries probe (round 1) — IntakeForm conflict correction paths", () => {
  it("F1: an invalid 'Send as new' must not rotate the key under a live conflict — the restore that follows must replay the original under the ORIGINAL key (duplicate receipt), never mint a second lead", async () => {
    await reachConflictWithRestore();
    const originalKey = submitted(0).idempotencyKey;

    // The visitor blanks the email, then presses "Send as new": validation stops the send.
    await typeInto(q("#intake-email"), "");
    await click(q('[data-testid="intake-send-as-new"]'));
    expect(submitMock).toHaveBeenCalledTimes(2); // nothing left the browser
    expect(q("#intake-email").getAttribute("aria-invalid")).toBe("true");
    // The conflict banner — with the ORIGINAL reference and its restore action — is still on screen.
    expect(banner().getAttribute("data-state")).toBe("conflict");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-0R161NA1");
    const restore = q<HTMLButtonElement>('[data-testid="intake-restore-original"]');
    expect(restore).toBeTruthy();

    // The visitor takes the offered way back: "Restore what I sent first".
    // Honest behaviour: the original draft goes out under the ORIGINAL key,
    // so the server answers the original receipt marked duplicate. What the
    // server actually gets decides whether a second lead exists.
    submitMock.mockImplementationOnce(async (input) =>
      input.idempotencyKey === originalKey
        ? { status: "success", data: { success: true, reference: "AIVO-0R161NA1", duplicate: true } }
        : { status: "success", data: { success: true, reference: "AIVO-5EC0ND01", duplicate: false } },
    );
    await click(restore);
    expect(submitMock).toHaveBeenCalledTimes(3);
    expect(submitted(2).organization).toBe("Lincoln Unified School District"); // the original draft…
    expect(submitted(2).idempotencyKey).toBe(originalKey); // …under the original key (red today: a fresh key)
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("true"); // the original receipt, not a second lead
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-0R161NA1");
    expect(card.textContent).toContain(copy.duplicate.title);
    expect(card.textContent).not.toContain(copy.received.title);
  });

  it("an invalid 'Send as new' sends nothing: the field error shows, the inputs and the conflict banner stay", async () => {
    await reachConflictWithRestore();
    await typeInto(q("#intake-name"), "");
    await click(q('[data-testid="intake-send-as-new"]'));
    expect(submitMock).toHaveBeenCalledTimes(2);
    expect(q("#intake-name").getAttribute("aria-invalid")).toBe("true");
    expect(q("#intake-name-error").textContent).toContain(copy.validation.name);
    expect(banner().getAttribute("data-state")).toBe("conflict");
    expect(banner().getAttribute("role")).toBe("alert");
    expect(q<HTMLInputElement>("#intake-organization").value).toBe("Lincoln Unified — edited");
    expect(maybe('[data-testid="intake-received"]')).toBeNull();
    // Fixing the field and pressing "Send as new" again lands the edit as ONE new request (one fresh key, once).
    submitMock.mockResolvedValueOnce({ status: "success", data: { success: true, reference: "AIVO-NEW00001", duplicate: false } });
    await typeInto(q("#intake-name"), "Jordan Ellis");
    await click(q('[data-testid="intake-send-as-new"]'));
    expect(submitMock).toHaveBeenCalledTimes(3);
    expect(submitted(2).idempotencyKey).not.toBe(submitted(0).idempotencyKey);
    expect(submitted(2).name).toBe("Jordan Ellis");
    expect(q('[data-testid="intake-received"]').getAttribute("data-duplicate")).toBe("false");
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-NEW00001");
  });
});
