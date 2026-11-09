// @vitest-environment jsdom
/**
 * PwnBuilder — 04-components.md `PWNFieldSet` rule: "the empty field is
 * named as a blocking issue"; issuance is blocked until complete AND
 * countersigned. Blocking issues render as a linked error summary using
 * the server's exact `pwn-missing:*` codes.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { NoticeWire, PwnWire } from "@/lib/api/iepCanonical";

const getNotice = vi.fn();
const getPwn = vi.fn();
const createPwn = vi.fn();
const updatePwn = vi.fn();
const draftPwnNarrative = vi.fn();
const countersignPwn = vi.fn();
const issueNotice = vi.fn();
const recordNoticeDelivery = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getNotice: (...a: unknown[]) => getNotice(...a),
    getPwn: (...a: unknown[]) => getPwn(...a),
    createPwn: (...a: unknown[]) => createPwn(...a),
    updatePwn: (...a: unknown[]) => updatePwn(...a),
    draftPwnNarrative: (...a: unknown[]) => draftPwnNarrative(...a),
    countersignPwn: (...a: unknown[]) => countersignPwn(...a),
    issueNotice: (...a: unknown[]) => issueNotice(...a),
    recordNoticeDelivery: (...a: unknown[]) => recordNoticeDelivery(...a),
  };
});

import { PwnBuilder } from "./PwnBuilder";

const NOTICE: NoticeWire = {
  id: "n1",
  learnerId: "l1",
  planId: "p1",
  noticeType: "prior_written_notice",
  meetingId: null,
  linkedRecommendationId: null,
  language: "en",
  translation: "not_required",
  deliveryState: "draft",
  issuedBy: null,
  issuedAt: null,
  deliveredAt: null,
  viewedAt: null,
  deliveryMethod: null,
  createdAt: "2026-08-01T00:00:00Z",
};

const PWN: PwnWire = {
  id: "pwn1",
  noticeId: "n1",
  learnerId: "l1",
  actionKind: "proposed",
  actionDescription: "",
  explanation: "",
  evidenceReliedUpon: [],
  proceduralSafeguardsStatement: "",
  assistanceResources: [],
  optionsConsidered: [],
  issuingAgency: "",
  language: "en",
  authorId: "u1",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  window.sessionStorage.clear();
  getNotice.mockReset().mockResolvedValue({ status: "success", data: NOTICE });
  getPwn.mockReset();
  createPwn.mockReset();
  updatePwn.mockReset();
  draftPwnNarrative.mockReset();
  countersignPwn.mockReset();
  issueNotice.mockReset();
  recordNoticeDelivery.mockReset();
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

describe("PwnBuilder — blocking issues render and block issuance", () => {
  it("shows the server's exact pwn-missing:* codes as a linked error summary and never issues", async () => {
    window.sessionStorage.setItem("pwn-for-notice:n1", "pwn1");
    getPwn.mockResolvedValue({ status: "success", data: PWN });
    issueNotice.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_409",
        message: "PWN is not ready for issuance.",
        details: {
          issues: [
            "pwn-missing:action.description",
            "pwn-missing:explanation",
            "pwn-missing:evidenceReliedUpon",
            "pwn-missing:issuingAgency",
            "pwn-missing:reviewerId",
            "pwn-missing:reviewerCountersignedAt",
          ],
        },
      },
    });
    await render(<PwnBuilder learnerId="l1" noticeId="n1" />);

    await act(async () => {
      button(/Issue notice/i).click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    expect(issueNotice).toHaveBeenCalledWith("n1");
    expect(text()).toContain("Action description is required.");
    expect(text()).toContain("Explanation is required.");
    expect(text()).toContain("Reviewer countersign is required before issuance.");
    // Blocking — the notice never advances past draft in the client's own state.
    expect(text()).not.toMatch(/notice already issued/i);
    const links = [...container!.querySelectorAll('a[href="#pwn-action-description"]')];
    expect(links.length).toBeGreaterThan(0);
  });

  it("countersign requires a reviewer different from the author — 409 surfaced distinctly", async () => {
    window.sessionStorage.setItem("pwn-for-notice:n1", "pwn1");
    getPwn.mockResolvedValue({ status: "success", data: { ...PWN, actionDescription: "x", explanation: "x", proceduralSafeguardsStatement: "x", issuingAgency: "x" } });
    countersignPwn.mockResolvedValue({ status: "error", error: { code: "reviewer_equals_author", message: "The reviewer must differ from the author." } });
    await render(<PwnBuilder learnerId="l1" noticeId="n1" />);

    await act(async () => {
      button(/Countersign as reviewer/i).click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(text()).toMatch(/reviewer must be someone other than the author/i);
  });

  it("never probes for an existing PWN — with no cached id it asks the user before creating one", async () => {
    getPwn.mockReset();
    await render(<PwnBuilder learnerId="l1" noticeId="n1" />);
    expect(getPwn).not.toHaveBeenCalled();
    expect(text()).toMatch(/no route to look up an existing PWN/i);
    expect(button(/Start a new PWN for this notice/i)).toBeTruthy();
  });
});
