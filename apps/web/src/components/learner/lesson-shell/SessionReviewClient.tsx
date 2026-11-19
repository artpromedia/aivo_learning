"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { getLessonShellSummary, type LessonShellSummaryRow } from "@/lib/api/lesson-shell";
import { LearnerSkillProgress } from "@/components/learner/LearnerSkillProgress";

type ReviewState =
  | { kind: "loading"; sessionId: string }
  | ({ kind: "success" } & LessonShellSummaryRow)
  | { kind: "error"; sessionId: string; code: string };

const NOT_FOUND_CODES = new Set(["NOT_FOUND", "SVC_404"]);
const FORBIDDEN_CODES = new Set(["FORBIDDEN", "SVC_403"]);

export function SessionReviewClient({ sessionId }: { sessionId: string }) {
  const t = useTranslations("learner.lesson");
  const reviewT = useTranslations("mobile.pages.sessionReview");
  const statesT = useTranslations("common.states");
  const actionsT = useTranslations("common.actions");
  const [attempt, setAttempt] = React.useState(0);
  const [state, setState] = React.useState<ReviewState>({ kind: "loading", sessionId });

  React.useEffect(() => {
    let active = true;
    setState({ kind: "loading", sessionId });
    void getLessonShellSummary(sessionId).then((result) => {
      if (!active) return;
      if (result.status === "success" && result.data?.summary && result.data.sessionId === sessionId) {
        setState({ kind: "success", ...result.data });
      } else {
        setState({
          kind: "error",
          sessionId,
          code: result.status === "error" ? result.error?.code ?? "NETWORK" : "NOT_FOUND",
        });
      }
    }).catch(() => {
      if (active) setState({ kind: "error", sessionId, code: "NETWORK" });
    });
    return () => {
      active = false;
    };
  }, [attempt, sessionId]);

  const current = state.sessionId === sessionId ? state : { kind: "loading" as const, sessionId };
  const back = (
    <Button variant="secondary" href="/learner/stages" data-testid="session-review-back">
      {t("completeBack")}
    </Button>
  );

  if (current.kind === "loading") {
    return (
      <div
        role="status"
        aria-label={statesT("loading")}
        data-testid="session-review-loading"
        className="mx-auto max-w-lg animate-pulse space-y-4 rounded-lg border border-subtle bg-white p-6"
      >
        <div className="h-6 w-2/3 rounded bg-slate-200" />
        <div className="h-4 w-1/2 rounded bg-slate-100" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((item) => <div key={item} className="h-20 rounded-lg bg-slate-100" />)}
        </div>
      </div>
    );
  }

  if (current.kind === "error" && NOT_FOUND_CODES.has(current.code)) {
    return (
      <section data-testid="session-review-not-found" role="alert" className="mx-auto max-w-lg space-y-4 rounded-lg border border-subtle bg-white p-6">
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">{reviewT("notFoundLessonTitle")}</h1>
          <p className="mt-2 text-sm text-muted">{reviewT("notFoundBody")}</p>
        </div>
        {back}
      </section>
    );
  }

  if (current.kind === "error" && FORBIDDEN_CODES.has(current.code)) {
    return (
      <section data-testid="session-review-not-yours" role="alert" className="mx-auto max-w-lg space-y-4 rounded-lg border border-subtle bg-white p-6">
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">{reviewT("notYoursTitle")}</h1>
          <p className="mt-2 text-sm text-muted">{reviewT("notYoursBody")}</p>
        </div>
        {back}
      </section>
    );
  }

  if (current.kind === "error") {
    return (
      <section data-testid="session-review-error" role="alert" className="mx-auto max-w-lg space-y-4 rounded-lg border border-subtle bg-white p-6">
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">{statesT("errorTitle")}</h1>
          <p className="mt-2 text-sm text-muted">{statesT("errorBody")}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="primary" onClick={() => setAttempt((value) => value + 1)} data-testid="session-review-retry">
            {actionsT("tryAgain")}
          </Button>
          {back}
        </div>
      </section>
    );
  }

  const summary = current.summary;
  const independent = summary.scored === true ? summary.independent : undefined;
  const gradedTotal = independent ? independent.solo + independent.supported : 0;

  return (
    <section data-testid="session-review-root" className="mx-auto max-w-lg space-y-4">
      {back}
      <article className="space-y-5 rounded-lg border border-subtle bg-white p-6 shadow-none">
        <header>
          <h1 className="font-heading text-xl font-bold text-ink">{reviewT("title")}</h1>
          <p className="mt-1 text-sm font-bold text-muted">{summary.lesson}</p>
        </header>
        <div className="grid grid-cols-3 gap-3">
          <ReviewStat label={t("completeStars")} value={summary.stars} />
          <ReviewStat label={t("completeMinutes")} value={summary.mins} />
          <ReviewStat label={t("completeHints")} value={summary.hintsUsed} />
        </div>
        {independent && gradedTotal > 0 ? (
          <p data-testid="session-review-independent" className="text-center text-sm font-bold text-ink">
            {t("completeIndependent", { solo: independent.solo, total: gradedTotal })}
          </p>
        ) : null}
        {summary.scored === false ? (
          <div data-testid="session-review-unscored" className="text-center">
            <span className="inline-flex rounded-input bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-600">
              {t("completeUnscoredChip")}
            </span>
            <p className="mt-2 text-sm font-semibold text-muted">{t("completeUnscoredBody")}</p>
          </div>
        ) : null}
        <LearnerSkillProgress skills={current.skillProgress ?? []} partial={current.skillProgress === undefined} />
      </article>
    </section>
  );
}

function ReviewStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-subtle bg-surface px-2 py-3 text-center">
      <div className="font-heading text-xl font-bold leading-none text-ink">{value}</div>
      <div className="mt-1 text-xs font-extrabold text-muted">{label}</div>
    </div>
  );
}
