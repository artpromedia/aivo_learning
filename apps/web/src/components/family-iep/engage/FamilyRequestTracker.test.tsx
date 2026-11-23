// @vitest-environment jsdom
/**
 * FamilyRequestTracker — renders only the persisted B06 request + history,
 * sends expectedVersion on every family transition, and re-reads on
 * success and on a 409 stale_version.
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

const getFamilyRequest = vi.fn();
const transitionFamilyRequest = vi.fn();
vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getFamilyRequest: (...a: unknown[]) => getFamilyRequest(...a),
    transitionFamilyRequest: (...a: unknown[]) => transitionFamilyRequest(...a),
  };
});
import { FamilyRequestTracker } from "./FamilyRequestTracker";

const REQUEST = {
  id: "req-1",
  reference: "FR-ABCD2345",
  learnerId: "l1",
  planId: "p1",
  versionId: "v3",
  topic: "goal",
  concern: "Please revisit the reading goal.",
  evidence: "",
  state: "acknowledged",
  version: 2,
  requesterRelationship: "guardian",
  routed: true,
  acknowledgedAt: "2026-09-02T10:00:00.000Z",
  respondedAt: null,
  withdrawnAt: null,
  closedAt: null,
  createdAt: "2026-09-01T10:00:00.000Z",
  updatedAt: "2026-09-02T10:00:00.000Z",
};
const HISTORY = [
  { seq: 1, kind: "submitted", actorSide: "family", body: null, fromState: null, toState: "submitted", createdAt: "2026-09-01T10:00:00.000Z" },
  { seq: 2, kind: "acknowledged", actorSide: "staff", body: null, fromState: "submitted", toState: "acknowledged", createdAt: "2026-09-02T10:00:00.000Z" },
];

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getFamilyRequest.mockReset().mockResolvedValue({ status: "success", data: { request: REQUEST, history: HISTORY } });
  transitionFamilyRequest.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
async function render(learnerId = "l1") {
  await act(async () => {
    root.render(<FamilyRequestTracker learnerId={learnerId} requestId="req-1" />);
  });
}
const button = (re: RegExp) => [...container.querySelectorAll("button")].find((b) => re.test(b.textContent ?? ""))!;
function typeInto(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("FamilyRequestTracker", () => {
  it("renders the persisted request, its state and history", async () => {
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain("Request FR-ABCD2345");
    expect(text).toContain("Seen by the school");
    expect(text).toContain("Please revisit the reading goal.");
    expect(container.querySelectorAll("[data-request-event]")).toHaveLength(2);
    expect(button(/^Edit my request$/)).toBeTruthy();
  });

  it("replies with expectedVersion and a clientRequestId, then re-reads", async () => {
    transitionFamilyRequest.mockResolvedValue({ status: "success", data: { request: { ...REQUEST, version: 3 } } });
    await render();
    await act(async () => typeInto(container.querySelector("#family-request-reply") as HTMLTextAreaElement, "Thanks!"));
    const reads = getFamilyRequest.mock.calls.length;
    await act(async () => button(/^Send reply$/).click());
    const [id, action, input] = transitionFamilyRequest.mock.calls[0] as [string, string, Record<string, unknown>];
    expect([id, action]).toEqual(["req-1", "reply"]);
    expect(input).toMatchObject({ expectedVersion: 2, body: "Thanks!" });
    expect(typeof input.clientRequestId).toBe("string");
    expect(getFamilyRequest.mock.calls.length).toBeGreaterThan(reads);
  });

  it("explains a stale_version conflict and re-reads instead of retrying", async () => {
    transitionFamilyRequest.mockResolvedValue({
      status: "error",
      error: { code: "stale_version", message: "The request changed.", ref: "AIVO-IEP-CANONICAL-409" },
    });
    await render();
    await act(async () => typeInto(container.querySelector("#family-request-reply") as HTMLTextAreaElement, "Hi"));
    const reads = getFamilyRequest.mock.calls.length;
    await act(async () => button(/^Send reply$/).click());
    expect(transitionFamilyRequest).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("This request changed since you opened it");
    expect(getFamilyRequest.mock.calls.length).toBeGreaterThan(reads);
  });

  it("offers no actions on a closed request", async () => {
    getFamilyRequest.mockResolvedValue({ status: "success", data: { request: { ...REQUEST, state: "closed" }, history: HISTORY } });
    await render();
    expect(button(/^Send reply$/)).toBeUndefined();
    expect(button(/^Withdraw request$/)).toBeUndefined();
  });

  it("treats a request for a different learner as not found", async () => {
    await render("other-learner");
    expect(container.textContent).toContain("Request not found");
    expect(container.textContent).not.toContain("FR-ABCD2345");
  });

  it("shows plain-language 'Awaiting school response' for open pre-response requests and resets reply state on learner switch", async () => {
    await render("l1");
    expect(container.textContent).toContain("Awaiting school response");
    await act(async () => typeInto(container.querySelector("#family-request-reply") as HTMLTextAreaElement, "Learner 1 draft reply"));
    expect((container.querySelector("#family-request-reply") as HTMLTextAreaElement).value).toBe("Learner 1 draft reply");

    getFamilyRequest.mockResolvedValue({
      status: "success",
      data: { request: { ...REQUEST, id: "req-2", learnerId: "l2", reference: "FR-ZZZZ9999" }, history: HISTORY },
    });
    await act(async () => {
      root.render(<FamilyRequestTracker learnerId="l2" requestId="req-2" />);
    });
    expect((container.querySelector("#family-request-reply") as HTMLTextAreaElement).value).toBe("");
  });

  it("distinguishes 401 session expired, 403 access denied, and 503 service unavailable", async () => {
    getFamilyRequest.mockResolvedValue({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await act(async () => {
      root.render(<FamilyRequestTracker key="401" learnerId="l1" requestId="req-1" />);
    });
    expect(container.querySelector('[data-error-kind="session-expired"]')).toBeTruthy();

    getFamilyRequest.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await act(async () => {
      root.render(<FamilyRequestTracker key="403" learnerId="l1" requestId="req-1" />);
    });
    expect(container.querySelector('[data-error-kind="access-denied"]')).toBeTruthy();

    getFamilyRequest.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "Unavailable" } });
    await act(async () => {
      root.render(<FamilyRequestTracker key="503" learnerId="l1" requestId="req-1" />);
    });
    expect(container.querySelector('[data-error-kind="service-unavailable"]')).toBeTruthy();
  });
});
