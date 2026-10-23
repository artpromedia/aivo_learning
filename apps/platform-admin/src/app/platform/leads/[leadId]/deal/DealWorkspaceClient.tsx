"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card } from "@/components/primitives";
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
} from "@/lib/platform-api/commercial/deals";
import { campaignErrorText as commercialErrorText, isRouteUnavailable } from "@/lib/platform-api/commercial/campaigns";
import { formatMinor } from "@/app/platform/coupons/campaigns/CampaignsClient";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

const ORDER_LABEL: Record<OrderStatus, string> = {
  pending: "Awaiting payment or approved terms",
  commercially_authorized: "Commercially authorized — not yet provisioned",
  provisioning: "Provisioning",
  active: "Active",
  partially_failed: "Provisioning partially failed",
  suspended: "Suspended",
  expired: "Expired",
  cancelled: "Cancelled",
};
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
const STEP_LABEL: Record<FulfillmentStep, string> = {
  contract: "Contract",
  collaboration_limits: "Collaboration limits",
  seat_pool: "Seat pool",
  entitlements: "Entitlements",
  deployment: "Deployment",
};

type Load =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "ready"; deal: Deal | null };

export function DealWorkspaceClient({ leadId, canManage }: { leadId: string; canManage: boolean }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [options, setOptions] = useState<PriceOption[]>([]);
  const [notice, setNotice] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const r = await listDealsForLead(leadId);
    if (r.status === "success") setLoad({ kind: "ready", deal: r.data[0] ?? null });
    else if (r.status === "empty") setLoad({ kind: "ready", deal: null });
    else if (isRouteUnavailable(r)) setLoad({ kind: "unavailable" });
    else setLoad({ kind: "error", message: commercialErrorText(r, "Loading the deal") });
  }, [leadId]);

  useEffect(() => {
    void refresh();
    void listPriceOptions().then((r) => setOptions(r.status === "success" ? r.data : []));
  }, [refresh]);

  async function submitDealRequest(verb: string, fn: () => Promise<{ status: string } & Record<string, unknown>>) {
    if (busy) return;
    setBusy(true);
    const r = (await fn()) as Parameters<typeof commercialErrorText>[0];
    setBusy(false);
    setNotice(r.status === "error" ? { tone: "danger", text: commercialErrorText(r, verb) } : { tone: "ok", text: `${verb}: request accepted. Showing the latest server state.` });
    await refresh();
  }

  if (load.kind === "loading") return <p role="status" className="text-sm text-slate-500">Loading deal…</p>;
  if (load.kind === "unavailable") {
    return (
      <Card className="p-6">
        <div data-testid="deal-unavailable">
          <h2 className="text-base font-semibold text-ink">Deals and orders aren&apos;t available yet</h2>
          <p className="mt-1 text-sm text-slate-600">
            The sales order service isn&apos;t enabled in this environment. Use contract provisioning for now; nothing here is simulated.
          </p>
        </div>
      </Card>
    );
  }
  if (load.kind === "error") {
    return (
      <Card className="p-6">
        <p role="alert" className="text-sm text-red-700">{load.message}</p>
        <Button variant="secondary" className="mt-3" onClick={() => void refresh()}>Retry</Button>
      </Card>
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
          <p className="text-sm text-slate-600">No deal has been opened for this lead.</p>
          {canManage ? (
            <Button className="mt-3" disabled={busy} onClick={() => void submitDealRequest("Open deal", () => createDealFromLead(leadId))}>Open a deal</Button>
          ) : null}
        </Card>
      ) : (
        <>
          <Card className="p-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-slate-500">Contracting organization</dt><dd className="font-semibold text-ink">{deal.contractingOrganization || "—"}</dd></div>
              <div><dt className="text-xs text-slate-500">Payer</dt><dd className="font-semibold text-ink">{deal.payer || "—"}</dd></div>
              <div><dt className="text-xs text-slate-500">Sales owner</dt><dd className="font-semibold text-ink">{deal.salesOwner ?? "Unassigned"}</dd></div>
              <div><dt className="text-xs text-slate-500">Pipeline</dt><dd><Badge tone={deal.pipeline === "closed_won" ? "ok" : deal.pipeline === "closed_lost" ? "neutral" : "info"}>{deal.pipeline.replace("_", " ")}</Badge></dd></div>
            </dl>
            {deal.recipients.length ? (
              <p className="mt-3 text-xs text-slate-600">Recipients: {deal.recipients.map((r) => `${r.name} (${r.kind.replace("_", " ")})`).join(", ")}</p>
            ) : null}
            {deal.pipeline === "closed_won" && !isCommerciallyAuthorized(deal.order) ? (
              <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800" data-testid="won-not-authorized">
                The deal is marked won, but billing has not recorded payment or approved terms. Nothing is provisioned until it does.
              </p>
            ) : null}
          </Card>

          <OrderPanel order={deal.order} canRetry={canManage && deal.capabilities.includes("sales.fulfillment.retry")} busy={busy}
            onRetry={(o, step) => void submitDealRequest(`Retry ${STEP_LABEL[step]}`, () => retryFulfillment(o.id, step))} />

          <section aria-labelledby="quotes-heading" className="space-y-3">
            <h2 id="quotes-heading" className="text-sm font-semibold text-ink">Quote revisions</h2>
            {deal.quotes.length === 0 ? <p className="text-sm text-slate-600">No quotes yet.</p> : null}
            {deal.quotes.map((q) => (
              <QuoteCard key={q.id} quote={q} canIssue={canManage && deal.capabilities.includes("sales.quote.issue")} busy={busy}
                onIssue={() => void submitDealRequest(`Issue quote r${q.revision}`, () => issueQuote(q.id))} />
            ))}
            {canManage && deal.capabilities.includes("sales.quote.create") ? (
              <QuoteBuilder options={options} busy={busy}
                onSubmit={(input) => submitDealRequest("Save quote revision", () => createQuoteRevision(deal.id, { ...input, expectedVersion: deal.version }))} />
            ) : null}
          </section>

          {deal.history.length ? (
            <section aria-labelledby="history-heading">
              <h2 id="history-heading" className="text-sm font-semibold text-ink">History</h2>
              <ol className="mt-2 space-y-1 text-xs text-slate-600">
                {deal.history.map((h, i) => <li key={i}>{h.at.slice(0, 16).replace("T", " ")} · {h.actor} · {h.event}</li>)}
              </ol>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function OrderPanel({ order, canRetry, busy, onRetry }: { order: Order | null; canRetry: boolean; busy: boolean; onRetry: (o: Order, s: FulfillmentStep) => void }) {
  if (!order) return <Card className="p-5"><p className="text-sm text-slate-600">No order yet — an order exists only once a quote is accepted.</p></Card>;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Order {order.reference}</h2>
        <Badge tone={ORDER_TONE[order.status]}>{ORDER_LABEL[order.status]}</Badge>
      </div>
      <p className="mt-1 text-xs text-slate-600">
        {isCommerciallyAuthorized(order)
          ? `Authorized by ${order.authorization.kind === "payment" ? "payment" : "approved net terms"} on ${order.authorization.at?.slice(0, 10)}`
          : "Not commercially authorized yet."}
      </p>
      <ol className="mt-3 grid gap-2 sm:grid-cols-5" aria-label="Fulfillment steps">
        {order.fulfillment.map((f) => (
          <li key={f.step} className="rounded-xl border border-plane-100 p-2 text-xs">
            <p className="font-semibold text-ink">{STEP_LABEL[f.step]}</p>
            <Badge tone={f.state === "done" ? "ok" : f.state === "failed" ? "danger" : "neutral"}>{f.state}</Badge>
            {f.error ? <p className="mt-1 text-red-700">{f.error}</p> : null}
            {f.state === "failed" && f.retryable && canRetry ? (
              <Button variant="secondary" className="mt-2" disabled={busy} onClick={() => onRetry(order, f.step)}>Retry</Button>
            ) : null}
          </li>
        ))}
      </ol>
      {order.partnerInventory ? (
        <dl className="mt-3 grid grid-cols-4 gap-2 text-sm" aria-label="Partner inventory">
          {(["purchased", "assigned", "redeemed", "remaining"] as const).map((k) => (
            <div key={k}><dt className="text-xs capitalize text-slate-500">{k}</dt><dd className="font-semibold tabular-nums">{order.partnerInventory![k]}</dd></div>
          ))}
        </dl>
      ) : null}
    </Card>
  );
}

function QuoteCard({ quote, canIssue, busy, onIssue }: { quote: QuoteRevision; canIssue: boolean; busy: boolean; onIssue: () => void }) {
  const total = quote.lines.reduce((s, l) => s + l.totalMinor, 0);
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">Revision {quote.revision} · {quote.termStart.slice(0, 10)} → {quote.termEnd.slice(0, 10)}</p>
        <Badge tone={quote.status === "accepted" ? "ok" : quote.status === "issued" ? "info" : "neutral"}>{quote.status}</Badge>
      </div>
      <table className="mt-2 w-full text-xs">
        <thead><tr className="text-left text-slate-500"><th scope="col">Offer</th><th scope="col">Seats</th><th scope="col">Unit</th><th scope="col">Discount</th><th scope="col">Total</th></tr></thead>
        <tbody>
          {quote.lines.map((l) => (
            <tr key={`${l.offerId}-${l.offerVersion}`}>
              <td>{l.label} <span className="text-slate-400">({l.offerVersion})</span></td>
              <td className="tabular-nums">{l.seats}</td>
              <td className="tabular-nums">{formatMinor(l.unitMinor, quote.currency)}</td>
              <td className="tabular-nums">{formatMinor(l.discountMinor, quote.currency)}</td>
              <td className="tabular-nums">{formatMinor(l.totalMinor, quote.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-slate-600">
        Server total {formatMinor(total, quote.currency)} · {quote.billing === "invoice_net_terms" ? `Invoice, net ${quote.netTermsDays ?? "?"}` : "Card"}{quote.poReference ? ` · PO ${quote.poReference}` : ""}
      </p>
      {!quote.validation.ok ? (
        <ul role="alert" className="mt-2 list-disc pl-5 text-xs text-red-700">
          {quote.validation.issues.length ? quote.validation.issues.map((i) => <li key={i.code}>{i.message || i.code}</li>) : <li>Not validated by the server.</li>}
        </ul>
      ) : null}
      {quote.validation.requiresApproval ? <p className="mt-1 text-xs text-amber-700">Needs approval before it can be issued.</p> : null}
      {canIssue && quote.status === "draft" && quote.validation.ok && !quote.validation.requiresApproval ? (
        <Button className="mt-2" disabled={busy} onClick={onIssue}>Issue to customer</Button>
      ) : null}
    </Card>
  );
}

function QuoteBuilder({ options, busy, onSubmit }: {
  options: PriceOption[]; busy: boolean;
  onSubmit: (input: { lines: { offerId: string; offerVersion: string; seats: number }[]; termStart: string; termEnd: string; billing: "card" | "invoice_net_terms"; netTermsDays: number | null; poReference: string | null }) => Promise<void>;
}) {
  const [offer, setOffer] = useState("");
  const [seats, setSeats] = useState("");
  const [termStart, setTermStart] = useState("");
  const [termEnd, setTermEnd] = useState("");
  const [billing, setBilling] = useState<"card" | "invoice_net_terms">("invoice_net_terms");
  const [netDays, setNetDays] = useState("30");
  const [po, setPo] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (options.length === 0) {
    return <p className="text-xs text-slate-500">No server price options are available, so a quote can&apos;t be drafted here.</p>;
  }
  const chosen = options.find((o) => `${o.offerId}@${o.offerVersion}` === offer);
  return (
    <Card className="p-4">
      <form aria-label="New quote revision" className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => {
        e.preventDefault();
        const n = Number(seats);
        if (!chosen) return setError("Choose an offer.");
        if (!Number.isInteger(n) || n < chosen.minSeats) return setError(`Seats must be a whole number of at least ${chosen.minSeats}.`);
        if (!termStart || !termEnd || termEnd <= termStart) return setError("Choose a term whose end is after its start.");
        setError(null);
        void onSubmit({ lines: [{ offerId: chosen.offerId, offerVersion: chosen.offerVersion, seats: n }], termStart, termEnd, billing,
          netTermsDays: billing === "invoice_net_terms" ? Number(netDays) || null : null, poReference: po.trim() || null });
      }}>
        <label className="text-sm sm:col-span-2">Offer
          <select className={FIELD} value={offer} onChange={(e) => setOffer(e.target.value)}>
            <option value="">Choose…</option>
            {options.map((o) => <option key={`${o.offerId}@${o.offerVersion}`} value={`${o.offerId}@${o.offerVersion}`}>{o.label} — {formatMinor(o.unitMinor, o.currency)}/seat ({o.offerVersion})</option>)}
          </select>
        </label>
        <label className="text-sm">Seats<input className={FIELD} inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} /></label>
        <label className="text-sm">Term start<input type="date" className={FIELD} value={termStart} onChange={(e) => setTermStart(e.target.value)} /></label>
        <label className="text-sm">Term end<input type="date" className={FIELD} value={termEnd} onChange={(e) => setTermEnd(e.target.value)} /></label>
        <label className="text-sm">Billing
          <select className={FIELD} value={billing} onChange={(e) => setBilling(e.target.value as typeof billing)}>
            <option value="invoice_net_terms">Invoice (net terms)</option>
            <option value="card">Card</option>
          </select>
        </label>
        {billing === "invoice_net_terms" ? <label className="text-sm">Net days<input className={FIELD} inputMode="numeric" value={netDays} onChange={(e) => setNetDays(e.target.value)} /></label> : null}
        <label className="text-sm">PO reference<input className={FIELD} value={po} onChange={(e) => setPo(e.target.value)} /></label>
        <p className="text-xs text-slate-500 sm:col-span-3">Prices, discounts and totals are calculated by the server when the revision is saved.</p>
        {error ? <p role="alert" className="text-sm text-red-700 sm:col-span-3">{error}</p> : null}
        <div className="sm:col-span-3"><Button type="submit" disabled={busy}>Save revision</Button></div>
      </form>
    </Card>
  );
}
