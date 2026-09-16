"use client";

/**
 * Publish sheet (teacher.curriculum.publish.*). Scope comes from the real
 * assignable-targets endpoint (multi-select learners AND/OR one classroom).
 * The three publication invariants render verbatim from the publish.invariant*
 * keys. A version with unverified (pending) standards requires the explicit
 * publish.ackUnverified acknowledgement, which maps to
 * acceptUnverifiedStandards: true. 422 invalid_standards /
 * unverified_standards and 403 scope errors render honestly in the sheet.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Button, Label, Modal } from "@/components/primitives";
import { ErrorState, FormErrorBanner, Loading } from "@/components/states";
import { selectClass } from "./shared";

export interface PublishOutcome {
  status: string; // "ACTIVE" | "SCHEDULED_ASSIGNMENTS"
  count: number;
  effectiveFrom: string;
}

export interface PublishSheetProps {
  open: boolean;
  onClose: () => void;
  versionId: string;
  /** Server truth: some standards are still pending (unverified). */
  hasPendingStandards: boolean;
  /** Server truth: some standards failed catalogue validation. */
  hasInvalidStandards: boolean;
  onPublished: (outcome: PublishOutcome) => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function PublishSheet({
  open,
  onClose,
  versionId,
  hasPendingStandards,
  hasInvalidStandards,
  onPublished,
}: PublishSheetProps) {
  const t = useTranslations("teacher.curriculum");
  const toErrorText = useErrorText();
  const tc = useTranslations("common");

  const targets = useResult(() => api.listAssignableCurriculumTargets(), [open]);

  const [learnerIds, setLearnerIds] = React.useState<string[]>([]);
  const [classroomId, setClassroomId] = React.useState("");
  const [effectiveFrom, setEffectiveFrom] = React.useState(todayIso());
  const [effectiveTo, setEffectiveTo] = React.useState("");
  const [changeSummary, setChangeSummary] = React.useState("");
  const [ackUnverified, setAckUnverified] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setLearnerIds([]);
    setClassroomId("");
    setEffectiveFrom(todayIso());
    setEffectiveTo("");
    setChangeSummary("");
    setAckUnverified(false);
    setBusy(false);
    setErrorText(null);
  }, [open]);

  const toggleLearner = (id: string) =>
    setLearnerIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const hasScope = learnerIds.length > 0 || classroomId !== "";
  const ackSatisfied = !hasPendingStandards || ackUnverified;

  const submit = async () => {
    setErrorText(null);
    setBusy(true);
    const r = await api.publishCurriculumVersion(versionId, {
      learnerIds: learnerIds.length > 0 ? learnerIds : undefined,
      classroomId: classroomId || undefined,
      effectiveFrom,
      effectiveTo: effectiveTo || undefined,
      changeSummary: changeSummary.trim() || undefined,
      acceptUnverifiedStandards: hasPendingStandards && ackUnverified ? true : undefined,
    });
    setBusy(false);
    if (r.status === "success" && r.data) {
      onPublished({
        status: r.data.status,
        count: r.data.assignmentIds.length,
        effectiveFrom: r.data.effectiveFrom || effectiveFrom,
      });
      return;
    }
    const code = r.error?.details?.code;
    if (code === "invalid_standards") setErrorText(t("publish.blockedInvalid"));
    else if (code === "unverified_standards") setErrorText(t("publish.blockedUnverified"));
    // Honest 403/anything-else: the service's own message (e.g. "Not an
    // accepted teacher for some learners", "Not your classroom").
    else setErrorText(toErrorText(r.error, tc("states.errorToast")));
  };

  return (
    <Modal open={open} onClose={onClose} title={t("publish.title")} size="lg">
      <div className="flex flex-col gap-4">
        {targets.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {targets.status === "error" && (
          <ErrorState body={targets.error?.message} onRetry={targets.reload} />
        )}
        {targets.status === "success" && targets.data && (
          <>
            <fieldset>
              <legend className="mb-2 block text-[13px] font-extrabold text-slate-700">
                {t("publish.scopeLearners")}
              </legend>
              <div className="flex max-h-44 flex-col gap-1.5 overflow-y-auto rounded-input border border-default bg-surface/40 p-2.5">
                {targets.data.learners.length === 0 && (
                  <span className="px-1 text-[13px] text-muted">—</span>
                )}
                {targets.data.learners.map((l) => (
                  <label
                    key={l.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-[14px] font-bold text-ink hover:bg-card"
                  >
                    <input
                      type="checkbox"
                      checked={learnerIds.includes(l.id)}
                      onChange={() => toggleLearner(l.id)}
                      className="size-4 accent-primary"
                    />
                    <span className="min-w-0 truncate">
                      {l.name}
                      {l.gradeLevel && (
                        <span className="ml-1.5 text-[12px] font-extrabold text-muted">
                          {l.gradeLevel}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <Label htmlFor="publish-classroom">{t("publish.scopeClassroom")}</Label>
              <select
                id="publish-classroom"
                value={classroomId}
                onChange={(e) => setClassroomId(e.target.value)}
                className={selectClass}
              >
                <option value="">—</option>
                {targets.data.classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.gradeLevel ? ` · ${c.gradeLevel}` : ""}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="publish-from">{t("publish.effectiveFrom")}</Label>
            <input
              id="publish-from"
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className={selectClass}
            />
          </div>
          <div>
            <Label htmlFor="publish-to">{t("publish.effectiveTo")}</Label>
            <input
              id="publish-to"
              type="date"
              value={effectiveTo}
              onChange={(e) => setEffectiveTo(e.target.value)}
              className={selectClass}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="publish-summary">{t("publish.changeSummary")}</Label>
          <input
            id="publish-summary"
            type="text"
            value={changeSummary}
            onChange={(e) => setChangeSummary(e.target.value)}
            className={selectClass}
          />
        </div>

        {/* The three publication invariants — verbatim. */}
        <ul className="flex flex-col gap-1.5 rounded-input border border-default bg-surface/50 px-4 py-3 text-[12.5px] leading-relaxed text-muted-strong">
          <li>{t("publish.invariantImmutable")}</li>
          <li>{t("publish.invariantHistory")}</li>
          <li>{t("publish.invariantStandards")}</li>
        </ul>

        {hasPendingStandards && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-input border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-bold text-amber-800">
            <input
              type="checkbox"
              checked={ackUnverified}
              onChange={(e) => setAckUnverified(e.target.checked)}
              className="mt-0.5 size-4 accent-primary"
            />
            {t("publish.ackUnverified")}
          </label>
        )}

        {hasInvalidStandards && !errorText && (
          <FormErrorBanner>{t("publish.blockedInvalid")}</FormErrorBanner>
        )}

        {errorText && <FormErrorBanner>{errorText}</FormErrorBanner>}

        <div className="flex gap-2.5">
          <Button
            shape="rounded"
            fullWidth
            loading={busy}
            disabled={!hasScope || !ackSatisfied}
            onClick={submit}
          >
            {t("publish.cta")}
          </Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose} disabled={busy}>
            {tc("actions.cancel")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
