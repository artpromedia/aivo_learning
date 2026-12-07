"use client";

import * as React from "react";
import { Scale, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SafetyRetentionRule } from "@aivo/aivo-intelligence-contracts";
import type { SafetyReviewRetentionWire } from "@/lib/contracts/types";
import { describeSafetyRecordRetention } from "@/lib/safety/retention";

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleDateString(undefined);
}

/**
 * D14 / CC17 / AG19: Displays why a safety record is kept and until when on
 * adult safeguarding screens — rule ID(s), legal citations, custodian, and
 * retain-until date — or fails closed to "Kept: no rule for this place yet"
 * when no checked rule exists for the place.
 */
export function SafetyRetentionBadge({
  retention,
  rules,
}: {
  retention?: SafetyReviewRetentionWire | null;
  /** Optional rule table override (defaults to the checked contract table). */
  rules?: readonly SafetyRetentionRule[];
}) {
  const t = useTranslations("trust.retention");
  const display = React.useMemo(
    () => describeSafetyRecordRetention(retention, rules),
    [retention, rules],
  );

  if (!display.ruled) {
    return (
      <div
        data-testid="safety-retention-panel"
        data-retention-status="unruled"
        className="mt-2.5 flex flex-wrap items-start gap-2 rounded-md border border-dashed border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-950"
      >
        <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-amber-800" aria-hidden />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="font-bold">{t("unruledTitle")}</div>
          <div className="text-amber-900">{t("unruledBody")}</div>
          {display.retainUntil && (
            <div className="tabular-nums text-amber-900">
              {t("retainUntil", { date: formatDate(display.retainUntil) })}
            </div>
          )}
          {display.decisionDueAt && (
            <div className="flex flex-wrap items-center gap-2 tabular-nums text-amber-950">
              <span data-testid="safety-decision-due">
                {t("decisionDue", { date: formatDate(display.decisionDueAt) })}
              </span>
              {display.overdue && (
                <span
                  data-testid="safety-decision-overdue"
                  className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-900"
                >
                  {t("decisionOverdue")}
                </span>
              )}
              {display.lastKeepReviewAt && (
                <span data-testid="safety-last-review">
                  · {t("lastReviewDate", { date: formatDate(display.lastKeepReviewAt) })}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="safety-retention-panel"
      data-retention-status="ruled"
      data-retention-rule-ids={display.ruleIds.join(",")}
      className="mt-2.5 flex flex-wrap items-start gap-2 rounded-md border border-subtle bg-surface px-3 py-2 text-xs text-ink"
    >
      <Scale className="mt-0.5 size-3.5 shrink-0 text-muted-strong" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-bold">{t("ruledTitle")}</span>
          <span className="font-mono text-xs text-muted-strong">{display.ruleIds.join(", ")}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted-strong">
          {display.retainUntil ? (
            <span className="tabular-nums font-semibold text-ink">
              {t("retainUntil", { date: formatDate(display.retainUntil) })}
            </span>
          ) : display.deleteDueAt ? (
            <span className="tabular-nums font-semibold text-ink">
              {t("deleteDue", { date: formatDate(display.deleteDueAt) })}
            </span>
          ) : display.decisionDueAt ? (
            <span data-testid="safety-decision-due" className="tabular-nums font-semibold text-ink">
              {t("decisionDue", { date: formatDate(display.decisionDueAt) })}
            </span>
          ) : (
            <span>{display.custodianDecides ? t("custodianDecides") : t("pendingEventDate")}</span>
          )}
          {(display.retainUntil || display.deleteDueAt) && display.decisionDueAt && (
            <span data-testid="safety-decision-due" className="tabular-nums font-semibold text-ink">
              · {t("decisionDue", { date: formatDate(display.decisionDueAt) })}
            </span>
          )}
          {display.overdue && (
            <span
              data-testid="safety-decision-overdue"
              className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-900"
            >
              {t("decisionOverdue")}
            </span>
          )}
          {display.lastKeepReviewAt && (
            <span data-testid="safety-last-review" className="tabular-nums">
              · {t("lastReviewDate", { date: formatDate(display.lastKeepReviewAt) })}
            </span>
          )}
          {display.custodian && (
            <span>
              · {t("custodianLabel", { custodian: t(`custodians.${display.custodian}`) })}
            </span>
          )}
        </div>
        {display.citations.length > 0 && (
          <ul className="space-y-0.5 pt-0.5 text-xs text-muted">
            {display.citations.map((citation) => (
              <li key={`${citation.provision}:${citation.url}`}>
                <a
                  href={citation.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-action underline hover:opacity-80"
                >
                  {citation.provision}
                </a>
                {": "}
                <span>{citation.requires}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
