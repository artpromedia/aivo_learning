"use client";

/**
 * "With an adult": what is waiting on a grown-up (design handoff D4, board 3a
 * section 4).
 *
 * Two kinds of row, both derived from something the server actually said:
 *
 *  · A PENDING ASK is a real accommodation-change request row from family-svc.
 *    It names the adult only when the service resolved a name and shows when
 *    it was filed only when the service sent a timestamp; there is no "your
 *    adult" and no "just now" fallback, because a made-up name and a made-up
 *    wait are the two things a waiting learner would most reasonably believe.
 *    Every pending ask is cancellable: a learner who changed their mind takes
 *    their own question back without an adult.
 *  · AN ADULT-SET ROW is a support assessment-svc refused to switch off for
 *    this learner, answering `adult_approval_required`. That refusal is the
 *    ONLY evidence this surface has that a support is adult-managed (there is
 *    no learner-readable floor endpoint), and it is honest evidence: the
 *    server said it, in response to this learner asking. The row offers the
 *    ask; it never claims to know which adult or which school set it.
 *
 * Nothing here writes a preference. Filing an ask changes no setting, and the
 * copy says so.
 */

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { AccommodationChangeRequest } from "@/lib/api/learner-preferences";

export interface AdultSetRow {
  /** AccessibilityProfile field name. */
  field: string;
  /** The same words the preference row uses, so the learner recognises it. */
  label: string;
  /** False while the ask for this field is in flight. */
  busy?: boolean;
}

export interface AdultReviewListProps {
  /** Pending requests only. Resolved ones are not a wait. */
  requests: readonly AccommodationChangeRequest[];
  /** Supports the server refused to switch off, minus any already asked about. */
  adultSet: readonly AdultSetRow[];
  /** Label for a request's field, so a row filed on another device reads right. */
  labelForField: (field: string) => string;
  onCancel: (request: AccommodationChangeRequest) => void;
  onAsk: (field: string) => void;
  /** Request ids with a cancel in flight. */
  cancelling?: readonly string[];
  /** Minimum control height from the resolved density, never below the board's 40px. */
  hitTarget?: number;
  headingId: string;
}

export function AdultReviewList({
  requests,
  adultSet,
  labelForField,
  onCancel,
  onAsk,
  cancelling = [],
  hitTarget = 40,
  headingId,
}: AdultReviewListProps) {
  const t = useTranslations("learner.setup.adult");
  const format = useFormatter();
  const minHeight = Math.max(40, hitTarget);
  const empty = requests.length === 0 && adultSet.length === 0;

  /**
   * When the ask was filed, in words. Recent asks read as a weekday, older
   * ones as a date. An unparseable or absent timestamp renders no date line
   * at all rather than "today".
   */
  const filedOn = (iso: string | null): string | null => {
    if (!iso) return null;
    const at = new Date(iso);
    const ms = at.getTime();
    if (!Number.isFinite(ms)) return null;
    const withinAWeek = Date.now() - ms < 7 * 24 * 60 * 60 * 1000;
    return withinAWeek
      ? format.dateTime(at, { weekday: "long" })
      : format.dateTime(at, { month: "short", day: "numeric" });
  };

  return (
    <section
      aria-labelledby={headingId}
      data-testid="setup-adult"
      className="rounded-[20px] border border-[#F1F5F9] bg-white p-5 sm:p-[22px]"
    >
      <h2 id={headingId} className="font-heading text-[16px] font-bold text-ink">
        {t("title")}
      </h2>
      <p className="mt-1 text-[12.5px] font-semibold text-muted">{t("body")}</p>

      {/* De-emphasized lines below use text-muted, not text-muted-faint: the
          faint tone (--fg-4) is 3.63:1 on this white card, under the 4.5:1 AA
          floor at these sizes. --fg-3 stays visibly secondary and passes. */}
      {empty ? (
        <p className="mt-3 text-[13px] font-bold text-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {requests.map((request) => {
            const support = labelForField(request.field);
            const when = filedOn(request.requestedAt);
            const waiting = request.approverName
              ? when
                ? t("askedWithName", { name: request.approverName, when })
                : t("askedNoDate")
              : when
                ? t("askedNoName", { when })
                : t("askedNoDate");
            return (
              <li
                key={request.id}
                data-testid={`adult-pending-${request.field}`}
                className="flex flex-wrap items-center gap-3 rounded-[14px] border border-amber-200 bg-amber-50 px-3.5 py-3"
              >
                <span aria-hidden className="text-[18px]">
                  ⏳
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-extrabold text-amber-900">
                    {t("turnOff", { support })}
                  </span>
                  <span className="block text-[11.5px] font-bold text-amber-700">{waiting}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onCancel(request)}
                  aria-label={t("cancelAria", { support })}
                  aria-busy={cancelling.includes(request.id) || undefined}
                  className="inline-flex items-center rounded-pill border-[1.5px] border-amber-200 px-3.5 text-[12px] font-extrabold text-amber-800 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                  style={{ minHeight }}
                >
                  {t("cancel")}
                </button>
              </li>
            );
          })}

          {adultSet.map((row) => (
            <li
              key={row.field}
              data-testid={`adult-managed-${row.field}`}
              className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[#F1F5F9] px-3.5 py-3"
            >
              <span aria-hidden className="text-[18px]">
                🛡️
              </span>
              <div className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-extrabold text-ink">{row.label}</span>
                <span className="block text-[11.5px] font-bold text-muted">
                  {t("adultSetBody")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onAsk(row.field)}
                aria-label={t("askAria", { support: row.label })}
                aria-busy={row.busy || undefined}
                className="inline-flex items-center rounded-pill border-[1.5px] border-subtle px-3.5 text-[12px] font-extrabold text-slate-600 hover:bg-surface focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                style={{ minHeight }}
              >
                {t("ask")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
