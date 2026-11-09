"use client";

/**
 * D04 — the classwork source went away (withdrawn at the provider, or
 * excluded by the teacher). NEVER the learner's fault and the copy says so
 * calmly; progress is safe. The honest alternative on offer is general
 * practice, clearly labeled as NOT tied to the class assignment — no
 * pretending it still is.
 */
import * as React from "react";
import { Leaf } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { startCompanionSession } from "@/lib/api/classroom-sync";

export function SourceUnavailableState({
  learnerId,
  provider,
  subject,
}: {
  learnerId: string;
  /** Human provider label ("Google Classroom"); null when unknown. */
  provider: string | null;
  /** Validated subject when one is known; general practice otherwise. */
  subject: string | null;
}) {
  const t = useTranslations("learner.classwork");
  const router = useRouter();
  const [state, setState] = React.useState<"idle" | "starting" | "failed">("idle");

  async function startGeneral() {
    setState("starting");
    // No sourceItemId: this is honest GENERAL practice, not the assignment.
    const res = await startCompanionSession({ learnerId, subject: subject ?? "general" });
    if (res.status === "success" && res.data?.assignmentId) {
      router.push(`/learner/homework/${encodeURIComponent(res.data.assignmentId)}`);
      return;
    }
    setState("failed");
  }

  return (
    <div className="mx-auto max-w-xl rounded-card border border-default bg-card p-6 text-center">
      <p aria-hidden>
        <Leaf className="mx-auto size-8 text-emerald-700" />
      </p>
      <h1 className="mt-1 font-heading text-xl font-bold text-ink">{t("sourceUnavailableTitle")}</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-2">
        {t("sourceUnavailableBody", { provider: provider ?? t("sourceUnavailableProviderFallback") })}
      </p>
      <button
        type="button"
        disabled={state === "starting"}
        onClick={() => void startGeneral()}
        className="mt-4 inline-flex min-h-12 items-center justify-center rounded-2xl bg-primary px-5 py-3 text-base font-extrabold text-white shadow-card hover:bg-primary-dark disabled:opacity-50"
      >
        {state === "starting" ? t("practiceStarting") : t("generalPracticeCta")}
      </button>
      {/* Truthful label: this practice is NOT class-aligned. */}
      <p className="mt-2 text-xs font-bold text-muted">{t("generalPracticeNote")}</p>
      {state === "failed" && (
        <p role="alert" className="mt-2 text-xs font-bold text-muted">
          {t("practiceFailed")}
        </p>
      )}
    </div>
  );
}
