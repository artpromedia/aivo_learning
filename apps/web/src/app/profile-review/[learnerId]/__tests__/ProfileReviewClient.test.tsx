// @vitest-environment jsdom
/**
 * ProfileReviewClient — raw revision / evidence reads for a PLATFORM ADMIN
 * are audited platform-support reads (four-area Discovery contract §7, §9
 * Q15): assessment-svc answers `403 admin_requires_reason` without an
 * `x-support-reason`. Pins:
 *
 *   • a platform admin states a reason BEFORE any raw read leaves the
 *     browser, and the reason rides on the revision read and the evidence
 *     drawer reads — percent-encoded, so a reason in any language is a valid
 *     header value (never a fetch TypeError and a dead-end card);
 *   • other reviewer roles read directly, with no reason header;
 *   • a service answer of `admin_requires_reason` brings the reason form
 *     back instead of the generic "not available" card.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { ProfileReviewClient } from "../ProfileReviewClient";

const REVISION = {
  id: "rev-1",
  profileVersion: 3,
  reviewStatus: "pending_review",
  revisionReason: "evidence_synthesis",
  synthesisVersion: "synthesis/1",
  bundleSnapshotId: null,
  createdAt: "2026-09-20T10:00:00.000Z",
  accessProfile: {},
  accommodations: [],
  synthesisProfile: { strengths: ["Visual models"] },
  fieldProvenance: {},
};

const fetchMock = vi.fn();
let container: HTMLDivElement;
let root: Root;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function headerOf(call: unknown[], name: string): string | null {
  const init = (call[1] ?? {}) as RequestInit;
  return new Headers(init.headers).get(name);
}

/** The support reason a request carries, as assessment-svc decodes it before auditing. */
function reasonOf(call: unknown[]): string | null {
  const raw = headerOf(call, "x-support-reason");
  return raw === null ? null : decodeURIComponent(raw);
}

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function render(viewerRole: string) {
  await act(async () => root.render(<ProfileReviewClient learnerId="lrn-1" learnerName="Ada" viewerRole={viewerRole} />));
  await settle();
}

async function giveReason(reason: string) {
  const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(textarea, reason);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const submit = container.querySelector('button[type="submit"]') as HTMLButtonElement;
  await act(async () => submit.click());
  await settle();
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("ProfileReviewClient support reason", () => {
  it("a platform admin states a reason before any raw read, and it rides on every raw read", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/evidence") ? json(200, { evidence: [] }) : json(200, { revision: REVISION }),
    );
    await render("platform_admin");
    expect(container.textContent).toContain("Support access needs a reason");
    expect(fetchMock).not.toHaveBeenCalled();

    await giveReason("  ticket 4411: parent reports blank profile  ");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/profile/revisions/latest?status=any");
    expect(reasonOf(fetchMock.mock.calls[0])).toBe("ticket 4411: parent reports blank profile");
    expect(container.textContent).toContain("Visual models");

    // The evidence drawer's reads carry the same reason.
    const sources = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Sources & synthesis rule"))!;
    await act(async () => sources.click());
    await settle();
    const evidenceCalls = fetchMock.mock.calls.filter((c) => String(c[0]).includes("/evidence"));
    expect(evidenceCalls.length).toBeGreaterThan(0);
    for (const call of evidenceCalls) {
      expect(reasonOf(call)).toBe("ticket 4411: parent reports blank profile");
    }
  });

  it("a reason in any language reaches the service — header values are ByteStrings, so it travels percent-encoded", async () => {
    // Build the request headers exactly as fetch() does: a value with a
    // character above U+00FF throws "Cannot convert argument to a ByteString"
    // — which used to strand the admin on the "not available" card.
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
      new Headers(init?.headers);
      return json(200, { revision: REVISION });
    });
    await render("platform_admin");
    const reason = "チケット 4411: 空のプロフィール — تذكرة";
    await giveReason(reason);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = headerOf(fetchMock.mock.calls[0], "x-support-reason")!;
    expect([...sent].every((ch) => ch.charCodeAt(0) <= 0x7f)).toBe(true);
    expect(reasonOf(fetchMock.mock.calls[0])).toBe(reason);
    expect(container.textContent).toContain("Visual models");
    expect(container.textContent).not.toContain("Profile review isn't available here");
  });

  it("other reviewer roles read directly, with no reason header", async () => {
    fetchMock.mockResolvedValue(json(200, { revision: REVISION }));
    await render("sped_lead");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(headerOf(fetchMock.mock.calls[0], "x-support-reason")).toBeNull();
    expect(container.textContent).not.toContain("Support access needs a reason");
    expect(container.textContent).toContain("Visual models");
  });

  it("a service answer of admin_requires_reason brings the reason form back, not 'not available'", async () => {
    fetchMock.mockResolvedValue(json(403, { error: "Access denied", code: "admin_requires_reason" }));
    await render("admin");
    expect(container.textContent).toContain("Support access needs a reason");
    expect(container.textContent).not.toContain("Profile review isn't available here");
  });

  it("any other 403 stays the honest unavailable card", async () => {
    fetchMock.mockResolvedValue(json(403, { error: "Access denied", code: "policy.denied_no_grant" }));
    await render("sped_lead");
    expect(container.textContent).toContain("Profile review isn't available here");
  });

  it("displays conflict status (pending vs resolved), contributor source, date, and View sources drawer with createdAt", async () => {
    const revWithConflicts = {
      ...REVISION,
      synthesisProfile: {
        ...REVISION.synthesisProfile,
        contradictions: [
          {
            constructId: "COM-MODE",
            summary: "Home and classroom communication preferences differ",
            status: "pending",
            createdAt: "2026-09-19T14:00:00.000Z",
            positions: [
              { sourceRole: "parent", setting: "Home", value: "Speech", evidenceIds: ["ev-1"], createdAt: "2026-09-18T10:00:00.000Z" },
              { sourceRole: "teacher", setting: "School", value: "AAC", evidenceIds: ["ev-2"], createdAt: "2026-09-19T10:00:00.000Z" },
            ],
          },
          {
            constructId: "REG-01",
            summary: "Break cadence reconciled",
            status: "resolved",
            createdAt: "2026-09-17T10:00:00.000Z",
            positions: [
              { sourceRole: "therapist", value: "Every 10 min", evidenceIds: ["ev-3"] },
            ],
          },
        ],
      },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("/evidence?constructId=COM-MODE")) {
        return json(200, {
          evidence: [
            {
              id: "ev-1-abcdef",
              constructId: "COM-MODE",
              contributorRole: "parent",
              contributorRelationship: "mother",
              discipline: null,
              evidenceKind: "adult_report",
              value: "Speech",
              knowledgeState: null,
              setting: "Home",
              independenceLevel: null,
              instrumentVersion: "v1",
              createdAt: "2026-09-18T10:00:00.000Z",
            },
          ],
        });
      }
      return json(200, { revision: revWithConflicts });
    });

    await render("sped_lead");
    expect(container.querySelector('[data-testid="profile-review-conflict-status-COM-MODE"]')?.textContent).toBe("Pending");
    expect(container.querySelector('[data-testid="profile-review-conflict-status-REG-01"]')?.textContent).toBe("Resolved");
    expect(container.textContent).toContain("Parent reported");
    expect(container.textContent).toContain("Teacher observed");

    const viewSourcesBtn = container.querySelector('[data-testid="conflict-sources-COM-MODE"]') as HTMLButtonElement;
    expect(viewSourcesBtn).toBeTruthy();
    expect(viewSourcesBtn.textContent).toContain("View sources");
    await act(async () => viewSourcesBtn.click());
    await settle();

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog?.textContent).toContain("Conflict: COM-MODE");
    expect(dialog?.textContent).toContain("Speech");
    expect(dialog?.textContent).toContain(new Date("2026-09-18T10:00:00.000Z").toLocaleDateString());
  });
});
