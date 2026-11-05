"use client";

/**
 * Child settings edit (docs/onboarding/dob-grade-wire-contract.md, "Editing
 * later"): name, exact grade (PreK, K, 1–12 — band codes are gone) and the
 * date of birth, saved through identity-svc with the same validation as the
 * create. The date is never read back (it is not on the learner DTO); the
 * field stays empty and only a newly entered date is sent. Adding a date
 * clears `needsDateOfBirth` and recomputes `needsGradeConfirmation` server
 * side.
 */
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import { ParentSectionCard } from "@/components/parent/inner/ParentSectionHeader";
import { FieldError } from "@/components/states/FieldError";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { useResult } from "@/lib/api/useResult";
import { EXACT_GRADES, type ExactGrade } from "@/lib/onboarding/exact-grade";
import { parseDateOfBirth } from "@aivo/grade-placement";

/** "Grade 6" (stored spelling) → "6"; "PreK"/"K" pass through; else "". */
function exactGradeOf(stored: string | undefined | null): ExactGrade | "" {
  if (!stored) return "";
  const plain = stored.startsWith("Grade ") ? stored.slice("Grade ".length) : stored;
  return (EXACT_GRADES as readonly string[]).includes(plain) ? (plain as ExactGrade) : "";
}

export default function EditLearnerPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const router = useRouter();
  const t = useTranslations("parent.learnerProfile.edit");
  const ta = useTranslations("onboarding.addLearner"); // shared grade and date-of-birth labels
  const tc = useTranslations("common");

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);

  const [name, setName] = React.useState("");
  const [grade, setGrade] = React.useState<ExactGrade | "">("");
  const [dob, setDob] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<null | "generic" | "date" | "grade">(null);
  const [seeded, setSeeded] = React.useState(false);

  // Prefill once from the loaded record. The date of birth is never on the
  // DTO, so that field starts empty and is sent only when newly entered.
  React.useEffect(() => {
    if (!seeded && learner.status === "success" && learner.data) {
      setName(learner.data.firstName ?? "");
      setGrade(exactGradeOf(learner.data.gradeLevel) || exactGradeOf(learner.data.gradeBand));
      setSeeded(true);
    }
  }, [seeded, learner.status, learner.data]);

  if (learner.status === "loading") return <Loading label={tc("states.loading")} />;
  if (learner.status === "error" || !learner.data) {
    return <ErrorState onRetry={learner.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }

  const needsDob = learner.data.needsDateOfBirth === true;
  const dobCheck = dob ? parseDateOfBirth(dob) : null;
  const dobOk = dob === "" || dobCheck?.ok === true;
  const canSubmit = name.trim().length > 0 && dobOk;
  const nameError = touched && name.trim().length === 0;
  const dobFieldError = touched && !dobOk;
  const dobProblem = dobCheck && !dobCheck.ok ? dobCheck.detail : null;
  const backHref = `/parent/learners/${learnerId}`;
  const gradeChipLabel = (g: ExactGrade) => (g === "PreK" ? ta("gradePreK") : g === "K" ? ta("gradeK") : g);
  const gradeAriaLabel = (g: ExactGrade) =>
    g === "PreK" ? ta("gradePreK") : g === "K" ? ta("gradeK") : ta("gradeNumber", { grade: g });

  const save = async () => {
    setTouched(true);
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    const res = await api.updateLearner(learnerId, {
      name: name.trim(),
      gradeLevel: grade || undefined,
      ...(dob ? { dateOfBirth: dob } : {}),
    });
    setBusy(false);
    if (res.status === "success") {
      router.push(backHref);
    } else {
      const code = res.error?.code;
      setError(code === "INVALID_DATE_OF_BIRTH" ? "date" : code === "INVALID_GRADE" ? "grade" : "generic");
    }
  };

  return (
    <div className="mt-5 max-w-xl">
      <ParentSectionCard>
        <h2 className="font-heading text-xl font-bold text-ink">{t("title")}</h2>
        <p className="mt-1 text-sm text-ink-2">{t("subtitle")}</p>

        <div className="mb-[18px] mt-5">
          <label htmlFor="edit-name" className="mb-1.5 block text-sm font-bold text-ink">
            {t("nameLabel")}
          </label>
          <input
            id="edit-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={nameError || undefined}
            className={cn(
              "h-11 w-full rounded-input border bg-canvas px-3.5 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
              nameError ? "border-error focus-visible:ring-error" : "border-default focus:border-action focus-visible:ring-action",
            )}
          />
          {nameError && <FieldError>{t("nameRequired")}</FieldError>}
        </div>

        <div className="mb-[18px]">
          <label htmlFor="edit-dob" className="mb-1.5 block text-sm font-bold text-ink">
            {ta("dobLabel")}
          </label>
          <p className="mb-2 text-xs text-muted">{needsDob ? t("dobMissing") : t("dobOnFile")}</p>
          <input
            id="edit-dob"
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={dobFieldError || undefined}
            data-testid="edit-dob"
            className={cn(
              "h-11 w-full rounded-input border bg-canvas px-3.5 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
              dobFieldError ? "border-error focus-visible:ring-error" : "border-default focus:border-action focus-visible:ring-action",
            )}
          />
          {dobFieldError && (
            <FieldError>
              {dobProblem === "in_future"
                ? ta("dobFuture")
                : dobProblem === "too_young"
                  ? ta("dobTooYoung")
                  : dobProblem === "too_old"
                    ? ta("dobTooOld")
                    : ta("dobRequired")}
            </FieldError>
          )}
        </div>

        <div className="mb-6">
          <span id="edit-grade-label" className="mb-1.5 block text-sm font-bold text-ink">{t("gradeLabel")}</span>
          {learner.data.needsGradeConfirmation === true && (
            <p className="mb-2 text-xs text-muted" data-testid="edit-grade-confirm-hint">{t("gradeConfirmHint")}</p>
          )}
          <div role="group" aria-labelledby="edit-grade-label" className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {EXACT_GRADES.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={grade === g}
                aria-label={gradeAriaLabel(g)}
                data-testid={`edit-grade-${g}`}
                onClick={() => setGrade(g)}
                className={cn(
                  "min-h-11 rounded-action border px-1.5 py-2.5 text-sm font-bold text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                  grade === g ? "border-action bg-surface-hover ring-1 ring-action" : "border-default bg-canvas hover:border-action",
                )}
              >
                {gradeChipLabel(g)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button shape="rounded" disabled={!canSubmit || busy} rightIcon={<ArrowRight className="size-[18px]" aria-hidden />} onClick={save}>
            {busy ? t("saving") : t("save")}
          </Button>
          <button type="button" onClick={() => router.push(backHref)} className="text-sm font-bold text-muted hover:text-ink">
            {tc("actions.cancel")}
          </button>
        </div>
        {error === "generic" && <FieldError>{t("error")}</FieldError>}
        {error === "date" && <FieldError>{t("dateRefused")}</FieldError>}
        {error === "grade" && <FieldError>{t("gradeRefused")}</FieldError>}
      </ParentSectionCard>
    </div>
  );
}
