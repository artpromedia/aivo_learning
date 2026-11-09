// @vitest-environment jsdom
/**
 * B03: a district/platform admin's objective-pin flow collects a support
 * reason before any child-level read, then sends it as `x-support-reason`
 * on every learning-svc call (reads and the pin write). Teachers are never
 * asked.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import { ObjectivePinSection } from "../ObjectivePinSection";

const LEARNER = "dddddddd-4444-4444-8444-444444444401";
const REASON = "Reviewing the district pin request";

type Call = { url: string; method: string; reason: string | null };
let calls: Call[] = [];

function headerOf(init: RequestInit | undefined, name: string): string | null {
  const h = init?.headers;
  if (!h) return null;
  if (h instanceof Headers) return h.get(name);
  const rec = h as Record<string, string>;
  return rec[name] ?? null;
}

beforeEach(() => {
  calls = [];
  window.sessionStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? "GET", reason: headerOf(init, "x-support-reason") });
      const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body, headers: new Headers() }) as unknown as Response;
      if (url.includes("/objective-pins")) return json({ pins: [] });
      if (url.endsWith("/objective-pin")) return json({ pin: { id: "p1", tutorSlug: "sage", objectiveId: "4.NF.A.1", pinnedAt: "2026-10-25T00:00:00Z" } });
      if (url.includes("/adaptive/domains/sage")) {
        return json({ subject: "Math", target: { boundSkill: { standardCode: "4.NF.A.1" }, objectiveText: "Compare fractions", targetGrade: "4" } });
      }
      throw new Error(`unexpected fetch ${url}`);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); });
};

function setValue(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

const q = <T extends Element>(sel: string) => document.querySelector<T>(sel);

describe("objective pin — B03 support reason", () => {
  it("an admin without a reason sees the prompt and nothing child-level is fetched", async () => {
    await renderWithIntl(<ObjectivePinSection learnerId={LEARNER} tutorSlugs={["sage"]} districtManaged supportReasonRequired />);
    await flush();
    expect(q('[data-state="support-reason-required"]')).toBeTruthy();
    expect(calls).toHaveLength(0);

    await act(async () => { q<HTMLButtonElement>('[data-testid="support-reason-open"]')!.click(); });
    expect(q('[data-testid="support-reason-dialog"]')?.textContent).toContain("Reason for accessing this student's data");
    expect(document.body.textContent).toContain("This is recorded for the school's audit log.");

    // Too short: the dialog stays open with a validation message.
    await act(async () => { setValue(q<HTMLTextAreaElement>('[data-testid="support-reason-input"]')!, "short"); });
    await act(async () => { q<HTMLButtonElement>('[data-testid="support-reason-continue"]')!.click(); });
    expect(document.body.textContent).toContain("Enter at least 10 characters.");
    expect(calls).toHaveLength(0);
  });

  it("with a reason, reads and the district-managed pin carry x-support-reason and the pin succeeds", async () => {
    await renderWithIntl(<ObjectivePinSection learnerId={LEARNER} tutorSlugs={["sage"]} districtManaged supportReasonRequired />);
    await flush();
    await act(async () => { q<HTMLButtonElement>('[data-testid="support-reason-open"]')!.click(); });
    await act(async () => { setValue(q<HTMLTextAreaElement>('[data-testid="support-reason-input"]')!, REASON); });
    await act(async () => { q<HTMLButtonElement>('[data-testid="support-reason-continue"]')!.click(); });
    await flush();

    expect(window.sessionStorage.getItem(`aivo.supportReason.${LEARNER}`)).toBe(REASON);
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const c of calls) expect(c.reason).toBe(REASON);

    // The admin is the district authority: no teacher lock, the pin control is offered.
    const row = q('[data-testid="objective-pin-sage"]')!;
    expect(row.textContent).not.toContain("teacher pinning is locked");
    const pinBtn = [...row.querySelectorAll("button")].find((b) => b.textContent?.includes("Pin objective"))!;
    await act(async () => { pinBtn.click(); });
    await flush();
    const write = calls.find((c) => c.method === "POST" && c.url.endsWith("/objective-pin"));
    expect(write).toBeTruthy();
    expect(write!.reason).toBe(REASON);
    expect(row.textContent).toContain("Pinned · 4.NF.A.1");
  });

  it("a teacher is never asked and sends no support reason", async () => {
    await renderWithIntl(<ObjectivePinSection learnerId={LEARNER} tutorSlugs={["sage"]} />);
    await flush();
    expect(q('[data-testid="support-reason-open"]')).toBeNull();
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const c of calls) expect(c.reason).toBeNull();
  });
});
