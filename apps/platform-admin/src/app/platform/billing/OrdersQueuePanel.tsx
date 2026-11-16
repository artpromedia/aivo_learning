"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card } from "@/components/primitives";
import { MutationReceiptPanel } from "@/components/ui/OperationReceipt";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { parseMutationReceipt, type MutationReceipt } from "@/lib/platform-api/mutation-receipt";
import type { Result } from "@/lib/platform-api/types";
import {
  authorizeOrder,
  listOrdersQueue,
  type OrderStatus,
  type OrdersQueueItem,
} from "@/lib/platform-api/commercial/deals";
import { isRouteUnavailable } from "@/lib/platform-api/commercial/campaigns";
import { formatMinor } from "@/app/platform/coupons/campaigns/CampaignsClient";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3 py-2 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

const STATUS_OPTIONS = [
  "pending",
  "commercially_authorized",
  "provisioning",
  "partially_failed",
  "active",
  "all",
] as const;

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

const STATUS_LABEL_DEFAULTS: Record<string, string> = {
  pending: "Pending authorization",
  commercially_authorized: "Commercially authorized",
  provisioning: "Provisioning",
  partially_failed: "Partially failed",
  active: "Active",
  suspended: "Suspended",
  expired: "Expired",
  cancelled: "Canceled",
  all: "All orders",
};

function orderErrorText(result: Result<unknown> | null, fallback: string): string {
  if (!result || result.status !== "error") return fallback;
  if (result.error && !result.error.startsWith("HTTP_") && result.error !== "NETWORK") {
    return result.error;
  }
  return result.code ? `${fallback} (${result.code})` : fallback;
}

export function OrdersQueuePanel({
  canAuthorize,
  canViewDeals = false,
  operator,
}: {
  canAuthorize: boolean;
  canViewDeals?: boolean;
  operator?: Operator;
}) {
  const t = useTranslations("platformB.billing");
  const stepUp = useStepUp(operator ?? { name: "Operator", email: "operator@aivo.local", initials: "OP" });
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_OPTIONS)[number]>("pending");
  const [items, setItems] = useState<OrdersQueueItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [receiptState, setReceiptState] = useState<{ receipt: MutationReceipt | null; replayed: boolean } | null>(null);
  const [authorizingId, setAuthorizingId] = useState<string | null>(null);
  const [authKind, setAuthKind] = useState<"payment" | "net_terms">("payment");
  const [authRef, setAuthRef] = useState("");
  const [authNote, setAuthNote] = useState("");
  const [busy, setBusy] = useState(false);

  const labelFor = (key: string, fallback: string, values?: Record<string, string | number>) =>
    t.has(key) ? t(key as never, values) : fallback;

  const statusLabel = (s: string) =>
    labelFor(`ordersQueue.statuses.${s}`, STATUS_LABEL_DEFAULTS[s] ?? s);

  const loadQueue = useCallback(async (status: string, cursor?: string | null, append = false) => {
    if (append) setLoadingMore(true);
    else {
      setLoading(true);
      setUnavailable(false);
      setError(null);
    }
    const r = await listOrdersQueue({ status, cursor });
    if (append) setLoadingMore(false);
    else setLoading(false);

    if (r.status === "success") {
      setItems((prev) => (append ? [...prev, ...r.data.items] : r.data.items));
      setNextCursor(r.data.nextCursor);
    } else if (r.status === "empty") {
      if (!append) setItems([]);
      setNextCursor(null);
    } else if (isRouteUnavailable(r)) {
      setUnavailable(true);
    } else {
      setError(orderErrorText(r, labelFor("ordersQueue.loadFailed", "Could not load the sales orders queue.")));
    }
  }, [t]);

  useEffect(() => {
    void loadQueue(statusFilter, null, false);
  }, [statusFilter, loadQueue]);

  async function submitAuthorize(item: OrdersQueueItem) {
    if (busy) return;
    if (!authRef.trim()) {
      setNotice({
        tone: "danger",
        text: labelFor("ordersQueue.referenceRequired", "Enter a payment or approval reference."),
      });
      return;
    }
    setBusy(true);
    const idempotencyKey = crypto.randomUUID();
    const effectiveKind = item.billing === "card" ? "payment" : authKind;
    let lastResult: Result<unknown> | null = null;
    const actionLabel = labelFor("ordersQueue.authorizeAction", `Authorize order ${item.reference}`, {
      reference: item.reference,
    });
    const outcome = await stepUp.run("sales.order.authorize", actionLabel, async (token) => {
      const r = await authorizeOrder(
        item.id,
        { kind: effectiveKind, reference: authRef.trim(), note: authNote.trim() || null },
        token,
        idempotencyKey,
      );
      lastResult = r;
      if (r.status === "success" && r.data && typeof r.data === "object") {
        const obj = r.data as Record<string, unknown>;
        const receipt = parseMutationReceipt(obj.receipt);
        const op = obj.operation && typeof obj.operation === "object" ? (obj.operation as Record<string, unknown>) : null;
        if (receipt || op) {
          setReceiptState({ receipt, replayed: op?.replayed === true });
        }
      }
      return r;
    });
    setBusy(false);

    if (outcome.status === "succeeded") {
      setNotice({
        tone: "ok",
        text: labelFor("ordersQueue.authorizedNotice", `Order ${item.reference} commercially authorized.`, {
          reference: item.reference,
        }),
      });
      setAuthorizingId(null);
      setAuthRef("");
      setAuthNote("");
      await loadQueue(statusFilter, null, false);
    } else if (outcome.status === "failed") {
      setNotice({
        tone: "danger",
        text: orderErrorText(
          lastResult,
          labelFor("ordersQueue.authorizeFailed", "Could not authorize order."),
        ),
      });
    }
  }

  return (
    <section aria-labelledby="orders-queue-heading" className="mt-6 space-y-4" data-testid="billing-orders-queue">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="orders-queue-heading" className="text-base font-semibold text-ink">
            {labelFor("ordersQueue.title", "Enterprise sales orders")}
          </h2>
          <p className="text-xs text-slate-600">
            {labelFor(
              "ordersQueue.subtitle",
              "Verify payment or approve net terms before customer fulfillment begins.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={labelFor("ordersQueue.filterLabel", "Order status")}>
          {STATUS_OPTIONS.map((opt) => (
            <Button
              key={opt}
              variant={statusFilter === opt ? "primary" : "secondary"}
              onClick={() => setStatusFilter(opt)}
            >
              {statusLabel(opt)}
            </Button>
          ))}
        </div>
      </div>

      {notice ? (
        <p
          role={notice.tone === "danger" ? "alert" : "status"}
          className={notice.tone === "danger" ? "text-sm text-red-700" : "text-sm text-emerald-700"}
        >
          {notice.text}
        </p>
      ) : null}

      {receiptState ? (
        <div className="space-y-2" data-testid="billing-order-receipt">
          {receiptState.replayed ? (
            <Badge tone="info" data-testid="billing-order-replayed">
              {labelFor("ordersQueue.replayed", "Replayed idempotent response")}
            </Badge>
          ) : null}
          <MutationReceiptPanel receipt={receiptState.receipt} />
        </div>
      ) : null}

      {loading ? (
        <p role="status" className="text-sm text-slate-500">
          {labelFor("ordersQueue.loading", "Loading orders queue…")}
        </p>
      ) : unavailable ? (
        <Card className="p-5">
          <p className="text-sm text-slate-600">
            {labelFor("ordersQueue.unavailable", "Sales orders queue is temporarily unavailable.")}
          </p>
        </Card>
      ) : error ? (
        <Card className="p-5">
          <p role="alert" className="text-sm text-red-700">{error}</p>
          <Button variant="secondary" className="mt-2" onClick={() => void loadQueue(statusFilter, null, false)}>
            {labelFor("ordersQueue.retry", "Retry")}
          </Button>
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-5">
          <p className="text-sm text-slate-600">
            {labelFor("ordersQueue.empty", "No sales orders match this status.")}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isOpen = authorizingId === item.id;
            const mayAuthorizeRow =
              item.status === "pending" && canAuthorize && item.capabilities.includes("sales.order.authorize");
            return (
              <Card key={item.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{item.reference}</span>
                      <Badge tone={ORDER_TONE[item.status]}>{statusLabel(item.status)}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {item.contractingOrganization || item.payer || "—"}
                      {item.quoteRevision ? ` · r${item.quoteRevision}` : ""}
                      {item.customerSignatory ? ` · ${item.customerSignatory}` : ""}
                      {item.poReference ? ` · PO ${item.poReference}` : ""}
                      {item.netTermsDays ? ` · Net ${item.netTermsDays}d` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {typeof item.totalMinor === "number" ? (
                      <span className="text-sm font-semibold tabular-nums text-ink">
                        {formatMinor(item.totalMinor, item.currency ?? "USD")}
                      </span>
                    ) : null}
                    {canViewDeals && item.leadId ? (
                      <Link
                        href={`/platform/leads/${item.leadId}/deal`}
                        className="text-xs font-bold text-aivo-primary hover:underline"
                      >
                        {labelFor("ordersQueue.openDeal", "Open deal")}
                      </Link>
                    ) : null}
                    {mayAuthorizeRow ? (
                      <Button
                        variant={isOpen ? "ghost" : "primary"}
                        disabled={busy}
                        onClick={() => {
                          if (isOpen) {
                            setAuthorizingId(null);
                          } else {
                            setAuthorizingId(item.id);
                            setAuthKind(item.billing === "invoice_net_terms" ? "net_terms" : "payment");
                            setAuthRef(item.poReference ?? "");
                            setAuthNote("");
                          }
                        }}
                      >
                        {isOpen
                          ? labelFor("ordersQueue.cancel", "Cancel")
                          : labelFor("ordersQueue.authorize", "Authorize")}
                      </Button>
                    ) : null}
                  </div>
                </div>

                {isOpen && mayAuthorizeRow ? (
                  <form
                    data-testid={`billing-authorize-form-${item.id}`}
                    className="grid gap-3 rounded-xl border border-plane-200 bg-plane-50 p-3 sm:grid-cols-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitAuthorize(item);
                    }}
                  >
                    <label className="text-xs font-semibold text-ink">
                      {labelFor("ordersQueue.methodLabel", "Authorization method")}
                      <select
                        className={FIELD}
                        value={item.billing === "card" ? "payment" : authKind}
                        onChange={(e) => setAuthKind(e.target.value as "payment" | "net_terms")}
                      >
                        <option value="payment">{labelFor("ordersQueue.paymentMethod", "Payment confirmed")}</option>
                        {item.billing !== "card" ? (
                          <option value="net_terms">{labelFor("ordersQueue.netTermsMethod", "Approved net terms")}</option>
                        ) : null}
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-ink">
                      {labelFor("ordersQueue.referenceLabel", "Stripe invoice ID or PO / wire reference")}
                      <input
                        className={FIELD}
                        value={authRef}
                        onChange={(e) => setAuthRef(e.target.value)}
                        placeholder="in_12345678 or PO-2026-01"
                      />
                    </label>
                    <label className="text-xs font-semibold text-ink">
                      {labelFor("ordersQueue.noteLabel", "Note (optional)")}
                      <input
                        className={FIELD}
                        value={authNote}
                        onChange={(e) => setAuthNote(e.target.value)}
                      />
                    </label>
                    <div className="sm:col-span-3">
                      <Button type="submit" disabled={busy}>
                        {labelFor("ordersQueue.confirmAuthorize", "Confirm authorization")}
                      </Button>
                    </div>
                  </form>
                ) : null}
              </Card>
            );
          })}

          {nextCursor ? (
            <Button
              variant="secondary"
              disabled={loadingMore}
              onClick={() => void loadQueue(statusFilter, nextCursor, true)}
            >
              {loadingMore
                ? labelFor("ordersQueue.loadingMore", "Loading more…")
                : labelFor("ordersQueue.loadMore", "Load more")}
            </Button>
          ) : null}
        </div>
      )}

      {stepUp.node}
    </section>
  );
}
