"use client";

/**
 * RT D1 — screen 5, "learning sources" (adult/guardian view).
 *
 * The parent Curriculum hub already renders the selected curriculum, the
 * per-subject truth table and honest degradation; THIS panel adds the
 * pieces the design found missing, each bound to a real backend:
 *
 *  - "This week" card ........ family-svc weekly plans (LEARNER scope):
 *    the plan actually covering the week, its window, goals and source
 *    (upload vs typed), never an invented "current topic";
 *  - conflict banner ......... weekly-plan status "conflict": the explicit,
 *    persisted precedence choice (PlanConflictResolution — the newer plan
 *    never silently wins);
 *  - unreadable upload ....... status "needs_correction" with reason
 *    "extraction_failed": the honest "we can't read this yet" treatment —
 *    the upload is KEPT and lessons continue on the selected curriculum;
 *  - uploads row + add ....... direct syllabus/weekly-plan upload alongside
 *    any school source, no dummy district, shown only when the caller
 *    genuinely holds a learning context to attach plans to.
 *
 * DOCUMENTED GAPS (no fabricated data paths):
 *  - An LMS "last sync" row is NOT rendered here: the class-sync provider
 *    freshness feed is teacher/class-scoped (integration-svc overview needs
 *    a classId) and no learner-scoped mirror exists yet. School/LMS-derived
 *    sources still appear in the hub's per-subject source column.
 *  - "Last checked {time}" on the week card has no backend timestamp;
 *    the card shows the plan's own updatedAt instead.
 *
 * Provenance is adult-only by construction: this component mounts only on
 * guardian/educator routes. Public naming stays "Aivo" — no model or
 * provider identifiers anywhere.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { FileText, Plus, Upload, X } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import {
  getLearningContexts,
  listWeeklyPlans,
  type WeeklyPlan,
} from "@/lib/api/weekly-plans";
import { formatDate } from "@/lib/time";
import { Badge, Button, Card } from "@/components/primitives";
import { Loading } from "@/components/states/Loading";
import { PlanConflictResolution } from "@/components/teacher/weekly/PlanConflictResolution";
import { WeeklyPlanUpload } from "@/components/teacher/weekly/WeeklyPlanUpload";

/** Tones for the reused teacher.weekly.status labels. */
const STATUS_TONE: Partial<Record<WeeklyPlan["status"], "success" | "warning" | "neutral">> = {
  active: "success",
  scheduled: "neutral",
  ready: "neutral",
  processing: "neutral",
  needs_correction: "warning",
  conflict: "warning",
};

export function CurriculumSourcesPanel({
  learnerId,
  learnerName,
  readOnly = false,
}: {
  learnerId: string;
  learnerName: string;
  /** Hub-reported read-only viewers never see write affordances. */
  readOnly?: boolean;
}) {
  const t = useTranslations("parent.curriculum.sourcesPanel");
  const tStatus = useTranslations("teacher.weekly.status");
  const headingId = React.useId();

  const plans = useResult(() => listWeeklyPlans("LEARNER", learnerId), [learnerId], {
    identity: learnerId,
  });
  // The caller's own authoring contexts: the upload affordance exists ONLY
  // when a real context for THIS learner is held (relationship-based —
  // homeschool/direct included, never a dummy district).
  const contexts = useResult(() => getLearningContexts(), [], { enabled: !readOnly });
  const [addOpen, setAddOpen] = React.useState(false);

  if (plans.status === "loading") {
    return (
      <Card padding="lg">
        <Loading label={t("loading")} />
      </Card>
    );
  }

  if (plans.status === "error") {
    // Explicit degraded state: the service did not answer, so the panel
    // says so — it never renders an empty "no plans" claim over an outage.
    return (
      <Card padding="lg">
        <p role="status" data-testid="sources-unavailable" className="text-[13px] font-bold text-muted">
          {t("unavailable")}
        </p>
      </Card>
    );
  }

  const all = plans.data ?? [];
  const byId = new Map(all.map((p) => [p.id, p]));
  const conflicts = all.filter((p) => p.status === "conflict");
  const current =
    all.find((p) => p.status === "active") ??
    all.find((p) => p.status === "scheduled") ??
    null;
  const unreadable = all.filter(
    (p) => p.status === "needs_correction" && p.needsCorrection?.reason === "extraction_failed",
  );
  const uploads = all.filter((p) => p.documentId !== null);
  const newestUpload = uploads.reduce<WeeklyPlan | null>(
    (best, p) => (!best || p.updatedAt > best.updatedAt ? p : best),
    null,
  );
  const learnerContext =
    contexts.status === "success"
      ? (contexts.data ?? []).find((c) => c.kind === "learner" && c.id === learnerId) ?? null
      : null;

  const weekLine = (plan: WeeklyPlan): string | null => {
    if (plan.weekStart && plan.weekEnd) {
      return t("weekRange", { start: formatDate(plan.weekStart), end: formatDate(plan.weekEnd) });
    }
    if (plan.weekStart) return t("weekOf", { start: formatDate(plan.weekStart) });
    return null;
  };

  return (
    <section aria-labelledby={headingId} data-testid="curriculum-sources-panel" className="space-y-4">
      {/* ---- conflict banner: explicit persisted precedence choice ---- */}
      {conflicts.length > 0 && (
        <div aria-live="polite" data-testid="sources-conflict" className="space-y-3">
          <p className="text-[13.5px] font-extrabold text-amber-900">
            ⚡ {t("conflictLead", { name: learnerName })}
          </p>
          {conflicts.map((plan) => (
            <PlanConflictResolution
              key={plan.id}
              plan={plan}
              existing={plan.conflictWithId ? byId.get(plan.conflictWithId) ?? null : null}
              onResolved={plans.reload}
            />
          ))}
        </div>
      )}

      <Card padding="lg">
        <h2 id={headingId} className="font-heading text-base font-bold text-ink">
          {t("title")}
        </h2>
        <p className="mt-0.5 text-[13px] text-muted">{t("subtitle", { name: learnerName })}</p>

        {/* ---- this week in class ---- */}
        <div data-testid="sources-this-week" className="mt-4 rounded-[14px] border border-default bg-surface px-4 py-3.5">
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-primary">
            {t("thisWeekKicker")}
          </p>
          {current ? (
            <>
              <p className="mt-1 text-[14.5px] font-extrabold text-ink">
                {current.subject}
                {weekLine(current) && (
                  <span className="ml-2 text-[12.5px] font-bold text-muted">{weekLine(current)}</span>
                )}
                <Badge tone={STATUS_TONE[current.status] ?? "neutral"} dot className="ml-2 align-middle">
                  {tStatus(current.status)}
                </Badge>
              </p>
              {current.objectives.length > 0 && (
                <ul className="mt-1.5 space-y-0.5">
                  {current.objectives.slice(0, 3).map((o) => (
                    <li key={o.orderIndex} className="text-[13px] leading-snug text-muted-strong">
                      {o.text}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[12px] font-semibold text-muted">
                {t(current.documentId ? "fromUpload" : "fromTyped", {
                  date: formatDate(current.updatedAt),
                })}
                {" · "}
                {t("appliesOnly", { name: learnerName })}
              </p>
            </>
          ) : (
            // Honest partial coverage: no plan covers the week, and general
            // practice on the selected curriculum is said plainly.
            <p className="mt-1 text-[13px] font-semibold leading-relaxed text-muted-strong">
              {t("noCurrentWeek", { name: learnerName })}
            </p>
          )}
        </div>

        {/* ---- unreadable uploads: kept, named, never dressed as aligned ---- */}
        {unreadable.map((plan) => (
          <div
            key={plan.id}
            role="status"
            data-testid="sources-cant-read"
            className="mt-3 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3"
          >
            <p className="text-[13.5px] font-extrabold text-amber-900">{t("cantReadTitle")}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-amber-900">
              {t("cantReadBody", { name: learnerName, subject: plan.subject })}
            </p>
          </div>
        ))}

        {/* ---- sources rows ---- */}
        <div className="mt-4">
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-primary">
            {t("sourcesKicker")}
          </p>
          <div
            data-testid="sources-uploads-row"
            className="mt-2 flex flex-wrap items-center gap-3 rounded-[14px] border border-default px-4 py-3"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary/10 text-primary">
              <FileText className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-extrabold text-ink">{t("uploadsRow")}</span>
              <span className="block text-[12px] font-semibold text-muted">
                {uploads.length > 0 && newestUpload
                  ? t("uploadsMeta", { count: uploads.length, date: formatDate(newestUpload.updatedAt) })
                  : t("uploadsEmpty")}
              </span>
            </span>
            {uploads.some((p) => p.status === "active") && (
              <Badge tone="success" dot>
                {tStatus("active")}
              </Badge>
            )}
          </div>
        </div>

        {/* ---- direct upload, only where a REAL authoring context exists ---- */}
        {!readOnly && learnerContext && (
          <div className="mt-3">
            {addOpen ? (
              <div data-testid="sources-add-plan" className="rounded-[14px] border border-default p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-ink">
                    <Upload className="size-4 text-primary" aria-hidden /> {t("addTitle")}
                  </p>
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    className="grid size-11 place-items-center rounded-full text-muted hover:bg-primary/5"
                  >
                    <X className="size-4" aria-hidden />
                    <span className="sr-only">{t("addClose")}</span>
                  </button>
                </div>
                <WeeklyPlanUpload
                  key={learnerContext.id}
                  context={learnerContext}
                  onSaved={() => {
                    setAddOpen(false);
                    plans.reload();
                  }}
                />
              </div>
            ) : (
              <Button
                variant="ghost"
                shape="rounded"
                fullWidth
                data-testid="sources-add-cta"
                leftIcon={<Plus className="size-4" aria-hidden />}
                onClick={() => setAddOpen(true)}
                className="min-h-[48px] border-[1.5px] border-dashed border-primary/40 text-primary"
              >
                {t("addCta")}
              </Button>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
