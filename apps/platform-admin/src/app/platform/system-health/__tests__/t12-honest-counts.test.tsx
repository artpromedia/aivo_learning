/**
 * D18 T12 (OPS-10, CS-11):
 *   - System health must render zero count tiles (never `0` operational/degraded/down)
 *     when `getPlatformHealth()` fails / returns empty.
 *   - Support tiles must qualify their counts as coming from the newest 50 cases
 *     rather than claiming an unqualified global total.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";

const mocks = vi.hoisted(() => ({
  getPlatformHealth: vi.fn(),
  readSupportSource: vi.fn(),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async (ns: string) => {
    const parts = ns.split(".");
    let node: any = en;
    for (const p of parts) node = node?.[p];
    return (key: string, values?: Record<string, unknown>) => {
      const segs = key.split(".");
      let val: any = node;
      for (const s of segs) val = val?.[s];
      if (typeof val !== "string") return key;
      if (!values) return val;
      return val.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? ""));
    };
  },
}));

vi.mock("@/lib/auth/console", () => ({
  requireConsole: async () => ({
    operatorId: "op_1",
    name: "Ops User",
    email: "ops@aivo.internal",
    wireRole: "PLATFORM_ADMIN",
    role: "super",
    permissions: ["*"],
    stepUpUntil: 0,
    mfaVerified: true,
  }),
  mayManage: () => true,
}));

vi.mock("@/lib/platform-api/server", () => ({
  getPlatformHealth: mocks.getPlatformHealth,
  readSupportSource: mocks.readSupportSource,
}));

vi.mock("@/components/ui/StatStrip", () => ({
  ReadOnlyPill: () => null,
  StatStrip: ({ items }: { items: Array<{ label: string; value: string | null; foot?: string }> }) => (
    <div data-testid="stat-strip">
      {items.map((item) => (
        <div key={item.label} data-testid="stat-tile">
          <span>{item.label}</span>
          <strong>{item.value ?? "Unavailable"}</strong>
          {item.foot ? <small>{item.foot}</small> : null}
        </div>
      ))}
    </div>
  ),
}));

vi.mock("../../support/SupportClient", () => ({
  SupportClient: () => <div data-testid="support-client-stub" />,
}));

import SystemHealthPage from "../page";
import SupportPage from "../../support/page";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("D18 T12 (OPS-10, CS-11) — honest health and support counts", () => {
  it("hides all system-health count tiles when the health read returns empty", async () => {
    mocks.getPlatformHealth.mockResolvedValue([]);
    const html = renderToStaticMarkup(await SystemHealthPage());

    expect(html).toContain(en.platformB.systemHealth.sourceUnavailable);
    expect(html).not.toContain('data-testid="stat-strip"');
    expect(html).not.toContain(en.platformB.systemHealth.operational);
    expect(html).not.toContain(en.platformB.systemHealth.degraded);
    expect(html).not.toContain(en.platformB.systemHealth.down);
  });

  it("renders system-health count tiles when service statuses are present", async () => {
    mocks.getPlatformHealth.mockResolvedValue([
      { service: "admin-svc", status: "ok", latencyMs: 42, uptime: "99.9%" },
      { service: "billing-svc", status: "degraded", latencyMs: 120, uptime: "99.5%" },
    ]);
    const html = renderToStaticMarkup(await SystemHealthPage());

    expect(html).toContain('data-testid="stat-strip"');
    expect(html).toContain(en.platformB.systemHealth.operational);
    expect(html).toContain(en.platformB.systemHealth.degraded);
  });

  it("qualifies every support stat tile with the newest-50 sample scope", async () => {
    mocks.readSupportSource.mockResolvedValue({
      status: "ok",
      sourceId: "support.tickets",
      readAt: "2026-12-14T20:00:00.000Z",
      data: [
        { id: "t1", status: "open", priority: "urgent" },
        { id: "t2", status: "escalated", priority: "high" },
        { id: "t3", status: "resolved", priority: "normal" },
      ],
    });

    const html = renderToStaticMarkup(await SupportPage({ searchParams: Promise.resolve({}) }));
    const footMatches = html.match(new RegExp(en.platformB.support.openFoot, "g")) ?? [];
    expect(footMatches).toHaveLength(4);
  });
});
