"use client";

import { useTranslations } from "next-intl";

import { useState } from "react";
import {
  BadgeCheck, CircleAlert, Clock3, Copy, FileClock, Link2, RotateCcw, Siren, UserCog,
} from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import type { OperationReceipt as Receipt, ReceiptDiffEntry } from "@aivo/admin-contracts/receipt";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";
import type { MutationReceipt } from "@/lib/platform-api/mutation-receipt";

export function MutationReceiptPanel({ receipt }: { receipt: MutationReceipt | null }) {
  const t = useTranslations("mutationReceipts");
  return <section aria-label={t("title")} aria-live="polite" className="rounded-xl border border-plane-200 bg-white p-4 text-sm">
    <h2 className="mb-3 font-bold">{t("title")}</h2>
    {receipt ? <dl className="space-y-2">
      <Row label={t("operationId")}>{receipt.operationId}</Row>
      <Row label={t("actor")}>{receipt.actor.displayName ?? t("actorUnknown")}</Row>
      {receipt.impersonator ? <Row label={t("actingOperator")}>{receipt.impersonator.displayName ?? t("actorUnknown")}</Row> : null}
      <Row label={t("audit")}>{t(`auditStates.${receipt.auditStatus ?? "unknown"}`)}</Row>
      <Row label={t("delivery")}>{t(`deliveryStates.${receipt.deliveryStatus ?? "unknown"}`)}</Row>
    </dl> : <p role="status">{t("unavailable")}</p>}
    {receipt?.receiptPath ? <a href={receipt.receiptPath} className="mt-3 inline-flex min-h-6 items-center font-bold text-action underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-action">{t("open")}</a> : null}
  </section>;
}

/**
 * OperationReceipt (admin design doc 10, gap K; board 1g).
 *
 * A toast says "done"; a receipt is the record — who did what to which
 * resource, under which authority, with what result, and whether the audit
 * trail has confirmed it. Rendered inline after every significant mutation and
 * retrievable from the audit console by operation id.
 *
 * Non-negotiables encoded here:
 *   · the acting-for identity is ALWAYS shown when present, never collapsed;
 *   · the audit status is the true delivery state, with `failed` rendered as
 *     an operator-attention block;
 *   · partial results carry the per-item table, not a summary adjective;
 *   · rollback renders as a real affordance or the reason there isn't one.
 */
export function OperationReceipt({ receipt, className }: { receipt: Receipt; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section
      aria-label={`${COPY.receipt.title}: ${receipt.actionLabel}`}
      className={cn("overflow-hidden rounded-2xl border border-plane-200 bg-white shadow-sm", className)}
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-plane-100 bg-plane-50 px-4 py-2.5">
        <FileClock className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
        <span className="text-[12.5px] font-extrabold text-ink">{COPY.receipt.title}</span>
        <ResultChip result={receipt.result} />
        {receipt.breakGlass ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-perm-breakglass-bg px-2 py-0.5 text-[10.5px] font-extrabold text-perm-breakglass-fg">
            <Siren className="h-3 w-3" aria-hidden /> break-glass
          </span>
        ) : null}
        <AuditChip receipt={receipt} />
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(receipt.operationId).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
          className="ml-auto inline-flex items-center gap-1 rounded-full border border-plane-200 bg-white px-2 py-0.5 font-mono text-[10.5px] font-bold text-slate-500 hover:bg-plane-50"
        >
          <Copy className="h-3 w-3" aria-hidden />
          {copied ? "Copied" : receipt.operationId}
          <span className="sr-only">{COPY.receipt.copyId}</span>
        </button>
      </header>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 px-4 py-3 text-[12.5px] sm:grid-cols-2">
        <Row label={COPY.receipt.action}>
          <span className="font-bold text-ink">{receipt.actionLabel}</span>{" "}
          <span className="font-mono text-[11px] text-slate-400">{receipt.actionKey}</span>
        </Row>
        <Row label={COPY.receipt.resource}>
          <span className="font-bold text-ink">{receipt.resource.name}</span>{" "}
          <span className="text-slate-400">({receipt.resource.type})</span>
        </Row>
        <Row label={COPY.receipt.actor}>
          <span className="font-bold text-ink">{receipt.actor.name}</span>
          {receipt.impersonator ? (
            <span
              data-state-id={"actingFor" satisfies AdminStateId}
              className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-perm-impersonation-bg px-2 py-0.5 text-[10.5px] font-extrabold text-perm-impersonation-fg"
            >
              <UserCog className="h-3 w-3" aria-hidden />
              operator {receipt.impersonator.name} acting as {receipt.actor.name}
            </span>
          ) : null}
        </Row>
        <Row label={COPY.receipt.scope}>
          {[receipt.scope.org, receipt.scope.school, receipt.scope.environment].filter(Boolean).join(" · ") || "—"}
        </Row>
        {receipt.reason ? <Row label={COPY.receipt.reason}>{receipt.reason}</Row> : null}
        {receipt.reference ? <Row label={COPY.receipt.reference}><span className="font-mono text-[11.5px]">{receipt.reference}</span></Row> : null}
        <Row label={COPY.receipt.at}>{receipt.at}</Row>
        {receipt.jobId ? (
          <Row label={COPY.receipt.job}>
            <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-aivo-primary">
              <Link2 className="h-3 w-3" aria-hidden />{receipt.jobId}
            </span>
          </Row>
        ) : null}
      </dl>

      {receipt.diff.length > 0 ? <DiffViewer diff={receipt.diff} className="mx-4 mb-3" /> : null}

      {receipt.items.length > 0 ? (
        <div className="mx-4 mb-3 overflow-hidden rounded-xl border border-plane-200">
          <div className="border-b border-plane-100 bg-plane-50 px-3 py-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-slate-400">
            {COPY.receipt.partialTable}
          </div>
          <ul>
            {receipt.items.map((item) => (
              <li key={item.id} className="flex items-center gap-2 border-t border-plane-100 px-3 py-1.5 text-[12px] first:border-t-0">
                {item.outcome === "ok"
                  ? <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-audit-confirmed" aria-hidden />
                  : item.outcome === "failed"
                    ? <CircleAlert className="h-3.5 w-3.5 shrink-0 text-audit-failed" aria-hidden />
                    : <Clock3 className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />}
                <span className="font-bold text-slate-700">{item.label}</span>
                <span className="text-slate-400">{item.outcome}</span>
                {item.detail ? <span className="truncate text-slate-400">— {item.detail}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {receipt.failedServices.length > 0 ? (
        <p className="mx-4 mb-3 rounded-lg bg-danger-wash px-3 py-2 text-[11.5px] font-bold text-audit-failed">
          {COPY.receipt.failedServices}: {receipt.failedServices.join(", ")}
        </p>
      ) : null}

      <footer className="flex flex-wrap items-center gap-2 border-t border-plane-100 px-4 py-2.5">
        {receipt.followUp ? (
          <a href={receipt.followUp.href} className="text-[12px] font-extrabold text-aivo-primary underline-offset-2 hover:underline">
            {receipt.followUp.label} →
          </a>
        ) : null}
        {receipt.rollback.available ? (
          <a
            href={receipt.rollback.href}
            className="inline-flex items-center gap-1 rounded-full border border-plane-200 px-2.5 py-1 text-[11.5px] font-extrabold text-slate-600 hover:bg-plane-50"
          >
            <RotateCcw className="h-3 w-3" aria-hidden /> {COPY.receipt.rollback}
          </a>
        ) : (
          <span className="text-[11px] font-semibold text-slate-400">
            {COPY.receipt.notReversible(receipt.rollback.because)}
          </span>
        )}
      </footer>

      {/* audit.failed is not a footnote: it blocks the operator's next
          high-risk action until acknowledged, and says so here. */}
      {receipt.auditStatus === "failed" ? (
        <div
          role="alert"
          data-state-id={"audit.failed" satisfies AdminStateId}
          className="border-t border-danger-border bg-danger-wash px-4 py-2.5 text-[12px] font-extrabold text-audit-failed"
        >
          {COPY.audit.failedHint}
        </div>
      ) : null}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 text-[10.5px] font-extrabold uppercase tracking-[0.07em] leading-[20px] text-slate-400">{label}</dt>
      <dd className="min-w-0 text-slate-700">{children}</dd>
    </div>
  );
}

function ResultChip({ result }: { result: Receipt["result"] }) {
  const cls =
    result === "ok" ? "bg-audit-confirmed/10 text-audit-confirmed"
    : result === "partial" ? "bg-freshness-partial/10 text-freshness-partial"
    : result === "blocked" ? "bg-perm-denied-bg text-perm-denied-fg"
    : "bg-danger-wash text-audit-failed";
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-[0.04em]", cls)}>
      {result}
    </span>
  );
}

/** The four delivery states, each with its glyph — colour never carries alone. */
function AuditChip({ receipt }: { receipt: Receipt }) {
  const status = receipt.auditStatus;
  const stateId: AdminStateId = `audit.${status}`;
  const spec = {
    pending: { icon: Clock3, cls: "bg-audit-pending/10 text-audit-pending", label: COPY.audit.pending, hint: COPY.audit.pendingHint },
    confirmed: { icon: BadgeCheck, cls: "bg-audit-confirmed/10 text-audit-confirmed", label: COPY.audit.confirmed, hint: COPY.audit.confirmedHint(receipt.auditRef ?? "") },
    delayed: { icon: Clock3, cls: "bg-audit-delayed/10 text-audit-delayed", label: COPY.audit.delayed, hint: COPY.audit.delayedHint },
    failed: { icon: CircleAlert, cls: "bg-danger-wash text-audit-failed", label: COPY.audit.failed, hint: COPY.audit.failedHint },
  }[status];
  const Icon = spec.icon;
  return (
    <span
      data-state-id={stateId}
      title={spec.hint}
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold", spec.cls)}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      {spec.label}
    </span>
  );
}

/**
 * Before/after diff for config-class operations (board 2b). Changed fields are
 * marked with a glyph as well as colour; unchanged fields render plainly so
 * the reader sees the change in context.
 */
export function DiffViewer({ diff, className }: { diff: readonly ReceiptDiffEntry[]; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-2", className)}>
      <div className="rounded-xl border border-plane-200 bg-white p-2.5">
        <div className="mb-1 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">{COPY.receipt.before}</div>
        {diff.map((entry) => (
          <div key={entry.field} className="font-mono text-[11px] leading-[1.7] text-slate-600">
            {entry.field}: {entry.before ?? "—"}
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-audit-confirmed/30 bg-white p-2.5">
        <div className="mb-1 text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-audit-confirmed">{COPY.receipt.after}</div>
        {diff.map((entry) => {
          const changed = entry.before !== entry.after;
          return (
            <div
              key={entry.field}
              className={cn(
                "font-mono text-[11px] leading-[1.7]",
                changed ? "font-bold text-audit-confirmed" : "text-slate-600",
              )}
            >
              {changed ? <span aria-hidden>▸ </span> : null}
              {entry.field}: {entry.after ?? "—"}
              {changed ? <span className="sr-only"> (changed)</span> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
