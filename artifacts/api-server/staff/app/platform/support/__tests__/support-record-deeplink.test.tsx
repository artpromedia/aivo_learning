// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import enMessages from "../../../../../messages/en.json";

/**
 * UX pack A-1: a dashboard queue row's record link (`?record=<caseId>`)
 * opens that case in the support console's drawer, and closing the drawer
 * clears `record` while keeping the dashboard return context (`?from=`).
 */

let search = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

const fetchSupportCase = vi.fn();
vi.mock("@/lib/platform-api", () => ({
  fetchSupportCase: (id: string) => fetchSupportCase(id),
  createSupportCase: vi.fn(),
  updateSupportCase: vi.fn(),
  addSupportComment: vi.fn(),
}));

vi.mock("@/lib/platform-api/grid", () => ({
  cursorFetcher: () => async () => ({
    rows: [], nextCursor: null, prevCursor: null, total: 0, offset: 1,
    hiddenColumns: [], missingSources: [], asOf: "2026-10-20T00:00:00.000Z",
  }),
}));

import { SupportClient } from "../SupportClient";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  search = "";
  fetchSupportCase.mockReset();
});

const CASE_ID = "3f1c2a4e-9b7d-4c1e-8f00-1234567890ab";

async function mount(initialCaseId: string | null) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
        <SupportClient canManage={false} selfId="operator-1" initialCaseId={initialCaseId} />
      </NextIntlClientProvider>,
    );
  });
}

describe("support console record deep link", () => {
  it("opens the named case's drawer on arrival and fetches it by id", async () => {
    window.history.replaceState(null, "", `/platform/support?record=${CASE_ID}&from=%2Fplatform%3Fperiod%3D7d`);
    search = `record=${CASE_ID}&from=%2Fplatform%3Fperiod%3D7d`;
    fetchSupportCase.mockResolvedValue({
      status: "success",
      data: {
        id: CASE_ID, subject: "Roster import stuck", tenant: "t1", tenantId: "t1", priority: "urgent",
        status: "open", assigneeId: null, updatedAt: "2026-10-20T08:00:00Z", createdAt: "2026-10-20T07:00:00Z",
        description: "", resolution: null, comments: [], events: [],
      },
    });
    await mount(CASE_ID);
    expect(fetchSupportCase).toHaveBeenCalledWith(CASE_ID);
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.body.textContent).toContain("Roster import stuck");
  });

  it("closing the drawer clears ?record= and keeps ?from=", async () => {
    window.history.replaceState(null, "", `/platform/support?tab=Open&record=${CASE_ID}&from=%2Fplatform%3Fperiod%3D7d`);
    search = `tab=Open&record=${CASE_ID}&from=%2Fplatform%3Fperiod%3D7d`;
    fetchSupportCase.mockResolvedValue({ status: "empty", data: null });
    await mount(CASE_ID);
    const close = document.body.querySelector('button[aria-label="Close"]') as HTMLButtonElement;
    await act(async () => close.click());
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    const params = new URLSearchParams(window.location.search);
    expect(params.get("record")).toBeNull();
    expect(params.get("from")).toBe("/platform?period=7d");
    expect(params.get("tab")).toBe("Open");
  });

  it("opens nothing without a record", async () => {
    await mount(null);
    expect(fetchSupportCase).not.toHaveBeenCalled();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });
});
