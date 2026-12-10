// @vitest-environment jsdom
/**
 * A-3: FocusActiveSessionPanel renders the server-derived browser session
 * presence states ("In the lesson now", "Last seen N minutes ago", "Left the
 * lesson N minutes ago") directly from wire data while preserving the row
 * test id and data-session-id attribute.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { BrowserFocusSessionViewWire } from "@/lib/api/wire/focus";

function formatIcu(raw: string, vals?: Record<string, unknown>): string {
  const pluralResolved = raw.replace(
    /\{(\w+),\s*plural,\s*one\s*\{([^}]*)\}\s*other\s*\{([^}]*)\}\}/g,
    (_, name: string, oneForm: string, otherForm: string) => {
      const n = Number(vals?.[name] ?? 0);
      const chosen = n === 1 ? oneForm : otherForm;
      return chosen.replace(/#/g, String(n));
    },
  );
  return pluralResolved.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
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

const apiMock = vi.hoisted(() => ({
  listBrowserFocusSessions: vi.fn(),
  releaseBrowserFocusSession: vi.fn(),
  listFocusReleases: vi.fn(),
  requestFocusRelease: vi.fn(),
  issueFocusRecovery: vi.fn(),
}));

vi.mock("@/lib/api", () => apiMock);

import { FocusActiveSessionPanel } from "./FocusActiveSessionPanel";

function browserRow(over: Partial<BrowserFocusSessionViewWire> = {}): BrowserFocusSessionViewWire {
  const now = Date.now();
  return {
    id: "bfs-row-1",
    learnerId: "liam",
    operationId: "op-1",
    browserContextId: "ctx-1",
    sessionType: "tutor_lesson",
    sessionRef: "lesson-1",
    scope: "tab",
    state: "active",
    outcome: null,
    releaseReason: null,
    lockMode: "strict",
    releaseRequestedAt: null,
    releasedBy: null,
    startedAt: new Date(now - 5 * 60_000).toISOString(),
    localDeadline: new Date(now + 25 * 60_000).toISOString(),
    lastSeenAt: new Date(now - 10_000).toISOString(),
    settledAt: null,
    ...over,
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

describe("FocusActiveSessionPanel browser session presence (A-3)", () => {
  it("renders all three presence states from wire data and preserves row test id and data-session-id", async () => {
    const now = Date.now();
    const rows = [
      browserRow({
        id: "bfs-in-lesson",
        presence: { state: "in_lesson", sinceAt: new Date(now - 10_000).toISOString() },
      } as Partial<BrowserFocusSessionViewWire>),
      browserRow({
        id: "bfs-last-seen",
        lastSeenAt: new Date(now - 2 * 60_000).toISOString(),
        presence: { state: "last_seen", sinceAt: new Date(now - 2 * 60_000).toISOString() },
      } as Partial<BrowserFocusSessionViewWire>),
      browserRow({
        id: "bfs-left",
        lastSeenAt: new Date(now - 4 * 60_000).toISOString(),
        leftAt: new Date(now - 3 * 60_000).toISOString(),
        presence: { state: "left", sinceAt: new Date(now - 3 * 60_000).toISOString() },
      } as Partial<BrowserFocusSessionViewWire>),
    ];

    apiMock.listBrowserFocusSessions.mockResolvedValue({
      status: "success",
      data: { active: rows, history: [] },
    });

    render(
      <FocusActiveSessionPanel
        learnerId="liam"
        learnerName="Liam"
        sessions={[]}
        devices={[]}
        onChanged={() => {}}
      />,
    );
    await act(async () => {});

    const renderedRows = [...document.querySelectorAll('[data-testid="focus-browser-session-row"]')];
    expect(renderedRows).toHaveLength(3);

    const byId = new Map(renderedRows.map((el) => [el.getAttribute("data-session-id"), el]));
    expect(byId.get("bfs-in-lesson")?.textContent).toContain("In the lesson now");
    expect(byId.get("bfs-last-seen")?.textContent).toContain("Last seen 2 minutes ago");
    expect(byId.get("bfs-left")?.textContent).toContain("Left the lesson 3 minutes ago");

    expect(
      byId.get("bfs-in-lesson")?.querySelector('[data-testid="focus-browser-session-presence"]')?.getAttribute("data-presence"),
    ).toBe("in_lesson");
    expect(
      byId.get("bfs-last-seen")?.querySelector('[data-testid="focus-browser-session-presence"]')?.getAttribute("data-presence"),
    ).toBe("last_seen");
    expect(
      byId.get("bfs-left")?.querySelector('[data-testid="focus-browser-session-presence"]')?.getAttribute("data-presence"),
    ).toBe("left");
  });

  it("renders superseded browser history rows as replaced by a newer lesson, never as adult-released", async () => {
    const now = Date.now();
    apiMock.listBrowserFocusSessions.mockResolvedValue({
      status: "success",
      data: {
        active: [],
        history: [
          browserRow({
            id: "bfs-superseded-1",
            state: "settled",
            outcome: "superseded",
            releaseReason: "session_end",
            settledAt: new Date(now - 60_000).toISOString(),
            presence: null,
          }),
          browserRow({
            id: "bfs-adult-released-1",
            state: "settled",
            outcome: "released",
            releaseReason: "adult_release",
            releasedBy: { actorId: "ppl-sarah", role: "parent" },
            settledAt: new Date(now - 120_000).toISOString(),
            presence: null,
          }),
        ],
      },
    });

    render(
      <FocusActiveSessionPanel
        learnerId="liam"
        learnerName="Liam"
        sessions={[]}
        devices={[]}
        onChanged={() => {}}
      />,
    );
    await act(async () => {});

    const historyRows = [...document.querySelectorAll('[data-testid="focus-browser-history-row"]')];
    expect(historyRows).toHaveLength(2);
    const byId = new Map(historyRows.map((el) => [el.getAttribute("data-session-id"), el]));

    const supText = byId.get("bfs-superseded-1")?.textContent ?? "";
    expect(supText).toContain("Replaced by a newer lesson");
    expect(supText).not.toContain("Released by an adult");
    expect(supText.toLowerCase()).not.toContain("unlock");

    const adultText = byId.get("bfs-adult-released-1")?.textContent ?? "";
    expect(adultText).toContain("Released by an adult");
  });
});
