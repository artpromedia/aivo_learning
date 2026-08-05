"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Sparkles } from "lucide-react";
import {
  getLearnerClassworkItem,
  isClassroomSyncDisabled,
  recordClassworkState,
  startCompanionSession,
} from "@/lib/api/classroom-sync";
import { useResult } from "@/lib/api/useResult";
import { useToast } from "@/components/primitives/Toast";
import { ErrorState } from "@/components/states/ErrorState";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import {
  AttachmentRow, DueDateChip, PracticeChip, ProviderChip, SourceStatusChip, providerLabel,
} from "@/components/classroom-sync/bits";

/**
 * Classwork item detail (Classroom Sync L2/L3): instructions + attachments
 * (permission-denied variant included), the source "Open in {provider}"
 * primary path, the dual status block (source truth vs AIVO practice — never
 * merged), and the "Practice with AIVO" companion launch → homework session.
 * Turning in always happens at the source; AIVO never claims otherwise.
 */
export function ClassworkItemClient({ learnerId, itemId }: { learnerId: string; itemId: string }) {
  const t = useTranslations("learner.classwork");
  const router = useRouter();
  const { toast } = useToast();
  const detail = useResult(() => getLearnerClassworkItem(learnerId, itemId), [learnerId, itemId]);
  const [launching, setLaunching] = React.useState(false);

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
    return (
      <div className="mx-auto max-w-xl py-8">
        <ErrorState onRetry={detail.reload} />
      </div>
    );
  }

  const { item, dualStatus, dueAt } = detail.data;
  const provider = providerLabel(item.provider);

  const practice = async () => {
    setLaunching(true);
    const res = await startCompanionSession({
      learnerId,
      subject: item.alignment?.subject ?? "general",
      sourceItemId: item.id,
    });
    setLaunching(false);
    if (res.status === "success" && res.data?.assignmentId) {
      router.push(`/learner/homework/${encodeURIComponent(res.data.assignmentId)}`);
      return;
    }
    // No fabricated success: if the session did not start, say so.
    toast(t("practiceFailed"), { tone: "error" });
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/learner/classwork" className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-muted hover:text-ink-2">
        <ChevronLeft className="size-4" aria-hidden /> {t("back")}
      </Link>

      <article className="mt-3 rounded-card border border-default bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-start gap-3">
          <ProviderChip provider={item.provider} className="size-9 text-[15px]" />
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-[22px] font-bold text-ink">{item.title}</h1>
            <p className="text-[12.5px] text-muted">
              {item.course?.name ?? "—"}
              {item.maxPoints != null ? ` · ${t("points", { points: item.maxPoints })}` : ""}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <DueDateChip dueAt={dueAt} />
          {/* Dual status — two chips, never merged, no empty chips. */}
          {dualStatus.source ? <SourceStatusChip status={dualStatus.source.state} /> : null}
          <PracticeChip status={dualStatus.practice.state} />
        </div>
        {!dualStatus.source ? (
          <p className="mt-1.5 text-[12px] text-muted">{t("noSourceStatus", { provider })}</p>
        ) : null}

        {item.description ? (
          <p className="mt-4 whitespace-pre-wrap text-[14px] leading-relaxed text-ink-2">{item.description}</p>
        ) : null}

        {(item.attachments?.length ?? 0) > 0 ? (
          <div className="mt-4 space-y-1.5">
            <h2 className="text-[13px] font-extrabold text-ink">{t("attachments")}</h2>
            {item.attachments!.map((att) => (
              <AttachmentRow key={att.id} title={att.title} url={att.url} accessState={att.accessState}
                mimeType={att.mimeType} provider={item.provider} />
            ))}
          </div>
        ) : null}

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          {/* Practice is AIVO's; turning in stays at the source. */}
          <button
            type="button"
            disabled={launching}
            onClick={() => void practice()}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3 text-[15px] font-extrabold text-white shadow-card hover:bg-primary-dark disabled:opacity-50"
          >
            <Sparkles className="size-[18px]" aria-hidden />
            {launching ? t("practiceStarting") : t("practiceCta")}
          </button>
          {item.alternateUrl ? (
            <a
              href={item.alternateUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-default bg-card px-5 py-3 text-[15px] font-extrabold text-ink-2 hover:bg-surface"
            >
              {t("openIn", { provider })} ↗
            </a>
          ) : null}
        </div>

        <p className="mt-4 text-center text-[12.5px] font-bold text-muted">{t("trustNote")}</p>
      </article>
    </div>
  );
}
