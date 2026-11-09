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
import {
  STAFF_PRIMARY_BUTTON,
  StaffPage,
  StaffPageHeader,
  StaffSection,
  StaffStateBlock,
} from "@/components/staff-iep/ui/StaffPage";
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
    <div className="rounded-card border border-default bg-card p-4">
      <div className="font-heading text-2xl font-bold text-ink">{value}</div>
      <div className="mt-1">
        <StateChip tone={tone}>{label}</StateChip>
      </div>
    </div>
  );
}

function UnavailableCard({ title, body }: { title: string; body: string }) {
  return (
    <StaffStateBlock kind="unavailable" title={title} body={body} compact />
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
      <StaffStateBlock kind="loading" title={t("overview.loading")} compact />
    );
  }

  const strip = overview.data;
  if (!strip || overview.state === "unavailable") {
    return <UnavailableCard title={t("overview.unavailable.title")} body={t("overview.unavailable.body")} />;
  }

  if (strip.rosterCount === 0) {
    return (
      <StaffStateBlock kind="empty" title={t("overview.emptyRoster.title")} body={t("overview.emptyRoster.body")} />
    );
  }

  const rows = queue.data?.rows ?? null;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <StaffSection aria-label={t("overview.stripLabel")} bodyClassName="min-w-0">
        <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StripTile label={t("overview.strip.rosterCount")} value={strip.rosterCount} tone="brand" />
        <StripTile label={t("overview.strip.reviewsOverdue")} value={strip.reviewsOverdue} tone="supported" />
        <StripTile label={t("overview.strip.fragileRetention")} value={strip.fragileRetention} tone="checking" />
        <StripTile label={t("overview.strip.staleEvidence")} value={strip.staleEvidence} tone="early" />
        <StripTile label={t("overview.strip.noEvidenceYet")} value={strip.noEvidenceYet} tone="unknown" />
        <StripTile label={t("overview.strip.positiveSignals")} value={strip.positiveSignals} tone="positive" />
        </div>
      </StaffSection>

      <StaffSection
        title={t("queue.title")}
        description={overview.asOf ? `${t("overview.subtitle")} · ${t("overview.asOf", { time: new Date(overview.asOf).toLocaleString() })}` : t("overview.subtitle")}
        bodyClassName="min-w-0"
      >
        {rows == null ? (
          <UnavailableCard title={t("overview.unavailable.title")} body={t("overview.unavailable.body")} />
        ) : rows.length === 0 ? (
          <StaffStateBlock kind="empty" title={t("queue.empty.title")} body={t("queue.empty.body")} compact />
        ) : (
          <ul className="flex min-w-0 flex-col gap-3">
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
      </StaffSection>
    </div>
  );
}

export function ClassOverviewScreen() {
  const t = useTranslations("teacherAdaptive");
  return (
    <ReceiptToastProvider>
      <StaffPage>
        <StaffPageHeader
          title={t("overview.title")}
          purpose={t("overview.subtitle")}
          actions={
            <a href="/staff/teacher/adaptive/reports" className={STAFF_PRIMARY_BUTTON}>
              {t("overview.reportsLink")}
            </a>
          }
        />
        <OverviewBody />
      </StaffPage>
    </ReceiptToastProvider>
  );
}
