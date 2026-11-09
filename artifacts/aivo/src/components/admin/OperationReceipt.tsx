"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, BadgeCheck, ChevronRight, CircleAlert, Clock3, FileClock, RotateCcw, UserCog } from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import type { OperationReceipt as Receipt, ReceiptDiffEntry } from "@aivo/admin-contracts/receipt";
import { cn } from "@/lib/cn";

/**
 * Customer-side operation receipt (admin design doc 10; contract 14) — the
 * localized twin of the control plane's OperationReceipt. Same semantics:
 * acting-for is always visible (a district must be able to tell operator
 * activity from its own staff), the audit status is the true delivery state,
 * partial results carry a per-item table, and rollback is an affordance or an
 * explanation, never an assumption.
 */
export function OperationReceipt({ receipt, className }: { receipt: Receipt; className?: string }) {
  const t = useTranslations("admin.receipt");
  return (
    <section
      aria-label={`${t("title")}: ${receipt.actionLabel}`}
      className={cn("overflow-hidden rounded-card border border-default bg-card shadow-card", className)}
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-subtle bg-surface px-4 py-2.5">
        <FileClock className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="text-sm font-extrabold text-ink">{t("title")}</span>
        <ResultChip result={receipt.result} />
        <AuditChip receipt={receipt} />
        <span className="ml-auto font-mono text-xs font-bold text-muted">{receipt.operationId}</span>
      </header>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 px-4 py-3 text-sm sm:grid-cols-2">
        <Row label={t("action")}><span className="font-bold text-ink">{receipt.actionLabel}</span></Row>
        <Row label={t("resource")}>
          <span className="font-bold text-ink">{receipt.resource.name}</span>{" "}
          <span className="text-muted">({receipt.resource.type})</span>
        </Row>
        <Row label={t("actor")}>
          {receipt.impersonator ? (
            <span
              data-state-id={"actingFor" satisfies AdminStateId}
              className="inline-flex items-center gap-1 rounded-pill bg-rose-50 px-2 py-0.5 text-xs font-extrabold text-rose-700"
            >
              <UserCog className="size-3" aria-hidden />
              {t("onBehalfOf", { name: receipt.actor.name })}
            </span>
          ) : (
            <span className="font-bold text-ink">{receipt.actor.name}</span>
          )}
        </Row>
        <Row label={t("scope")}>
          {[receipt.scope.org, receipt.scope.school].filter(Boolean).join(" · ") || "—"}
        </Row>
        {receipt.reason ? <Row label={t("reason")}>{receipt.reason}</Row> : null}
        {receipt.reference ? <Row label={t("reference")}><span className="font-mono text-xs">{receipt.reference}</span></Row> : null}
        <Row label={t("at")}>{receipt.at}</Row>
      </dl>

      {receipt.diff.length > 0 ? <DiffViewer diff={receipt.diff} className="mx-4 mb-3" /> : null}

      {receipt.items.length > 0 ? (
        <div className="mx-4 mb-3 overflow-hidden rounded-xl border border-default">
          <div className="border-b border-subtle bg-surface px-3 py-1.5 text-xs font-extrabold uppercase tracking-[0.07em] text-muted">
            {t("partialTable")}
          </div>
          <ul>
            {receipt.items.map((item) => (
              <li key={item.id} className="flex items-center gap-2 border-t border-subtle px-3 py-1.5 text-xs first:border-t-0">
                {item.outcome === "ok"
                  ? <BadgeCheck className="size-3.5 shrink-0 text-emerald-600" aria-hidden />
                  : item.outcome === "failed"
                    ? <CircleAlert className="size-3.5 shrink-0 text-error" aria-hidden />
                    : <Clock3 className="size-3.5 shrink-0 text-muted" aria-hidden />}
                <span className="font-bold text-ink-2">{item.label}</span>
                {item.detail ? <span className="truncate text-muted">— {item.detail}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <footer className="flex flex-wrap items-center gap-2 border-t border-subtle px-4 py-2.5">
        {receipt.followUp ? (
          <a href={receipt.followUp.href} className="text-xs font-extrabold text-primary underline-offset-2 hover:underline">
            {receipt.followUp.label} <ArrowRight className="ms-1 inline size-3.5" aria-hidden="true" />
          </a>
        ) : null}
        {receipt.rollback.available ? (
          <a
            href={receipt.rollback.href}
            className="inline-flex items-center gap-1 rounded-pill border border-default px-2.5 py-1 text-xs font-extrabold text-ink-2 hover:bg-surface"
          >
            <RotateCcw className="size-3" aria-hidden /> {t("rollback")}
          </a>
        ) : (
          <span className="text-xs font-semibold text-muted">
            {t("notReversible", { why: receipt.rollback.because })}
          </span>
        )}
      </footer>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 text-xs font-extrabold uppercase tracking-[0.07em] leading-[20px] text-muted">{label}</dt>
      <dd className="min-w-0 text-ink-2">{children}</dd>
    </div>
  );
}

function ResultChip({ result }: { result: Receipt["result"] }) {
  const t = useTranslations("admin.receipt");
  const label =
    result === "ok" ? t("resultOk")
    : result === "blocked" ? t("resultBlocked")
    : result === "partial" ? t("resultPartial")
    : t("resultError");
  const cls =
    result === "ok" ? "bg-emerald-50 text-emerald-700"
    : result === "partial" ? "bg-amber-50 text-amber-700"
    : result === "blocked" ? "bg-surface text-muted"
    : "bg-red-50 text-error";
  return <span className={cn("rounded-pill px-2 py-0.5 text-xs font-extrabold", cls)}>{label}</span>;
}

function AuditChip({ receipt }: { receipt: Receipt }) {
  const t = useTranslations("admin.receipt");
  const status = receipt.auditStatus;
  const stateId: AdminStateId = `audit.${status}`;
  const spec = {
    pending: { icon: Clock3, cls: "bg-amber-50 text-amber-800", label: t("auditPending") },
    confirmed: { icon: BadgeCheck, cls: "bg-emerald-50 text-emerald-700", label: t("auditConfirmed", { ref: receipt.auditRef ?? "" }) },
    delayed: { icon: Clock3, cls: "bg-amber-50 text-amber-700", label: t("auditDelayed") },
    failed: { icon: CircleAlert, cls: "bg-red-50 text-error", label: t("auditFailed") },
  }[status];
  const Icon = spec.icon;
  return (
    <span data-state-id={stateId} className={cn("inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-xs font-extrabold", spec.cls)}>
      <Icon className="size-3 shrink-0" aria-hidden />
      {spec.label}
    </span>
  );
}

/** Before/after diff — glyph-marked changes, not colour alone. */
export function DiffViewer({ diff, className }: { diff: readonly ReceiptDiffEntry[]; className?: string }) {
  const t = useTranslations("admin.receipt");
  return (
    <div className={cn("grid grid-cols-2 gap-2", className)}>
      <div className="rounded-xl border border-default bg-card p-2.5">
        <div className="mb-1 text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{t("before")}</div>
        {diff.map((entry) => (
          <div key={entry.field} className="font-mono text-xs leading-[1.7] text-ink-2">
            {entry.field}: {entry.before ?? "—"}
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-emerald-200 bg-card p-2.5">
        <div className="mb-1 text-xs font-extrabold uppercase tracking-[0.08em] text-emerald-700">{t("after")}</div>
        {diff.map((entry) => {
          const changed = entry.before !== entry.after;
          return (
            <div key={entry.field} className={cn("font-mono text-xs leading-[1.7]", changed ? "font-bold text-emerald-700" : "text-ink-2")}>
              {changed ? <ChevronRight className="me-0.5 inline size-3" aria-hidden="true" /> : null}
              {entry.field}: {entry.after ?? "—"}
              {changed ? <span className="sr-only"> (changed)</span> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
