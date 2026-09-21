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
 *   • no field name or id matches /learner|child|student/.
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
const submitMock = vi.fn<(input: Submission) => Promise<Outcome>>();
vi.mock("@/lib/api", () => ({ submitEnquiry: (input: Submission) => submitMock(input) }));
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
    for (const field of ["name", "email", "organization", "role"] as const) {
      expect(q(`#intake-${field}`).getAttribute("aria-invalid")).toBe("true");
      expect(q(`#intake-${field}-error`).textContent).toContain(copy.validation[field]);
    }
    expect(q('[data-testid="intake-form"]').getAttribute("data-phase")).toBe("idle");
    // fixing a field clears its own error
    await typeInto(q("#intake-name"), "Jordan");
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
    expect(card.textContent).toContain("This is not a booked meeting yet; we propose times when we reply.");
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-1A2B3C4D");
    expect(card.textContent).toContain(copy.noLearnerRecords);
    expect(document.body.querySelector("form")).toBeNull();

    expect(trackMock).toHaveBeenCalledWith({ name: "form_submitted", pilot: "undecided" });
    expect(trackMock).toHaveBeenCalledTimes(2);
    const payload = submitted();
    expect(payload).toMatchObject({ kind: "discovery", name: "Jordan Ellis", email: "jordan@district.example", organization: "Lincoln Unified School District", role: "district", message: "Exploring a readiness pilot.", hp: "" });
    expect(String(payload.idempotencyKey)).toMatch(IDEMPOTENCY_KEY_RE);
    for (const key of Object.keys(payload)) expect(key).not.toMatch(/learner|child|student/i);
  });

  it("a failed submit keeps the draft and the retry reuses the SAME idempotency key", async () => {
    submitMock.mockResolvedValueOnce(err("NETWORK")).mockResolvedValueOnce(ok("AIVO-2B3C4D5E"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());

    const banner = q('[data-testid="intake-banner"]');
    expect(banner.getAttribute("data-state")).toBe("failed");
    expect(banner.getAttribute("role")).toBe("alert");
    expect(banner.textContent).toContain(copy.failed.title);
    expect(banner.textContent).toContain(copy.failed.body);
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

  it("502 unreachable is the same unavailable state; an unknown code is the failed state", async () => {
    submitMock.mockResolvedValueOnce(err("COMMS_UNREACHABLE"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    expect(q('[data-testid="intake-banner"]').getAttribute("data-state")).toBe("unavailable");
    submitMock.mockResolvedValueOnce(err("ENQUIRY_FAILED"));
    await click(q('[data-testid="intake-retry"]'));
    expect(q('[data-testid="intake-banner"]').getAttribute("data-state")).toBe("failed");
  });

  it("C12: ENQUIRY_CONFLICT keeps the draft and the retry resubmits with a FRESH idempotency key", async () => {
    submitMock
      .mockResolvedValueOnce(err("ENQUIRY_CONFLICT", { reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" }))
      .mockResolvedValueOnce(ok("AIVO-5E6F7A8B"));
    render(<IntakeForm kind="discovery" fallbackEmail="hello@example.test" subjectLine="Discovery call request" />);
    await fillValidDraft();
    await click(submitButton());
    expect(q('[data-testid="intake-banner"]').getAttribute("data-state")).toBe("failed");
    expect(q<HTMLInputElement>("#intake-organization").value).toBe("Lincoln Unified School District");
    await click(q('[data-testid="intake-retry"]'));
    expect(submitMock).toHaveBeenCalledTimes(2);
    expect(submitted(1).idempotencyKey).not.toBe(submitted(0).idempotencyKey);
    expect(String(submitted(1).idempotencyKey)).toMatch(IDEMPOTENCY_KEY_RE);
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-5E6F7A8B");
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
