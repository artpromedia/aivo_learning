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
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { IepCreateWizard } from "@/components/iep/IepCreateWizard";

const cardCls =
  "flex min-h-[120px] flex-col items-start gap-1.5 rounded-[16px] border-[1.5px] border-default bg-card p-4 text-left transition-shadow hover:border-violet-300 hover:shadow-[0_6px_18px_rgba(124,58,237,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

export function StaffIepChooser() {
  const t = useTranslations("staffIep.author.chooser");
  const [mode, setMode] = React.useState<"choose" | "author" | "import">("choose");

  if (mode === "author") {
    // The real create wizard; its own learner step targets the plan.
    return <IepCreateWizard backHref="/staff/iep/new" />;
  }

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-4 p-6">
      <header>
        <h1 className="font-heading text-xl font-extrabold text-ink">{t("title")}</h1>
        <p className="mt-1 text-[13px] text-muted">{t("subtitle")}</p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link href="/iep/recommendations" className={cardCls} data-chooser-entry="recommendation">
          <span aria-hidden className="text-[26px] leading-none">🧾</span>
          <span className="text-[14px] font-extrabold text-ink">{t("fromRecommendation.label")}</span>
          <span className="text-[12px] font-semibold leading-relaxed text-muted">{t("fromRecommendation.sub")}</span>
        </Link>

        <button
          type="button"
          onClick={() => setMode((m) => (m === "import" ? "choose" : "import"))}
          aria-expanded={mode === "import"}
          className={cardCls}
          data-chooser-entry="import"
        >
          <span aria-hidden className="text-[26px] leading-none">📥</span>
          <span className="text-[14px] font-extrabold text-ink">{t("import.label")}</span>
          <span className="text-[12px] font-semibold leading-relaxed text-muted">{t("import.sub")}</span>
        </button>

        <button type="button" onClick={() => setMode("author")} className={cardCls} data-chooser-entry="blank">
          <span aria-hidden className="text-[26px] leading-none">📝</span>
          <span className="text-[14px] font-extrabold text-ink">{t("blank.label")}</span>
          <span className="text-[12px] font-semibold leading-relaxed text-muted">{t("blank.sub")}</span>
        </button>
      </div>

      {mode === "import" && <ImportLearnerPicker />}

      <p className="text-[11.5px] font-semibold text-muted">{t("footer")}</p>
    </div>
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
    <section aria-label={t("import.pickerLabel")} className="rounded-[14px] border border-default bg-card p-4">
      <h2 className="text-[13px] font-extrabold text-ink">{t("import.pickerLabel")}</h2>
      <p className="mt-0.5 text-[12px] text-muted">{t("import.pickerHint")}</p>
      <div className="mt-3">
        {learners.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {learners.status === "error" && (
          <ErrorState title={tc("states.errorTitle")} onRetry={learners.reload} retryLabel={tc("actions.tryAgain")} />
        )}
        {learners.status === "success" &&
          ((learners.data ?? []).length === 0 ? (
            <p className="text-[13px] text-muted">{t("import.pickerEmpty")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {(learners.data ?? []).map((l) => (
                <li key={l.id}>
                  <Link
                    href={`/learners/${encodeURIComponent(l.id)}/iep/ingestion`}
                    className="flex items-center gap-3 rounded-[12px] border border-default bg-card px-3.5 py-2.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white"
                      style={{ background: l.avatarColor }}
                    >
                      {l.initials}
                    </span>
                    <span className="flex-1">
                      <span className="block text-[13.5px] font-extrabold text-ink">{l.name}</span>
                      <span className="block text-[11.5px] text-muted">{l.grade}</span>
                    </span>
                    <span className="text-[12px] font-extrabold text-primary-dark">{t("import.open")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </section>
  );
}
