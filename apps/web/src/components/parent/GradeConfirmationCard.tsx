"use client";

/**
 * One-time parent-home card (docs/onboarding/dob-grade-wire-contract.md,
 * "One-time cards for existing children"): when a learner carries
 * `needsDateOfBirth` or `needsGradeConfirmation`, one card asks for the date
 * of birth and confirms the grade. It never blocks lessons — it is a plain
 * card with a "later" dismiss — and after a successful save the flags turn
 * false server side, so the card clears itself on the re-read.
 *
 * The grade suggestion is asked only when a date of birth was just entered
 * (the stored date is never read back, so a grade-only confirmation cannot
 * re-suggest; the parent confirms or picks from the exact grades instead).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import { FieldError } from "@/components/states/FieldError";
import { useResult } from "@/lib/api/useResult";
import { EXACT_GRADES, type ExactGrade } from "@/lib/onboarding/exact-grade";
import { isExactGrade, parseDateOfBirth } from "@aivo/grade-placement";

/** "Grade 6" (stored spelling) → "6"; "PreK"/"K" pass through; else "". */
function exactGradeOf(stored: string | undefined | null): ExactGrade | "" {
  if (!stored) return "";
  const plain = stored.startsWith("Grade ") ? stored.slice("Grade ".length) : stored;
  return (EXACT_GRADES as readonly string[]).includes(plain) ? (plain as ExactGrade) : "";
}

type FlaggedLearner = {
  id: string;
  firstName: string;
  grade: string | null;
  needsDateOfBirth: boolean;
  needsGradeConfirmation: boolean;
  zip: string | null;
  country: string | null;
};

export function GradeConfirmationCard() {
  const t = useTranslations("parent.home.gradeConfirm");
  const ta = useTranslations("onboarding.addLearner");
  const ctx = useResult(() => api.getParentOnboardingContext(), []);
  const [dismissed, setDismissed] = React.useState(false);
  const [dob, setDob] = React.useState("");
  const [grade, setGrade] = React.useState<ExactGrade | "">("");
  const [seededFor, setSeededFor] = React.useState<string | null>(null);
  const [suggestion, setSuggestion] = React.useState<api.LearnerGradeSuggestion | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState(false);

  const learner: FlaggedLearner | null = React.useMemo(() => {
    if (ctx.status !== "success" || !ctx.data) return null;
    const hit = ctx.data.learners.find((l) => l.needsDateOfBirth || l.needsGradeConfirmation);
    if (!hit) return null;
    return {
      id: hit.id,
      firstName: hit.firstName,
      grade: hit.grade,
      needsDateOfBirth: hit.needsDateOfBirth,
      needsGradeConfirmation: hit.needsGradeConfirmation,
      zip: hit.zip ?? ctx.data.zip,
      country: hit.country ?? ctx.data.country,
    };
  }, [ctx.status, ctx.data]);

  // Seed the grade from the stored one each time the card moves to a learner.
  React.useEffect(() => {
    if (learner && seededFor !== learner.id) {
      setGrade(exactGradeOf(learner.grade));
      setDob("");
      setSuggestion(null);
      setError(false);
      setSeededFor(learner.id);
    }
  }, [learner, seededFor]);

  const dobCheck = dob ? parseDateOfBirth(dob) : null;
  const dobValid = dobCheck?.ok === true;
  const dobProblem = dobCheck && !dobCheck.ok ? dobCheck.detail : null;

  // Ask the suggestion once a newly entered date is valid and a place is known.
  const place = learner ? (learner.zip ? { zipCode: learner.zip } : learner.country ? { country: learner.country } : null) : null;
  const placeKey = place ? Object.values(place)[0] : null;
  React.useEffect(() => {
    if (!dobValid || !placeKey) {
      setSuggestion(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const res = await api.suggestLearnerGrade({
        dateOfBirth: dob,
        ...(place as { zipCode: string } | { country: string }),
      });
      if (cancelled) return;
      if (res.status === "success" && res.data && isExactGrade(res.data.suggestedGrade)) {
        setSuggestion(res.data);
        setGrade(res.data.suggestedGrade);
      } else {
        setSuggestion(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dobValid, dob, placeKey]);

  if (dismissed || !learner) return null;
  const needsDob = learner.needsDateOfBirth;
  const canSave = grade !== "" && (!needsDob || dobValid) && !busy;

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    setError(false);
    const res = await api.updateLearner(learner.id, {
      gradeLevel: grade,
      ...(dob && dobValid ? { dateOfBirth: dob } : {}),
    });
    setBusy(false);
    if (res.status === "success") {
      // The flags turn false server side; the re-read clears (or advances) the card.
      setSeededFor(null);
      ctx.reload();
    } else {
      setError(true);
    }
  };

  return (
    <section
      aria-label={t("title", { name: learner.firstName })}
      data-testid="grade-confirmation-card"
      className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
    >
      <h2 className="text-base font-extrabold text-ink">{t("title", { name: learner.firstName })}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-strong">
        {needsDob ? t("bodyDob", { name: learner.firstName }) : t("bodyGrade", { name: learner.firstName })}
      </p>

      {needsDob && (
        <div className="mt-3">
          <label htmlFor={`gc-dob-${learner.id}`} className="mb-1.5 block text-sm font-bold text-ink">
            {ta("dobLabel")}
          </label>
          <input
            id={`gc-dob-${learner.id}`}
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            aria-invalid={(dob !== "" && !dobValid) || undefined}
            data-testid="grade-confirmation-dob"
            className={cn(
              "h-11 w-full max-w-xs rounded-lg border-[1.5px] bg-white px-3.5 text-base text-ink outline-none focus:ring-4",
              dob !== "" && !dobValid ? "border-error focus:ring-error/15" : "border-border focus:border-primary focus:ring-primary/15",
            )}
          />
          {dob !== "" && !dobValid && (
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
      )}

      <div className="mt-3">
        <label htmlFor={`gc-grade-${learner.id}`} className="mb-1.5 block text-sm font-bold text-ink">
          {ta("exactGrade")}
        </label>
        {suggestion && suggestion.suggestedGrade === grade && (
          <p className="mb-1.5 text-xs text-muted" data-testid="grade-confirmation-suggested">
            {ta("suggestLikely", {
              name: learner.firstName,
              grade: grade === "PreK" ? ta("gradePreK") : grade === "K" ? ta("gradeK") : ta("gradeNumber", { grade }),
            })}
          </p>
        )}
        <select
          id={`gc-grade-${learner.id}`}
          value={grade}
          onChange={(e) => setGrade(e.target.value as ExactGrade | "")}
          data-testid="grade-confirmation-grade"
          className="h-11 w-full max-w-xs rounded-lg border-[1.5px] border-border bg-white px-3 text-base text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
        >
          <option value="" disabled>
            {t("gradePlaceholder")}
          </option>
          {EXACT_GRADES.map((g) => (
            <option key={g} value={g}>
              {g === "PreK" ? ta("gradePreK") : g === "K" ? ta("gradeK") : ta("gradeNumber", { grade: g })}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Button shape="rounded" size="sm" disabled={!canSave} onClick={save} data-testid="grade-confirmation-save">
          {busy ? t("saving") : t("save")}
        </Button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          data-testid="grade-confirmation-later"
          className="min-h-11 text-sm font-bold text-muted hover:text-ink"
        >
          {t("later")}
        </button>
      </div>
      {error && <FieldError>{t("error")}</FieldError>}
    </section>
  );
}
