"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card } from "@/components/primitives";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";
import {
  createDealFromLead,
  createQuoteRevision,
  isCommerciallyAuthorized,
  issueQuote,
  listDealsForLead,
  listPriceOptions,
  retryFulfillment,
  type Deal,
  type FulfillmentStep,
  type Order,
  type OrderStatus,
  type PriceOption,
  type QuoteRevision,
  type QuoteStatus,
} from "@/lib/platform-api/commercial/deals";
import { campaignErrorText as commercialErrorText, isRouteUnavailable } from "@/lib/platform-api/commercial/campaigns";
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

export function DealWorkspaceClient({ leadId, canManage }: { leadId: string; canManage: boolean }) {
  const t = useTranslations("platformB.deal");
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [options, setOptions] = useState<PriceOption[]>([]);
  const [notice, setNotice] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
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

  async function submitDealRequest(verb: string, fn: () => Promise<{ status: string } & Record<string, unknown>>) {
    if (busy) return;
    setBusy(true);
    const r = (await fn()) as Parameters<typeof commercialErrorText>[0];
    setBusy(false);
    setNotice(r.status === "error"
      ? { tone: "danger", text: t("errors.requestFailed") }
      : { tone: "ok", text: t("notices.requestAccepted", { action: verb }) });
    await refresh();
  }

  if (load.kind === "loading") return <p role="status" className="text-sm text-slate-500">{t("loading")}</p>;
  if (load.kind === "unavailable") {
    return (
      <Card className="p-6">
        <div data-testid="deal-unavailable">
          <h2 className="text-base font-semibold text-ink">{t("unavailable.title")}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {t("unavailable.description")}
          </p>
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
  return (
    <div className="space-y-5">
      {notice ? (
        <p role={notice.tone === "danger" ? "alert" : "status"} className={notice.tone === "danger" ? "text-sm text-red-700" : "text-sm text-emerald-700"}>{notice.text}</p>
      ) : null}
      {!deal ? (
        <Card className="p-6">
          <p className="text-sm text-slate-600">{t("empty.noDeal")}</p>
          {canManage ? (
            <Button className="mt-3" disabled={busy} onClick={() => void submitDealRequest(t("actions.openDeal"), () => createDealFromLead(leadId))}>{t("actions.openDeal")}</Button>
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

          <OrderPanel order={deal.order} orderLabels={orderLabels} stepLabels={stepLabels} canRetry={canManage && deal.capabilities.includes("sales.fulfillment.retry")} busy={busy}
            onRetry={(o, step) => void submitDealRequest(t("actions.retry", { step: stepLabels[step] }), () => retryFulfillment(o.id, step))} />

          <section aria-labelledby="quotes-heading" className="space-y-3">
            <h2 id="quotes-heading" className="text-sm font-semibold text-ink">{t("quotes.heading")}</h2>
            {deal.quotes.length === 0 ? <p className="text-sm text-slate-600">{t("quotes.empty")}</p> : null}
            {deal.quotes.map((q) => (
              <QuoteCard key={q.id} quote={q} canIssue={canManage && deal.capabilities.includes("sales.quote.issue")} busy={busy}
                onIssue={() => void submitDealRequest(t("quotes.issueRevision", { revision: q.revision }), () => issueQuote(q.id))} />
            ))}
            {canManage && deal.capabilities.includes("sales.quote.create") ? (
              <QuoteBuilder options={options} busy={busy}
                onSubmit={(input) => submitDealRequest(t("quotes.saveRevision"), () => createQuoteRevision(deal.id, { ...input, expectedVersion: deal.version }))} />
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
    </div>
  );
}

function OrderPanel({ order, orderLabels, stepLabels, canRetry, busy, onRetry }: { order: Order | null; orderLabels: Record<OrderStatus, string>; stepLabels: Record<FulfillmentStep, string>; canRetry: boolean; busy: boolean; onRetry: (o: Order, s: FulfillmentStep) => void }) {
  const t = useTranslations("platformB.deal");
  if (!order) return <Card className="p-5"><p className="text-sm text-slate-600">{t("orders.empty")}</p></Card>;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">{t("orders.title", { reference: order.reference })}</h2>
        <Badge tone={ORDER_TONE[order.status]}>{orderLabels[order.status]}</Badge>
      </div>
      <p className="mt-1 text-xs text-slate-600">
        {isCommerciallyAuthorized(order)
          ? t("orders.authorized", { authorization: order.authorization.kind === "payment" ? t("orders.payment") : t("orders.approvedTerms"), date: order.authorization.at?.slice(0, 10) ?? "" })
          : t("orders.notAuthorized")}
      </p>
      <ol className="mt-3 grid gap-2 sm:grid-cols-5" aria-label={t("steps.heading")}>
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
        <dl className="mt-3 grid grid-cols-4 gap-2 text-sm" aria-label={t("inventory.heading")}>
          <div><dt className="text-xs text-slate-500">{t("inventory.purchased")}</dt><dd className="font-semibold tabular-nums">{order.partnerInventory.purchased}</dd></div>
          <div><dt className="text-xs text-slate-500">{t("inventory.assigned")}</dt><dd className="font-semibold tabular-nums">{order.partnerInventory.assigned}</dd></div>
          <div><dt className="text-xs text-slate-500">{t("inventory.redeemed")}</dt><dd className="font-semibold tabular-nums">{order.partnerInventory.redeemed}</dd></div>
          <div><dt className="text-xs text-slate-500">{t("inventory.remaining")}</dt><dd className="font-semibold tabular-nums">{order.partnerInventory.remaining}</dd></div>
        </dl>
      ) : null}
    </Card>
  );
}

function QuoteCard({ quote, canIssue, busy, onIssue }: { quote: QuoteRevision; canIssue: boolean; busy: boolean; onIssue: () => void }) {
  const t = useTranslations("platformB.deal");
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
