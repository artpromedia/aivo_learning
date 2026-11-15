"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarHeart } from "lucide-react";
import type { DobProblem } from "@aivo/grade-placement";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { FieldError } from "@/components/states/FieldError";
import { EXACT_GRADES, type ExactGrade } from "@/lib/onboarding/exact-grade";
import {
  dobFieldOrder,
  dobMonthNames,
  isFarFromSuggestion,
  readDob,
  suggestionChoices,
  type DobFields,
} from "@/lib/onboarding/dob";

/** Where the suggestion looks up the cutoff; `null` while the parent hasn't entered it yet. */
export type SuggestionPlace = { zipCode?: string; country?: string } | null;

type Suggestion =
  | { status: "idle" }
  | { status: "loading"; key: string }
  | { status: "ready"; key: string; data: api.LearnerGradeSuggestion }
  | { status: "failed"; key: string };

export const EMPTY_DOB: DobFields = { day: "", month: "", year: "" };

const inputCls = (bad: boolean) =>
  cn(
    "h-[50px] w-full rounded-lg border-[1.5px] bg-white px-[12px] text-base text-ink outline-none focus:ring-4",
    bad ? "border-error focus:ring-error/15" : "border-border focus:border-primary focus:ring-primary/15",
  );

const chipCls = (on: boolean) =>
  cn(
    "min-h-11 rounded-xl border-[1.5px] px-1.5 py-2.5 text-sm font-extrabold text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
    on ? "border-primary bg-primary/5" : "border-default bg-white hover:border-primary-light",
  );

export function useGradeLabel() {
  const ta = useTranslations("onboarding.addLearner");
  return React.useCallback(
    (g: string) => (g === "PreK" ? ta("gradePreK") : g === "K" ? ta("gradeK") : ta("gradeNumber", { grade: g })),
    [ta],
  );
}

/**
 * Date of birth (day, month name, year in the locale's order) followed by the
 * grade it suggests. The parent confirms the suggestion or changes it; a grade
 * far from the suggestion gets a gentle note and is never blocked.
 */
export function DobGradeFields({
  idPrefix,
  who,
  dob,
  onDob,
  grade,
  onGrade,
  place,
  touched,
  serverDobProblem,
  initialMode = "suggested",
  followDobSuggestion = false,
  gradeOnFile = "",
  keepGradeOnFile = false,
}: {
  idPrefix: string;
  /** The learner's first name, or a generic fallback, for the suggestion copy. */
  who: string;
  dob: DobFields;
  onDob: (next: DobFields) => void;
  grade: ExactGrade | "";
  onGrade: (g: ExactGrade | "") => void;
  place: SuggestionPlace;
  touched: boolean;
  serverDobProblem?: DobProblem | null;
  /** "changing" opens the full grade list straight away (editing an existing learner). */
  initialMode?: "suggested" | "changing";
  /**
   * Editing an existing learner: when the parent enters a (new) date of
   * birth, show the grade that date suggests and select it, instead of
   * silently keeping the grade that was on file. A date near the cutoff
   * still asks; "Change grade" still lets the parent keep any grade.
   *
   * Two things a suggestion never does here. It never replaces a grade the
   * parent chose themselves: a grade on file that must be kept
   * (`keepGradeOnFile`) or a grade picked from the full list in this visit
   * stays selected until the parent asks for the suggestion. And it never
   * leaves the grade to a lookup that has not answered: while the suggestion
   * for the entered date is pending, when it cannot be loaded, or when the
   * date is taken out again, the selected grade is `gradeOnFile`.
   */
  followDobSuggestion?: boolean;
  /** With `followDobSuggestion`: the grade stored for the learner ("" when none is readable). */
  gradeOnFile?: ExactGrade | "";
  /**
   * With `followDobSuggestion`: the stored grade is not to be replaced by a
   * suggestion unless the parent asks. True when the parent chose it (an
   * explicit override, `parent_override`, or a grade picked from the list,
   * `parent_selected`: O29) AND when its source is not known (still
   * being read, could not be read, or not recorded anywhere this caller can
   * see): a grade that may be an override is treated as one. When it turns
   * false while the suggestion for the entered date is already on hand (the
   * source was read after the lookup answered), that suggestion is followed.
   */
  keepGradeOnFile?: boolean;
}) {
  const ta = useTranslations("onboarding.addLearner");
  const locale = useLocale();
  const gradeLabel = useGradeLabel();
  const order = React.useMemo(() => dobFieldOrder(locale), [locale]);
  const months = React.useMemo(() => dobMonthNames(locale), [locale]);
  const state = readDob(dob);
  const [mode, setMode] = React.useState<"suggested" | "changing">(initialMode);
  const [suggestion, setSuggestion] = React.useState<Suggestion>({ status: "idle" });

  const dateOfBirth = state.kind === "ok" ? state.dateOfBirth : null;
  const key = dateOfBirth && place ? `${dateOfBirth}|${place.zipCode ?? ""}|${place.country ?? ""}` : null;
  const modeRef = React.useRef(mode);
  modeRef.current = mode;
  const onGradeRef = React.useRef(onGrade);
  onGradeRef.current = onGrade;
  // followDobSuggestion bookkeeping (see the prop). Refs, read when a lookup
  // starts and again when it answers, so the answer is judged against what
  // the parent has done in the meantime.
  const followRef = React.useRef(followDobSuggestion);
  followRef.current = followDobSuggestion;
  const gradeOnFileRef = React.useRef(gradeOnFile);
  gradeOnFileRef.current = gradeOnFile;
  const keepOnFileRef = React.useRef(keepGradeOnFile);
  keepOnFileRef.current = keepGradeOnFile;
  /** true: the parent picked a grade from the full list; false: they asked for the suggestion; null: neither yet. */
  const ownChoiceRef = React.useRef<boolean | null>(null);
  /** The selected grade was put there by a suggestion (not by the record, not by the parent's own pick). */
  const fromSuggestionRef = React.useRef(false);
  const keepsOwnGrade = () => ownChoiceRef.current ?? keepOnFileRef.current;
  /** The grade follows the date: show the suggestion and select it. A date near the cutoff has two candidates, so the parent picks. */
  const follow = (data: api.LearnerGradeSuggestion) => {
    const ambiguous = data.confidence === "near_cutoff" && suggestionChoices(data).length > 1;
    fromSuggestionRef.current = true;
    setMode("suggested");
    onGradeRef.current(ambiguous ? "" : (data.suggestedGrade as ExactGrade));
  };

  React.useEffect(() => {
    if (followRef.current && fromSuggestionRef.current && !keepsOwnGrade()) {
      // The date changed or was taken out: what a suggestion selected
      // belonged to the previous date. The grade on file is selected again
      // until the suggestion for THIS date arrives, so a pending or failed
      // lookup never costs the parent their grade, and a withdrawn date
      // never saves a grade the parent can no longer see.
      fromSuggestionRef.current = false;
      setMode("changing");
      onGradeRef.current(gradeOnFileRef.current);
    }
    if (!key || !dateOfBirth) {
      setSuggestion({ status: "idle" });
      return;
    }
    if (!followRef.current && modeRef.current === "suggested") onGradeRef.current("");
    let live = true;
    setSuggestion({ status: "loading", key });
    const timer = setTimeout(() => {
      void api
        .suggestLearnerGrade({
          dateOfBirth,
          ...(place?.zipCode ? { zipCode: place.zipCode } : {}),
          ...(place?.country ? { country: place.country } : {}),
        })
        .then((res) => {
          if (!live) return;
          setSuggestion(
            res.status === "success" && res.data ? { status: "ready", key, data: res.data } : { status: "failed", key },
          );
          if (followRef.current && !keepsOwnGrade() && res.status === "success" && res.data?.suggestedGrade) follow(res.data);
        })
        .catch(() => live && setSuggestion({ status: "failed", key }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // `place` is folded into `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  React.useEffect(() => {
    // The caller learned that the grade on file is not one to keep (its
    // source was still being read when the lookup answered). The suggestion
    // for the entered date is already on hand and nothing will fetch it
    // again, so it is followed now. One for another date or place is not:
    // the effect above has just asked again and follows that answer.
    if (!followRef.current || keepGradeOnFile || keepsOwnGrade() || fromSuggestionRef.current) return;
    if (suggestion.status === "ready" && suggestion.key === key && suggestion.data.suggestedGrade) follow(suggestion.data);
    // Runs only when the caller's answer changes; the rest is read as it stands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keepGradeOnFile]);

  const problem: DobProblem | null = state.kind === "invalid" ? state.detail : (serverDobProblem ?? null);
  const dobMissing = touched && (state.kind === "empty" || state.kind === "incomplete");
  const dobBad = problem !== null || dobMissing;
  const dobMessage = problem
    ? problem === "too_young"
      ? ta("dobTooYoung")
      : problem === "too_old"
        ? ta("dobTooOld")
        : ta("dobInvalid")
    : dobMissing
      ? ta("dobRequired")
      : null;
  /** The message's kind by id (design/e2e-state-contracts doc 09): which of the four lines renders, never inferred from copy. */
  const dobReason = problem
    ? problem === "too_young" || problem === "too_old"
      ? problem
      : "invalid"
    : dobMissing
      ? "required"
      : undefined;

  const ready = suggestion.status === "ready" ? suggestion.data : null;
  const suggested = ready?.suggestedGrade ?? null;
  const choices = ready ? suggestionChoices(ready) : [];
  const showGrid = mode === "changing" || suggestion.status === "failed";
  const far = isFarFromSuggestion(grade, suggested);
  const nearCutoff = ready?.confidence === "near_cutoff" && choices.length > 1;
  /** A pick from the full list. When following, it is the parent's own choice: no later suggestion replaces it. */
  const pickFromGrid = (g: ExactGrade) => {
    if (followDobSuggestion) {
      ownChoiceRef.current = true;
      fromSuggestionRef.current = false;
      setMode("changing");
    }
    onGrade(g);
  };
  const describedBy = `${idPrefix}-dob-why${dobMessage ? ` ${idPrefix}-dob-error` : ""}`;

  const field = (part: "day" | "month" | "year") => {
    const id = `${idPrefix}-dob-${part}`;
    const label = ta(part === "day" ? "dobDay" : part === "month" ? "dobMonth" : "dobYear");
    return (
      <div key={part} className={part === "month" ? "min-w-0 flex-[1.6]" : part === "year" ? "min-w-0 flex-[1.2]" : "min-w-0 flex-1"}>
        <label htmlFor={id} className="mb-1 block text-xs font-extrabold text-muted-strong">
          {label}
        </label>
        {part === "month" ? (
          <select
            id={id}
            value={dob.month}
            autoComplete="bday-month"
            onChange={(e) => onDob({ ...dob, month: e.target.value })}
            aria-invalid={dobBad || undefined}
            aria-describedby={describedBy}
            data-testid={id}
            className={inputCls(dobBad)}
          >
            <option value="">{ta("dobMonthPlaceholder")}</option>
            {months.map((m, i) => (
              <option key={m} value={String(i + 1)}>
                {m}
              </option>
            ))}
          </select>
        ) : (
          <input
            id={id}
            value={part === "day" ? dob.day : dob.year}
            inputMode="numeric"
            autoComplete={part === "day" ? "bday-day" : "bday-year"}
            maxLength={part === "day" ? 2 : 4}
            placeholder={part === "day" ? ta("dobDayPlaceholder") : ta("dobYearPlaceholder")}
            onChange={(e) => onDob({ ...dob, [part]: e.target.value.replace(/\D/g, "") })}
            aria-invalid={dobBad || undefined}
            aria-describedby={describedBy}
            data-testid={id}
            className={inputCls(dobBad)}
          />
        )}
      </div>
    );
  };

  return (
    <>
      <fieldset className="mb-[18px]">
        <legend className="mb-1.5 block text-sm font-extrabold text-ink">{ta("dobLabel")}</legend>
        <div className="flex gap-2.5">{order.map(field)}</div>
        {dobMessage && (
          <FieldError>
            <span id={`${idPrefix}-dob-error`} data-reason={dobReason}>
              {dobMessage}
            </span>
          </FieldError>
        )}
        <p id={`${idPrefix}-dob-why`} className="mt-2 flex items-start gap-1.5 text-xs text-muted-faint">
          <CalendarHeart className="mt-px size-[14px] shrink-0" aria-hidden />
          {ta("dobWhy")}
        </p>
      </fieldset>

      <div className="mb-[18px]">
        <span id={`${idPrefix}-grade-label`} className="mb-1.5 block text-sm font-extrabold text-ink">
          {ta("exactGrade")}
        </span>

        {!showGrid && suggestion.status === "idle" && (
          <p data-testid="grade-after-dob" className="text-xs text-muted-faint">
            {ta("gradeAfterDob")}
          </p>
        )}
        {!showGrid && suggestion.status === "loading" && (
          <p role="status" className="text-xs text-muted">
            {ta("gradeSuggestionLoading")}
          </p>
        )}
        {suggestion.status === "failed" && (
          <p role="status" className="mb-2.5 text-xs text-muted">
            {ta("gradeSuggestionFailed", { name: who })}
          </p>
        )}

        {ready && !showGrid && (
          <div data-testid="grade-suggestion" className="rounded-xl border border-default bg-white px-4 py-3.5">
            <p role="status" className="text-sm font-bold leading-relaxed text-ink">
              {nearCutoff
                ? ta("gradeNearCutoff", { name: who })
                : ta("gradeSuggestion", { name: who, grade: gradeLabel(ready.suggestedGrade), schoolYear: ready.schoolYear })}
            </p>
            {ready.reason === "too_young" && <p className="mt-1 text-xs text-muted">{ta("gradeTooYoungNote", { name: who })}</p>}
            {ready.reason === "past_grade_12" && <p className="mt-1 text-xs text-muted">{ta("gradePastTwelveNote", { name: who })}</p>}
            {(ready.confidence === "default_rule" || ready.cutoff.districtMayVary) && (
              <p data-testid="grade-check-note" className="mt-1 text-xs text-muted">
                {ta("gradeCheckNote")}
              </p>
            )}
            {nearCutoff ? (
              <div role="group" aria-labelledby={`${idPrefix}-grade-label`} className="mt-3 grid grid-cols-2 gap-2">
                {choices.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={grade === g}
                    data-testid={`suggested-grade-${g}`}
                    onClick={() => onGrade(g)}
                    className={chipCls(grade === g)}
                  >
                    {gradeLabel(g)}
                  </button>
                ))}
              </div>
            ) : (
              <button
                type="button"
                aria-pressed={grade === ready.suggestedGrade}
                data-testid="grade-confirm"
                onClick={() => onGrade(ready.suggestedGrade as ExactGrade)}
                className={cn(chipCls(grade === ready.suggestedGrade), "mt-3 w-full")}
              >
                {ta("gradeConfirm")}
              </button>
            )}
            <button
              type="button"
              data-testid="grade-change"
              onClick={() => setMode("changing")}
              className="mt-2 min-h-11 text-xs font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {ta("gradeChange")}
            </button>
          </div>
        )}

        {showGrid && (
          <>
            <p className="mb-2.5 text-xs text-muted-faint">{ta("exactGradeHelp")}</p>
            <div role="group" aria-labelledby={`${idPrefix}-grade-label`} data-testid="exact-grade-grid" className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                {EXACT_GRADES.filter((g) => g === "PreK" || g === "K").map((g) => (
                  <GradeChip key={g} g={g} on={grade === g} onPick={pickFromGrid} label={gradeLabel(g)} />
                ))}
              </div>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {EXACT_GRADES.filter((g) => g !== "PreK" && g !== "K").map((g) => (
                  <GradeChip key={g} g={g} on={grade === g} onPick={pickFromGrid} label={gradeLabel(g)} short={g} />
                ))}
              </div>
            </div>
            {far && (
              <p data-testid="grade-far-note" role="status" className="mt-2 text-xs text-muted">
                {ta("gradeFarNote")}
              </p>
            )}
            {ready && mode === "changing" && (
              <button
                type="button"
                data-testid="grade-back-to-suggestion"
                onClick={() => {
                  setMode("suggested");
                  if (followDobSuggestion) {
                    // The parent asked for the suggestion: it is selected, as
                    // when it first arrived, and follows the date again.
                    ownChoiceRef.current = false;
                    fromSuggestionRef.current = true;
                    onGrade(nearCutoff ? "" : (ready.suggestedGrade as ExactGrade));
                  } else {
                    onGrade("");
                  }
                }}
                className="mt-2 min-h-11 text-xs font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {ta("gradeBackToSuggestion", { grade: gradeLabel(ready.suggestedGrade) })}
              </button>
            )}
          </>
        )}
        {touched && grade === "" && <FieldError>{ta("gradeRequired")}</FieldError>}
      </div>
    </>
  );
}

function GradeChip({
  g,
  on,
  onPick,
  label,
  short,
}: {
  g: ExactGrade;
  on: boolean;
  onPick: (g: ExactGrade) => void;
  label: string;
  short?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      data-testid={`exact-grade-${g}`}
      onClick={() => onPick(g)}
      className={chipCls(on)}
    >
      {short ?? label}
    </button>
  );
}
