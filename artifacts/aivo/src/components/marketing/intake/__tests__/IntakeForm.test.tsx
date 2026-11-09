// @vitest-environment jsdom
/**
 * IntakeForm — the discovery / partner intake island, mounted for real with
 * the shipped English catalog and the api boundary mocked:
 *   • an incomplete draft never leaves the browser: field-level errors, no call;
 *   • sending disables the button (aria-busy) and lands on received with the
 *     reference and the "not a booked meeting" line; the discovery kind raises
 *     institutional_form_started once on first focus and form_submitted on success;
 *   • a failed submit keeps the draft and the retry reuses the SAME idempotency key;
 *   • 429 shows the retry-after seconds; 503 shows the email fallback carrying
 *     the subject, the draft intact;
 *   • a replay renders the duplicate state with the same reference;
 *   • "send another" mints a fresh key; the partner kind raises no event at all;
 *   • no field name or id matches /learner|child|student/;
 *   • D01 §5: 409 ENQUIRY_CONFLICT is its own role="alert" state carrying the
 *     server's original reference — "Restore original" replays the first draft
 *     under the SAME key (the server answers duplicate), "Send as new" mints a
 *     fresh key; the BFF's `reason: "timeout"` and the browser-side bound both
 *     land in the timeout state (draft kept, same key, email fallback, no
 *     spinner); focus lands on the first action of every failure banner; no
 *     terminal state renders without the server field; long translations wrap;
 *   • D01 fix-2: an invalid "Send as new" rotates no key, so the restore that
 *     follows still replays under the ORIGINAL key (duplicate receipt, never a
 *     second lead), and a retry after a timed-out restore stays on that key;
 *     "Nothing was sent" is claimed only for 503 COMMS_UNCONFIGURED — the
 *     COMMS_UNREACHABLE arm (unknown outcome) and the generic failure do not;
 *   • D01 fix-3: a restore the server refused is never offered again under the
 *     same key — an edit + ordinary submit that 409s again renders the
 *     no-restore copy and Send as new only; whenever no restore button is on
 *     screen the body names Send as new alone (never "Restore the original").
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../../messages/en.json";
import { IDEMPOTENCY_KEY_RE } from "../enquiry-contract";

/** Long-translation pseudo-locale: every string is stretched ~3× (German/Finnish-length labels). */
const LONG = { on: false };
const stretch = (s: string) => (LONG.on ? `${s} ${s.replace(/\s+/g, "-")} ${s}` : s);

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return stretch(raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`)));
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

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  LONG.on = false;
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
const click = async (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
const focus = async (el: Element) =>
  act(async () => {
    el.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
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
const bodyText = () => document.body.textContent ?? "";

async function fillValidDraft() {
  await typeInto(q("#intake-name"), "Jordan Ellis");
  await typeInto(q("#intake-email"), "jordan@district.example");
  await typeInto(q("#intake-organization"), "Lincoln Unified School District");
  await choose(q("#intake-role"), "district");
  await typeInto(q("#intake-message"), "Exploring a readiness pilot.");
}
const submitted = (n = 0) => submitMock.mock.calls[n]![0];

describe("IntakeForm (discovery)", () => {
  it("validation blocks the request: field-level errors, nothing sent", async () => {
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await click(submitButton());
    expect(submitMock).not.toHaveBeenCalled();
    const summary = q('[role="alert"]');
    expect(summary.textContent).toContain(copy.validation.summary);
    expect(document.activeElement).toBe(summary);
    for (const field of ["name", "email", "organization", "role"] as const) {
      expect(summary.querySelector(`a[href="#intake-${field}"]`)).not.toBeNull();
    }
    for (const field of ["name", "email", "organization", "role"] as const) {
      expect(q(`#intake-${field}`).getAttribute("aria-invalid")).toBe("true");
      expect(q(`#intake-${field}-error`).textContent).toContain(copy.validation[field]);
    }
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("idle");
    // fixing a field clears its own error
    const nameInput = q<HTMLInputElement>("#intake-name");
    await act(async () => nameInput.focus());
    await typeInto(nameInput, "Jordan");
    expect(document.activeElement).toBe(nameInput);
    expect(q<HTMLInputElement>("#intake-name").value).toBe("Jordan");
    expect(q("#intake-name").getAttribute("aria-invalid")).toBe("false");
  });

  it("sending → received with the reference; start and submit events fire for the discovery kind", async () => {
    let resolve!: (o: Outcome) => void;
    submitMock.mockReturnValueOnce(new Promise<Outcome>((r) => (resolve = r)));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);

    await focus(q("#intake-name"));
    await focus(q("#intake-email"));
    expect(trackMock).toHaveBeenCalledTimes(1);
    expect(trackMock).toHaveBeenCalledWith({ name: "institutional_form_started" });

    await fillValidDraft();
    await click(submitButton());
    expect(submitButton().disabled).toBe(true);
    expect(submitButton().getAttribute("aria-busy")).toBe("true");
    expect(submitButton().textContent).toContain(copy.sending);
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("sending");

    await act(async () => resolve(ok("AIVO-1A2B3C4D")));
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("false");
    expect(card.textContent).toContain(copy.received.title);
    expect(q('[data-testid="intake-next-step"]').textContent).toContain("Next step:");
    expect(card.textContent).toContain("This is not a booked meeting yet; we propose times when we reply.");
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-1A2B3C4D");
    expect(card.textContent).toContain(copy.noLearnerRecords);
    expect(document.body.querySelector("form")).toBeNull();
    // The form (and the focused submit button) unmounted: focus lands on the receipt, not on <body>.
    expect(document.activeElement).toBe(card);

    expect(trackMock).toHaveBeenCalledWith({ name: "form_submitted", pilot: "undecided" });
    expect(trackMock).toHaveBeenCalledTimes(2);
    const payload = submitted();
    expect(payload).toMatchObject({ kind: "discovery", name: "Jordan Ellis", email: "jordan@district.example", organization: "Lincoln Unified School District", role: "district", message: "Exploring a readiness pilot.", hp: "" });
    expect(String(payload.idempotencyKey)).toMatch(IDEMPOTENCY_KEY_RE);
    for (const key of Object.keys(payload)) expect(key).not.toMatch(/learner|child|student/i);
  });

  it("a NETWORK error offers email fallback and the retry reuses the SAME idempotency key", async () => {
    submitMock.mockResolvedValueOnce(err("NETWORK")).mockResolvedValueOnce(ok("AIVO-2B3C4D5E"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());

    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("unavailable");
    expect(banner.getAttribute("data-reason")).toBe("unreachable");
    expect(banner.textContent).toContain(copy.unavailable.title);
    expect(banner.textContent).toContain(copy.unavailable.bodyUnreachable);
    expect(q('[data-testid="intake-email-fallback"]')).toBeTruthy();
    expect(q<HTMLInputElement>("#intake-organization").value).toBe("Lincoln Unified School District");
    expect(q<HTMLSelectElement>("#intake-role").value).toBe("district");
    expect(trackMock).not.toHaveBeenCalledWith(expect.objectContaining({ name: "form_submitted" }));

    await click(q('[data-testid="intake-retry"]'));
    expect(submitMock).toHaveBeenCalledTimes(2);
    expect(submitted(1).idempotencyKey).toBe(submitted(0).idempotencyKey);
    expect(submitted(1)).toEqual(submitted(0));
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-2B3C4D5E");
  });

  it("429 shows the retry-after seconds and keeps the retry on the same key", async () => {
    submitMock.mockResolvedValueOnce(err("RATE_LIMITED", { retryAfterSeconds: 42 })).mockResolvedValueOnce(ok("AIVO-3C4D5E6F"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("rateLimited");
    expect(banner.textContent).toContain(copy.rateLimited.title);
    expect(banner.textContent).toContain("Please wait 42 seconds before trying again.");
    expect(bodyText()).not.toContain("mailto:");
    await click(q('[data-testid="intake-retry"]'));
    expect(submitted(1).idempotencyKey).toBe(submitted(0).idempotencyKey);
    expect(q('[data-testid="intake-received"]')).toBeTruthy();
  });

  it("503 shows the email fallback carrying the subject; the draft stays", async () => {
    submitMock.mockResolvedValueOnce(err("COMMS_UNCONFIGURED"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("unavailable");
    expect(banner.textContent).toContain(copy.unavailable.title);
    expect(banner.textContent).toContain(copy.unavailable.emailFallback);
    const link = q<HTMLAnchorElement>('[data-testid="intake-email-fallback"]');
    expect(link.getAttribute("href")).toBe("mailto:hello@example.test?subject=Discovery%20call%20request");
    expect(link.textContent).toBe("hello@example.test");
    expect(q<HTMLInputElement>("#intake-name").value).toBe("Jordan Ellis");
    expect(document.body.querySelectorAll("a[href^='mailto:']")).toHaveLength(1);
  });

  it("502 unreachable is the unavailable state WITHOUT the 'nothing was sent' claim (the BFF cannot verify it); an unknown code is the failed state", async () => {
    submitMock.mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "unreachable" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("unavailable");
    expect(banner.getAttribute("data-reason")).toBe("unreachable");
    expect(banner.textContent).toContain(copy.unavailable.title);
    expect(banner.textContent).toContain(copy.unavailable.bodyUnreachable);
    expect(banner.textContent).not.toContain(copy.unavailable.body); // "Nothing was sent…" is the 503 arm only
    expect(banner.textContent).not.toContain("Nothing was sent");
    expect(q('[data-testid="intake-email-fallback"]')).toBeTruthy(); // pipeline down → email fallback still offered
    // A COMMS_UNREACHABLE without any reason (older BFF) is the same unknown outcome.
    submitMock.mockResolvedValueOnce(err("COMMS_UNREACHABLE"));
    await click(q('[data-testid="intake-retry"]'));
    expect(q('[data-testid="intake-banner"]').getAttribute("data-reason")).toBe("unreachable");
    expect(submitted(1).idempotencyKey).toBe(submitted(0).idempotencyKey); // same key: a landed request answers as the original
    submitMock.mockResolvedValueOnce(err("ENQUIRY_FAILED"));
    await click(q('[data-testid="intake-retry"]'));
    const failed = q('[data-testid="intake-banner"]');
    expect(failed.getAttribute("data-state")).toBe("failed");
    // The generic failure does not claim a known negative either (a browser-side
    // NETWORK rejection can follow a request that was written).
    expect(failed.textContent).toContain(copy.failed.title);
    expect(copy.failed.title).not.toMatch(/not sent/i);
  });

  it("503 COMMS_UNCONFIGURED is the one arm that may say 'nothing was sent' — the BFF never called the pipeline", async () => {
    submitMock.mockResolvedValueOnce(err("COMMS_UNCONFIGURED"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("unavailable");
    expect(banner.getAttribute("data-reason")).toBe("unconfigured");
    expect(banner.textContent).toContain(copy.unavailable.body);
    expect(banner.textContent).not.toContain(copy.unavailable.bodyUnreachable);
  });

  it("C12/D01: ENQUIRY_CONFLICT is its own alert with the server's original reference; the draft stays; focus lands on Restore original", async () => {
    // Send 1 (draft A) → lost response. The visitor edits (draft B) and retries under the same key → 409.
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    expect(q('[data-testid="intake-banner"]').getAttribute("data-state")).toBe("unavailable");
    await typeInto(q("#intake-organization"), "Lincoln Unified — edited");
    await click(q('[data-testid="intake-retry"]'));

    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("conflict");
    expect(banner.getAttribute("role")).toBe("alert");
    expect(banner.textContent).toContain(copy.conflict.title);
    expect(banner.textContent).toContain("under reference AIVO-1A2B3C4D");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-1A2B3C4D");
    // Not the generic failure copy, and not a fabricated receipt card.
    expect(banner.textContent).not.toContain(copy.failed.title);
    expect(document.body.querySelector('[data-testid="intake-received"]')).toBeNull();
    // Inputs kept exactly as edited.
    expect(q<HTMLInputElement>("#intake-organization").value).toBe("Lincoln Unified — edited");
    expect(q<HTMLInputElement>("#intake-name").value).toBe("Jordan Ellis");
    // Both correction paths are real buttons; focus moved to the first one.
    const restore = q<HTMLButtonElement>('[data-testid="intake-restore-original"]');
    const asNew = q<HTMLButtonElement>('[data-testid="intake-send-as-new"]');
    expect(restore.textContent).toContain(copy.conflict.restore);
    expect(asNew.textContent).toContain(copy.conflict.sendAsNew);
    expect(restore.className).toContain("hit-target");
    expect(document.activeElement).toBe(restore);
    expect(submitted(1).idempotencyKey).toBe(submitted(0).idempotencyKey);
  });

  it("C12/D01: Restore original replays the FIRST draft under the SAME key and renders the duplicate receipt only from the server's answer", async () => {
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" }))
      .mockResolvedValueOnce(ok("AIVO-1A2B3C4D", true));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — edited");
    await typeInto(q("#intake-message"), "Changed my mind about the pilot.");
    await click(q('[data-testid="intake-retry"]'));
    expect(q('[data-testid="intake-banner"]').getAttribute("data-state")).toBe("conflict");

    await click(q('[data-testid="intake-restore-original"]'));
    expect(submitMock).toHaveBeenCalledTimes(3);
    expect(submitted(2).idempotencyKey).toBe(submitted(0).idempotencyKey);
    expect(submitted(2)).toEqual(submitted(0)); // the original payload, byte for byte
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("true");
    expect(card.textContent).toContain(copy.duplicate.title);
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-1A2B3C4D");
  });

  it("C12/D01: Send as new mints a FRESH key for the edited draft; the new reference comes from the server", async () => {
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" }))
      .mockResolvedValueOnce(ok("AIVO-5E6F7A8B"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — edited");
    await click(q('[data-testid="intake-retry"]'));

    await click(q('[data-testid="intake-send-as-new"]'));
    expect(submitMock).toHaveBeenCalledTimes(3);
    expect(submitted(2).idempotencyKey).not.toBe(submitted(0).idempotencyKey);
    expect(String(submitted(2).idempotencyKey)).toMatch(IDEMPOTENCY_KEY_RE);
    expect(submitted(2).organization).toBe("Lincoln Unified — edited");
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("false");
    expect(card.textContent).toContain(copy.received.title);
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-5E6F7A8B");
  });

  it("C12/D01: a conflict on the very first send (or on the restored draft) offers Send as new only — never a restore the server would refuse again", async () => {
    submitMock.mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("conflict");
    expect(document.body.querySelector('[data-testid="intake-restore-original"]')).toBeNull();
    // No restore button → the body must not invite one (fix-3).
    expect(banner.textContent).toContain(copy.conflict.bodyNoRestore.replace("{ref}", "AIVO-1A2B3C4D"));
    expect(banner.textContent).not.toContain("Restore the original");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-1A2B3C4D");
    const asNew = q<HTMLButtonElement>('[data-testid="intake-send-as-new"]');
    expect(asNew).toBeTruthy();
    expect(document.activeElement).toBe(asNew);
    expect(q<HTMLInputElement>("#intake-name").value).toBe("Jordan Ellis");
  });

  it("D01 fix-1: a 409 answering the restore itself says 'that earlier version doesn't match either' and offers Send as new only — the client never guesses twice", async () => {
    // A → lost; B → timed out but landed; C → 409 with B's reference. The snapshot is A, so the restore is refused too.
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "timeout" }))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-B0B0B0B0", correction: "resubmit_with_new_key" }))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-B0B0B0B0", correction: "resubmit_with_new_key" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — B");
    await click(q('[data-testid="intake-retry"]'));
    await typeInto(q("#intake-organization"), "Lincoln Unified — C");
    await click(q('[data-testid="intake-retry"]'));
    let banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("conflict");
    // First 409: the ordinary conflict copy, restore offered and worded as what it does.
    expect(banner.textContent).toContain("under reference AIVO-B0B0B0B0");
    expect(banner.textContent).not.toContain(copy.conflict.bodyRestoreRefused);
    const restore = q<HTMLButtonElement>('[data-testid="intake-restore-original"]');
    expect(restore.textContent).toContain(copy.conflict.restore);
    expect(copy.conflict.restore).toBe("Restore what I sent first");

    await click(restore);
    expect(submitMock).toHaveBeenCalledTimes(4);
    expect(submitted(3).idempotencyKey).toBe(submitted(0).idempotencyKey);
    banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("conflict");
    expect(banner.getAttribute("role")).toBe("alert");
    // Second 409 (to the restore): the distinct honest line, the reference kept, restore gone, Send as new focused.
    expect(banner.textContent).toContain(copy.conflict.bodyRestoreRefused);
    expect(banner.textContent).not.toContain("Restore the original");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-B0B0B0B0");
    expect(document.body.querySelector('[data-testid="intake-restore-original"]')).toBeNull();
    expect(document.activeElement).toBe(q('[data-testid="intake-send-as-new"]'));
    expect(document.body.querySelector('[data-testid="intake-received"]')).toBeNull();
    // A conflict on the very first send is NOT "doesn't match either" — nothing was restored.
    if (root) act(() => root!.unmount());
    submitMock.mockReset();
    submitMock.mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    expect(q('[data-testid="intake-banner"]').textContent).not.toContain(copy.conflict.bodyRestoreRefused);
    expect(q('[data-testid="intake-banner"]').textContent).toContain("under reference AIVO-1A2B3C4D");
  });

  it("D01 fix-1: the duplicate receipt says explicitly that no second request was created, and the receipt card takes focus", async () => {
    submitMock.mockResolvedValueOnce(err("NETWORK")).mockResolvedValueOnce(ok("AIVO-1A2B3C4D", true));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    await click(q('[data-testid="intake-retry"]'));
    const card = q<HTMLDivElement>('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("true");
    expect(card.textContent).toContain("We didn't create a second one.");
    expect(card.textContent).toContain(copy.duplicate.body);
    expect(card.getAttribute("role")).toBe("status");
    expect(card.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(card);
  });

  it("C12/D01: a 409 without a reference still renders the conflict state with the no-reference copy — inviting a restore only when one is offered", async () => {
    // First send → 409 without a reference: nothing to restore, so the body names Send as new alone.
    submitMock.mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: null, correction: "resubmit_with_new_key" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    let banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("conflict");
    expect(banner.textContent).toContain(copy.conflict.bodyNoRefNoRestore);
    expect(banner.textContent).not.toContain("Restore the original");
    expect(document.body.querySelector('[data-testid="intake-restore-original"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="intake-conflict-reference"]')).toBeNull();
    // A lost → edit → 409 without a reference: the snapshot differs, the restore is offered, and the body says so.
    if (root) act(() => root!.unmount());
    submitMock.mockReset();
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: null, correction: "resubmit_with_new_key" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — B");
    await click(q('[data-testid="intake-retry"]'));
    banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("conflict");
    expect(banner.textContent).toContain(copy.conflict.bodyNoRef);
    expect(q('[data-testid="intake-restore-original"]')).toBeTruthy();
    expect(document.body.querySelector('[data-testid="intake-conflict-reference"]')).toBeNull();
  });

  it("D01 fix-3: a restore the server refused is never offered again under the same key — an edit + ordinary submit that 409s again renders the no-restore copy and Send as new only; a fresh key starts clean", async () => {
    // A → lost; B → timed out but landed; C → 409 with B's reference; restore A → 409 (refused).
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "timeout" }))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-B0B0B0B0", correction: "resubmit_with_new_key" }))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-B0B0B0B0", correction: "resubmit_with_new_key" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — B");
    await click(q('[data-testid="intake-retry"]'));
    await typeInto(q("#intake-organization"), "Lincoln Unified — C");
    await click(q('[data-testid="intake-retry"]'));
    await click(q('[data-testid="intake-restore-original"]'));
    expect(submitMock).toHaveBeenCalledTimes(4);
    const originalKey = submitted(0).idempotencyKey;
    expect(q('[data-testid="intake-banner"]').textContent).toContain(copy.conflict.bodyRestoreRefused);
    expect(document.body.querySelector('[data-testid="intake-restore-original"]')).toBeNull();

    // The visitor edits again (D ≠ A) and uses the ORDINARY submit button, still
    // on the same key. The server still holds B → 409. The snapshot A differs
    // from D, but the server already refused A under this key: no restore.
    submitMock.mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-B0B0B0B0", correction: "resubmit_with_new_key" }));
    await typeInto(q("#intake-message"), "Edited again after the refusal.");
    await click(submitButton());
    expect(submitMock).toHaveBeenCalledTimes(5);
    expect(submitted(4).idempotencyKey).toBe(originalKey);
    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("conflict");
    expect(banner.getAttribute("role")).toBe("alert");
    expect(document.body.querySelector('[data-testid="intake-restore-original"]')).toBeNull();
    // Not the "doesn't match either" line (nothing was restored this time), and
    // not the ordinary line either (it invites a restore): the no-restore copy.
    expect(banner.textContent).toContain(copy.conflict.bodyNoRestore.replace("{ref}", "AIVO-B0B0B0B0"));
    expect(banner.textContent).not.toContain(copy.conflict.bodyRestoreRefused);
    expect(banner.textContent).not.toContain("Restore the original");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-B0B0B0B0");
    expect(document.activeElement).toBe(q('[data-testid="intake-send-as-new"]'));
    expect(q<HTMLTextAreaElement>("#intake-message").value).toBe("Edited again after the refusal.");
    expect(document.body.querySelector('[data-testid="intake-received"]')).toBeNull();
    // A further edit + submit under the same key: still no restore (the memory holds for the key).
    submitMock.mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-B0B0B0B0", correction: "resubmit_with_new_key" }));
    await typeInto(q("#intake-message"), "And once more.");
    await click(submitButton());
    expect(submitMock).toHaveBeenCalledTimes(6);
    expect(document.body.querySelector('[data-testid="intake-restore-original"]')).toBeNull();
    expect(new Set(submitMock.mock.calls.map((c) => c[0].idempotencyKey)).size).toBe(1);

    // Send as new: fresh key, the receipt is the server's; then "send another"
    // (fresh key again) → a NEW conflict chain offers the restore as usual —
    // the refusal memory belonged to the key that was left behind.
    submitMock.mockResolvedValueOnce(ok("AIVO-D0D0D0D0", false));
    await click(q('[data-testid="intake-send-as-new"]'));
    expect(submitted(6).idempotencyKey).not.toBe(originalKey);
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-D0D0D0D0");
    await click(q<HTMLButtonElement>('[data-testid="intake-received"] button'));
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-E0E0E0E0", correction: "resubmit_with_new_key" }));
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — F");
    await click(q('[data-testid="intake-retry"]'));
    expect(submitted(7).idempotencyKey).toBe(submitted(8).idempotencyKey);
    expect(submitted(8).idempotencyKey).not.toBe(originalKey);
    expect(q('[data-testid="intake-restore-original"]')).toBeTruthy();
    expect(q('[data-testid="intake-banner"]').textContent).toContain("under reference AIVO-E0E0E0E0. Restore the original");
  });

  it("D01: COMMS_UNREACHABLE with reason=timeout is the timeout state — draft kept, email fallback, retry focused on the SAME key", async () => {
    submitMock.mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "timeout" })).mockResolvedValueOnce(ok("AIVO-1A2B3C4D", true));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("timeout");
    expect(banner.getAttribute("role")).toBe("alert");
    expect(banner.textContent).toContain(copy.timeout.title);
    expect(banner.textContent).toContain(copy.timeout.body);
    expect(banner.textContent).not.toContain("Nothing was sent"); // unknown outcome is not claimed either way
    expect(q('[data-testid="intake-email-fallback"]').getAttribute("href")).toBe("mailto:hello@example.test?subject=Discovery%20call%20request");
    expect(q<HTMLInputElement>("#intake-organization").value).toBe("Lincoln Unified School District");
    expect(submitButton().disabled).toBe(false); // no spinner left running
    const retry = q<HTMLButtonElement>('[data-testid="intake-retry"]');
    expect(document.activeElement).toBe(retry);
    expect(retry.className).toContain("hit-target");
    await click(retry);
    expect(submitted(1).idempotencyKey).toBe(submitted(0).idempotencyKey);
    // The request had landed: the replay is the original receipt, not a second lead.
    expect(q('[data-testid="intake-received"]').getAttribute("data-duplicate")).toBe("true");
  });

  it("D01: the browser-side bound ends a stalled BFF call in the timeout state (no infinite spinner)", async () => {
    vi.useFakeTimers();
    submitMock.mockImplementationOnce(
      (_input, init) =>
        new Promise<Outcome>((resolve) => {
          init?.signal?.addEventListener("abort", () => resolve(err("NETWORK")));
        }),
    );
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("sending");
    expect(submitMock.mock.calls[0]![1]?.signal).toBeInstanceOf(AbortSignal);
    await act(async () => {
      vi.advanceTimersByTime(14_999);
    });
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("sending");
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("timeout");
    expect(q('[data-testid="intake-banner"]').textContent).toContain(copy.timeout.title);
    expect(q<HTMLInputElement>("#intake-name").value).toBe("Jordan Ellis");
    expect(document.activeElement).toBe(q('[data-testid="intake-retry"]'));
  });

  it("D01: focus lands on the retry button for the failed, rate-limited and unavailable states", async () => {
    submitMock
      .mockResolvedValueOnce(err("ENQUIRY_FAILED"))
      .mockResolvedValueOnce(err("RATE_LIMITED", { retryAfterSeconds: 9 }))
      .mockResolvedValueOnce(err("COMMS_UNCONFIGURED"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    for (const state of ["failed", "rateLimited", "unavailable"]) {
      const banner = q('[data-testid="intake-banner"]');
      expect(banner.getAttribute("data-state")).toBe(state);
      expect(banner.getAttribute("role")).toBe("alert");
      const retry = q<HTMLButtonElement>('[data-testid="intake-retry"]');
      expect(document.activeElement, state).toBe(retry);
      if (state !== "unavailable") await click(retry);
    }
  });

  it("D01 fix-2: an invalid 'Send as new' rotates nothing — the restore that follows replays the original under the ORIGINAL key and renders the duplicate receipt, never a second lead", async () => {
    // A lost → edited B → 409 with A's reference: restore is offered.
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-0R161NA1", correction: "resubmit_with_new_key" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — edited");
    await click(q('[data-testid="intake-retry"]'));
    expect(q('[data-testid="intake-banner"]').getAttribute("data-state")).toBe("conflict");
    const originalKey = submitted(0).idempotencyKey;

    // The visitor blanks the email and presses "Send as new": validation stops the send.
    await typeInto(q("#intake-email"), "");
    await click(q('[data-testid="intake-send-as-new"]'));
    expect(submitMock).toHaveBeenCalledTimes(2); // nothing left the browser
    expect(q("#intake-email").getAttribute("aria-invalid")).toBe("true");
    // The conflict banner (original reference + restore) is still on screen, and it still belongs to the key it names.
    expect(q('[data-testid="intake-banner"]').getAttribute("data-state")).toBe("conflict");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-0R161NA1");

    // What the server receives decides whether a second lead exists: only the
    // ORIGINAL key answers the original receipt; any other key would mint one.
    submitMock.mockImplementationOnce(async (input) =>
      input.idempotencyKey === originalKey ? ok("AIVO-0R161NA1", true) : ok("AIVO-5EC0ND01", false),
    );
    await click(q('[data-testid="intake-restore-original"]'));
    expect(submitMock).toHaveBeenCalledTimes(3);
    expect(submitted(2).idempotencyKey).toBe(originalKey);
    expect(submitted(2)).toEqual(submitted(0)); // the original payload, byte for byte
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("true");
    expect(card.textContent).toContain(copy.duplicate.title);
    expect(card.textContent).not.toContain(copy.received.title);
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-0R161NA1");
  });

  it("D01 fix-2: a retry after a timed-out restore stays on the ORIGINAL key — the form's key is realigned by the restore", async () => {
    submitMock
      .mockResolvedValueOnce(err("NETWORK"))
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-0R161NA1", correction: "resubmit_with_new_key" }))
      .mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "timeout" }))
      .mockResolvedValueOnce(ok("AIVO-0R161NA1", true));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    await typeInto(q("#intake-organization"), "Lincoln Unified — edited");
    await click(q('[data-testid="intake-retry"]'));
    // A valid "Send as new" would have rotated the key; the visitor instead
    // restores, the restore times out, and the plain retry must follow the
    // restored key, not a stale one.
    await click(q('[data-testid="intake-restore-original"]'));
    expect(q('[data-testid="intake-banner"]').getAttribute("data-state")).toBe("timeout");
    expect(q<HTMLInputElement>("#intake-organization").value).toBe("Lincoln Unified School District"); // the restored draft is what the inputs show
    await click(q('[data-testid="intake-retry"]'));
    expect(submitMock).toHaveBeenCalledTimes(4);
    const keys = submitMock.mock.calls.map((c) => c[0].idempotencyKey);
    expect(new Set(keys).size).toBe(1); // one key across the whole chain
    expect(submitted(3).organization).toBe("Lincoln Unified School District");
    expect(q('[data-testid="intake-received"]').getAttribute("data-duplicate")).toBe("true");
  });

  it("a honeypot 2xx with a null reference shows generic receipt and its server next step", async () => {
    submitMock.mockResolvedValueOnce({
      status: "success",
      data: { success: true, reference: null, duplicate: false, nextStep: { replyWithinBusinessDays: 3 } },
    });
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("false");
    expect(card.textContent).toContain(copy.received.title);
    expect(q('[data-testid="intake-next-step"]').textContent).toBe(copy.received.nextStep.replace("{days}", "3"));
    expect(document.body.querySelector('[data-testid="intake-reference"]')).toBeNull();
    expect(card.textContent).not.toMatch(/Reference AIVO-/);
  });

  it("D01 long-translation check: ~3× labels render in full and wrap — no truncation on the conflict actions or retry", async () => {
    LONG.on = true;
    submitMock.mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" }));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const asNew = q<HTMLButtonElement>('[data-testid="intake-send-as-new"]');
    const longLabel = stretch(copy.conflict.sendAsNew);
    expect(longLabel.length).toBeGreaterThan(copy.conflict.sendAsNew.length * 2.5);
    expect(asNew.textContent).toContain(longLabel);
    for (const el of [asNew, asNew.parentElement!, q('[data-testid="intake-banner"]')]) {
      expect(el.className).not.toMatch(/truncate|whitespace-nowrap|overflow-hidden/);
    }
    expect(asNew.parentElement!.className).toContain("flex-wrap");
    // The reference chip may not clip either.
    expect(q('[data-testid="intake-conflict-reference"]').className).toContain("max-w-full");
  });

  it("a replay renders the duplicate state with the same reference", async () => {
    submitMock.mockResolvedValueOnce(ok("AIVO-1A2B3C4D", true));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("true");
    expect(card.textContent).toContain(copy.duplicate.title);
    expect(card.textContent).toContain(copy.duplicate.body);
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-1A2B3C4D");
    expect(card.textContent).not.toContain(copy.received.title);
  });

  it("'send another' returns an empty form with a fresh idempotency key", async () => {
    submitMock.mockResolvedValueOnce(ok("AIVO-1A2B3C4D")).mockResolvedValueOnce(ok("AIVO-9F8E7D6C"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    const another = [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === copy.received.another)!;
    await click(another);
    expect(q<HTMLInputElement>("#intake-name").value).toBe("");
    await fillValidDraft();
    await click(submitButton());
    expect(submitted(1).idempotencyKey).not.toBe(submitted(0).idempotencyKey);
    expect(String(submitted(1).idempotencyKey)).toMatch(IDEMPOTENCY_KEY_RE);
  });

  it("no field name or id mentions a learner, child or student; the honeypot is out of the tab order", () => {
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    const controls = [...document.body.querySelectorAll("input, select, textarea")];
    expect(controls.length).toBeGreaterThanOrEqual(6);
    for (const c of controls) {
      expect(c.getAttribute("name") ?? "").not.toMatch(/learner|child|student/i);
      expect(c.getAttribute("id") ?? "").not.toMatch(/learner|child|student/i);
    }
    const hp = q<HTMLInputElement>("#intake-hp");
    expect(hp.tabIndex).toBe(-1);
    expect(hp.closest("[aria-hidden]")).toBeTruthy();
    expect(bodyText()).toContain(copy.noLearnerRecords);
  });
});

describe("IntakeForm (partner)", () => {
  it("uses the enquiry catalog and raises no analytics event at all", async () => {
    submitMock.mockResolvedValueOnce(ok("AIVO-4D5E6F7A"));
    render(<IntakeForm kind="partner" fallbackEmail="hello@example.test" subjectLine="Partnership enquiry" />);
    const partnerCopy = enMessages.marketing.gtm.enquiry.intake;
    expect(submitButton().textContent).toContain(partnerCopy.submit);
    await focus(q("#intake-name"));
    await fillValidDraft();
    await choose(q("#intake-role"), "foundation");
    await click(submitButton());
    expect(submitted()).toMatchObject({ kind: "partner", role: "foundation" });
    expect(q('[data-testid="intake-received"]').textContent).toContain(partnerCopy.received.title);
    expect(trackMock).not.toHaveBeenCalled();
  });
});
