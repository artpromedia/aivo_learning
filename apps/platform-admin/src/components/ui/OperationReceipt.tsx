"use client";

import { useTranslations } from "next-intl";

import { useState } from "react";
import {
  BadgeCheck, CircleAlert, Clock3, Copy, FileClock, Link2, RotateCcw, Siren, UserCog,
} from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import type { OperationReceipt as Receipt, ReceiptDiffEntry } from "@aivo/admin-contracts/receipt";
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
  const t = useTranslations("platformB.operationReceipt");
  const [copied, setCopied] = useState(false);
  return (
    <section
      aria-label={t("titleForAction", { action: receipt.actionLabel })}
      className={cn("overflow-hidden rounded-xl border border-plane-200 bg-white", className)}
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-plane-100 bg-plane-50 px-4 py-2.5">
        <FileClock className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
        <span className="text-xs font-extrabold text-ink">{t("title")}</span>
        <ResultChip result={receipt.result} />
        {receipt.breakGlass ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-perm-breakglass-bg px-2 py-0.5 text-xs font-extrabold text-perm-breakglass-fg">
            <Siren className="h-3 w-3" aria-hidden /> {t("breakGlass")}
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
          className="ml-auto inline-flex items-center gap-1 rounded-full border border-plane-200 bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-500 hover:bg-plane-50"
        >
          <Copy className="h-3 w-3" aria-hidden />
          {copied ? t("copied") : receipt.operationId}
          <span className="sr-only">{t("copyId")}</span>
        </button>
      </header>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 px-4 py-3 text-xs sm:grid-cols-2">
        <Row label={t("action")}>
          <span className="font-bold text-ink">{receipt.actionLabel}</span>{" "}
          <span className="font-mono text-xs text-slate-500">{receipt.actionKey}</span>
        </Row>
        <Row label={t("resource")}>
          <span className="font-bold text-ink">{receipt.resource.name}</span>{" "}
          <span className="text-slate-500">({receipt.resource.type})</span>
        </Row>
        <Row label={t("actor")}>
          <span className="font-bold text-ink">{receipt.actor.name}</span>
          {receipt.impersonator ? (
            <span
              data-state-id={"actingFor" satisfies AdminStateId}
              className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-perm-impersonation-bg px-2 py-0.5 text-xs font-extrabold text-perm-impersonation-fg"
            >
              <UserCog className="h-3 w-3" aria-hidden />
              {t("actingFor", { operator: receipt.impersonator.name, actor: receipt.actor.name })}
            </span>
          ) : null}
        </Row>
        <Row label={t("scope")}>
          {[receipt.scope.org, receipt.scope.school, receipt.scope.environment].filter(Boolean).join(" · ") || t("unavailable")}
        </Row>
        {receipt.reason ? <Row label={t("reason")}>{receipt.reason}</Row> : null}
        {receipt.reference ? <Row label={t("reference")}><span className="font-mono text-xs">{receipt.reference}</span></Row> : null}
        <Row label={t("at")}>{receipt.at}</Row>
        {receipt.jobId ? (
          <Row label={t("job")}>
            <span className="inline-flex items-center gap-1 font-mono text-xs text-aivo-primary">
              <Link2 className="h-3 w-3" aria-hidden />{receipt.jobId}
            </span>
          </Row>
        ) : null}
      </dl>

      {receipt.diff.length > 0 ? <DiffViewer diff={receipt.diff} className="mx-4 mb-3" /> : null}

      {receipt.items.length > 0 ? (
        <div className="mx-4 mb-3 overflow-hidden rounded-xl border border-plane-200">
          <div className="border-b border-plane-100 bg-plane-50 px-3 py-1.5 text-xs font-extrabold text-slate-500">
            {t("partialTable")}
          </div>
          <ul>
            {receipt.items.map((item) => (
              <li key={item.id} className="flex items-center gap-2 border-t border-plane-100 px-3 py-1.5 text-xs first:border-t-0">
                {item.outcome === "ok"
                  ? <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-audit-confirmed" aria-hidden />
                  : item.outcome === "failed"
                    ? <CircleAlert className="h-3.5 w-3.5 shrink-0 text-audit-failed" aria-hidden />
                    : <Clock3 className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />}
                <span className="font-bold text-slate-700">{item.label}</span>
                <span className="text-slate-500">{t.has(`outcomes.${item.outcome}`) ? t(`outcomes.${item.outcome}`) : t("unknown")}</span>
                {item.detail ? <span className="truncate text-slate-500">— {item.detail}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {receipt.failedServices.length > 0 ? (
        <p className="mx-4 mb-3 rounded-lg bg-danger-wash px-3 py-2 text-xs font-bold text-audit-failed">
          {t("failedServices")}: {receipt.failedServices.join(", ")}
        </p>
      ) : null}

      <footer className="flex flex-wrap items-center gap-2 border-t border-plane-100 px-4 py-2.5">
        {receipt.followUp ? (
          <a href={receipt.followUp.href} className="text-xs font-extrabold text-aivo-primary underline-offset-2 hover:underline">
            {receipt.followUp.label} →
          </a>
        ) : null}
        {receipt.rollback.available ? (
          <a
            href={receipt.rollback.href}
            className="inline-flex items-center gap-1 rounded-full border border-plane-200 px-2.5 py-1 text-xs font-extrabold text-slate-600 hover:bg-plane-50"
          >
            <RotateCcw className="h-3 w-3" aria-hidden /> {t("rollback")}
          </a>
        ) : (
          <span className="text-xs font-semibold text-slate-500">
            {t("notReversible", { reason: receipt.rollback.because })}
          </span>
        )}
      </footer>

      {/* audit.failed is not a footnote: it blocks the operator's next
          high-risk action until acknowledged, and says so here. */}
      {receipt.auditStatus === "failed" ? (
        <div
          role="alert"
          data-state-id={"audit.failed" satisfies AdminStateId}
          className="border-t border-danger-border bg-danger-wash px-4 py-2.5 text-xs font-extrabold text-audit-failed"
        >
          {t("auditFailedHint")}
        </div>
      ) : null}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 text-xs font-extrabold leading-[20px] text-slate-500">{label}</dt>
      <dd className="min-w-0 text-slate-700">{children}</dd>
    </div>
  );
}

function ResultChip({ result }: { result: Receipt["result"] }) {
  const t = useTranslations("platformB.operationReceipt");
  const cls =
    result === "ok" ? "bg-audit-confirmed/10 text-audit-confirmed"
    : result === "partial" ? "bg-freshness-partial/10 text-freshness-partial"
    : result === "blocked" ? "bg-perm-denied-bg text-perm-denied-fg"
    : "bg-danger-wash text-audit-failed";
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-extrabold", cls)}>
      {t.has(`results.${result}`) ? t(`results.${result}`) : t("unknown")}
    </span>
  );
}

/** The four delivery states, each with its glyph — colour never carries alone. */
function AuditChip({ receipt }: { receipt: Receipt }) {
  const t = useTranslations("platformB.operationReceipt");
  const status = receipt.auditStatus;
  const stateId: AdminStateId = `audit.${status}`;
  const spec = {
    pending: { icon: Clock3, cls: "bg-audit-pending/10 text-audit-pending", label: t("audit.pending"), hint: t("audit.pendingHint") },
    confirmed: { icon: BadgeCheck, cls: "bg-audit-confirmed/10 text-audit-confirmed", label: t("audit.confirmed"), hint: t("audit.confirmedHint", { reference: receipt.auditRef ?? "" }) },
    delayed: { icon: Clock3, cls: "bg-audit-delayed/10 text-audit-delayed", label: t("audit.delayed"), hint: t("audit.delayedHint") },
    failed: { icon: CircleAlert, cls: "bg-danger-wash text-audit-failed", label: t("audit.failed"), hint: t("audit.failedHint") },
  }[status];
  const fallback = { icon: CircleAlert, cls: "bg-plane-100 text-slate-500", label: t("unknown"), hint: t("unknown") };
  const resolved = spec ?? fallback;
  const Icon = resolved.icon;
  return (
    <span
      data-state-id={stateId}
      title={resolved.hint}
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold", resolved.cls)}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      {resolved.label}
    </span>
  );
}

/**
 * Before/after diff for config-class operations (board 2b). Changed fields are
 * marked with a glyph as well as colour; unchanged fields render plainly so
 * the reader sees the change in context.
 */
export function DiffViewer({ diff, className }: { diff: readonly ReceiptDiffEntry[]; className?: string }) {
  const t = useTranslations("platformB.operationReceipt");
  return (
    <div className={cn("grid grid-cols-2 gap-2", className)}>
      <div className="rounded-xl border border-plane-200 bg-white p-2.5">
        <div className="mb-1 text-xs font-extrabold text-slate-500">{t("before")}</div>
        {diff.map((entry) => (
          <div key={entry.field} className="font-mono text-xs leading-[1.7] text-slate-600">
            {entry.field}: {entry.before ?? "—"}
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-audit-confirmed/30 bg-white p-2.5">
        <div className="mb-1 text-xs font-extrabold text-audit-confirmed">{t("after")}</div>
        {diff.map((entry) => {
          const changed = entry.before !== entry.after;
          return (
            <div
              key={entry.field}
              className={cn(
                "font-mono text-xs leading-[1.7]",
                changed ? "font-bold text-audit-confirmed" : "text-slate-600",
              )}
            >
              {changed ? <span aria-hidden>▸ </span> : null}
              {entry.field}: {entry.after ?? "—"}
              {changed ? <span className="sr-only"> ({t("changed")})</span> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
