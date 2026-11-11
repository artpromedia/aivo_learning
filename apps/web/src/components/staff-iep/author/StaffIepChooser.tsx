"use client";

/**
 * W4 §6.1 — Create or import chooser at `/staff/iep/new`. Exactly the entry
 * paths that really exist, each wired into its real flow:
 *
 *   1. Blank authoring — opens the REAL `IepCreateWizard` inline (its own
 *      first step selects the learner; submitting persists a real draft).
 *   2. Import an existing IEP — the REAL `IepIngestionFlow` is learner-
 *      scoped (`/learners/:id/iep/ingestion`), so this card expands the
 *      real authorable-learner roster (`GET /api/iep/authorable-learners`)
 *      and links into the flow for the chosen learner.
 *   3. From a recommendation — the REAL recommendation inbox at
 *      `/iep/recommendations` (typed-patch review; the team decides).
 *
 * Not shipped from §6.1 (recorded): the prototype's "Create from collected
 * evidence" and "Continue a saved draft" cards — no evidence-first create
 * entry point or saved-draft listing endpoint exists, so no card pretends
 * one does.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, Download, FileText, MessageSquare, PenLine } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import {
  STAFF_FOCUS,
  STAFF_LINK,
  StaffPage,
  StaffPageHeader,
  StaffSection,
  StaffStateBlock,
} from "@/components/staff-iep/ui/StaffPage";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { IepCreateWizard } from "@/components/iep/IepCreateWizard";

const cardCls =
  `flex min-h-[120px] min-w-0 flex-col items-start gap-1.5 rounded-card border border-default bg-card p-4 text-left transition-colors hover:border-action/40 hover:bg-surface ${STAFF_FOCUS}`;

export function StaffIepChooser() {
  const t = useTranslations("staffIep.author.chooser");
  const tf = useTranslations("staffIep.familyRequests");
  const [mode, setMode] = React.useState<"choose" | "author" | "import">("choose");

  if (mode === "author") {
    // The real create wizard; its own learner step targets the plan.
    return <IepCreateWizard backHref="/staff/iep/new" />;
  }

  return (
    <StaffPage width="wide">
      <StaffPageHeader title={t("title")} purpose={t("subtitle")} />

      <StaffSection title={t("subtitle")} bodyClassName="min-w-0">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link href="/iep/family-requests" className={cardCls} data-chooser-entry="family-requests">
          <MessageSquare aria-hidden className="size-5 text-action" />
          <span className="text-sm font-bold text-ink">{tf("chooserLabel")}</span>
          <span className="text-xs font-semibold leading-relaxed text-muted-strong">{tf("chooserSub")}</span>
        </Link>

        <Link href="/iep/recommendations" className={cardCls} data-chooser-entry="recommendation">
          <FileText aria-hidden className="size-5 text-action" />
          <span className="text-sm font-bold text-ink">{t("fromRecommendation.label")}</span>
          <span className="text-xs font-semibold leading-relaxed text-muted-strong">{t("fromRecommendation.sub")}</span>
        </Link>

        <button
          type="button"
          onClick={() => setMode((m) => (m === "import" ? "choose" : "import"))}
          aria-expanded={mode === "import"}
          className={cardCls}
          data-chooser-entry="import"
        >
          <Download aria-hidden className="size-5 text-action" />
          <span className="text-sm font-bold text-ink">{t("import.label")}</span>
          <span className="text-xs font-semibold leading-relaxed text-muted-strong">{t("import.sub")}</span>
        </button>

        <button type="button" onClick={() => setMode("author")} className={cardCls} data-chooser-entry="blank">
          <PenLine aria-hidden className="size-5 text-action" />
          <span className="text-sm font-bold text-ink">{t("blank.label")}</span>
          <span className="text-xs font-semibold leading-relaxed text-muted-strong">{t("blank.sub")}</span>
        </button>
      </div>

      {mode === "import" && <ImportLearnerPicker />}

      <p className="text-xs font-semibold text-muted-strong">{t("footer")}</p>
      </StaffSection>
    </StaffPage>
  );
}

/**
 * The import flow needs a learner before anything can upload — this is the
 * REAL roster read the create wizard's learner step uses, linking into the
 * real ingestion flow per learner.
 */
function ImportLearnerPicker() {
  const t = useTranslations("staffIep.author.chooser");
  const tc = useTranslations("common");
  const learners = useResult(() => api.listAuthorableLearners(), []);

  return (
    <StaffSection aria-label={t("import.pickerLabel")} title={t("import.pickerLabel")} description={t("import.pickerHint")} bodyClassName="min-w-0">
      <div className="mt-3">
        {learners.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {learners.status === "error" && (
          <StaffStateBlock kind="unavailable" title={tc("states.errorTitle")} retryLabel={tc("actions.tryAgain")} onRetry={learners.reload} />
        )}
        {learners.status === "success" &&
          ((learners.data ?? []).length === 0 ? (
            <StaffStateBlock kind="empty" title={t("import.pickerEmpty")} compact />
          ) : (
            <ul className="flex min-w-0 flex-col gap-2">
              {(learners.data ?? []).map((l) => (
                <li key={l.id}>
                  <Link
                    href={`/learners/${encodeURIComponent(l.id)}/iep/ingestion`}
                    className={`flex min-w-0 items-center gap-3 rounded-card border border-default bg-card px-3.5 py-2.5 hover:bg-surface ${STAFF_FOCUS}`}
                  >
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white"
                      style={{ background: l.avatarColor }}
                    >
                      {l.initials}
                    </span>
                    <span className="flex-1">
                      <span className="block text-sm font-bold text-ink">{l.name}</span>
                      <span className="block text-xs text-muted-strong">{l.grade}</span>
                    </span>
                    <span className={`text-xs font-bold ${STAFF_LINK}`}>{t("import.open")} <ArrowRight aria-hidden className="inline size-3.5" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </StaffSection>
  );
}
