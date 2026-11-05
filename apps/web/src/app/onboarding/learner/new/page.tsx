"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Sparkles, Lock, ArrowRight } from "lucide-react";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import { FieldError } from "@/components/states/FieldError";
import { StepperRow, type Step } from "@/components/onboarding/Stepper";
import { isSignupPlanId } from "@/lib/api/signupPlan";
import { submitLearnerCreate, type PendingLearnerCreate } from "@/lib/api/learner-create-operation";
import { districtChoiceOf, normalizeCountry, normalizeUsZip, type DistrictChoice } from "@/lib/onboarding/zip";
import { confirmDistrictChoice } from "@/lib/onboarding/district-confirm";
import {
  EXACT_GRADES,
  GRADE_BANDS,
  GRADES_IN_BAND,
  type ExactGrade,
  type GradeBandCode,
} from "@/lib/onboarding/exact-grade";
import { gradeIndex, isExactGrade, parseDateOfBirth } from "@aivo/grade-placement";
import { AivoLogo } from "@/components/brand/AivoLogo";

const IEPS = ["yes", "no", "unsure"] as const;

/**
 * The grade picker (docs/onboarding/dob-grade-wire-contract.md, "For the
 * screens"): once the date of birth and the ZIP (or country) are valid the
 * screen asks `POST /api/parent/learners/grade-suggestion` and shows the
 * suggested grade with Confirm and Change. The exact-grade grid stays as the
 * Change path (and the whole fallback when the suggestion call fails), so a
 * parent is never blocked on the suggestion service. Range codes are never
 * sent.
 */

export default function AddLearnerPage() {
  const t = useTranslations("onboarding");
  const ta = useTranslations("onboarding.addLearner");
  const tc = useTranslations("common");
  const router = useRouter();
  const params = useSearchParams();
  // Plan carried from /signup?plan=… — forwarded to the Choose-plan step so it
  // preselects there. Validated; anything unexpected is dropped.
  const qpPlan = params.get("plan");
  const carriedPlan = qpPlan && isSignupPlanId(qpPlan) ? qpPlan : null;

  const [phase, setPhase] = React.useState<"form" | "district" | "done">("form");
  const [name, setName] = React.useState("");
  const [dob, setDob] = React.useState("");
  const [grade, setGrade] = React.useState<ExactGrade | "">("");
  // "suggested" shows the suggestion card; "manual" opens the exact-grade grid.
  const [gradeMode, setGradeMode] = React.useState<"suggested" | "manual">("suggested");
  // Set when the parent picks the transition track (past grade 12); stored as
  // grade 12 — the only value identity-svc accepts — with a note, never a block.
  const [transitionPicked, setTransitionPicked] = React.useState(false);
  const [suggestion, setSuggestion] = React.useState<api.LearnerGradeSuggestion | null>(null);
  const [suggestionState, setSuggestionState] = React.useState<"idle" | "loading" | "ready" | "failed">("idle");
  // "Not sure" narrows the grid by age band but still requires an exact grade.
  const [notSure, setNotSure] = React.useState(false);
  const [band, setBand] = React.useState<GradeBandCode | "">("");
  const [iep, setIep] = React.useState<string>("");
  // FX10: the ZIP sets the curriculum; families outside the US give the country instead.
  const [zip, setZip] = React.useState("");
  const [outsideUs, setOutsideUs] = React.useState(false);
  const [country, setCountry] = React.useState("");
  const [choice, setChoice] = React.useState<DistrictChoice>({ kind: "none" });
  const [picked, setPicked] = React.useState<string | null>(null);
  const [districtBusy, setDistrictBusy] = React.useState(false);
  const [districtError, setDistrictError] = React.useState(false);
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [learnerId, setLearnerId] = React.useState<string | null>(null);
  const pendingCreateRef = React.useRef<PendingLearnerCreate | null>(null);
  // "generic" = create failed; "limit" = a seat-licensed (school/district)
  // contract's seat limit was reached (409 LEARNER_LIMIT). Family accounts
  // never hit this — subscriptions are per learner, so parents can add as
  // many learners as they like.
  const [submitError, setSubmitError] = React.useState<null | "generic" | "limit">(null);

  const zip5 = normalizeUsZip(zip);
  const countryCode = normalizeCountry(country);
  const placeOk = outsideUs ? countryCode !== null : zip5 !== null;
  const hasName = name.trim().length > 0;
  // Validated with the same shared rules the BFF and identity-svc apply:
  // a real date, not in the future, age 2 to 22.
  const dobCheck = React.useMemo(() => (dob ? parseDateOfBirth(dob) : null), [dob]);
  const dobValid = dobCheck?.ok === true;
  const canSubmit = hasName && dobValid && grade !== "" && placeOk;
  const nameError = touched && !hasName;
  const dobError = touched && !dobValid;
  const dobProblem = dobCheck && !dobCheck.ok ? dobCheck.detail : null;
  const gradeError = touched && grade === "";
  const placeError = touched && !placeOk;
  const placeKey = outsideUs ? (countryCode ?? "") : (zip5 ?? "");

  // One suggestion request per valid (date, place) pair; a stale answer never
  // lands (cancelled flag). Failure falls back to the manual grid.
  React.useEffect(() => {
    if (!dobValid || !placeKey) {
      setSuggestion(null);
      setSuggestionState("idle");
      return;
    }
    let cancelled = false;
    setSuggestionState("loading");
    void (async () => {
      const res = await api.suggestLearnerGrade({
        dateOfBirth: dob,
        ...(outsideUs ? { country: placeKey } : { zipCode: placeKey }),
      });
      if (cancelled) return;
      if (res.status === "success" && res.data) {
        setSuggestion(res.data);
        setSuggestionState("ready");
      } else {
        setSuggestion(null);
        setSuggestionState("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dobValid, dob, outsideUs, placeKey]);

  // A new suggestion invalidates an earlier confirmation (the date or place
  // changed); a manual pick is the parent's own and stays.
  const suggestionKey = suggestion ? `${suggestion.suggestedGrade}:${suggestion.schoolYear}:${dob}:${placeKey}` : null;
  const confirmedForRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (gradeMode === "suggested" && grade !== "" && confirmedForRef.current !== suggestionKey) {
      setGrade("");
      setTransitionPicked(false);
    }
  }, [suggestionKey, gradeMode, grade]);

  const suggestedGrade: ExactGrade | null =
    suggestion && isExactGrade(suggestion.suggestedGrade) ? suggestion.suggestedGrade : null;
  const nearAlternative: ExactGrade | null =
    suggestion?.confidence === "near_cutoff" && suggestion.alternatives[0] && isExactGrade(suggestion.alternatives[0])
      ? suggestion.alternatives[0]
      : null;
  const pickSuggested = (g: ExactGrade, transition = false) => {
    confirmedForRef.current = suggestionKey;
    setGrade(g);
    setTransitionPicked(transition);
  };
  // The gentle note when the parent's choice is more than one grade from the
  // suggestion — accepted and recorded as parent_override, never a block.
  const farFromSuggested =
    grade !== "" && suggestedGrade !== null && Math.abs(gradeIndex(grade) - gradeIndex(suggestedGrade)) > 1;
  const showGrid = gradeMode === "manual" || suggestionState === "failed";
  const visibleGrades: readonly ExactGrade[] = notSure ? (band ? GRADES_IN_BAND[band] : []) : EXACT_GRADES;
  const gradeChipLabel = (g: ExactGrade) => (g === "PreK" ? ta("gradePreK") : g === "K" ? ta("gradeK") : g);
  const gradeAriaLabel = (g: ExactGrade) =>
    g === "PreK" ? ta("gradePreK") : g === "K" ? ta("gradeK") : ta("gradeNumber", { grade: g });

  const submit = async () => {
    setTouched(true);
    if (!canSubmit || busy) return;
    setBusy(true);
    setSubmitError(null);
    const { result: res, pending } = await submitLearnerCreate(pendingCreateRef.current, {
      firstName: name.trim(),
      grade,
      dateOfBirth: dob,
      iep,
      ...(outsideUs && countryCode ? { country: countryCode } : zip5 ? { zipCode: zip5, country: "US" } : {}),
    }, (input) => api.createLearner(input));
    pendingCreateRef.current = pending;
    if (res.status === "success" && res.data) {
      setLearnerId(res.data.id);
      // FX10: a ZIP that spans districts (or a PO-box ZIP) asks the parent;
      // a lookup failure leaves the affiliation unconfirmed, never guessed.
      const next =
        !outsideUs && zip5
          ? districtChoiceOf((await api.resolveAffiliation({ country: "US", postalCode: zip5, ...(grade ? { gradeLevel: grade } : {}) })).data)
          : ({ kind: "none" } as const);
      setBusy(false);
      setChoice(next);
      setPicked(next.kind === "confirm" ? next.candidate.districtId : null);
      setPhase(next.kind === "none" ? "done" : "district");
    } else {
      setBusy(false);
      setSubmitError(res.status === "error" && res.error?.code === "LEARNER_LIMIT" ? "limit" : "generic");
    }
  };

  // CTX non-duplication: the school step left the onboarding sequence — the
  // Parent Assessment's education-context section owns the initial capture
  // (one surface asks the schooling mode; the Curriculum hub's editor
  // handles later changes). Mirrors PlanStep's 5-step numbering.
  const steps: Step[] = [
    { label: t("steps.aboutYou"), state: "done" },
    { label: t("steps.addLearner"), state: phase === "done" ? "done" : "active", num: "2" },
    { label: t("steps.plan"), state: phase === "done" ? "active" : "todo", num: "3" },
    { label: t("steps.assessment"), state: "todo", num: "4" },
    { label: t("steps.ready"), state: "todo", num: "5" },
  ];

  return (
    <div
      className="theme-warm flex min-h-screen flex-col items-center px-5 text-ink"
      style={{
        background:
          "radial-gradient(ellipse 100% 60% at 50% 0%, var(--brand-wash) 0%, transparent 55%), var(--canvas)",
      }}
    >
      <header className="flex w-full max-w-[560px] items-center justify-between py-5">
        <AivoLogo className="h-[30px] w-auto" />
        <Link href="/parent/home" className="text-sm font-extrabold text-muted">
          {t("maybeLater")}
        </Link>
      </header>

      <main className="flex w-full max-w-[560px] flex-1 flex-col justify-center pb-10">
        <div className="mb-[22px]">
          <StepperRow steps={steps} />
        </div>

        {phase === "form" ? (
          <div className="rounded-3xl border border-default bg-card p-8 shadow-[0_14px_40px_rgba(42,39,35,0.06)]">
            <span className="mb-4 inline-flex size-[52px] items-center justify-center rounded-lg bg-primary/10">
              <Sparkles className="size-[26px] text-primary" aria-hidden />
            </span>
            <div className="mb-1 text-xs font-extrabold uppercase tracking-[0.1em] text-muted-faint">
              {ta("eyebrow")}
            </div>
            <h1 className="font-heading text-2xl font-bold text-ink">{ta("title")}</h1>
            <p className="mb-[22px] mt-1.5 text-sm leading-relaxed text-muted">{ta("subtitle")}</p>

            <div className="mb-[18px]">
              <label htmlFor="ln-name" className="mb-1.5 block text-sm font-extrabold text-ink">
                {ta("firstName")}
              </label>
              <input
                id="ln-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder={ta("firstNamePlaceholder")}
                aria-invalid={nameError || undefined}
                className={cn(
                  "h-[50px] w-full rounded-lg border-[1.5px] bg-white px-[15px] text-base text-ink outline-none focus:ring-4",
                  nameError
                    ? "border-error focus:ring-error/15"
                    : "border-border focus:border-primary focus:ring-primary/15",
                )}
              />
              {nameError && <FieldError>{ta("firstNameRequired")}</FieldError>}
            </div>

            <div className="mb-[18px]">
              <label htmlFor="ln-dob" className="mb-1.5 block text-sm font-extrabold text-ink">
                {ta("dobLabel")}
              </label>
              <p className="mb-2.5 text-xs text-muted-faint">{ta("dobWhy")}</p>
              <input
                id="ln-dob"
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                onBlur={() => setTouched(true)}
                aria-invalid={dobError || undefined}
                data-testid="onboarding-dob"
                className={cn(
                  "h-[50px] w-full rounded-lg border-[1.5px] bg-white px-[15px] text-base text-ink outline-none focus:ring-4",
                  dobError
                    ? "border-error focus:ring-error/15"
                    : "border-border focus:border-primary focus:ring-primary/15",
                )}
              />
              {dobError && (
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

            <div className="mb-[18px]">
              {outsideUs ? (
                <>
                  <label htmlFor="ln-country" className="mb-1.5 block text-sm font-extrabold text-ink">
                    {ta("countryLabel")}
                  </label>
                  <input
                    id="ln-country"
                    value={country}
                    maxLength={2}
                    autoComplete="country"
                    onChange={(e) => setCountry(e.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder={ta("countryPlaceholder")}
                    aria-invalid={placeError || undefined}
                    aria-describedby="ln-place-why"
                    className={cn(
                      "h-[50px] w-full rounded-lg border-[1.5px] bg-white px-[15px] text-base uppercase text-ink outline-none focus:ring-4",
                      placeError ? "border-error focus:ring-error/15" : "border-border focus:border-primary focus:ring-primary/15",
                    )}
                  />
                  {placeError && <FieldError>{ta("countryInvalid")}</FieldError>}
                </>
              ) : (
                <>
                  <label htmlFor="ln-zip" className="mb-1.5 block text-sm font-extrabold text-ink">
                    {ta("zipLabel")}
                  </label>
                  <input
                    id="ln-zip"
                    value={zip}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={10}
                    onChange={(e) => setZip(e.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder={ta("zipPlaceholder")}
                    aria-invalid={placeError || undefined}
                    aria-describedby="ln-place-why"
                    data-testid="onboarding-zip"
                    className={cn(
                      "h-[50px] w-full rounded-lg border-[1.5px] bg-white px-[15px] text-base text-ink outline-none focus:ring-4",
                      placeError ? "border-error focus:ring-error/15" : "border-border focus:border-primary focus:ring-primary/15",
                    )}
                  />
                  {placeError && <FieldError>{ta("zipInvalid")}</FieldError>}
                </>
              )}
              <p id="ln-place-why" className="mt-2 text-xs text-muted-faint">{ta("zipWhy")}</p>
              <button
                type="button"
                onClick={() => setOutsideUs((v) => !v)}
                data-testid="onboarding-outside-us"
                className="mt-1.5 min-h-[44px] text-sm font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {outsideUs ? ta("useUsZip") : ta("outsideUs")}
              </button>
            </div>

            <div className="mb-[18px]">
              <span id="ln-grade-label" className="mb-1.5 block text-sm font-extrabold text-ink">
                {ta("exactGrade")}
              </span>
              {!showGrid && suggestionState === "idle" && (
                <p className="mb-2.5 text-xs text-muted-faint">{ta("gradeFromDobHint")}</p>
              )}
              {!showGrid && suggestionState === "loading" && (
                <p className="mb-2.5 text-xs text-muted-faint" aria-live="polite">{ta("suggestLoading")}</p>
              )}
              {!showGrid && suggestionState === "ready" && suggestion && suggestedGrade && (
                <div
                  data-testid="grade-suggestion"
                  className="rounded-xl border-[1.5px] border-default bg-white p-4"
                >
                  {suggestion.reason === "too_young" ? (
                    <p className="text-sm font-bold text-ink">{ta("suggestTooYoung", { name: name.trim() || ta("yourLearner") })}</p>
                  ) : suggestion.reason === "past_grade_12" ? (
                    <p className="text-sm font-bold text-ink">{ta("suggestPastGrade12", { name: name.trim() || ta("yourLearner") })}</p>
                  ) : nearAlternative ? (
                    <p className="text-sm font-bold text-ink">{ta("suggestNearCutoff", { name: name.trim() || ta("yourLearner") })}</p>
                  ) : (
                    <p className="text-sm font-bold text-ink">
                      {ta("suggestLikely", { name: name.trim() || ta("yourLearner"), grade: gradeAriaLabel(suggestedGrade) })}
                    </p>
                  )}
                  {suggestion.confidence === "default_rule" && (
                    <p className="mt-1.5 text-xs text-muted" data-testid="suggestion-check-note">{ta("suggestCheckNote")}</p>
                  )}
                  {suggestion.cutoff.districtMayVary && (
                    <p className="mt-1.5 text-xs text-muted" data-testid="suggestion-district-note">{ta("suggestDistrictNote")}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {suggestion.reason === "past_grade_12" ? (
                      <>
                        <button
                          type="button"
                          aria-pressed={grade === "12" && !transitionPicked}
                          data-testid="suggestion-confirm"
                          onClick={() => pickSuggested("12")}
                          className={cn(
                            "min-h-11 rounded-xl border-[1.5px] px-4 py-2.5 text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            grade === "12" && !transitionPicked ? "border-primary bg-primary/5 text-primary" : "border-default bg-white text-muted-strong hover:border-primary-light",
                          )}
                        >
                          {gradeAriaLabel("12")}
                        </button>
                        <button
                          type="button"
                          aria-pressed={transitionPicked}
                          data-testid="suggestion-transition"
                          onClick={() => pickSuggested("12", true)}
                          className={cn(
                            "min-h-11 rounded-xl border-[1.5px] px-4 py-2.5 text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            transitionPicked ? "border-primary bg-primary/5 text-primary" : "border-default bg-white text-muted-strong hover:border-primary-light",
                          )}
                        >
                          {ta("transitionTrack")}
                        </button>
                      </>
                    ) : nearAlternative ? (
                      [suggestedGrade, nearAlternative].map((g) => (
                        <button
                          key={g}
                          type="button"
                          aria-pressed={grade === g}
                          data-testid={`suggestion-grade-${g}`}
                          onClick={() => pickSuggested(g)}
                          className={cn(
                            "min-h-11 rounded-xl border-[1.5px] px-4 py-2.5 text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            grade === g ? "border-primary bg-primary/5 text-primary" : "border-default bg-white text-muted-strong hover:border-primary-light",
                          )}
                        >
                          {gradeAriaLabel(g)}
                        </button>
                      ))
                    ) : (
                      <button
                        type="button"
                        aria-pressed={grade === suggestedGrade}
                        data-testid="suggestion-confirm"
                        onClick={() => pickSuggested(suggestedGrade)}
                        className={cn(
                          "min-h-11 rounded-xl border-[1.5px] px-4 py-2.5 text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          grade === suggestedGrade ? "border-primary bg-primary/5 text-primary" : "border-default bg-white text-muted-strong hover:border-primary-light",
                        )}
                      >
                        {grade === suggestedGrade ? ta("suggestConfirmed", { grade: gradeAriaLabel(suggestedGrade) }) : ta("suggestConfirm", { grade: gradeAriaLabel(suggestedGrade) })}
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="suggestion-change"
                      onClick={() => setGradeMode("manual")}
                      className="min-h-11 rounded-xl px-3 py-2.5 text-sm font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {ta("suggestChange")}
                    </button>
                  </div>
                  {transitionPicked && (
                    <p className="mt-2 text-xs text-muted" data-testid="transition-note">{ta("transitionNote")}</p>
                  )}
                </div>
              )}
              {showGrid && <p className="mb-2.5 text-xs text-muted-faint">{ta("exactGradeHelp")}</p>}
              {showGrid && notSure && (
                <div className="mb-2.5" role="group" aria-label={ta("notSureHelp")}>
                  <p className="mb-2 text-xs text-muted">{ta("notSureHelp")}</p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {GRADE_BANDS.map((b) => (
                      <button
                        key={b}
                        type="button"
                        aria-pressed={band === b}
                        onClick={() => {
                          setBand(b);
                          if (grade && !GRADES_IN_BAND[b].includes(grade)) setGrade("");
                        }}
                        className={cn(
                          "min-h-11 rounded-xl border-[1.5px] p-3 text-sm font-extrabold text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          band === b ? "border-primary bg-primary/5" : "border-default bg-white hover:border-primary-light",
                        )}
                      >
                        {ta(`grades.${b}`)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {showGrid && (<>
              <div role="group" aria-labelledby="ln-grade-label" data-testid="exact-grade-grid" className="space-y-2">
                {[visibleGrades.filter((g) => g === "PreK" || g === "K"), visibleGrades.filter((g) => g !== "PreK" && g !== "K")]
                  .filter((row) => row.length > 0)
                  .map((row, ri) => (
                <div key={ri} className={ri === 0 && (row[0] === "PreK" || row[0] === "K") ? "grid grid-cols-2 gap-2" : "grid grid-cols-4 gap-2 sm:grid-cols-6"}>
                {row.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={grade === g}
                    aria-label={gradeAriaLabel(g)}
                    data-testid={`exact-grade-${g}`}
                    onClick={() => setGrade(g)}
                    className={cn(
                      "min-h-11 rounded-xl border-[1.5px] px-1.5 py-2.5 text-sm font-extrabold text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      grade === g ? "border-primary bg-primary/5" : "border-default bg-white hover:border-primary-light",
                    )}
                  >
                    {gradeChipLabel(g)}
                  </button>
                ))}
                </div>
                  ))}
              </div>
              <button
                type="button"
                aria-expanded={notSure}
                onClick={() => {
                  setNotSure((v) => !v);
                  setBand("");
                }}
                className="mt-2 min-h-11 text-xs font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {notSure ? ta("showAllGrades") : ta("notSureToggle")}
              </button>
              </>)}
              {showGrid && gradeMode === "manual" && suggestionState === "ready" && suggestedGrade && (
                <p className="mt-2">
                  <button
                    type="button"
                    data-testid="use-suggested-grade"
                    onClick={() => {
                      pickSuggested(suggestedGrade);
                      setGradeMode("suggested");
                    }}
                    className="min-h-11 text-xs font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {ta("useSuggested", { grade: gradeAriaLabel(suggestedGrade) })}
                  </button>
                </p>
              )}
              {showGrid && farFromSuggested && (
                <p className="mt-2 text-xs text-muted" data-testid="override-note">
                  {ta("overrideNote", { name: name.trim() || ta("yourLearner") })}
                </p>
              )}
              {gradeError && <FieldError>{ta("gradeRequired")}</FieldError>}
            </div>

            <div className="mb-6">
              <span className="block text-sm font-extrabold text-ink">{ta("iepQuestion")}</span>
              <p className="mb-2.5 mt-0.5 text-xs text-muted-faint">{ta("iepHelp")}</p>
              <div className="flex gap-2.5">
                {IEPS.map((o) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={iep === o}
                    onClick={() => setIep(o)}
                    className={cn(
                      "flex-1 rounded-xl border-[1.5px] p-3 text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      iep === o ? "border-primary bg-primary/5 text-primary" : "border-default bg-white text-muted-strong hover:border-primary-light",
                    )}
                  >
                    {ta(`iep.${o}`)}
                  </button>
                ))}
              </div>
              {iep === "unsure" && (
                <div
                  data-testid="iep-unsure-explainer"
                  className="mt-2.5 rounded-lg border border-default bg-white px-4 py-3 text-xs leading-relaxed text-muted-strong"
                >
                  <p className="font-extrabold text-ink">{ta("iepUnsureTitle")}</p>
                  <p className="mt-0.5">{ta("iepUnsureBody")}</p>
                </div>
              )}
              {iep === "yes" && (
                <p data-testid="iep-yes-next" className="mt-2.5 text-xs text-muted">
                  {ta("iepYesNext")}
                </p>
              )}
            </div>

            <div className="mb-[22px] flex items-start gap-2.5 rounded-lg border border-teal-100 bg-teal-50 px-4 py-3">
              <Lock className="mt-0.5 size-[18px] shrink-0 text-teal-700" aria-hidden />
              <p className="text-xs leading-relaxed text-teal-800">
                {ta("privacy")}{" "}
                <Link href="/legal/privacy" className="font-extrabold text-teal-700">
                  {ta("howWeProtect")}
                </Link>
              </p>
            </div>

            <Button
              shape="rounded"
              fullWidth
              disabled={!canSubmit || busy}
              rightIcon={<ArrowRight className="size-[18px]" aria-hidden />}
              onClick={submit}
            >
              {busy ? ta("creating") : ta("cta")}
            </Button>
            {submitError === "generic" && <FieldError>{ta("createError")}</FieldError>}
            {submitError === "limit" && (
              <div role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="text-sm font-bold leading-relaxed text-amber-900">
                  {ta("limitReached", { name: name.trim() })}
                </p>
                <Link
                  href="/parent/settings?tab=billing"
                  className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-extrabold text-primary hover:underline"
                >
                  {ta("limitUpgradeCta")}
                  <ArrowRight className="size-[14px]" aria-hidden />
                </Link>
              </div>
            )}
            <p className="mt-3.5 text-center text-sm">
              <Link href="/parent/home" className="font-bold text-muted">
                {t("back")}
              </Link>
            </p>
          </div>
        ) : phase === "district" && choice.kind !== "none" ? (
          <div
            data-testid="onboarding-district"
            className="rounded-3xl border border-default bg-card p-8 shadow-[0_14px_40px_rgba(42,39,35,0.06)]"
          >
            <h1 className="font-heading text-2xl font-bold text-ink">
              {choice.kind === "pick" ? ta("districtTitle", { name: name.trim() }) : ta("confirmTitle", { name: name.trim() })}
            </h1>
            <p className="mb-5 mt-1.5 text-sm leading-relaxed text-muted">
              {choice.kind === "pick" ? ta("districtBody", { name: name.trim() }) : ta("confirmBody")}
            </p>
            <div role="radiogroup" aria-label={ta("zipLabel")} className="mb-5 flex flex-col gap-2.5">
              {(choice.kind === "pick" ? choice.candidates : [choice.candidate]).map((c) => (
                <button
                  key={c.districtId}
                  type="button"
                  role="radio"
                  aria-checked={picked === c.districtId}
                  data-testid="district-candidate"
                  onClick={() => setPicked(c.districtId)}
                  className={cn(
                    "min-h-[52px] rounded-xl border-[1.5px] px-4 py-3 text-left text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    picked === c.districtId ? "border-primary bg-primary/5 text-primary" : "border-default bg-white text-muted-strong hover:border-primary-light",
                  )}
                >
                  {c.districtName}
                  {c.region ? <span className="block text-xs font-bold text-muted-faint">{c.region}</span> : null}
                </button>
              ))}
            </div>
            <Button
              shape="rounded"
              fullWidth
              disabled={!picked || districtBusy}
              onClick={async () => {
                const chosen = (choice.kind === "pick" ? choice.candidates : [choice.candidate]).find((c) => c.districtId === picked);
                if (!chosen || !learnerId) return;
                setDistrictBusy(true);
                setDistrictError(false);
                const saved = await confirmDistrictChoice(learnerId, chosen, {
                  ...(grade ? { gradeLevel: grade } : {}),
                  postalCode: zip5 ?? "",
                  candidateCount: choice.kind === "pick" ? choice.candidates.length : 1,
                });
                setDistrictBusy(false);
                if (saved) setPhase("done");
                else setDistrictError(true);
              }}
            >
              {districtBusy ? ta("districtSaving") : choice.kind === "pick" ? ta("districtSave") : ta("confirmYes")}
            </Button>
            {districtError && <FieldError>{ta("districtError")}</FieldError>}
            <p className="mt-3 text-center">
              <button
                type="button"
                data-testid="district-not-sure"
                onClick={() => setPhase("done")}
                className="min-h-[44px] text-sm font-bold text-muted hover:underline"
              >
                {ta("districtNotSure")}
              </button>
            </p>
          </div>
        ) : (
          <div className="rounded-3xl border border-default bg-card px-8 py-9 text-center shadow-[0_14px_40px_rgba(42,39,35,0.06)]">
            <img src="/assets/cloud-coach.png" alt="" className="ph-mask mx-auto mb-1 h-[140px] w-auto" aria-hidden />
            <h1 className="font-heading text-2xl font-bold text-ink">
              {ta("doneTitle", { name: name.trim() })}
            </h1>
            <p className="mx-auto mb-6 mt-2 max-w-sm text-sm leading-relaxed text-muted">
              {ta("doneBody")}
            </p>
            {iep === "yes" && (
              <p className="mx-auto -mt-3 mb-6 max-w-sm text-sm leading-relaxed text-muted">{ta("iepYesNext")}</p>
            )}
            <Button
              shape="rounded"
              rightIcon={<ArrowRight className="size-[18px]" aria-hidden />}
              onClick={() =>
                // Next: Choose-plan. School & curriculum is NOT asked here
                // anymore — the assessment's education-context section is the
                // single initial capture surface (CTX non-duplication).
                router.push(
                  `/onboarding/plan?learnerId=${encodeURIComponent(learnerId ?? "")}&name=${encodeURIComponent(name.trim())}${carriedPlan ? `&plan=${carriedPlan}` : ""}`,
                )
              }
            >
              {tc("actions.continue")}
            </Button>
            <p className="mt-3.5">
              <Link href="/parent/home" className="text-sm font-bold text-muted">
                {ta("later")}
              </Link>
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
