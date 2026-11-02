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

const GRADES = ["preK", "k2", "g35", "g68", "g912"] as const;

export default function EditLearnerPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const router = useRouter();
  const t = useTranslations("parent.learnerProfile.edit");
  const ta = useTranslations("onboarding.addLearner"); // reuse the grade-band labels
  const tc = useTranslations("common");

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);

  const [name, setName] = React.useState("");
  const [grade, setGrade] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [seeded, setSeeded] = React.useState(false);

  // Prefill once from the loaded record.
  React.useEffect(() => {
    if (!seeded && learner.status === "success" && learner.data) {
      setName(learner.data.firstName ?? "");
      const band = (learner.data.gradeBand ?? "") as string;
      setGrade((GRADES as readonly string[]).includes(band) ? band : "");
      setSeeded(true);
    }
  }, [seeded, learner.status, learner.data]);

  if (learner.status === "loading") return <Loading label={tc("states.loading")} />;
  if (learner.status === "error" || !learner.data) {
    return <ErrorState onRetry={learner.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }

  const canSubmit = name.trim().length > 0;
  const nameError = touched && !canSubmit;
  const backHref = `/parent/learners/${learnerId}`;

  const save = async () => {
    setTouched(true);
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(false);
    const res = await api.updateLearner(learnerId, { name: name.trim(), gradeLevel: grade || undefined });
    setBusy(false);
    if (res.status === "success") {
      router.push(backHref);
    } else {
      setError(true);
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

        <div className="mb-6">
          <span className="mb-1.5 block text-sm font-bold text-ink">{t("gradeLabel")}</span>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {GRADES.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={grade === g}
                onClick={() => setGrade(g)}
                className={cn(
                  "min-h-11 rounded-action border px-3 py-2.5 text-sm font-bold text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                  grade === g ? "border-action bg-surface-hover ring-1 ring-action" : "border-default bg-canvas hover:border-action",
                )}
              >
                {ta(`grades.${g}`)}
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
        {error && <FieldError>{t("error")}</FieldError>}
      </ParentSectionCard>
    </div>
  );
}
