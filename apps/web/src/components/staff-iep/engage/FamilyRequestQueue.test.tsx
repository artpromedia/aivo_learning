// @vitest-environment jsdom
/** FamilyRequestQueue — staff transitions send expectedVersion and re-read. */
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

const listFamilyRequestQueue = vi.fn();
const getFamilyRequest = vi.fn();
const transitionFamilyRequest = vi.fn();
vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listFamilyRequestQueue: (...a: unknown[]) => listFamilyRequestQueue(...a),
    getFamilyRequest: (...a: unknown[]) => getFamilyRequest(...a),
    transitionFamilyRequest: (...a: unknown[]) => transitionFamilyRequest(...a),
  };
});
import { FamilyRequestQueue } from "./FamilyRequestQueue";

const REQUEST = {
  id: "req-1", reference: "FR-ABCD2345", learnerId: "l1", planId: "p1", versionId: "v3", topic: "service",
  concern: "More speech minutes?", evidence: "", state: "submitted", version: 1, requesterRelationship: "guardian",
  requesterPersonId: "g1", routedToPersonId: "cm1", routed: true, acknowledgedAt: null, respondedAt: null,
  withdrawnAt: null, closedAt: null, createdAt: "2026-09-01T10:00:00.000Z", updatedAt: "2026-09-01T10:00:00.000Z",
};
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listFamilyRequestQueue.mockReset().mockResolvedValue({ status: "success", data: { requests: [REQUEST] } });
  getFamilyRequest.mockReset().mockResolvedValue({
    status: "success",
    data: { request: REQUEST, history: [{ seq: 1, kind: "submitted", actorSide: "family", body: null, fromState: null, toState: "submitted", createdAt: REQUEST.createdAt }] },
  });
  transitionFamilyRequest.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const button = (re: RegExp) => [...container.querySelectorAll("button")].find((b) => re.test(b.textContent ?? ""));

describe("FamilyRequestQueue", () => {
  it("lists the queue and acknowledges with expectedVersion, then re-reads", async () => {
    transitionFamilyRequest.mockResolvedValue({ status: "success", data: { request: { ...REQUEST, state: "acknowledged", version: 2 } } });
    await act(async () => root.render(<FamilyRequestQueue />));
    expect(container.querySelector('[data-queue-request="req-1"]')).toBeTruthy();
    await act(async () => button(/^Open$/)!.click());
    expect(container.textContent).toContain("More speech minutes?");
    const reads = getFamilyRequest.mock.calls.length;
    await act(async () => button(/^Acknowledge$/)!.click());
    const [id, action, input] = transitionFamilyRequest.mock.calls[0] as [string, string, Record<string, unknown>];
    expect([id, action]).toEqual(["req-1", "acknowledge"]);
    expect(input.expectedVersion).toBe(1);
    expect(typeof input.clientRequestId).toBe("string");
    expect(getFamilyRequest.mock.calls.length).toBeGreaterThan(reads);
    expect(listFamilyRequestQueue.mock.calls.length).toBeGreaterThan(1);
  });

  it("requires response text before Send response is enabled", async () => {
    await act(async () => root.render(<FamilyRequestQueue />));
    await act(async () => button(/^Open$/)!.click());
    expect(button(/^Send response$/)!.disabled).toBe(true);
  });

  it("renders an honest empty queue", async () => {
    listFamilyRequestQueue.mockResolvedValue({ status: "success", data: { requests: [] } });
    await act(async () => root.render(<FamilyRequestQueue />));
    expect(container.textContent).toContain("There are no family requests for you to answer.");
  });
});
