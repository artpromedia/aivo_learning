"use client";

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
import { DobGradeFields, EMPTY_DOB, type SuggestionPlace } from "@/components/onboarding/DobGradeFields";
import { readDob, type DobFields, type DobProblem } from "@/lib/onboarding/dob";
import { dobProblemOf } from "@/lib/onboarding/dob-errors";
import { LEARNER_NAME_MAX_LENGTH } from "@/lib/onboarding/learner-name";
import { enrolledGradeLevel, exactGradeOf, type ExactGrade } from "@/lib/onboarding/exact-grade";

export default function EditLearnerPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const router = useRouter();
  const t = useTranslations("parent.learnerProfile.edit");
  const tc = useTranslations("common");

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const context = useResult(() => api.getParentOnboardingContext(), []);

  const [name, setName] = React.useState("");
  const [grade, setGrade] = React.useState<ExactGrade | "">("");
  const [dob, setDob] = React.useState<DobFields>(EMPTY_DOB);
  const [serverDobProblem, setServerDobProblem] = React.useState<DobProblem | null>(null);
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [seeded, setSeeded] = React.useState(false);

  // Prefill once from the loaded record. The date of birth never travels on
  // the learner DTO, so it starts blank and is only sent when entered. The
  // name field is the WHOLE name: identity-svc stores what is saved as the
  // learner's name, so prefilling the first name alone dropped the last
  // name on every save (C6).
  React.useEffect(() => {
    if (!seeded && learner.status === "success" && learner.data) {
      setName([learner.data.firstName, learner.data.lastName].map((part) => (part ?? "").trim()).filter(Boolean).join(" "));
      setGrade(exactGradeOf(learner.data.gradeLevel ?? learner.data.gradeBand));
      setSeeded(true);
    }
  }, [seeded, learner.status, learner.data]);

  if (learner.status === "loading") return <Loading label={tc("states.loading")} />;
  if (learner.status === "error" || !learner.data) {
    return <ErrorState onRetry={learner.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }

  const row = context.status === "success" ? context.data?.learners?.find((l) => l.id === learnerId) : undefined;
  const place: SuggestionPlace = row?.zip ? { zipCode: row.zip } : row?.country ? { country: row.country } : {};
  // What is on file, for the picker: a new date of birth moves the grade to
  // the one that date suggests, except when the grade on file is one the
  // parent chose (`parent_override` or `parent_selected`, O29), which stays
  // until they ask for the suggestion.
  //
  // Whether the parent chose it is taken ONLY from what identity-svc answered
  // on the onboarding-context request (`canonicalGradeSources`). A context
  // row and the learner record can hold the source of an earlier save, and
  // the family-svc detail read carries none. `undefined` is "not known": the
  // context is still loading, could not be read, or identity-svc did not
  // answer for this learner. A grade that may be an override is kept like
  // one, so the suggestion is then offered and never applied.
  const gradeOnFile = exactGradeOf(learner.data.gradeLevel ?? learner.data.gradeBand);
  const gradeSourceOnFile = context.status === "success" ? context.data?.canonicalGradeSources?.[learnerId] : undefined;
  const keepGradeOnFile =
    gradeSourceOnFile === undefined || gradeSourceOnFile === "parent_override" || gradeSourceOnFile === "parent_selected";
  const dobState = readDob(dob);
  const dobOk = (dobState.kind === "empty" || dobState.kind === "ok") && !serverDobProblem;
  const hasName = name.trim().length > 0;
  const canSubmit = hasName && dobOk && grade !== "";
  const nameError = touched && !hasName;
  const backHref = `/parent/learners/${learnerId}`;

  const save = async () => {
    setTouched(true);
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(false);
    const res = await api.updateLearner(learnerId, {
      name: name.trim(),
      gradeLevel: enrolledGradeLevel(grade),
      ...(dobState.kind === "ok" ? { dateOfBirth: dobState.dateOfBirth } : {}),
    });
    if (res.status === "success") {
      // O30: the one canonical read-back, right after the save: it brings
      // the guardian's local row up to date from identity-svc. The profile
      // header renders from that row and never calls identity-svc itself.
      // Fail-soft: the save has landed whatever this answers.
      try {
        await api.readBackLearnerAfterSave(learnerId);
      } catch {
        // The header then shows the row as stored until the next roster read.
      }
      setBusy(false);
      router.push(backHref);
      // The profile header lives in the shared learner layout, which a
      // client navigation keeps as rendered: refresh it so it reads the
      // updated row (C6) instead of the one from before the save.
      router.refresh();
      return;
    }
    setBusy(false);
    const problem = dobProblemOf(res.error);
    if (problem) setServerDobProblem(problem);
    else setError(true);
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
            maxLength={LEARNER_NAME_MAX_LENGTH}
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

        <p className="mb-2 text-xs text-muted">{t(learner.data.needsDateOfBirth ? "dobMissing" : "dobKeep")}</p>
        {learner.data.needsGradeConfirmation && (
          <p data-testid="edit-grade-confirm-hint" className="mb-2 text-xs text-muted">{t("gradeConfirmHint")}</p>
        )}
        <DobGradeFields
          idPrefix="edit"
          who={name.trim() || learner.data.firstName}
          dob={dob}
          onDob={(next) => {
            setDob(next);
            setServerDobProblem(null);
          }}
          grade={grade}
          onGrade={setGrade}
          place={place}
          touched={touched}
          serverDobProblem={serverDobProblem}
          initialMode="changing"
          followDobSuggestion
          gradeOnFile={gradeOnFile}
          keepGradeOnFile={keepGradeOnFile}
        />

        <div className="mt-6 flex items-center gap-3">
          <Button shape="rounded" disabled={!canSubmit || busy} rightIcon={<ArrowRight className="size-[18px]" aria-hidden />} onClick={save}>
            {busy ? t("saving") : t("save")}
          </Button>
          <button type="button" onClick={() => router.push(backHref)} className="text-sm font-bold text-muted hover:text-ink">
            {tc("actions.cancel")}
          </button>
        </div>
        {error && <FieldError>{t("error")}</FieldError>}
      </ParentSectionCard>
    </div>
  );
}
