// @vitest-environment jsdom
/**
 * D18 T7 (OPS-1, OPS-2): AuditClient exposes the filters admin-svc already
 * accepts (resourceId, tenantId, result, from, to), displays the actor's
 * localized role, and renders timestamps in local time with the time zone
 * instead of raw ISO strings.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";

const nav = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
}));

const api = vi.hoisted(() => ({
  bffGet: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/platform/audit",
  useSearchParams: () => nav.searchParams,
}));

vi.mock("@/lib/platform-api/client", () => ({
  bffGet: api.bffGet,
}));

import { AuditClient } from "../AuditClient";

const SAMPLE_ISO = "2026-12-14T18:30:00.000Z";
let container: HTMLDivElement;
let root: Root;

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

function setFieldValue(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  nav.searchParams = new URLSearchParams();
  api.bffGet.mockImplementation(async (_path: string, _fallback: unknown, adapt: (wire: unknown) => unknown) => ({
    status: "success",
    data: adapt({
      rows: [
        {
          id: "evt_1",
          createdAt: SAMPLE_ISO,
          actorEmail: "sales@aivo.internal",
          actorRole: "SALES",
          action: "lead.status_changed",
          resourceId: "lead_99",
          outcome: "success",
        },
      ],
      nextCursor: null,
      readAt: SAMPLE_ISO,
    }),
  }));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderAudit() {
  await act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={en}>
        <AuditClient canManage={false} />
      </NextIntlClientProvider>,
    );
  });
  await flush();
}

describe("D18 T7 (OPS-1, OPS-2) — audit filters, actor role, and timezone formatting", () => {
  it("renders actor role and formats timestamps with an explicit timezone (never raw ISO)", async () => {
    await renderAudit();

    expect(container.textContent).toContain("lead.status_changed");
    expect(container.textContent).toContain("Sales / Revenue");
    expect(container.textContent).not.toContain(SAMPLE_ISO);

    const expectedTime = new Intl.DateTimeFormat("en", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      timeZoneName: "short",
    }).format(new Date(SAMPLE_ISO));
    expect(container.textContent).toContain(expectedTime);
  });

  it("sends resourceId, tenantId, result, from, and to as individual admin-svc query parameters", async () => {
    await renderAudit();
    expect(api.bffGet).toHaveBeenCalledTimes(1);

    const tenantUuid = "11111111-2222-4333-8444-555555555555";
    const form = container.querySelector("form")!;
    expect(form).not.toBeNull();

    await act(async () => {
      setFieldValue(form.querySelector('input[name="resourceId"]') as HTMLInputElement, "lead_99");
      setFieldValue(form.querySelector('input[name="auditedTenant"]') as HTMLInputElement, tenantUuid);
      setFieldValue(form.querySelector('select[name="result"]') as HTMLSelectElement, "failure");
      setFieldValue(form.querySelector('input[name="from"]') as HTMLInputElement, "2026-12-01");
      setFieldValue(form.querySelector('input[name="to"]') as HTMLInputElement, "2026-12-14");
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(api.bffGet.mock.calls.length).toBeGreaterThanOrEqual(2);
    const lastPath = String(api.bffGet.mock.calls.at(-1)?.[0] ?? "");
    const url = new URL(`http://admin.local/${lastPath}`);
    expect(url.pathname).toBe("/admin/api/admin-svc/audit-log");
    expect(url.searchParams.get("resourceId")).toBe("lead_99");
    expect(url.searchParams.get("tenantId")).toBe(tenantUuid);
    expect(url.searchParams.get("result")).toBe("failure");
    expect(url.searchParams.get("from")).toBe(new Date("2026-12-01T00:00:00").toISOString());
    expect(url.searchParams.get("to")).toBe(new Date("2026-12-14T23:59:59.999").toISOString());
  });

  it("blocks an inverted date range with an alert and does not query admin-svc", async () => {
    await renderAudit();
    expect(api.bffGet).toHaveBeenCalledTimes(1);

    const form = container.querySelector("form")!;
    await act(async () => {
      setFieldValue(form.querySelector('input[name="from"]') as HTMLInputElement, "2026-12-14");
      setFieldValue(form.querySelector('input[name="to"]') as HTMLInputElement, "2026-12-01");
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();

    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Choose an end date on or after the start date.");
    expect(api.bffGet).toHaveBeenCalledTimes(1);
  });
});
