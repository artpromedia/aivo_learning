// @vitest-environment jsdom
/**
 * RequestChangeWizard — W5 §6.4 as an honest prepare-and-bring surface:
 *   • the 3 steps compose (topic → your words → review) with real gating;
 *   • "Send to the school" files a canonical B06 family request with one
 *     stable clientRequestId per draft; the draft clears only after the
 *     service persisted it, and a failed send keeps it (same key on retry);
 *   • drafts persist to this device only (localStorage) with honest copy.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

const lookup = (path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );
const formatIcu = (raw: string, vals?: Record<string, unknown>): string => {
  let out = raw.replace(/\{(\w+), plural,([^]*)\}/, (_m, name: string, branches: string) => {
    const n = Number(vals?.[name] ?? 0);
    let chosen: string | null = null;
    let other = "";
    const re = /(=\d+|one|other)\s*\{([^{}]*)\}/g;
    let mm: RegExpExecArray | null;
    while ((mm = re.exec(branches))) {
      if (mm[1] === "other") other = mm[2]!;
      if (mm[1] === "one" && n === 1) chosen = mm[2]!;
      if (mm[1] === `=${n}`) chosen = mm[2]!;
    }
    return (chosen ?? other).replace(/#/g, String(n));
  });
  out = out.replace(/\{(\w+)\}/g, (_m, name: string) => String(vals?.[name] ?? `{${name}}`));
  return out;
};

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
    const full = ns ? `${ns}.${key}` : key;
    const raw = lookup(full);
    if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
    return formatIcu(raw, vals);
  },
  useLocale: () => "en",
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const getCanonicalFamilyOverview = vi.fn();
const createFamilyRequest = vi.fn();
const listFamilyRequests = vi.fn();
vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a),
    createFamilyRequest: (...a: unknown[]) => createFamilyRequest(...a),
    listFamilyRequests: (...a: unknown[]) => listFamilyRequests(...a),
  };
});

vi.mock("@/components/iep-canonical/FamilyAskAgent", () => ({
  FamilyAskAgent: ({ learnerId, baseVersionId }: { learnerId: string; baseVersionId: string | null }) => (
    <div data-testid="ask-agent" data-learner={learnerId} data-base={String(baseVersionId)} />
  ),
}));

import { RequestChangeWizard } from "./RequestChangeWizard";

const OVERVIEW = {
  learnerId: "l1",
  learnerName: "Jordan Mills",
  version: { id: "v3", versionNumber: 3, effectiveStart: "2026-09-08", effectiveEnd: null },
  goals: [{ id: "g1", statement: "Read 105 words per minute", domain: "reading", progress: "climbing steadily" }],
  consentsPending: [],
  notices: [],
  meetings: [],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  window.localStorage.clear();
  getCanonicalFamilyOverview.mockReset().mockResolvedValue({ status: "success", data: OVERVIEW });
  listFamilyRequests.mockReset().mockResolvedValue({ status: "success", data: { requests: [] } });
  createFamilyRequest.mockReset();
  push.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";
function button(label: RegExp): HTMLButtonElement {
  const found = [...container!.querySelectorAll("button")].find((b) => label.test(b.textContent ?? ""));
  if (!found) throw new Error(`No button matching ${label}`);
  return found as HTMLButtonElement;
}
function typeInto(el: HTMLTextAreaElement, value: string) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("RequestChangeWizard — 3-step composition", () => {
  it("walks topic → words → review, carrying the parent's own words into the review", async () => {
    await render(<RequestChangeWizard learnerId="l1" />);
    expect(text()).toContain("What would you like to discuss?");

    const topicBtn = button(/^🎯A goal$|A goal/);
    act(() => topicBtn.click());
    expect(topicBtn.getAttribute("aria-pressed")).toBe("true");

    act(() => button(/^Continue$/).click());
    expect(text()).toContain("Tell the team what's on your mind");
    // Honest on-device draft copy is visible while writing.
    expect(text()).toContain("Your draft is saved on this device only");

    const concern = container!.querySelector("textarea") as HTMLTextAreaElement;
    typeInto(concern, "Reading practice could include graphic novels.");
    act(() => button(/^Review my request$/).click());

    expect(text()).toContain("Review your request");
    expect(text()).toContain("Reading practice could include graphic novels.");
    expect(text()).toContain("A goal");
    expect(text()).toContain("About: Jordan Mills");
  });

  it("gates each step honestly: no topic → no advance; no words → no advance", async () => {
    await render(<RequestChangeWizard learnerId="l1" />);
    act(() => button(/^Continue$/).click());
    // Still on step 1, with a visible validation message.
    expect(text()).toContain("What would you like to discuss?");
    expect(container!.querySelector('[role="alert"]')).toBeTruthy();

    act(() => button(/A support or accommodation/).click());
    act(() => button(/^Continue$/).click());
    act(() => button(/^Review my request$/).click());
    expect(text()).toContain("Add a few words about your concern to continue.");
    expect(text()).toContain("Tell the team what's on your mind");
  });
});

describe("RequestChangeWizard — honest no-endpoint review step", () => {
  async function toReview() {
    await render(<RequestChangeWizard learnerId="l1" />);
    act(() => button(/A goal/).click());
    act(() => button(/^Continue$/).click());
    typeInto(container!.querySelector("textarea") as HTMLTextAreaElement, "My concern in my own words.");
    act(() => button(/^Review my request$/).click());
  }

  it("sends a canonical request bound to the active version and clears the draft only after it persisted", async () => {
    createFamilyRequest.mockResolvedValue({
      status: "success",
      data: { request: { id: "req-1", learnerId: "l1" }, history: [] },
    });
    await toReview();
    expect(text()).toContain("You haven't sent the school any requests");
    await act(async () => button(/^Send to the school$/).click());
    expect(createFamilyRequest).toHaveBeenCalledTimes(1);
    const [learnerId, input] = createFamilyRequest.mock.calls[0] as [string, Record<string, unknown>];
    expect(learnerId).toBe("l1");
    expect(input).toMatchObject({ topic: "goal", concern: "My concern in my own words.", versionId: "v3" });
    expect(String(input.clientRequestId)).toMatch(/^fr-[A-Za-z0-9._:-]{6,}$/);
    expect(window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1")).toBeNull();
    expect(push).toHaveBeenCalledWith("/family/l1/requests/req-1");
  });

  it("keeps the draft and reuses the same clientRequestId when a send fails", async () => {
    createFamilyRequest.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: "x", ref: "AIVO-IEP-CANONICAL-502" },
    });
    await toReview();
    await act(async () => button(/^Send to the school$/).click());
    await act(async () => button(/^Send to the school$/).click());
    expect(createFamilyRequest).toHaveBeenCalledTimes(2);
    const k1 = (createFamilyRequest.mock.calls[0]![1] as { clientRequestId: string }).clientRequestId;
    const k2 = (createFamilyRequest.mock.calls[1]![1] as { clientRequestId: string }).clientRequestId;
    expect(k2).toBe(k1);
    const stored = JSON.parse(window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1")!);
    expect(stored.clientRequestId).toBe(k1);
    expect(container!.querySelector("[data-send-error]")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    // The governed agent entry is still offered on review.
    expect(container!.querySelector('[data-testid="ask-agent"]')!.getAttribute("data-base")).toBe("v3");
  });

  it("mints a new clientRequestId when the payload no longer matches the one the key was minted for", async () => {
    window.localStorage.setItem(
      "aivo.familyIep.engage.requestDraft.v1.l1",
      JSON.stringify({ topic: null, concern: "", evidence: "", clientRequestId: "fr-oldkey123", clientRequestFor: "[\"stale\"]", savedAt: "" }),
    );
    createFamilyRequest.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "x" } });
    await toReview();
    await act(async () => button(/^Send to the school$/).click());
    const k = (createFamilyRequest.mock.calls[0]![1] as { clientRequestId: string }).clientRequestId;
    expect(k).not.toBe("fr-oldkey123");
  });

  it("keeps the draft on this device (localStorage) and clears it on request", async () => {
    await toReview();
    const stored = window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1");
    expect(stored).toBeTruthy();
    expect(JSON.parse(stored!)).toMatchObject({ topic: "goal", concern: "My concern in my own words." });

    act(() => button(/^Clear this draft$/).click());
    const after = window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1");
    expect(after === null || !JSON.parse(after).concern).toBe(true);
    // Back on step 1 after clearing.
    expect(text()).toContain("What would you like to discuss?");
  });

  it("resets topic/concern/evidence on learner switch without leaking learner 1 draft into learner 2 localStorage", async () => {
    await toReview();
    expect(window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1")).toBeTruthy();

    getCanonicalFamilyOverview.mockResolvedValue({
      status: "success",
      data: { ...OVERVIEW, learnerId: "l2", learnerName: "Alex Rivera" },
    });
    await act(async () => {
      root!.render(<RequestChangeWizard learnerId="l2" />);
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    // Learner 2 has no saved draft — must NEVER inherit learner 1's draft in memory or localStorage.
    expect(window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l2")).toBeNull();
    expect(text()).toContain("What would you like to discuss?");
    expect(text()).not.toContain("My concern in my own words.");
  });

  it("purges localStorage draft immediately on 403 error", async () => {
    await toReview();
    expect(window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1")).toBeTruthy();

    createFamilyRequest.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await act(async () => button(/^Send to the school$/).click());
    expect(window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1")).toBeNull();
    expect(container!.querySelector("[data-send-error]")?.textContent).toContain("cleared");
  });

  it("distinguishes 401 session expired and 403 access revoked on overview load (purging local draft on 403)", async () => {
    window.localStorage.setItem(
      "aivo.familyIep.engage.requestDraft.v1.l1",
      JSON.stringify({ topic: "goal", concern: "Secret draft", evidence: "", clientRequestId: null, savedAt: "" }),
    );
    getCanonicalFamilyOverview.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render(<RequestChangeWizard learnerId="l1" />);
    expect(container!.querySelector('[data-error-kind="access-denied"]')).toBeTruthy();
    expect(window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1")).toBeNull();

    getCanonicalFamilyOverview.mockResolvedValue({
      status: "error",
      error: { code: "SVC_401", message: "Unauthorized", ref: "AIVO-IEP-CANONICAL-401" },
    });
    await render(<RequestChangeWizard learnerId="l1" />);
    expect(container!.querySelector('[data-error-kind="session-expired"]')).toBeTruthy();
  });
});
