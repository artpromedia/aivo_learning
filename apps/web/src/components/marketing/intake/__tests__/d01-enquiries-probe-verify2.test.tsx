// @vitest-environment jsdom
/**
 * D01 §5 verification probes — round 2 (contract C12). Same harness as
 * IntakeForm.test.tsx: the REAL component, the shipped English catalog, the
 * api boundary mocked. These probes attack the conflict correction paths in
 * interleavings neither the shipped suite nor the round-0/1 probes exercise:
 * the visitor keeps editing and uses the ORDINARY submit button after the
 * server has already refused the restore of the first-sent snapshot.
 *
 *   · Test 1: after a refused restore, an edit + ordinary submit under the
 *     same key must NOT re-offer "Restore what I sent first" for the snapshot
 *     the server refused one step earlier (verify-2 MINOR F1, fixed in
 *     fix-3: the form remembers the refused key). Pinned: no restore button,
 *     the no-restore copy (never "Restore the original"), Send as new
 *     focused, no receipt, one key across the whole chain.
 *   · Test 2: "Send as new" after that chain sends exactly what the inputs
 *     show, once, under one fresh key; the receipt is the server's.
 *   · Test 3: the mailto fallback is offered only in the timeout /
 *     unavailable arms (pipeline possibly down), never on rate-limited,
 *     failed or conflict; the receipt card is a focused polite live region
 *     and no banner survives beside it.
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
vi.mock("@/lib/marketing/analytics", () => ({ track: () => undefined }));

import { IntakeForm } from "../IntakeForm";

const copy = enMessages.marketing.gtm.discovery.intake;
const ok = (reference: string, duplicate = false): Outcome => ({ status: "success", data: { success: true, reference, duplicate } });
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

/**
 * Drive the form to a REFUSED restore: A lost → B timed out (landed) → C 409
 * with B's reference → restore A → 409 again (the server holds B).
 */
async function reachRefusedRestore() {
  submitMock
    .mockResolvedValueOnce(err("NETWORK"))
    .mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "timeout" }))
    .mockResolvedValueOnce(conflict("AIVO-B0B0B0B0"))
    .mockResolvedValueOnce(conflict("AIVO-B0B0B0B0"));
  mount();
  await fillValidDraft();
  await click(submitButton());
  await typeInto(q("#intake-organization"), "Lincoln Unified — B");
  await click(q('[data-testid="intake-retry"]'));
  await typeInto(q("#intake-organization"), "Lincoln Unified — C");
  await click(q('[data-testid="intake-retry"]'));
  expect(banner().getAttribute("data-state")).toBe("conflict");
  await click(q('[data-testid="intake-restore-original"]'));
  expect(submitMock).toHaveBeenCalledTimes(4);
  expect(banner().textContent).toContain(copy.conflict.bodyRestoreRefused);
  expect(maybe('[data-testid="intake-restore-original"]')).toBeNull();
}

describe("D01 enquiries probe (round 2) — IntakeForm conflict correction paths", () => {
  it("after a refused restore, an edit + ordinary submit under the same key never re-offers the refused restore — the no-restore copy, Send as new only, no receipt, one key", async () => {
    await reachRefusedRestore();
    const originalKey = submitted(0).idempotencyKey;
    // The visitor edits (D) and uses the ordinary submit button, which is
    // still on screen under the same key. The server still holds B → 409.
    submitMock.mockResolvedValueOnce(conflict("AIVO-B0B0B0B0"));
    await typeInto(q("#intake-message"), "Edited again after the refusal.");
    await click(submitButton());
    expect(submitMock).toHaveBeenCalledTimes(5);
    expect(submitted(4).idempotencyKey).toBe(originalKey);
    expect(banner().getAttribute("data-state")).toBe("conflict");
    expect(banner().getAttribute("role")).toBe("alert");
    expect(q('[data-testid="intake-conflict-reference"]').textContent).toBe("Reference AIVO-B0B0B0B0");
    expect(maybe('[data-testid="intake-received"]')).toBeNull();
    expect(q<HTMLTextAreaElement>("#intake-message").value).toBe("Edited again after the refusal.");

    // Fix-3 (verify-2 F1): the server refused the replay of snapshot A under
    // this key one step ago, so it is NOT offered again — and the body does
    // not invite it either. Send as new is the one action, and it has focus.
    expect(maybe('[data-testid="intake-restore-original"]')).toBeNull();
    expect(banner().textContent).toContain(copy.conflict.bodyNoRestore.replace("{ref}", "AIVO-B0B0B0B0"));
    expect(banner().textContent).not.toContain("Restore the original");
    expect(banner().textContent).not.toContain(copy.conflict.bodyRestoreRefused);
    expect(document.activeElement).toBe(q('[data-testid="intake-send-as-new"]'));
    expect(submitMock).toHaveBeenCalledTimes(5); // nothing further left the browser
    // One key across the entire chain: no retry path minted a second lead.
    expect(new Set(submitMock.mock.calls.map((c) => c[0].idempotencyKey)).size).toBe(1);
  });

  it("Send as new after that chain sends exactly what the inputs show, once, under one fresh key; the receipt is the server's", async () => {
    await reachRefusedRestore();
    submitMock.mockResolvedValueOnce(conflict("AIVO-B0B0B0B0"));
    await typeInto(q("#intake-message"), "Edited again after the refusal.");
    await click(submitButton());
    expect(maybe('[data-testid="intake-received"]')).toBeNull();
    const shown = {
      name: q<HTMLInputElement>("#intake-name").value,
      organization: q<HTMLInputElement>("#intake-organization").value,
      message: q<HTMLTextAreaElement>("#intake-message").value,
    };
    submitMock.mockResolvedValueOnce(ok("AIVO-D0D0D0D0", false));
    await click(q('[data-testid="intake-send-as-new"]'));
    const last = submitMock.mock.calls.length - 1;
    expect(last).toBe(5);
    expect(submitted(last).idempotencyKey).not.toBe(submitted(0).idempotencyKey);
    expect(String(submitted(last).idempotencyKey)).toMatch(IDEMPOTENCY_KEY_RE);
    expect(submitted(last)).toMatchObject(shown); // what the visitor saw is what went out
    expect(new Set([0, 1, 2, 3, 4].map((i) => submitted(i).idempotencyKey)).size).toBe(1);
    const card = q('[data-testid="intake-received"]');
    expect(card.getAttribute("data-duplicate")).toBe("false");
    expect(q('[data-testid="intake-reference"]').textContent).toBe("Reference AIVO-D0D0D0D0");
    expect(maybe('[data-testid="intake-banner"]')).toBeNull();
  });

  it("the mailto fallback is offered only while the pipeline may be down (timeout / unavailable), never on rate-limited, failed or conflict; the receipt card is a focused polite live region", async () => {
    submitMock
      .mockResolvedValueOnce(err("RATE_LIMITED", { retryAfterSeconds: 5 }))
      .mockResolvedValueOnce(err("ENQUIRY_FAILED"))
      .mockResolvedValueOnce(conflict("AIVO-1A2B3C4D"))
      .mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "timeout" }))
      .mockResolvedValueOnce(err("COMMS_UNREACHABLE", { reason: "unreachable" }))
      .mockResolvedValueOnce(ok("AIVO-1A2B3C4D", true));
    mount();
    await fillValidDraft();
    await click(submitButton());
    expect(banner().getAttribute("data-state")).toBe("rateLimited");
    expect(maybe('a[href^="mailto:"]')).toBeNull();
    await click(q('[data-testid="intake-retry"]'));
    expect(banner().getAttribute("data-state")).toBe("failed");
    expect(maybe('a[href^="mailto:"]')).toBeNull();
    await click(q('[data-testid="intake-retry"]'));
    expect(banner().getAttribute("data-state")).toBe("conflict");
    expect(maybe('a[href^="mailto:"]')).toBeNull();
    await click(submitButton()); // same key, ordinary submit
    expect(banner().getAttribute("data-state")).toBe("timeout");
    expect(document.body.querySelectorAll('a[href^="mailto:"]')).toHaveLength(1);
    await click(q('[data-testid="intake-retry"]'));
    expect(banner().getAttribute("data-state")).toBe("unavailable");
    expect(banner().getAttribute("data-reason")).toBe("unreachable");
    expect(document.body.querySelectorAll('a[href^="mailto:"]')).toHaveLength(1);
    await click(q('[data-testid="intake-retry"]'));
    // One key across all six sends; the receipt is the server's duplicate answer.
    expect(new Set(submitMock.mock.calls.map((c) => c[0].idempotencyKey)).size).toBe(1);
    const card = q<HTMLDivElement>('[data-testid="intake-received"]');
    expect(card.getAttribute("role")).toBe("status");
    expect(card.getAttribute("aria-live")).toBeNull(); // role=status implies polite; no assertive override
    expect(document.activeElement).toBe(card);
    expect(maybe('[data-testid="intake-banner"]')).toBeNull();
    expect(maybe("form")).toBeNull();
    expect(card.textContent).toContain("We didn't create a second one.");
  });
});
