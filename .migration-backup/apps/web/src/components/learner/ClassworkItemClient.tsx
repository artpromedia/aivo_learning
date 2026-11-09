"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, ExternalLink, Sparkles } from "lucide-react";
import {
  getLearnerClassworkItem,
  isClassroomSyncDisabled,
  recordClassworkState,
  startCompanionSession,
} from "@/lib/api/classroom-sync";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import {
  AttachmentRow, DueDateChip, PracticeChip, ProviderChip, SourceStatusChip, providerLabel,
} from "@/components/classroom-sync/bits";
import { SourceUnavailableState } from "@/components/learner/work/SourceUnavailableState";
import { PracticePreparationState } from "@/components/learner/work/PracticePreparationState";
import { PracticeReceipt } from "@/components/learner/work/PracticeReceipt";

/**
 * Classwork item detail (Classroom Sync L2/L3 + D04): instructions +
 * attachments (permission-denied variant included), the source "Open in
 * {provider}" primary path, the dual status block (source truth vs AIVO
 * practice — never merged), and the "Practice with AIVO" companion launch →
 * homework session. Turning in always happens at the source; AIVO never
 * claims otherwise.
 *
 * D04 states: a withdrawn source (410 on the read, 422 on the launch) is
 * the calm no-fault SourceUnavailableState with an honestly-labeled general
 * practice offer; a failed launch is a retryable preparation state, never a
 * blame message; a completed practice renders the receipt — AIVO practice
 * done, source submission a SEPARATE truth.
 */
export function ClassworkItemClient({ learnerId, itemId }: { learnerId: string; itemId: string }) {
  const t = useTranslations("learner.classwork");
  const router = useRouter();
  const detail = useResult(() => getLearnerClassworkItem(learnerId, itemId), [learnerId, itemId]);
  const [launch, setLaunch] = React.useState<
    "idle" | "preparing" | "failed" | "source_unavailable" | "preparation_unavailable"
  >("idle");

  // Record "opened" once — AIVO-side state only; the provider is untouched.
  React.useEffect(() => {
    void recordClassworkState(learnerId, itemId, "opened");
  }, [learnerId, itemId]);

  if (detail.status === "loading") return <Loading label={t("title")} />;
  if (detail.status === "error" || !detail.data) {
    if (isClassroomSyncDisabled(detail)) {
      return (
        <div className="mx-auto max-w-xl py-8">
          <EmptyState title={t("notConnectedTitle")} body={t("notConnectedBody")} />
        </div>
      );
    }
    // D04: the source withdrew this item (410) — a no-fault state, not an error.
    if (detail.status === "error" && detail.error?.code === "SVC_410") {
      return (
        <div className="py-8">
          <SourceUnavailableState learnerId={learnerId} provider={null} subject={null} />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-xl py-8">
        <ErrorState onRetry={detail.reload} />
      </div>
    );
  }

  const { item, dualStatus, dueAt } = detail.data;
  const provider = providerLabel(item.provider);

  if (launch === "source_unavailable") {
    return (
      <div className="py-8">
        <SourceUnavailableState
          learnerId={learnerId}
          provider={provider}
          subject={item.alignment?.subject ?? null}
        />
      </div>
    );
  }

  const practice = async () => {
    setLaunch("preparing");
    const res = await startCompanionSession({
      learnerId,
      subject: item.alignment?.subject ?? "general",
      sourceItemId: item.id,
    });
    if (res.status === "success" && res.data?.assignmentId) {
      router.push(`/learner/homework/${encodeURIComponent(res.data.assignmentId)}`);
      return;
    }
    // D04/B09: two DIFFERENT semantic 422s. `preparation_unavailable` means
    // the material has no text Aivo can turn into practice (content lives in
    // an attachment/video) — a specific state with the provider link, never
    // a photo-upload retry. `source_unavailable` means the source vanished
    // between the read and the launch — the same no-fault state as a 410.
    if (res.status === "error" && res.error?.code === "SVC_422") {
      if (res.error?.message === "preparation_unavailable") {
        setLaunch("preparation_unavailable");
        return;
      }
      setLaunch("source_unavailable");
      return;
    }
    // No fabricated success: if the session did not start, say so — calmly,
    // retryably, and without blame.
    setLaunch("failed");
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-6">
      <Link href="/learner/classwork" className="inline-flex items-center gap-1.5 text-sm font-extrabold text-muted hover:text-ink-2">
        <ChevronLeft className="size-4" aria-hidden /> {t("back")}
      </Link>

      <article className="mt-4 rounded-card border border-default bg-card p-5 sm:p-7">
        <header className="flex flex-wrap items-start gap-4 border-b border-subtle pb-5">
          <ProviderChip provider={item.provider} className="size-9 text-base" />
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-2xl font-semibold text-ink">{item.title}</h1>
            <p className="text-xs text-muted">
              {item.course?.name ?? "—"}
              {item.maxPoints != null ? ` · ${t("points", { points: item.maxPoints })}` : ""}
            </p>
          </div>
        </header>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <DueDateChip dueAt={dueAt} />
          {/* Dual status — two chips, never merged, no empty chips. */}
          {dualStatus.source ? <SourceStatusChip status={dualStatus.source.state} /> : null}
          <PracticeChip status={dualStatus.practice.state} />
        </div>
        {!dualStatus.source ? (
          <p className="mt-1.5 text-xs text-muted">{t("noSourceStatus", { provider })}</p>
        ) : null}

        {item.description ? (
          <p className="mt-5 max-w-prose whitespace-pre-wrap text-base leading-relaxed text-ink-2">{item.description}</p>
        ) : null}

        {(item.attachments?.length ?? 0) > 0 ? (
          <div className="mt-4 space-y-1.5">
            <h2 className="text-sm font-extrabold text-ink">{t("attachments")}</h2>
            {item.attachments!.map((att) => (
              <AttachmentRow key={att.id} title={att.title} url={att.url} accessState={att.accessState}
                mimeType={att.mimeType} provider={item.provider} />
            ))}
          </div>
        ) : null}

        {/* D04 receipt: practice done, source submission a SEPARATE truth. */}
        {dualStatus.practice.state === "COMPLETE" && (
          <PracticeReceipt
            provider={provider}
            sourceStatus={dualStatus.source?.state ?? null}
            alternateUrl={item.alternateUrl ?? null}
          />
        )}

        {launch === "preparation_unavailable" ? (
          <div role="status" className="mt-4 rounded-input border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm font-bold text-amber-900">{t("prepUnavailableTitle")}</p>
            <p className="mt-1 text-xs leading-5 text-amber-800">
              {t("prepUnavailableBody", { provider })}
            </p>
            {item.alternateUrl ? (
              <a
                href={item.alternateUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex min-h-12 items-center rounded-input border border-amber-300 bg-card px-4 text-sm font-bold text-amber-900"
              >
                {t("openInProvider", { provider })}
              </a>
            ) : null}
          </div>
        ) : null}

        {launch === "preparing" || launch === "failed" ? (
          <PracticePreparationState
            state={launch === "preparing" ? "preparing" : "failed"}
            onRetry={() => void practice()}
          />
        ) : null}

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          {/* Practice is AIVO's; turning in stays at the source. */}
          <button
            type="button"
            disabled={launch === "preparing"}
            onClick={() => void practice()}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3 text-base font-extrabold text-white shadow-none hover:bg-primary-dark disabled:opacity-50"
          >
            <Sparkles className="size-[18px]" aria-hidden />
            {launch === "preparing" ? t("practiceStarting") : t("practiceCta")}
          </button>
          {item.alternateUrl ? (
            <a
              href={item.alternateUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-default bg-card px-5 py-3 text-base font-extrabold text-ink-2 hover:bg-surface"
            >
              {t("openIn", { provider })}
              <ExternalLink className="size-4" aria-hidden />
            </a>
          ) : null}
        </div>

        <p className="mt-4 text-center text-xs font-bold text-muted">{t("trustNote")}</p>
      </article>
    </div>
  );
}
