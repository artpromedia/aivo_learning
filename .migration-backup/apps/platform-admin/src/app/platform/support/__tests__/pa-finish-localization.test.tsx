// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { scopedClientMessages } from "@/i18n/messages";
import deMessages from "../../../../../messages/de.json";

const mocks = vi.hoisted(() => ({
  gridRows: [] as unknown[],
  listDealsForLead: vi.fn(),
  listPriceOptions: vi.fn(),
  router: { refresh: vi.fn(), push: vi.fn(), replace: vi.fn() },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/use-create-intent", () => ({ useCreateIntent: vi.fn() }));
vi.mock("@/components/auth/useStepUp", () => ({
  useStepUp: () => ({ run: vi.fn(), node: null }),
}));
vi.mock("@/lib/platform-api", () => ({
  addSupportComment: vi.fn(),
  createApiKey: vi.fn(),
  createSubscription: vi.fn(),
  createSupportCase: vi.fn(),
  createWebhook: vi.fn(),
  fetchSupportCase: vi.fn(),
  revokeApiKey: vi.fn(),
  revokeSession: vi.fn(),
  setTenantSeatLimit: vi.fn(),
  updateNotificationPrefs: vi.fn(),
  updateSupportCase: vi.fn(),
}));
vi.mock("@/lib/platform-api/commercial/deals", () => ({
  createDealFromLead: vi.fn(),
  createQuoteRevision: vi.fn(),
  isCommerciallyAuthorized: (order: { authorization?: { kind?: string | null } } | null) =>
    Boolean(order?.authorization?.kind),
  issueQuote: vi.fn(),
  listDealsForLead: mocks.listDealsForLead,
  listPriceOptions: mocks.listPriceOptions,
  retryFulfillment: vi.fn(),
}));
vi.mock("@/components/ui/AdminDataGrid", () => ({
  AdminDataGrid: ({
    columns,
    heading,
  }: {
    columns: Array<{ key: string; label: string; cell?: (row: never) => ReactNode }>;
    heading: string;
  }) => (
    <div>
      <h2>{heading}</h2>
      {mocks.gridRows.map((row, index) => (
        <div data-testid={`grid-row-${index}`} key={index}>
          {columns.map((column) => (
            <span key={column.key}>
              {column.cell ? column.cell(row as never) : column.label}
            </span>
          ))}
        </div>
      ))}
    </div>
  ),
}));

import { DealWorkspaceClient } from "../../leads/[leadId]/deal/DealWorkspaceClient";
import { SeatsClient } from "../../seats/SeatsClient";
import { SettingsClient } from "../../settings/SettingsClient";
import { SubscriptionsClient } from "../../subscriptions/SubscriptionsClient";
import { SupportClient } from "../SupportClient";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

/** Mounts with the payload the console's route layout serialises. */
async function mount(element: ReactElement, namespaces: readonly string[] = []) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider
        locale="de"
        messages={scopedClientMessages(deMessages, namespaces) as AbstractIntlMessages}
      >
        {element}
      </NextIntlClientProvider>,
    );
  });
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  mocks.gridRows = [];
  mocks.listDealsForLead.mockReset();
  mocks.listPriceOptions.mockReset();
});

describe("PA finish German client copy", () => {
  it("renders the Settings revoke action in German", async () => {
    await mount(
      <SettingsClient
        operator={{ name: "Beispiel", email: "admin@example.test", role: "Admin" }}
        sessions={[
          {
            id: "session-1",
            device: "Browser",
            ip: "192.0.2.10",
            lastSeen: "Heute",
            current: false,
          },
        ]}
        keys={[]}
        keysUnavailable={false}
        webhooks={[]}
        webhooksUnavailable={false}
        integrations={[]}
        integrationsUnavailable={false}
        prefs={[]}
        prefsUnavailable={false}
        sessionsUnavailable={false}
      />,
    );
    const sessions = [...container!.querySelectorAll("button")].find(
      (button) =>
        button.textContent?.trim() ===
        (deMessages.settings.tabs.sessions as string),
    );
    expect(sessions).toBeDefined();
    await act(async () => sessions?.click());
    expect(container!.textContent).toContain(deMessages.settings.common.revoke);
    expect(container!.textContent).not.toContain("Revoke");
  });

  it("renders the Support new-case action in German", async () => {
    await mount(<SupportClient canManage selfId="operator-1" />, ["support"]);
    expect(container!.textContent).toContain(
      deMessages.platformB.support.actions.newCase,
    );
    expect(container!.textContent).not.toContain("New support case");
  });

  it("renders the Deal order and per-seat price in German without changing option values", async () => {
    mocks.listDealsForLead.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "deal-1",
          leadId: "lead-1",
          version: 1,
          salesOwner: null,
          contractingOrganization: "Beispiel GmbH",
          payer: "Beispiel GmbH",
          recipients: [],
          pipeline: "negotiation",
          quotes: [],
          order: {
            id: "order-1",
            reference: "PA-ORDER-1",
            quoteId: "quote-1",
            status: "active",
            authorization: { kind: null, at: null },
            fulfillment: [],
            partnerInventory: null,
          },
          history: [],
          capabilities: ["sales.quote.create"],
        },
      ],
    });
    mocks.listPriceOptions.mockResolvedValue({ status: "success", data: [
      { offerId: "raw-offer", offerVersion: "v1", label: "Raw offer", unitMinor: 1200, currency: "USD", minSeats: 1 },
    ] });
    await mount(<DealWorkspaceClient leadId="lead-1" canManage />, ["deal"]);
    expect(container!.textContent).toContain("Auftrag PA-ORDER-1");
    expect(container!.textContent).not.toContain("Order PA-ORDER-1");
    const option = container!.querySelector('option[value="raw-offer@v1"]');
    const suffix = deMessages.platformB.deal.quotes.priceOption.split("{price}")[1].replace("{version}", "v1");
    expect(option?.textContent).toContain("Raw offer");
    expect(option?.textContent).toContain(suffix);
    expect(option?.textContent).not.toContain("/seat");
  });

  it("keeps an empty deal distinct from a load error", async () => {
    mocks.listDealsForLead.mockResolvedValue({ status: "empty" });
    mocks.listPriceOptions.mockResolvedValue({ status: "success", data: [] });
    await mount(<DealWorkspaceClient leadId="lead-1" canManage={false} />, ["deal"]);
    expect(container!.textContent).toContain(deMessages.platformB.deal.empty.noDeal);
    expect(container!.textContent).not.toContain(deMessages.platformB.deal.errors.loadTitle);
  });

  it("does not describe a failed deal read as empty", async () => {
    mocks.listDealsForLead.mockResolvedValue({ status: "error", error: "NETWORK" });
    mocks.listPriceOptions.mockResolvedValue({ status: "success", data: [] });
    await mount(<DealWorkspaceClient leadId="lead-1" canManage={false} />, ["deal"]);
    expect(container!.textContent).toContain(deMessages.platformB.deal.errors.loadTitle);
    expect(container!.textContent).not.toContain(deMessages.platformB.deal.empty.noDeal);
  });

  it("renders Over capacity and Unlimited without a zero cap in Seats", async () => {
    mocks.gridRows = [
      {
        id: "tenant-unlimited",
        tenantId: "tenant-unlimited",
        name: "Beispiel Unlimited",
        type: "district",
        seatLimit: null,
        used: 4,
        allocated: null,
        utilizationPct: null,
        status: "unlimited",
      },
      {
        id: "tenant-over",
        tenantId: "tenant-over",
        name: "Beispiel Over",
        type: "district",
        seatLimit: 2,
        used: 3,
        allocated: null,
        utilizationPct: 150,
        status: "over",
      },
    ];
    await mount(<SeatsClient canManage={false} operator={{} as never} />, ["seats"]);
    const rows = container!.querySelectorAll('[data-testid^="grid-row-"]');
    expect(container!.textContent).toContain(
      deMessages.platformB.seats.statuses.over,
    );
    expect(rows[0]?.textContent).toContain(deMessages.platformB.common.unlimited);
    expect(rows[0]?.textContent).not.toContain("0");
    expect(container!.textContent).not.toContain("Over capacity");
  });

  it("renders the Subscriptions provision action in German", async () => {
    await mount(
      <SubscriptionsClient
        tenants={[]}
        canManage
        operator={{} as never}
      />,
      ["subscriptions"],
    );
    expect(container!.textContent).toContain(
      deMessages.platformB.subscriptions.actions.provision,
    );
    expect(container!.textContent).not.toContain("Provision subscription");
  });
});
