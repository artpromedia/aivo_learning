// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
  usePathname: () => "/admin/district/learners",
}));

import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";
import { AdminSectionStateProvider, AdminPageStateBanner } from "../AdminSectionState";
import { AdminStatStrip, type AdminStatItem } from "../AdminStatStrip";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "../AdminDataGrid";
import { AdminConfirmDialog } from "../AdminConfirmDialog";
import { AdminPermissionDeniedPanel } from "../AdminStatePanels";

vi.mock("@/components/admin/StepUpDialog", () => ({
  StepUpDialog: ({ onVerified }: { onVerified: (token: string) => void }) => (
    <button type="button" data-testid="stepup" onClick={() => onVerified("tok-123")}>
      step-up
    </button>
  ),
}));

interface Row { id: string; name: string; school: string }
const COLUMNS: AdminGridColumn<Row>[] = [
  { key: "name", label: "Name", cell: (r) => r.name, sortable: true },
  { key: "school", label: "School", cell: (r) => r.school },
];
const ROWS: Row[] = [
  { id: "l1", name: "Avery Lindqvist (fictional)", school: "Cedar Ridge Elementary" },
  { id: "l2", name: "Rowan Ellery (fictional)", school: "Harbor Lane Middle" },
];
const STATS: AdminStatItem[] = [{ id: "learners", label: "Learners", value: "1,264", foot: "District total" }];
const PROV = { freshness: "live" as const, source: "district · learners", readAt: "2026-10-31T12:00:00.000Z" };

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  refreshMock.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(node: React.ReactNode) {
  act(() => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages as never}>
        {node}
      </NextIntlClientProvider>,
    );
  });
}

function page(grid: AdminGridState<Row>, gridSource: string, onRetry = vi.fn()) {
  return (
    <AdminSectionStateProvider>
      <AdminStatStrip items={STATS} provenance={PROV} />
      <AdminDataGrid
        heading="Learners"
        columns={COLUMNS}
        state={grid}
        rowName={(r) => r.name}
        sourceId={gridSource}
        onRetry={onRetry}
        emptyTitle="No learners yet"
        rowHref={(r) => `/admin/district/learners/${r.id}`}
      />
    </AdminSectionStateProvider>
  );
}

const banners = () => container.querySelectorAll('[data-e2e="admin-page-state-banner"]');

describe("StatStrip ⇄ AdminDataGrid sourceId coupling", () => {
  it("shows figures and no banner when every read is ready", () => {
    render(page({ status: "ready", rows: ROWS, total: 2 }, "district · learners"));
    expect(container.textContent).toContain("1,264");
    expect(banners()).toHaveLength(0);
    expect(container.querySelector('[data-e2e="admin-stat-provenance"]')?.textContent).toContain("Live");
  });

  it("blanks the figures (Unavailable, never 0) when the grid with the SAME sourceId fails", () => {
    const retry = vi.fn();
    render(page({ status: "error" }, "district · learners", retry));
    expect(container.textContent).not.toContain("1,264");
    expect(container.querySelector('dd[data-state-id="data.unavailable"]')).not.toBeNull();
    // ONE page-level banner, with a Retry that re-runs the read and refreshes the server sections.
    expect(banners()).toHaveLength(1);
    const button = Array.from(banners()[0].querySelectorAll("button")).find((b) => b.textContent === "Retry");
    act(() => button!.click());
    expect(retry).toHaveBeenCalled();
    expect(refreshMock).toHaveBeenCalled();
  });

  it("keeps figures when a DIFFERENT source fails, but the freshness line shows the worst state", () => {
    render(page({ status: "error" }, "district · staff"));
    expect(container.textContent).toContain("1,264");
    expect(banners()).toHaveLength(1);
    expect(banners()[0].getAttribute("data-state-id")).toBe("data.partial");
    expect(container.querySelector('[data-e2e="admin-stat-provenance"]')?.textContent).toContain("Unavailable");
  });

  it("an unavailable summary never renders its figure", () => {
    render(<AdminStatStrip items={STATS} provenance={{ ...PROV, freshness: "unavailable" }} />);
    expect(container.textContent).not.toContain("1,264");
    expect(container.textContent).toContain("Unavailable");
  });
});

describe("AdminDataGrid states and breakpoints", () => {
  const grid = (state: AdminGridState<Row>) => (
    <AdminDataGrid heading="Learners" columns={COLUMNS} state={state} rowName={(r) => r.name} emptyTitle="No learners yet" onRetry={() => {}} />
  );

  it("loading renders a skeleton status, not an empty state", () => {
    render(grid({ status: "loading" }));
    expect(container.querySelector('[role="status"][aria-label="Loading rows"]')).not.toBeNull();
    expect(container.textContent).not.toContain("No learners yet");
  });

  it("error is Unavailable + Retry, not empty", () => {
    render(grid({ status: "error", reference: "AIVO-1234" }));
    expect(container.textContent).toContain("This data could not be loaded.");
    expect(container.textContent).toContain("AIVO-1234");
    expect(container.textContent).not.toContain("No learners yet");
  });

  it("notConfigured is its own state", () => {
    render(grid({ status: "notConfigured" }));
    expect(container.textContent).toContain("Not set up for your organization yet");
  });

  it("confirmed empty only on a ready read with zero rows", () => {
    render(grid({ status: "ready", rows: [] }));
    expect(container.textContent).toContain("No learners yet");
  });

  it("shows a total only when the server returned one", () => {
    render(grid({ status: "ready", rows: ROWS }));
    expect(container.textContent).not.toContain("total");
    render(grid({ status: "ready", rows: ROWS, total: 2 }));
    expect(container.textContent).toContain("2 total");
  });

  it("renders a dense table ≥834 (36px rows, 14px text) and a card list <834", () => {
    render(grid({ status: "ready", rows: ROWS, missingSources: ["Roster sync"] }));
    const region = container.querySelector('[role="region"]')!;
    expect(region.className).toContain("hidden");
    expect(region.className).toContain("min-[834px]:block");
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.querySelector("table")!.className).toContain("text-sm");
    expect(region.querySelector("td")!.className).toContain("h-9");
    const cards = container.querySelector("ul")!;
    expect(cards.className).toContain("min-[834px]:hidden");
    expect(cards.querySelectorAll('[data-e2e="admin-grid-card"]')).toHaveLength(2);
    expect(container.textContent).toContain("Roster sync");
  });

  it("sortable headers are buttons with aria-sort", () => {
    const onSortChange = vi.fn();
    render(
      <AdminDataGrid heading="Learners" columns={COLUMNS} state={{ status: "ready", rows: ROWS }} rowName={(r) => r.name}
        emptyTitle="none" sort={{ columnKey: "name", dir: "asc" }} onSortChange={onSortChange} />,
    );
    const th = container.querySelector("th[aria-sort]")!;
    expect(th.getAttribute("aria-sort")).toBe("ascending");
    act(() => th.querySelector("button")!.click());
    expect(onSortChange).toHaveBeenCalledWith({ columnKey: "name", dir: "desc" });
  });
});

describe("page-state banner", () => {
  it("has no Retry button without a handler (never a dead control)", () => {
    render(<AdminPageStateBanner state="stale" asOf="Oct 31, 2026" />);
    expect(container.querySelector("button")).toBeNull();
    expect(container.textContent).toContain("Oct 31, 2026");
  });
});

describe("AdminConfirmDialog", () => {
  it("keeps the dialog open with the server error on failure", async () => {
    const onClose = vi.fn();
    render(
      <AdminConfirmDialog title="Revoke this assignment?" confirmLabel="Revoke" tone="danger"
        onConfirm={async () => ({ ok: false, error: "Version conflict" })} onClose={onClose} />,
    );
    const confirm = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Revoke"))!;
    await act(async () => confirm.click());
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Version conflict");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("runs step-up first and forwards its token", async () => {
    const onConfirm = vi.fn(async () => ({ ok: true as const }));
    const onClose = vi.fn();
    render(
      <AdminConfirmDialog title="Rotate token?" confirmLabel="Rotate" stepUp={{ scope: "org.scim", action: "rotate the SCIM token" }}
        onConfirm={onConfirm} onClose={onClose} />,
    );
    const confirm = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Rotate"))!;
    act(() => confirm.click());
    expect(onConfirm).not.toHaveBeenCalled();
    await act(async () => (container.querySelector('[data-testid="stepup"]') as HTMLButtonElement).click());
    expect(onConfirm).toHaveBeenCalledWith("tok-123");
    expect(onClose).toHaveBeenCalled();
  });
});

describe("permission-denied panel", () => {
  it("explains the denial and links back", () => {
    render(<AdminPermissionDeniedPanel />);
    expect(container.querySelector('[data-state-id="perm.noConsole"]')).not.toBeNull();
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/admin");
  });
});
