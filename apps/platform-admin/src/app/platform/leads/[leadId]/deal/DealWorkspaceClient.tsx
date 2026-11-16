"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card } from "@/components/primitives";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";
import { MutationReceiptPanel } from "@/components/ui/OperationReceipt";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { parseMutationReceipt, type MutationReceipt } from "@/lib/platform-api/mutation-receipt";
import type { Result } from "@/lib/platform-api/types";
import {
  acceptQuote,
  authorizeOrder,
  createDealFromLead,
  createQuoteRevision,
  isCommerciallyAuthorized,
  issueQuote,
  listDealsForLead,
  listPriceOptions,
  requestFulfillment,
  retryFulfillment,
  type Deal,
  type FulfillmentStep,
  type Order,
  type OrderStatus,
  type PriceOption,
  type QuoteRevision,
  type QuoteStatus,
} from "@/lib/platform-api/commercial/deals";
import { isRouteUnavailable } from "@/lib/platform-api/commercial/campaigns";
import { formatMinor } from "@/app/platform/coupons/campaigns/CampaignsClient";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

const ORDER_TONE: Record<OrderStatus, "ok" | "info" | "warn" | "danger" | "neutral"> = {
  pending: "warn",
  commercially_authorized: "info",
  provisioning: "info",
  active: "ok",
  partially_failed: "danger",
  suspended: "danger",
  expired: "neutral",
  cancelled: "neutral",
};

type Load =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "ready"; deal: Deal | null };

const REFUSAL_DEFAULTS: Record<string, string> = {
  version_conflict: "The deal changed since you loaded it. Refreshing to the latest revision.",
  quote_not_valid: "This quote revision did not pass server validation.",
  quote_requires_approval: "Commercial approval is required before this quote can be issued.",
  quote_validation_stale: "Pricing or catalog terms changed since this draft was saved. Save a new revision.",
  quote_expired: "This quote has expired and can no longer be accepted.",
  quote_superseded: "This quote has been superseded by a newer revision.",
  quote_not_issued: "Only an issued quote can be accepted.",
  quote_not_draft: "Only a draft quote can be issued.",
  payment_not_verified: "Payment verification failed against mirrored Stripe invoices for this order.",
  order_not_authorized: "This order requires commercial authorization before fulfillment can be requested.",
  order_not_pending: "This order is no longer pending commercial authorization.",
  authorization_kind_mismatch: "Net terms authorization is only valid for quotes billed on invoice net terms.",
  tenant_already_contracted: "This tenant already has an enterprise contract or seat capacity; quote an expansion or renewal instead.",
  tenant_required: "Specify an existing tenant ID or enter details to create a new customer tenant.",
  unknown_tenant: "No customer tenant exists with that ID.",
  idempotency_key_reused: "This request key was already used for a different action. Submit again.",
  step_up_required: "Step-up verification is required before completing this action.",
};

function dealRefusalMessage(
  result: Result<unknown> | null,
  t: ReturnType<typeof useTranslations>,
  fallback?: string,
): string {
  if (!result || result.status !== "error") return fallback ?? t("errors.requestFailed");
  const code = (result.code ?? result.error ?? "").toLowerCase();
  if (code) {
    const key = `refusals.${code}`;
    if (t.has(key)) return t(key);
    if (code in REFUSAL_DEFAULTS) return REFUSAL_DEFAULTS[code];
  }
  if (result.error && !result.error.startsWith("HTTP_") && result.error !== "NETWORK") {
    return result.error;
  }
  return fallback ?? t("errors.requestFailed");
}

function extractReceiptMeta(payload: unknown): { receipt: MutationReceipt | null; replayed: boolean } | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  const receipt = parseMutationReceipt(obj.receipt);
  const op = obj.operation && typeof obj.operation === "object" ? (obj.operation as Record<string, unknown>) : null;
  if (!receipt && !op) return null;
  return {
    receipt,
    replayed: op?.replayed === true,
  };
}

export function DealWorkspaceClient({
  leadId,
  canManage,
  operator,
  canAuthorize = false,
  canCreateTenant = false,
}: {
  leadId: string;
  canManage: boolean;
  operator?: Operator;
  canAuthorize?: boolean;
  canCreateTenant?: boolean;
}) {
  const t = useTranslations("platformB.deal");
  const stepUp = useStepUp(operator ?? { name: "Operator", email: "operator@aivo.local", initials: "OP" });
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [options, setOptions] = useState<PriceOption[]>([]);
  const [notice, setNotice] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [receiptState, setReceiptState] = useState<{ receipt: MutationReceipt | null; replayed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const orderLabels: Record<OrderStatus, string> = {
    pending: t("orders.pending"),
    commercially_authorized: t("orders.commerciallyAuthorized"),
    provisioning: t("orders.provisioning"),
    active: t("orders.active"),
    partially_failed: t("orders.partiallyFailed"),
    suspended: t("orders.suspended"),
    expired: t("orders.expired"),
    cancelled: t("orders.cancelled"),
  };
  const stepLabels: Record<FulfillmentStep, string> = {
    contract: t("steps.contract"),
    collaboration_limits: t("steps.collaborationLimits"),
    seat_pool: t("steps.seatPool"),
    entitlements: t("steps.entitlements"),
    deployment: t("steps.deployment"),
  };
  const pipelineLabels: Record<Deal["pipeline"], string> = {
    discovery: t("pipeline.discovery"),
    quoting: t("pipeline.quoting"),
    negotiation: t("pipeline.negotiation"),
    closed_won: t("pipeline.closedWon"),
    closed_lost: t("pipeline.closedLost"),
  };

  const refresh = useCallback(async () => {
    const r = await listDealsForLead(leadId);
    if (r.status === "success") setLoad({ kind: "ready", deal: r.data[0] ?? null });
    else if (r.status === "empty") setLoad({ kind: "ready", deal: null });
    else if (isRouteUnavailable(r)) setLoad({ kind: "unavailable" });
    else setLoad({ kind: "error", message: t("errors.loadFailed") });
  }, [leadId, t]);

  useEffect(() => {
    void refresh();
    void listPriceOptions().then((r) => setOptions(r.status === "success" ? r.data : []));
  }, [refresh]);

  async function submitDealRequest(verb: string, fn: (idempotencyKey: string) => Promise<Result<unknown>>) {
    if (busy) return;
    setBusy(true);
    const idempotencyKey = crypto.randomUUID();
    const r = await fn(idempotencyKey);
    setBusy(false);
    if (r.status === "error") {
      setNotice({ tone: "danger", text: dealRefusalMessage(r, t) });
    } else {
      if (r.status === "success") {
        const meta = extractReceiptMeta(r.data);
        if (meta) setReceiptState(meta);
      }
      setNotice({ tone: "ok", text: t("notices.requestAccepted", { action: verb }) });
    }
    await refresh();
  }

  async function submitStepUpDealRequest(
    operation: "sales.quote.issue" | "sales.order.authorize" | "tenant.create",
    actionLabel: string,
    verb: string,
    fn: (stepUpToken: string | undefined, idempotencyKey: string) => Promise<Result<unknown>>,
  ) {
    if (busy) return;
    setBusy(true);
    const idempotencyKey = crypto.randomUUID();
    let lastResult: Result<unknown> | null = null;
    const outcome = await stepUp.run(operation, actionLabel, async (stepUpToken) => {
      const r = await fn(stepUpToken, idempotencyKey);
      lastResult = r;
      if (r.status === "success") {
        const meta = extractReceiptMeta(r.data);
        if (meta) setReceiptState(meta);
      }
      return r;
    });
    setBusy(false);
    if (outcome.status === "succeeded") {
      setNotice({ tone: "ok", text: t("notices.requestAccepted", { action: verb }) });
    } else if (outcome.status === "failed") {
      setNotice({ tone: "danger", text: dealRefusalMessage(lastResult, t, outcome.message) });
    }
    await refresh();
  }

  if (load.kind === "loading") return <p role="status" className="text-sm text-slate-500">{t("loading")}</p>;
  if (load.kind === "unavailable") {
    return (
      <Card className="p-6">
        <div data-testid="deal-unavailable">
          <h2 className="text-base font-semibold text-ink">{t("unavailable.title")}</h2>
          <p className="mt-1 text-sm text-slate-600">{t("unavailable.description")}</p>
        </div>
      </Card>
    );
  }
  if (load.kind === "error") {
    return (
      <ReadFailure
        title={t("errors.loadTitle")}
        reason={load.message}
        onRetry={() => void refresh()}
      />
    );
  }

  const deal = load.deal;
  const activeQuote = deal?.quotes.find((q) => q.id === deal.order?.quoteId) ?? deal?.quotes[0] ?? null;

  return (
    <div className="space-y-5">
      {notice ? (
        <p role={notice.tone === "danger" ? "alert" : "status"} className={notice.tone === "danger" ? "text-sm text-red-700" : "text-sm text-emerald-700"}>{notice.text}</p>
      ) : null}

      {receiptState ? (
        <div className="space-y-2" data-testid="deal-mutation-receipt">
          {receiptState.replayed ? (
            <Badge tone="info" data-testid="deal-operation-replayed">
              {t.has("notices.replayed") ? t("notices.replayed") : "Replayed idempotent response"}
            </Badge>
          ) : null}
          <MutationReceiptPanel receipt={receiptState.receipt} />
        </div>
      ) : null}

      {!deal ? (
        <Card className="p-6">
          <p className="text-sm text-slate-600">{t("empty.noDeal")}</p>
          {canManage ? (
            <Button className="mt-3" disabled={busy} onClick={() => void submitDealRequest(t("actions.openDeal"), (k) => createDealFromLead(leadId, k))}>{t("actions.openDeal")}</Button>
          ) : null}
        </Card>
      ) : (
        <>
          <Card className="p-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-slate-500">{t("fields.contractingOrganization")}</dt><dd className="font-semibold text-ink">{deal.contractingOrganization || "—"}</dd></div>
              <div><dt className="text-xs text-slate-500">{t("fields.payer")}</dt><dd className="font-semibold text-ink">{deal.payer || "—"}</dd></div>
              <div><dt className="text-xs text-slate-500">{t("fields.salesOwner")}</dt><dd className="font-semibold text-ink">{deal.salesOwner ?? t("fields.unassigned")}</dd></div>
              <div><dt className="text-xs text-slate-500">{t("fields.pipeline")}</dt><dd><Badge tone={deal.pipeline === "closed_won" ? "ok" : deal.pipeline === "closed_lost" ? "neutral" : "info"}>{pipelineLabels[deal.pipeline]}</Badge></dd></div>
            </dl>
            {deal.recipients.length ? (
              <p className="mt-3 text-xs text-slate-600">{t("fields.recipients", { recipients: deal.recipients.map((r) => {
                const kind = r.kind === "district"
                  ? t("recipientKinds.district")
                  : r.kind === "school"
                    ? t("recipientKinds.school")
                    : t("recipientKinds.partnerBeneficiary");
                return `${r.name} (${kind})`;
              }).join(", ") })}</p>
            ) : null}
            {deal.pipeline === "closed_won" && !isCommerciallyAuthorized(deal.order) ? (
              <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800" data-testid="won-not-authorized">
                {t("notices.wonNotAuthorized")}
              </p>
            ) : null}
          </Card>

          <OrderPanel
            order={deal.order}
            dealOrganization={deal.contractingOrganization}
            orderBilling={deal.order?.billing ?? activeQuote?.billing}
            orderLabels={orderLabels}
            stepLabels={stepLabels}
            canManage={canManage}
            canAuthorize={canAuthorize && deal.capabilities.includes("sales.order.authorize")}
            canRequestFulfillment={canManage && deal.capabilities.includes("sales.fulfillment.request")}
            canCreateTenant={canCreateTenant}
            canRetry={canManage && deal.capabilities.includes("sales.fulfillment.retry")}
            busy={busy}
            onAuthorize={(o, input) =>
              void submitStepUpDealRequest(
                "sales.order.authorize",
                t.has("actions.authorizeOrder") ? t("actions.authorizeOrder") : `Authorize order ${o.reference}`,
                t.has("actions.authorizeOrder") ? t("actions.authorizeOrder") : "Authorize order",
                (token, k) => authorizeOrder(o.id, input, token, k),
              )
            }
            onRequestFulfillment={(o, input, requiresTenantCreateStepUp) => {
              const label = t.has("actions.requestFulfillment") ? t("actions.requestFulfillment") : "Request fulfillment";
              if (requiresTenantCreateStepUp) {
                void submitStepUpDealRequest(
                  "tenant.create",
                  `${label} · ${o.reference}`,
                  label,
                  (token, k) => requestFulfillment(o.id, input, token, k),
                );
              } else {
                void submitDealRequest(label, (k) => requestFulfillment(o.id, input, undefined, k));
              }
            }}
            onRetry={(o, step) =>
              void submitDealRequest(t("actions.retry", { step: stepLabels[step] }), (k) => retryFulfillment(o.id, step, k))
            }
          />

          <section aria-labelledby="quotes-heading" className="space-y-3">
            <h2 id="quotes-heading" className="text-sm font-semibold text-ink">{t("quotes.heading")}</h2>
            {deal.quotes.length === 0 ? <p className="text-sm text-slate-600">{t("quotes.empty")}</p> : null}
            {deal.quotes.map((q) => (
              <QuoteCard
                key={q.id}
                quote={q}
                canIssue={canManage && deal.capabilities.includes("sales.quote.issue")}
                canAccept={canManage && deal.capabilities.includes("sales.order.create")}
                busy={busy}
                onIssue={() =>
                  void submitStepUpDealRequest(
                    "sales.quote.issue",
                    t("quotes.issueRevision", { revision: q.revision }),
                    t("quotes.issueRevision", { revision: q.revision }),
                    (token, k) => issueQuote(q.id, { expectedVersion: deal.version }, token, k),
                  )
                }
                onAccept={(input) =>
                  void submitDealRequest(
                    t.has("quotes.acceptQuote") ? t("quotes.acceptQuote") : `Accept quote r${q.revision}`,
                    (k) => acceptQuote(q.id, input, k),
                  )
                }
              />
            ))}
            {canManage && deal.capabilities.includes("sales.quote.create") ? (
              <QuoteBuilder
                options={options}
                busy={busy}
                onSubmit={(input) =>
                  submitDealRequest(t("quotes.saveRevision"), (k) => createQuoteRevision(deal.id, { ...input, expectedVersion: deal.version }, k))
                }
              />
            ) : null}
          </section>

          {deal.history.length ? (
            <section aria-labelledby="history-heading">
              <h2 id="history-heading" className="text-sm font-semibold text-ink">{t("history.heading")}</h2>
              <ol className="mt-2 space-y-1 text-xs text-slate-600">
                {deal.history.map((h, i) => <li key={i}>{t("history.entry", { date: h.at.slice(0, 16).replace("T", " "), actor: h.actor, event: h.event })}</li>)}
              </ol>
            </section>
          ) : null}
        </>
      )}

      {stepUp.node}
    </div>
  );
}

function OrderPanel({
  order,
  dealOrganization,
  orderBilling,
  orderLabels,
  stepLabels,
  canAuthorize,
  canRequestFulfillment,
  canCreateTenant,
  canRetry,
  busy,
  onAuthorize,
  onRequestFulfillment,
  onRetry,
}: {
  order: Order | null;
  dealOrganization: string;
  orderBilling?: "card" | "invoice_net_terms";
  orderLabels: Record<OrderStatus, string>;
  stepLabels: Record<FulfillmentStep, string>;
  canManage: boolean;
  canAuthorize: boolean;
  canRequestFulfillment: boolean;
  canCreateTenant: boolean;
  canRetry: boolean;
  busy: boolean;
  onAuthorize: (o: Order, input: { kind: "payment" | "net_terms"; reference: string; note?: string | null }) => void;
  onRequestFulfillment: (
    o: Order,
    input: {
      tenantId?: string;
      newTenant?: { name?: string | null; type?: "B2B_DISTRICT" | "B2B_NONPROFIT" | "B2B_FOUNDATION"; firstAdmin: { name: string; email: string } };
    },
    requiresTenantCreateStepUp: boolean,
  ) => void;
  onRetry: (o: Order, s: FulfillmentStep) => void;
}) {
  const t = useTranslations("platformB.deal");
  const allowsNetTerms = orderBilling !== "card";
  const [authKind, setAuthKind] = useState<"payment" | "net_terms">("payment");
  const [authRef, setAuthRef] = useState("");
  const [authNote, setAuthNote] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [tenantMode, setTenantMode] = useState<"existing" | "new">("existing");
  const [tenantId, setTenantId] = useState("");
  const [tenantName, setTenantName] = useState(dealOrganization);
  const [tenantType, setTenantType] = useState<"B2B_DISTRICT" | "B2B_NONPROFIT" | "B2B_FOUNDATION">("B2B_DISTRICT");
  const [firstAdminName, setFirstAdminName] = useState("");
  const [firstAdminEmail, setFirstAdminEmail] = useState("");
  const [fulfillError, setFulfillError] = useState<string | null>(null);

  if (!order) return <Card className="p-5"><p className="text-sm text-slate-600">{t("orders.empty")}</p></Card>;

  const effectiveKind = allowsNetTerms ? authKind : "payment";
  const isRenewalOrExpansion = order.kind === "expansion" || order.kind === "renewal";

  return (
    <Card className="p-5 space-y-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">{t("orders.title", { reference: order.reference })}</h2>
          <Badge tone={ORDER_TONE[order.status]}>{orderLabels[order.status]}</Badge>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          {isCommerciallyAuthorized(order)
            ? t("orders.authorized", { authorization: order.authorization.kind === "payment" ? t("orders.payment") : t("orders.approvedTerms"), date: order.authorization.at?.slice(0, 10) ?? "" })
            : t("orders.notAuthorized")}
        </p>
      </div>

      {order.status === "pending" ? (
        canAuthorize ? (
          <form
            data-testid="order-authorize-form"
            className="grid gap-3 rounded-xl border border-plane-200 bg-plane-50 p-3 sm:grid-cols-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!authRef.trim()) {
                setAuthError(t.has("orders.errors.referenceRequired") ? t("orders.errors.referenceRequired") : "Payment or approval reference is required.");
                return;
              }
              setAuthError(null);
              onAuthorize(order, {
                kind: effectiveKind,
                reference: authRef.trim(),
                note: authNote.trim() || null,
              });
            }}
          >
            <label className="text-xs font-semibold text-ink">
              {t.has("orders.fields.authorizationKind") ? t("orders.fields.authorizationKind") : "Authorization method"}
              <select
                className={FIELD}
                value={effectiveKind}
                onChange={(e) => setAuthKind(e.target.value as "payment" | "net_terms")}
              >
                <option value="payment">{t("orders.payment")}</option>
                {allowsNetTerms ? <option value="net_terms">{t("orders.approvedTerms")}</option> : null}
              </select>
            </label>
            <label className="text-xs font-semibold text-ink">
              {t.has("orders.fields.authorizationReference") ? t("orders.fields.authorizationReference") : "Stripe invoice ID or PO / wire reference"}
              <input
                className={FIELD}
                value={authRef}
                onChange={(e) => setAuthRef(e.target.value)}
                placeholder="in_12345678 or PO-2026-01"
              />
            </label>
            <label className="text-xs font-semibold text-ink">
              {t.has("orders.fields.authorizationNote") ? t("orders.fields.authorizationNote") : "Finance note (optional)"}
              <input
                className={FIELD}
                value={authNote}
                onChange={(e) => setAuthNote(e.target.value)}
              />
            </label>
            {authError ? <p role="alert" className="text-xs text-red-700 sm:col-span-3">{authError}</p> : null}
            <div className="sm:col-span-3">
              <Button type="submit" disabled={busy}>
                {t.has("actions.authorizeOrder") ? t("actions.authorizeOrder") : "Authorize order"}
              </Button>
            </div>
          </form>
        ) : (
          <p
            data-testid="deal-finance-handoff"
            className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900"
          >
            {t.has("notices.financeHandoff")
              ? t("notices.financeHandoff")
              : "Awaiting Finance Operations commercial authorization (payment verification or approved net terms in Global Billing) before fulfillment can start."}
          </p>
        )
      ) : null}

      {order.status === "commercially_authorized" && canRequestFulfillment ? (
        isRenewalOrExpansion ? (
          <div data-testid="order-fulfillment-form" className="rounded-xl border border-plane-200 bg-plane-50 p-3">
            <Button
              disabled={busy}
              onClick={() => onRequestFulfillment(order, {}, false)}
            >
              {t.has("actions.requestFulfillment") ? t("actions.requestFulfillment") : "Request fulfillment"}
            </Button>
          </div>
        ) : (
          <form
            data-testid="order-fulfillment-form"
            className="grid gap-3 rounded-xl border border-plane-200 bg-plane-50 p-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (tenantMode === "existing") {
                if (!tenantId.trim()) {
                  setFulfillError(t.has("orders.errors.tenantIdRequired") ? t("orders.errors.tenantIdRequired") : "Customer tenant ID is required.");
                  return;
                }
                setFulfillError(null);
                onRequestFulfillment(order, { tenantId: tenantId.trim() }, false);
                return;
              }
              if (!canCreateTenant) {
                setFulfillError(t.has("orders.errors.tenantWriteRequired") ? t("orders.errors.tenantWriteRequired") : "Creating a new tenant requires tenant write permission.");
                return;
              }
              if (!firstAdminName.trim() || !firstAdminEmail.trim()) {
                setFulfillError(t.has("orders.errors.firstAdminRequired") ? t("orders.errors.firstAdminRequired") : "First admin name and email are required to create a tenant.");
                return;
              }
              setFulfillError(null);
              onRequestFulfillment(
                order,
                {
                  newTenant: {
                    name: tenantName.trim() || undefined,
                    type: tenantType,
                    firstAdmin: { name: firstAdminName.trim(), email: firstAdminEmail.trim() },
                  },
                },
                true,
              );
            }}
          >
            <label className="text-xs font-semibold text-ink sm:col-span-2">
              {t.has("orders.fields.fulfillmentTarget") ? t("orders.fields.fulfillmentTarget") : "Customer tenant target"}
              <select
                className={FIELD}
                value={tenantMode}
                onChange={(e) => setTenantMode(e.target.value as "existing" | "new")}
              >
                <option value="existing">
                  {t.has("orders.fields.existingTenant") ? t("orders.fields.existingTenant") : "Existing customer tenant (UUID)"}
                </option>
                {canCreateTenant ? (
                  <option value="new">
                    {t.has("orders.fields.newTenant") ? t("orders.fields.newTenant") : "Create new customer tenant (step-up verification)"}
                  </option>
                ) : null}
              </select>
            </label>

            {tenantMode === "existing" ? (
              <label className="text-xs font-semibold text-ink sm:col-span-2">
                {t.has("orders.fields.tenantId") ? t("orders.fields.tenantId") : "Tenant ID (UUID)"}
                <input
                  className={FIELD}
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                />
              </label>
            ) : (
              <>
                <label className="text-xs font-semibold text-ink">
                  {t.has("orders.fields.tenantName") ? t("orders.fields.tenantName") : "Tenant name"}
                  <input className={FIELD} value={tenantName} onChange={(e) => setTenantName(e.target.value)} />
                </label>
                <label className="text-xs font-semibold text-ink">
                  {t.has("orders.fields.tenantType") ? t("orders.fields.tenantType") : "Organization type"}
                  <select className={FIELD} value={tenantType} onChange={(e) => setTenantType(e.target.value as typeof tenantType)}>
                    <option value="B2B_DISTRICT">B2B District</option>
                    <option value="B2B_NONPROFIT">B2B Nonprofit</option>
                    <option value="B2B_FOUNDATION">B2B Foundation</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-ink">
                  {t.has("orders.fields.firstAdminName") ? t("orders.fields.firstAdminName") : "First admin name"}
                  <input className={FIELD} value={firstAdminName} onChange={(e) => setFirstAdminName(e.target.value)} />
                </label>
                <label className="text-xs font-semibold text-ink">
                  {t.has("orders.fields.firstAdminEmail") ? t("orders.fields.firstAdminEmail") : "First admin email"}
                  <input type="email" className={FIELD} value={firstAdminEmail} onChange={(e) => setFirstAdminEmail(e.target.value)} />
                </label>
              </>
            )}
            {fulfillError ? <p role="alert" className="text-xs text-red-700 sm:col-span-2">{fulfillError}</p> : null}
            <div className="sm:col-span-2">
              <Button type="submit" disabled={busy}>
                {t.has("actions.requestFulfillment") ? t("actions.requestFulfillment") : "Request fulfillment"}
              </Button>
            </div>
          </form>
        )
      ) : null}

      <ol className="grid gap-2 sm:grid-cols-5" aria-label={t("steps.heading")}>
        {order.fulfillment.map((f) => (
          <li key={f.step} className="rounded-xl border border-plane-100 p-2 text-xs">
            <p className="font-semibold text-ink">{stepLabels[f.step]}</p>
            <Badge tone={f.state === "done" ? "ok" : f.state === "failed" ? "danger" : "neutral"}>{f.state === "done" ? t("steps.done") : f.state === "failed" ? t("steps.failed") : t("steps.pending")}</Badge>
            {f.error ? <p className="mt-1 text-red-700">{f.error}</p> : null}
            {f.state === "failed" && f.retryable && canRetry ? (
              <Button variant="secondary" className="mt-2" disabled={busy} onClick={() => onRetry(order, f.step)}>{t("common.retry")}</Button>
            ) : null}
          </li>
        ))}
      </ol>
      {order.partnerInventory ? (
        <dl className="grid grid-cols-4 gap-2 text-sm" aria-label={t("inventory.heading")}>
          <div><dt className="text-xs text-slate-500">{t("inventory.purchased")}</dt><dd className="font-semibold tabular-nums">{order.partnerInventory.purchased}</dd></div>
          <div><dt className="text-xs text-slate-500">{t("inventory.assigned")}</dt><dd className="font-semibold tabular-nums">{order.partnerInventory.assigned}</dd></div>
          <div><dt className="text-xs text-slate-500">{t("inventory.redeemed")}</dt><dd className="font-semibold tabular-nums">{order.partnerInventory.redeemed}</dd></div>
          <div><dt className="text-xs text-slate-500">{t("inventory.remaining")}</dt><dd className="font-semibold tabular-nums">{order.partnerInventory.remaining}</dd></div>
        </dl>
      ) : null}
    </Card>
  );
}

function QuoteCard({
  quote,
  canIssue,
  canAccept,
  busy,
  onIssue,
  onAccept,
}: {
  quote: QuoteRevision;
  canIssue: boolean;
  canAccept: boolean;
  busy: boolean;
  onIssue: () => void;
  onAccept: (input: { customerSignatory: string; acceptanceReference?: string | null }) => void;
}) {
  const t = useTranslations("platformB.deal");
  const [acceptOpen, setAcceptOpen] = useState(false);
  const [signatory, setSignatory] = useState("");
  const [acceptanceRef, setAcceptanceRef] = useState(quote.poReference ?? "");
  const [acceptError, setAcceptError] = useState<string | null>(null);

  const quoteStatusLabels: Record<QuoteStatus, string> = {
    draft: t("quotes.statusDraft"),
    issued: t("quotes.statusIssued"),
    accepted: t("quotes.statusAccepted"),
    expired: t("orders.expired"),
    superseded: t("quotes.statusSuperseded"),
  };
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">{t("quotes.revisionPeriod", { revision: quote.revision, start: quote.termStart.slice(0, 10), end: quote.termEnd.slice(0, 10) })}</p>
        <Badge tone={quote.status === "accepted" ? "ok" : quote.status === "issued" ? "info" : "neutral"}>{quoteStatusLabels[quote.status]}</Badge>
      </div>
      <table className="mt-2 w-full text-xs">
        <thead><tr className="text-left text-slate-500"><th scope="col">{t("quotes.columns.offer")}</th><th scope="col">{t("quotes.columns.seats")}</th><th scope="col">{t("quotes.columns.unit")}</th><th scope="col">{t("quotes.columns.discount")}</th><th scope="col">{t("quotes.columns.total")}</th></tr></thead>
        <tbody>
          {quote.lines.map((l) => (
            <tr key={`${l.offerId}-${l.offerVersion}`}>
              <td>{l.label} <span className="text-slate-500">({l.offerVersion})</span></td>
              <td className="tabular-nums">{l.seats}</td>
              <td className="tabular-nums">{formatMinor(l.unitMinor, quote.currency)}</td>
              <td className="tabular-nums">{formatMinor(l.discountMinor, quote.currency)}</td>
              <td className="tabular-nums">{formatMinor(l.totalMinor, quote.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!quote.validation.ok ? (
        <div role="alert">
          <ul className="mt-2 list-disc pl-5 text-xs text-red-700">
            {quote.validation.issues.length ? quote.validation.issues.map((i) => <li key={i.code}>{i.message || i.code}</li>) : <li>{t("notValidatedByServer")}</li>}
          </ul>
        </div>
      ) : null}
      {quote.validation.requiresApproval ? <p className="mt-1 text-xs text-amber-700">{t("quotes.approvalRequired")}</p> : null}
      {canIssue && quote.status === "draft" && quote.validation.ok && !quote.validation.requiresApproval ? (
        <Button className="mt-2" disabled={busy} onClick={onIssue}>{t("quotes.issueToCustomer")}</Button>
      ) : null}
      {canAccept && quote.status === "issued" ? (
        <div className="mt-3">
          {!acceptOpen ? (
            <Button variant="secondary" disabled={busy} onClick={() => setAcceptOpen(true)}>
              {t.has("quotes.acceptQuote") ? t("quotes.acceptQuote") : "Record acceptance"}
            </Button>
          ) : (
            <form
              data-testid={`quote-accept-form-${quote.revision}`}
              className="grid gap-3 rounded-xl border border-plane-200 bg-plane-50 p-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!signatory.trim()) {
                  setAcceptError(t.has("quotes.errors.signatoryRequired") ? t("quotes.errors.signatoryRequired") : "Customer signatory is required.");
                  return;
                }
                setAcceptError(null);
                onAccept({
                  customerSignatory: signatory.trim(),
                  acceptanceReference: acceptanceRef.trim() || null,
                });
                setAcceptOpen(false);
              }}
            >
              <label className="text-xs font-semibold text-ink">
                {t.has("quotes.fields.customerSignatory") ? t("quotes.fields.customerSignatory") : "Customer signatory"}
                <input
                  className={FIELD}
                  value={signatory}
                  onChange={(e) => setSignatory(e.target.value)}
                  placeholder="Superintendent / Authorized Buyer"
                />
              </label>
              <label className="text-xs font-semibold text-ink">
                {t.has("quotes.fields.acceptanceReference") ? t("quotes.fields.acceptanceReference") : "Acceptance or PO reference (optional)"}
                <input
                  className={FIELD}
                  value={acceptanceRef}
                  onChange={(e) => setAcceptanceRef(e.target.value)}
                />
              </label>
              {acceptError ? <p role="alert" className="text-xs text-red-700 sm:col-span-2">{acceptError}</p> : null}
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" disabled={busy}>
                  {t.has("quotes.confirmAcceptance") ? t("quotes.confirmAcceptance") : "Accept & open order"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setAcceptOpen(false)}>
                  {t.has("common.cancel") ? t("common.cancel") : "Cancel"}
                </Button>
              </div>
            </form>
          )}
        </div>
      ) : null}
    </Card>
  );
}

function QuoteBuilder({ options, busy, onSubmit }: {
  options: PriceOption[]; busy: boolean;
  onSubmit: (input: { lines: { offerId: string; offerVersion: string; seats: number }[]; termStart: string; termEnd: string; billing: "card" | "invoice_net_terms"; netTermsDays: number | null; poReference: string | null }) => Promise<void>;
}) {
  const t = useTranslations("platformB.deal");
  const [offer, setOffer] = useState("");
  const [seats, setSeats] = useState("");
  const [termStart, setTermStart] = useState("");
  const [termEnd, setTermEnd] = useState("");
  const [billing, setBilling] = useState<"card" | "invoice_net_terms">("invoice_net_terms");
  const [netDays, setNetDays] = useState("30");
  const [po, setPo] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (options.length === 0) {
    return <p className="text-xs text-slate-500">{t("quotes.noPriceOptions")}</p>;
  }
  const chosen = options.find((o) => `${o.offerId}@${o.offerVersion}` === offer);
  return (
    <Card className="p-4">
      <form aria-label={t("quotes.newRevision")} className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => {
        e.preventDefault();
        const n = Number(seats);
        if (!chosen) return setError(t("quotes.errors.chooseOffer"));
        if (!Number.isInteger(n) || n < chosen.minSeats) return setError(t("quotes.errors.minimumSeats", { minimum: chosen.minSeats }));
        if (!termStart || !termEnd || termEnd <= termStart) return setError(t("quotes.errors.invalidTerm"));
        setError(null);
        void onSubmit({ lines: [{ offerId: chosen.offerId, offerVersion: chosen.offerVersion, seats: n }], termStart, termEnd, billing,
          netTermsDays: billing === "invoice_net_terms" ? Number(netDays) || null : null, poReference: po.trim() || null });
      }}>
        <label className="text-sm sm:col-span-2">{t("quotes.fields.offer")}
          <select className={FIELD} value={offer} onChange={(e) => setOffer(e.target.value)}>
            <option value="">{t("quotes.fields.chooseOffer")}</option>
            {options.map((o) => <option key={`${o.offerId}@${o.offerVersion}`} value={`${o.offerId}@${o.offerVersion}`}>{t("quotes.priceOption", { label: o.label, price: formatMinor(o.unitMinor, o.currency), version: o.offerVersion })}</option>)}
          </select>
        </label>
        <label className="text-sm">{t("quotes.fields.seats")}<input className={FIELD} inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} /></label>
        <label className="text-sm">{t("quotes.fields.termStart")}<input type="date" className={FIELD} value={termStart} onChange={(e) => setTermStart(e.target.value)} /></label>
        <label className="text-sm">{t("quotes.fields.termEnd")}<input type="date" className={FIELD} value={termEnd} onChange={(e) => setTermEnd(e.target.value)} /></label>
        <label className="text-sm">{t("quotes.fields.billing")}
          <select className={FIELD} value={billing} onChange={(e) => setBilling(e.target.value as typeof billing)}>
            <option value="invoice_net_terms">{t("quotes.fields.invoiceNetTerms")}</option>
            <option value="card">{t("quotes.fields.card")}</option>
          </select>
        </label>
        {billing === "invoice_net_terms" ? <label className="text-sm">{t("quotes.fields.netDays")}<input className={FIELD} inputMode="numeric" value={netDays} onChange={(e) => setNetDays(e.target.value)} /></label> : null}
        <label className="text-sm">{t("quotes.fields.poReference")}<input className={FIELD} value={po} onChange={(e) => setPo(e.target.value)} /></label>
        <p className="text-xs text-slate-500 sm:col-span-3">{t("quotes.pricingNotice")}</p>
        {error ? <p role="alert" className="text-sm text-red-700 sm:col-span-3">{error}</p> : null}
        <div className="sm:col-span-3"><Button type="submit" disabled={busy}>{t("quotes.saveRevision")}</Button></div>
      </form>
    </Card>
  );
}
