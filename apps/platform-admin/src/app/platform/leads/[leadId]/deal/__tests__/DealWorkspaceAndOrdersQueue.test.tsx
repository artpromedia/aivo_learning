// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../../../../../../messages/en.json";

const dealsApi = vi.hoisted(() => ({
  listDealsForLead: vi.fn(),
  listPriceOptions: vi.fn(),
  createDealFromLead: vi.fn(),
  createQuoteRevision: vi.fn(),
  issueQuote: vi.fn(),
  acceptQuote: vi.fn(),
  authorizeOrder: vi.fn(),
  requestFulfillment: vi.fn(),
  retryFulfillment: vi.fn(),
  listOrdersQueue: vi.fn(),
  stepUpRun: vi.fn(),
}));

vi.mock("@/components/auth/useStepUp", () => ({
  useStepUp: () => ({
    run: dealsApi.stepUpRun,
    node: null,
  }),
}));

vi.mock("@/lib/platform-api/commercial/deals", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/platform-api/commercial/deals")>();
  return {
    ...actual,
    listDealsForLead: dealsApi.listDealsForLead,
    listPriceOptions: dealsApi.listPriceOptions,
    createDealFromLead: dealsApi.createDealFromLead,
    createQuoteRevision: dealsApi.createQuoteRevision,
    issueQuote: dealsApi.issueQuote,
    acceptQuote: dealsApi.acceptQuote,
    authorizeOrder: dealsApi.authorizeOrder,
    requestFulfillment: dealsApi.requestFulfillment,
    retryFulfillment: dealsApi.retryFulfillment,
    listOrdersQueue: dealsApi.listOrdersQueue,
  };
});

import { DealWorkspaceClient } from "../DealWorkspaceClient";
import { OrdersQueuePanel } from "../../../../billing/OrdersQueuePanel";

const ALL_CAPS = [
  "sales.quote.create" as const,
  "sales.quote.issue" as const,
  "sales.order.create" as const,
  "sales.order.authorize" as const,
  "sales.fulfillment.request" as const,
  "sales.fulfillment.retry" as const,
];

const QUOTES = [
  {
    id: "quote-draft",
    revision: 1,
    status: "draft" as const,
    lines: [
      {
        offerId: "ENT-ANNUAL",
        offerVersion: "v1",
        label: "Enterprise Annual",
        seats: 250,
        unitMinor: 10000,
        discountMinor: 0,
        totalMinor: 2500000,
      },
    ],
    currency: "USD",
    termStart: "2026-09-01",
    termEnd: "2027-08-31",
    billing: "card" as const,
    netTermsDays: null,
    poReference: null,
    validation: { ok: true, issues: [], requiresApproval: false },
    expiresAt: null,
  },
  {
    id: "quote-issued",
    revision: 2,
    status: "issued" as const,
    lines: [
      {
        offerId: "ENT-ANNUAL",
        offerVersion: "v1",
        label: "Enterprise Annual",
        seats: 250,
        unitMinor: 10000,
        discountMinor: 0,
        totalMinor: 2500000,
      },
    ],
    currency: "USD",
    termStart: "2026-09-01",
    termEnd: "2027-08-31",
    billing: "card" as const,
    netTermsDays: null,
    poReference: null,
    validation: { ok: true, issues: [], requiresApproval: false },
    expiresAt: null,
  },
];

const PENDING_ORDER = {
  id: "ord-pending",
  reference: "ORD-2026-101",
  quoteId: "quote-issued",
  status: "pending" as const,
  billing: "card" as const,
  authorization: { kind: null, at: null },
  fulfillment: [],
  partnerInventory: null,
};

const AUTHORIZED_ORDER = {
  id: "ord-auth",
  reference: "ORD-2026-102",
  quoteId: "quote-issued",
  status: "commercially_authorized" as const,
  billing: "card" as const,
  authorization: { kind: "payment" as const, at: "2026-08-13T10:00:00Z", reference: "in_stripe_123" },
  fulfillment: [],
  partnerInventory: null,
};

function makeDeal(order: typeof PENDING_ORDER | typeof AUTHORIZED_ORDER) {
  return {
    id: "deal-1",
    leadId: "lead-1",
    version: 4,
    salesOwner: "Sales Op",
    contractingOrganization: "Metro District",
    payer: "Metro District",
    recipients: [{ name: "Metro District", kind: "district" as const }],
    pipeline: "quoting" as const,
    quotes: QUOTES,
    order,
    history: [],
    capabilities: ALL_CAPS,
  };
}

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});

async function mountNode(element: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
        {element}
      </NextIntlClientProvider>,
    );
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("A03 DealWorkspaceClient & OrdersQueuePanel", () => {
  it("runs step-up for issuing draft quote with expectedVersion and shows Finance handoff for sales on pending order", async () => {
    const deal = makeDeal(PENDING_ORDER);
    dealsApi.listDealsForLead.mockResolvedValue({ status: "success", data: [deal] });
    dealsApi.listPriceOptions.mockResolvedValue({ status: "success", data: [] });
    dealsApi.stepUpRun.mockImplementation(async (_op, _title, fn) => {
      const r = await fn("stepup-quote-tok");
      return { status: r.status === "success" ? "succeeded" : "failed", data: r.data, message: "refused" };
    });
    dealsApi.issueQuote.mockResolvedValue({
      status: "success",
      data: {
        deal,
        receipt: {
          operationId: "rcpt-q-1",
          actionKey: "sales.quote.issue",
          actor: { id: "sales-1", displayName: "Sales Op" },
          at: "2026-08-13T10:15:00Z",
          result: "ok",
          auditStatus: "confirmed",
          deliveryStatus: "none",
        },
        operation: { replayed: true },
      },
    });

    await mountNode(
      <DealWorkspaceClient
        leadId="lead-1"
        canManage={true}
        canAuthorize={false}
        canCreateTenant={true}
        operator={{ name: "Sales Op", email: "sales@aivolearning.com", initials: "SO" }}
      />,
    );

    expect(container!.querySelector('[data-testid="deal-finance-handoff"]')).not.toBeNull();

    expect(container!.textContent).not.toContain("Issue to customer");
    const issueButtons = [...container!.querySelectorAll("button")].filter(
      (button) => button.textContent?.trim() === "Mark as issued",
    );
    expect(issueButtons).toHaveLength(1);

    await act(async () => {
      issueButtons[0]!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(dealsApi.stepUpRun).toHaveBeenCalledWith(
      "sales.quote.issue",
      "Mark revision 1 as issued",
      expect.any(Function),
    );
    expect(dealsApi.issueQuote).toHaveBeenCalledWith(
      "quote-draft",
      { expectedVersion: 4 },
      "stepup-quote-tok",
      expect.any(String),
    );
    expect(container!.textContent).toContain("rcpt-q-1");
    expect(container!.textContent).toContain("Replayed idempotent response");
  });

  it("shows payment_not_verified refusal cleanly on pending order authorization", async () => {
    dealsApi.listDealsForLead.mockResolvedValue({ status: "success", data: [makeDeal(PENDING_ORDER)] });
    dealsApi.listPriceOptions.mockResolvedValue({ status: "success", data: [] });
    dealsApi.stepUpRun.mockImplementation(async (_op, _title, fn) => {
      const r = await fn("stepup-fin-tok");
      return r.status === "error"
        ? { status: "failed", code: r.code, message: r.error }
        : { status: "succeeded", data: r.data };
    });
    dealsApi.authorizeOrder.mockResolvedValue({
      status: "error",
      code: "payment_not_verified",
      error: "payment_not_verified",
    });

    await mountNode(
      <DealWorkspaceClient
        leadId="lead-1"
        canManage={true}
        canAuthorize={true}
        canCreateTenant={true}
        operator={{ name: "Fin Op", email: "fin@aivolearning.com", initials: "FO" }}
      />,
    );

    const refInput = container!.querySelector('input[placeholder="in_12345678 or PO-2026-01"]') as HTMLInputElement;
    expect(refInput).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(refInput, "in_bad_123");
      refInput.dispatchEvent(new Event("input", { bubbles: true }));
      refInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const formSubmit = container!.querySelector('[data-testid="order-authorize-form"] button[type="submit"]') as HTMLButtonElement;
    expect(formSubmit).toBeTruthy();
    await act(async () => {
      formSubmit.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(dealsApi.stepUpRun).toHaveBeenCalledWith("sales.order.authorize", expect.any(String), expect.any(Function));
    expect(container!.textContent).toContain("Payment verification failed against mirrored Stripe invoices");
  });

  it("skips tenant.create step-up when requesting fulfillment for an existing tenant", async () => {
    const deal = makeDeal(AUTHORIZED_ORDER);
    dealsApi.listDealsForLead.mockResolvedValue({ status: "success", data: [deal] });
    dealsApi.listPriceOptions.mockResolvedValue({ status: "success", data: [] });
    dealsApi.requestFulfillment.mockResolvedValue({
      status: "success",
      data: {
        deal,
        receipt: {
          operationId: "rcpt-ful-1",
          actionKey: "sales.fulfillment.request",
          actor: { id: "fin-1", displayName: "Fin Op" },
          at: "2026-08-13T10:20:00Z",
          result: "ok",
          auditStatus: "confirmed",
          deliveryStatus: "none",
        },
      },
    });

    await mountNode(
      <DealWorkspaceClient
        leadId="lead-1"
        canManage={true}
        canAuthorize={true}
        canCreateTenant={true}
        operator={{ name: "Fin Op", email: "fin@aivolearning.com", initials: "FO" }}
      />,
    );

    const tenantInput = container!.querySelector('input[placeholder="00000000-0000-0000-0000-000000000000"]') as HTMLInputElement;
    expect(tenantInput).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(tenantInput, "11111111-1111-1111-1111-111111111111");
      tenantInput.dispatchEvent(new Event("input", { bubbles: true }));
      tenantInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const submitFulfillBtn = container!.querySelector('[data-testid="order-fulfillment-form"] button[type="submit"]') as HTMLButtonElement;
    expect(submitFulfillBtn).toBeTruthy();
    await act(async () => {
      submitFulfillBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(dealsApi.stepUpRun).not.toHaveBeenCalled();
    expect(dealsApi.requestFulfillment).toHaveBeenCalledWith(
      "ord-auth",
      { tenantId: "11111111-1111-1111-1111-111111111111" },
      undefined,
      expect.any(String),
    );
    expect(container!.textContent).toContain("rcpt-ful-1");
  });

  it("renders Finance OrdersQueuePanel with status filter, pagination, and step-up authorize", async () => {
    dealsApi.listOrdersQueue
      .mockResolvedValueOnce({
        status: "success",
        data: {
          items: [
            {
              id: "ord-q1",
              reference: "ORD-QUEUE-1",
              quoteId: "quote-issued",
              status: "pending",
              dealId: "deal-1",
              leadId: "lead-1",
              contractingOrganization: "Riverdale Unified",
              payer: "Riverdale Unified",
              billing: "invoice_net_terms",
              totalMinor: 500000,
              currency: "USD",
              seats: 100,
              quoteRevision: 2,
              quoteAcceptedAt: "2026-08-13T09:00:00Z",
              poReference: null,
              netTermsDays: 30,
              customerSignatory: "Dr. Kim",
              authorization: { kind: null, at: null },
              fulfillment: [],
              partnerInventory: null,
              capabilities: ["sales.order.authorize"],
              createdAt: "2026-08-13T09:00:00Z",
            },
          ],
          nextCursor: "cursor-2",
        },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: { items: [], nextCursor: null },
      });

    dealsApi.stepUpRun.mockImplementation(async (_op, _title, fn) => {
      const r = await fn("stepup-q-tok");
      return { status: "succeeded", data: r.data };
    });
    dealsApi.authorizeOrder.mockResolvedValue({
      status: "success",
      data: {
        order: { id: "ord-q1", status: "commercially_authorized" },
        receipt: {
          operationId: "rcpt-oq-1",
          actionKey: "sales.order.authorize",
          actor: { id: "fin-1", displayName: "Fin Op" },
          at: "2026-08-13T10:30:00Z",
          result: "ok",
          auditStatus: "confirmed",
          deliveryStatus: "none",
        },
      },
    });

    await mountNode(
      <OrdersQueuePanel
        canAuthorize={true}
        canViewDeals={true}
        operator={{ name: "Fin Op", email: "fin@aivolearning.com", initials: "FO" }}
      />,
    );

    expect(dealsApi.listOrdersQueue).toHaveBeenCalledWith({ status: "pending", cursor: null });
    expect(container!.textContent).toContain("Riverdale Unified");
    expect(container!.textContent).toContain("ORD-QUEUE-1");

    const authBtn = [...container!.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Authorize");
    expect(authBtn).toBeTruthy();
    await act(async () => authBtn!.click());

    const refInput = container!.querySelector('input[placeholder="in_12345678 or PO-2026-01"]') as HTMLInputElement;
    expect(refInput).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(refInput, "PO-9988");
      refInput.dispatchEvent(new Event("input", { bubbles: true }));
      refInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const confirmBtn = container!.querySelector('[data-testid="billing-authorize-form-ord-q1"] button[type="submit"]') as HTMLButtonElement;
    expect(confirmBtn).toBeTruthy();
    await act(async () => {
      confirmBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(dealsApi.stepUpRun).toHaveBeenCalledWith("sales.order.authorize", expect.any(String), expect.any(Function));
    expect(dealsApi.authorizeOrder).toHaveBeenCalledWith(
      "ord-q1",
      { kind: "net_terms", reference: "PO-9988", note: null },
      "stepup-q-tok",
      expect.any(String),
    );
    expect(container!.textContent).toContain("rcpt-oq-1");
  });
});
