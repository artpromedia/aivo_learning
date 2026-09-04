"use client";
/**
 * TEACHER-CLASS-01 Class Overview — attention strip + intervention queue
 * (design_handoff_aivo_day_one_intelligence). "Evidence-backed next actions
 * — never an at-risk list" (copy deck, Teacher).
 *
 * Honest states throughout: loading skeleton, typed unavailable/degraded
 * envelope rendering, an explicit empty-roster state, and per-row honest
 * unavailable action outcomes (see QueueRow). Every count in the strip is a
 * real learner count derived server-side; no color-only meaning.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { SourceEnvelope } from "@aivo/adaptive-states";
import { StateChip } from "@/components/adaptive/StateChip";
import { ReceiptToastProvider, useReceiptToast } from "@/components/adaptive/ReceiptToast";
import type {
  ClassOverviewStripVM,
  TeacherQueueVM,
} from "@/server/services/adaptive-teacher/types";
import {
  approveQueueRowUnavailable,
  dismissQueueRow,
  fetchClassOverview,
  fetchTeacherQueue,
} from "./api";
import { QueueRow } from "./QueueRow";

function StripTile({ label, value, tone }: { label: string; value: number; tone: Parameters<typeof StateChip>[0]["tone"] }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-2xl font-black text-slate-900">{value}</div>
      <div className="mt-1">
        <StateChip tone={tone}>{label}</StateChip>
      </div>
    </div>
  );
}

function UnavailableCard({ title, body }: { title: string; body: string }) {
  return (
    <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <p className="text-[15px] font-extrabold text-amber-800">{title}</p>
      <p className="mt-1 text-[13px] font-semibold text-amber-700">{body}</p>
    </div>
  );
}

function OverviewBody() {
  const t = useTranslations("teacherAdaptive");
  const toast = useReceiptToast();
  const [overview, setOverview] = useState<SourceEnvelope<ClassOverviewStripVM> | null>(null);
  const [queue, setQueue] = useState<SourceEnvelope<TeacherQueueVM> | null>(null);

  const load = useCallback(() => {
    setOverview(null);
    setQueue(null);
    void fetchClassOverview().then(setOverview);
    void fetchTeacherQueue().then(setQueue);
  }, []);
  useEffect(load, [load]);

  if (!overview || !queue) {
    return (
      <p className="py-10 text-center text-[14px] font-bold text-slate-500" role="status">
        {t("overview.loading")}
      </p>
    );
  }

  const strip = overview.data;
  if (!strip || overview.state === "unavailable") {
    return <UnavailableCard title={t("overview.unavailable.title")} body={t("overview.unavailable.body")} />;
  }

  if (strip.rosterCount === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-[16px] font-extrabold text-slate-800">{t("overview.emptyRoster.title")}</p>
        <p className="mt-1 text-[13px] font-semibold text-slate-500">{t("overview.emptyRoster.body")}</p>
      </div>
    );
  }

  const rows = queue.data?.rows ?? null;

  return (
    <div className="space-y-6">
      <section aria-label={t("overview.stripLabel")} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StripTile label={t("overview.strip.rosterCount")} value={strip.rosterCount} tone="brand" />
        <StripTile label={t("overview.strip.reviewsOverdue")} value={strip.reviewsOverdue} tone="supported" />
        <StripTile label={t("overview.strip.fragileRetention")} value={strip.fragileRetention} tone="checking" />
        <StripTile label={t("overview.strip.staleEvidence")} value={strip.staleEvidence} tone="early" />
        <StripTile label={t("overview.strip.noEvidenceYet")} value={strip.noEvidenceYet} tone="unknown" />
        <StripTile label={t("overview.strip.positiveSignals")} value={strip.positiveSignals} tone="positive" />
      </section>

      <section aria-label={t("queue.title")}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="text-[17px] font-black text-slate-900">{t("queue.title")}</h2>
          {overview.asOf ? (
            <span className="text-[12px] font-bold text-slate-400">
              {t("overview.asOf", { time: new Date(overview.asOf).toLocaleString() })}
            </span>
          ) : null}
        </div>
        <p className="mb-3 text-[13px] font-semibold text-slate-500">{t("overview.subtitle")}</p>
        {rows == null ? (
          <UnavailableCard title={t("overview.unavailable.title")} body={t("overview.unavailable.body")} />
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <p className="text-[15px] font-extrabold text-slate-800">{t("queue.empty.title")}</p>
            <p className="mt-1 text-[13px] font-semibold text-slate-500">{t("queue.empty.body")}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => (
              <QueueRow
                key={row.id}
                row={row}
                onApprove={approveQueueRowUnavailable}
                onDismiss={(reason) =>
                  dismissQueueRow({
                    rowId: row.id,
                    learnerId: row.learnerRef.id,
                    rowType: row.type,
                    reason,
                  })
                }
                onRecorded={(receiptId) =>
                  toast.show({
                    message: t("queue.actions.dismissRecorded"),
                    receipt: {
                      id: receiptId,
                      kind: "teacher.queue.dismiss",
                      actor: "teacher",
                      at: new Date().toISOString(),
                    },
                  })
                }
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function ClassOverviewScreen() {
  const t = useTranslations("teacherAdaptive");
  return (
    <ReceiptToastProvider>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[22px] font-black text-slate-900">{t("overview.title")}</h1>
          <a
            href="/staff/teacher/adaptive/reports"
            className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-4 text-[13px] font-extrabold text-slate-700 hover:bg-slate-50"
          >
            {t("overview.reportsLink")}
          </a>
        </div>
        <OverviewBody />
      </div>
    </ReceiptToastProvider>
  );
}
