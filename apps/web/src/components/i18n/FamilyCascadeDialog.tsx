"use client";
/**
 * The family language cascade: offer → review → receipt.
 *
 * The whole risk in offering "use Spanish for family learning too" is that it quietly
 * overwrites a decision the parent made earlier for one child — the bilingual household with
 * one kid in an immersion programme. Four things here exist to prevent that, and to make it
 * visible before it happens rather than discoverable afterwards:
 *
 *   • the cascade is OFFERED after an interface switch, never applied automatically;
 *   • the review step renders the SERVER's preview verbatim; the client never computes
 *     inheritance for itself, so what is shown is what the write will do;
 *   • overriding a preserved learner is a separate, unchecked control inside THAT learner's
 *     card — there is no "override everyone";
 *   • the receipt lists updated and preserved learners together, with distinct words and
 *     glyphs, so "who kept their own language" is answerable at a glance.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, ShieldCheck, X } from "lucide-react";
import {
  applyFamilyCascade,
  previewFamilyCascade,
  undoFamilyCascade,
  LocaleApiError,
  type CascadePreview,
  type CascadeResult,
} from "@/lib/api/locale";
import type { SupportedLocale } from "@aivo/i18n-contract";
import { LocaleStatusChip } from "./LocaleStatusChip";
import { useLocaleAnnouncer, useLocaleErrorMessage } from "@/hooks/useLocalePreferences";

type Step = "offer" | "review" | "done";

export function FamilyCascadeDialog({
  locale,
  localeName,
  /** Learner display names, keyed by id. The API returns ids only — it never carries a child's
   *  name into a language payload. */
  learnerNames = {},
  onClose,
}: {
  locale: SupportedLocale;
  localeName: string;
  learnerNames?: Record<string, string>;
  onClose: () => void;
}) {
  const t = useTranslations("language.cascade");
  const tCommon = useTranslations("common");
  const announce = useLocaleAnnouncer();
  const errorMessage = useLocaleErrorMessage();

  const [step, setStep] = React.useState<Step>("offer");
  const [wantFamily, setWantFamily] = React.useState(true);
  const [overrideIds, setOverrideIds] = React.useState<string[]>([]);
  const [preview, setPreview] = React.useState<CascadePreview | null>(null);
  const [result, setResult] = React.useState<CascadeResult | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);

  const dialogRef = React.useRef<HTMLDivElement>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const titleId = React.useId();

  // A modal traps focus and restores it on close. Without the restore, dismissing this dialog
  // drops the user at the top of the document — a long way from the switcher they opened it
  // from, and disorienting for anyone navigating by keyboard.
  React.useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const node = dialogRef.current;
    node?.querySelector<HTMLElement>("button, input, [href]")?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !node) return;
      const focusable = node.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  // Success moves focus to the RESULT HEADING, not the page top: the receipt is the thing the
  // parent needs to read, and it is what a screen reader should land on.
  React.useEffect(() => {
    if (step === "done") headingRef.current?.focus();
  }, [step]);

  // The cascade API returns learner IDS only — by design, it never carries a child's name into
  // a language payload — so an id the caller could not resolve has no name to show. Say that,
  // localized. The previous fallback rendered the first 8 characters of the UUID, which is not a
  // name, means nothing to the parent reading the receipt, and is exactly what the design-system
  // identity gate forbids (scripts/ci/check-design-system.mjs §4).
  const nameOf = (learnerId: string) => learnerNames[learnerId] ?? tCommon("nameUnavailable");

  async function runPreview() {
    setBusy(true);
    setErrorCode(null);
    try {
      setPreview(await previewFamilyCascade(locale));
      setStep("review");
    } catch (err) {
      setErrorCode(err instanceof LocaleApiError ? err.code : "UNKNOWN");
    } finally {
      setBusy(false);
    }
  }

  async function runApply() {
    setBusy(true);
    setErrorCode(null);
    try {
      const r = await applyFamilyCascade(locale, { overrideLearnerIds: overrideIds });
      setResult(r);
      setStep("done");
      // One announcement for the whole batch, naming both halves — updated AND preserved, so
      // a screen-reader user learns that some children kept their own language.
      announce({
        text: t("announceApplied", {
          locale: localeName,
          updated: r.counts.updated,
          preserved: r.counts.preserved,
        }),
        lang: locale,
        assertive: false,
      });
    } catch (err) {
      setErrorCode(err instanceof LocaleApiError ? err.code : "UNKNOWN");
    } finally {
      setBusy(false);
    }
  }

  async function runUndo() {
    if (!result?.batchId || !result.undoToken) return;
    setBusy(true);
    setErrorCode(null);
    try {
      await undoFamilyCascade(result.batchId, result.undoToken);
      announce({ text: t("announceUndone"), lang: locale, assertive: false });
      onClose();
    } catch (err) {
      setErrorCode(err instanceof LocaleApiError ? err.code : "UNKNOWN");
    } finally {
      setBusy(false);
    }
  }

  const error = errorMessage(errorCode, localeName);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/35 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90vh] w-[92vw] max-w-[680px] overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* ------------------------------------------------------------ offer */}
        {step === "offer" ? (
          <div className="p-6">
            <div className="mb-3.5 flex items-start justify-between gap-4">
              <p className="text-[12.5px] font-bold text-slate-500">
                {t("offerEyebrow", { locale: localeName })}
              </p>
              <button
                type="button"
                onClick={onClose}
                aria-label={t("offerCancel")}
                className="-me-1 -mt-1 grid size-11 place-items-center rounded-full text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <h2 id={titleId} className="font-heading text-[22px] font-bold leading-tight text-slate-900">
              {t("offerTitle", { locale: localeName })}
            </h2>
            <p className="mt-2.5 text-[14.5px] leading-relaxed text-slate-600">
              {t("offerBody", { locale: localeName })}
            </p>

            <div className="mt-4 flex flex-col gap-2.5">
              {/* The interface half is shown ALREADY SATISFIED and disabled — it has happened,
                  and offering it again would suggest it had not. */}
              <div className="flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <span className="mt-0.5 grid size-[22px] shrink-0 place-items-center rounded-[7px] bg-slate-400 text-white">
                  <Check className="size-3.5" aria-hidden />
                </span>
                <div>
                  <p className="text-[14.5px] font-bold text-slate-700">
                    {t("offerOptionSelf", { locale: localeName })}
                  </p>
                  <p className="mt-0.5 text-[13px] text-slate-500">{t("offerOptionSelfHelp")}</p>
                </div>
              </div>

              <label
                className={`flex cursor-pointer gap-3 rounded-2xl border-2 p-3.5 ${
                  wantFamily ? "border-primary bg-violet-50" : "border-slate-200 bg-white"
                }`}
              >
                <input
                  type="checkbox"
                  checked={wantFamily}
                  onChange={(e) => setWantFamily(e.target.checked)}
                  className="mt-0.5 size-[22px] shrink-0 rounded-[7px] accent-violet-600"
                />
                <div>
                  <p className="text-[14.5px] font-extrabold text-slate-900">
                    {t("offerOptionFamily", { locale: localeName })}
                  </p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600">
                    {t("offerOptionFamilyHelp")}
                  </p>
                </div>
              </label>
            </div>

            {error ? (
              <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-900">
                {error}
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-pill border border-slate-200 px-4.5 text-[14.5px] font-bold text-slate-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
              >
                {t("offerCancel")}
              </button>
              <button
                type="button"
                disabled={!wantFamily || busy}
                onClick={() => void runPreview()}
                className="min-h-11 flex-1 rounded-pill bg-primary px-5 text-[14.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45 focus-visible:ring-offset-2"
              >
                {t("offerReview")}
              </button>
            </div>
            <p className="mt-3 text-center text-[12.5px] text-slate-500">{t("offerReassure")}</p>
          </div>
        ) : null}

        {/* ----------------------------------------------------------- review */}
        {step === "review" && preview ? (
          <>
            <div className="p-6 pb-4">
              <h2 id={titleId} className="font-heading text-[22px] font-bold text-slate-900">
                {t("reviewTitle")}
              </h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-slate-600">
                {t("reviewBody", { locale: localeName, count: preview.learners.length })}
              </p>
            </div>

            <ul className="flex flex-col gap-2.5 px-6">
              {preview.learners.map((learner) => {
                const overridden = overrideIds.includes(learner.learnerId);
                const keepsSomething =
                  learner.outcome === "preserved" || learner.outcome === "partially_preserved";
                const effective = overridden ? "will_change" : learner.outcome;
                return (
                  <li
                    key={learner.learnerId}
                    className={`flex gap-3.5 rounded-[18px] border p-4 ${
                      effective === "will_change"
                        ? "border-emerald-200 bg-emerald-50"
                        : effective === "preserved"
                          ? "border-amber-200 bg-amber-50"
                          : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/70 text-sm font-extrabold text-slate-700">
                      {nameOf(learner.learnerId).slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15.5px] font-extrabold text-slate-900">
                          {nameOf(learner.learnerId)}
                        </span>
                        <LocaleStatusChip
                          variant={
                            effective === "will_change"
                              ? "certified"
                              : effective === "preserved"
                                ? "lessons_only"
                                : "in_preparation"
                          }
                          label={
                            effective === "will_change"
                              ? t("reviewWillChange", { locale: localeName })
                              : effective === "preserved"
                                ? t("reviewPreserved", {
                                    locale: learner.preservedValues.instructional ?? "",
                                  })
                                : t("reviewPartial")
                          }
                        />
                      </div>
                      {keepsSomething && !overridden ? (
                        <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-700">
                          {t("reviewPreservedDetail")}
                        </p>
                      ) : null}

                      {/* Overriding is per-learner, unchecked, and lives INSIDE this child's
                          card — so the parent is looking at the name whose choice they are
                          about to replace. */}
                      {keepsSomething ? (
                        <label className="mt-2.5 inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-pill border border-amber-200 bg-white px-3 py-2">
                          <input
                            type="checkbox"
                            checked={overridden}
                            onChange={(e) =>
                              setOverrideIds((ids) =>
                                e.target.checked
                                  ? [...ids, learner.learnerId]
                                  : ids.filter((x) => x !== learner.learnerId),
                              )
                            }
                            className="size-5 rounded-md accent-amber-700"
                          />
                          <span className="text-[13px] font-bold text-amber-900">
                            {t("reviewOverrideOption", { locale: localeName })}
                          </span>
                        </label>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mx-6 mt-4 flex gap-3 rounded-[18px] border border-violet-200 bg-violet-50 p-4">
              <ShieldCheck className="mt-px size-5 shrink-0 text-violet-700" aria-hidden />
              <p className="text-sm leading-relaxed text-violet-900">
                <strong className="font-bold">{t("reviewWarningTitle")}</strong>{" "}
                {t("reviewWarningBody")}
              </p>
            </div>

            {error ? (
              <p role="alert" className="mx-6 mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-900">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 p-6">
              <button
                type="button"
                onClick={() => setStep("offer")}
                className="min-h-11 rounded-pill border border-slate-200 px-4.5 text-[14.5px] font-bold text-slate-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
              >
                {t("reviewBack")}
              </button>
              <p className="text-[13px] leading-snug text-slate-500">
                {t("reviewSummary", {
                  willChange: preview.counts.willChange + overrideIds.length,
                  preserved: Math.max(
                    0,
                    preview.counts.preserved + preview.counts.partiallyPreserved - overrideIds.length,
                  ),
                })}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runApply()}
                className="ms-auto min-h-11 rounded-pill bg-primary px-5 text-[14.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45 focus-visible:ring-offset-2"
              >
                {t("reviewApply")}
              </button>
            </div>
          </>
        ) : null}

        {/* ---------------------------------------------------------- receipt */}
        {step === "done" && result ? (
          <>
            <div className="bg-gradient-to-br from-violet-50 to-emerald-50 p-6 pb-4">
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-full border border-emerald-200 bg-white text-emerald-600">
                  <Check className="size-6" aria-hidden />
                </span>
                <div>
                  <h2
                    id={titleId}
                    ref={headingRef}
                    tabIndex={-1}
                    className="font-heading text-[22px] font-bold text-slate-900 scroll-mt-[88px] focus-visible:outline-none"
                  >
                    {t("successTitle", { locale: localeName })}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {t("successSummary", {
                      updated: result.counts.updated,
                      preserved: result.counts.preserved,
                    })}
                  </p>
                </div>
              </div>
            </div>

            {/* Updated and preserved in ONE list, with distinct words — so "who kept their own
                language" is answerable without cross-referencing two sections. */}
            <ul className="flex flex-col gap-2 p-6 pb-2">
              {result.learners.map((learner) => (
                <li
                  key={learner.learnerId}
                  className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3.5 ${
                    learner.status === "updated"
                      ? "border-emerald-200 bg-emerald-50"
                      : learner.status === "preserved"
                        ? "border-amber-200 bg-amber-50"
                        : "border-red-200 bg-red-50"
                  }`}
                >
                  <span className="text-[14.5px] font-bold text-slate-900">
                    {nameOf(learner.learnerId)}
                  </span>
                  <span className="text-[13.5px] text-slate-700">
                    {learner.status === "updated"
                      ? learner.code === "CASCADE_UPDATED_PARTIALLY_PRESERVED"
                        ? t("scopePartiallyUpdated")
                        : t("scopeUpdated", { locale: localeName })
                      : learner.status === "preserved"
                        ? t("scopePreserved")
                        : t("scopeFailed")}
                  </span>
                </li>
              ))}
            </ul>

            {error ? (
              <p role="alert" className="mx-6 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-900">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 p-6 pt-4">
              {/* Undo is offered only when the server actually issued a token. A button that
                  cannot honour itself is worse than no button. */}
              {result.undoToken ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runUndo()}
                    className="min-h-11 rounded-pill border border-slate-200 px-4.5 text-sm font-bold text-slate-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                  >
                    {t("successUndo")}
                  </button>
                  <span className="text-[12.5px] text-slate-500">{t("successUndoHelp")}</span>
                </>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className="ms-auto min-h-11 rounded-pill bg-slate-900 px-5 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45 focus-visible:ring-offset-2"
              >
                {t("successDone")}
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

export default FamilyCascadeDialog;
