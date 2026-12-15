// @vitest-environment jsdom
/**
 * /parent/focus with Focus off: "Focus is paused", and a session that is still
 * holding the learner keeps its working release control beside the history.
 * Nothing that starts or sells Focus renders.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { FocusSessionWire } from "@/lib/api/wire/focus";

function formatIcu(raw: string, vals?: Record<string, unknown>): string {
  const plural = raw.replace(
    /\{(\w+),\s*plural,\s*one\s*\{([^}]*)\}\s*other\s*\{([^}]*)\}\}/g,
    (_, name: string, one: string, other: string) => {
      const n = Number(vals?.[name] ?? 0);
      return (n === 1 ? one : other).replace(/#/g, String(n));
    },
  );
  return plural.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
}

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
      return formatIcu(raw, vals);
    },
  };
});

function session(over: Partial<FocusSessionWire> = {}): FocusSessionWire {
  const now = Date.now();
  return {
    id: "fs-1",
    clientOperationId: "op-1",
    deviceId: "dev-1",
    learnerId: "liam",
    sessionType: "tutor_lesson",
    sessionRef: "lesson-1",
    entitlementSource: "stripe",
    requestedCapability: "in_app_focus_only",
    verifiedCapability: "in_app_focus_only",
    policyVersion: 1,
    policyChecksum: "c",
    state: "active",
    outcome: null,
    releaseReason: null,
    releaseVerified: null,
    releaseEvidence: null,
    releaseAttempts: 0,
    quarantined: false,
    recoveryRequired: false,
    startedAt: new Date(now - 5 * 60_000).toISOString(),
    localDeadline: new Date(now + 25 * 60_000).toISOString(),
    settledAt: null,
    releaseVerifiedAt: null,
    ...over,
  };
}

const apiMock = vi.hoisted(() => ({
  listFocusDevices: vi.fn(),
  listFocusSessions: vi.fn(),
  listBrowserFocusSessions: vi.fn(),
  releaseBrowserFocusSession: vi.fn(),
  listFocusReleases: vi.fn(),
  requestFocusRelease: vi.fn(),
  issueFocusRecovery: vi.fn(),
  getFocusEntitlement: vi.fn(),
  startFocusAddonCheckout: vi.fn(),
}));
vi.mock("@/lib/api", () => apiMock);
const learnerState = vi.hoisted(() => ({ empty: false }));
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () =>
    learnerState.empty
      ? { status: "success", learners: [], activeLearner: null, setActiveLearnerId: () => undefined }
      : {
          status: "success",
          learners: [{ id: "liam", firstName: "Liam" }],
          activeLearner: { id: "liam", firstName: "Liam" },
          setActiveLearnerId: () => undefined,
        },
}));

import { FocusPausedView } from "./FocusPausedView";

const msgs = enMessages as unknown as {
  parent: {
    focus: {
      paused: { title: string; body: string; emptyBody: string };
      emptyBody: string;
      release: { requestCta: string };
      entitlement: { purchase: { cta: string } };
      history: { title: string };
    };
  };
};

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.clearAllMocks();
  learnerState.empty = false;
});

async function renderPaused(active: FocusSessionWire[], history: FocusSessionWire[]): Promise<HTMLDivElement> {
  apiMock.listFocusDevices.mockResolvedValue({ status: "success", data: [] });
  apiMock.listFocusSessions.mockResolvedValue({ status: "success", data: { active, history } });
  apiMock.listBrowserFocusSessions.mockResolvedValue({ status: "success", data: { active: [], history: [] } });
  apiMock.requestFocusRelease.mockResolvedValue({ status: "success", data: { id: "rel-1", state: "queued" } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<FocusPausedView initialLearnerId="liam" />);
  });
  await act(async () => {
    await Promise.resolve();
  });
  return host;
}

describe("FocusPausedView (Focus off for the tenant)", () => {
  it("says Focus is paused and offers nothing that starts or sells Focus", async () => {
    const el = await renderPaused([], []);
    expect(el.querySelector("h1")?.textContent).toBe(msgs.parent.focus.paused.title);
    expect(el.textContent).toContain(msgs.parent.focus.paused.body);
    expect(el.textContent).not.toContain(msgs.parent.focus.entitlement.purchase.cta);
  });

  it("with no learners, the empty state says Focus is paused and does not invite setup", async () => {
    learnerState.empty = true;
    const el = await renderPaused([], []);
    expect(el.textContent).toContain(msgs.parent.focus.paused.emptyBody);
    expect(el.textContent).not.toContain(msgs.parent.focus.emptyBody);
    expect(el.textContent).not.toContain(msgs.parent.focus.entitlement.purchase.cta);
  });

  it("a running session keeps a working release control, and the history is listed", async () => {
    const settled = session({ id: "fs-0", state: "settled", outcome: "completed", settledAt: new Date().toISOString() });
    const el = await renderPaused([session()], [settled]);
    const releaseButton = Array.from(el.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === msgs.parent.focus.release.requestCta,
    );
    expect(releaseButton).toBeDefined();
    await act(async () => {
      releaseButton!.click();
    });
    expect(apiMock.requestFocusRelease).not.toHaveBeenCalled();
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain("Liam");
    expect(dialog?.textContent).toContain(enMessages.parent.focus.session.unknownDevice);
    const confirm = Array.from(dialog!.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === msgs.parent.focus.release.requestCta,
    );
    expect(confirm).toBeDefined();
    await act(async () => {
      confirm!.click();
    });
    expect(apiMock.requestFocusRelease).toHaveBeenCalledTimes(1);
    expect(apiMock.requestFocusRelease).toHaveBeenCalledWith("liam", "dev-1");
    expect(el.textContent).toContain(msgs.parent.focus.history.title);
  });
});
