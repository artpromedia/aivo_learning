"use client";

import { SetupFrame, useSetupPresentation } from "@/components/onboarding/SetupFrame";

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
import { readSessionPendingLearnerCreate, writeSessionPendingLearnerCreate } from "@/lib/api/pending-learner-create";
import {
  buildLearnerLocationPayload,
  districtChoiceOf,
  normalizeCountry,
  normalizeRegion,
  normalizeUsZip,
  REGION_MAX_LENGTH,
  type DistrictChoice,
} from "@/lib/onboarding/zip";
import { confirmDistrictChoice } from "@/lib/onboarding/district-confirm";
import type { ExactGrade } from "@/lib/onboarding/exact-grade";
import { readDob, type DobFields } from "@/lib/onboarding/dob";
import { DobGradeFields, EMPTY_DOB, type SuggestionPlace } from "@/components/onboarding/DobGradeFields";
import { dobProblemOf } from "@/lib/onboarding/dob-errors";
import { LEARNER_NAME_MAX_LENGTH } from "@/lib/onboarding/learner-name";
import type { DobProblem } from "@aivo/grade-placement";
import { AivoLogo } from "@/components/brand/AivoLogo";

const IEPS = ["yes", "no", "unsure"] as const;

export default function AddLearnerPage() {
  const switched = useSetupPresentation();
  const t = useTranslations("onboarding");
  const ta = useTranslations("onboarding.addLearner");
  const tc = useTranslations("common");
  const profile = useTranslations("auth.profile");
  const router = useRouter();
  const params = useSearchParams();
  // Plan carried from /signup?plan=… — forwarded to the Choose-plan step so it
  // preselects there. Validated; anything unexpected is dropped.
  const voucher = params.get("voucher");
  const qpPlan = params.get("plan");
  const carriedPlan = qpPlan && isSignupPlanId(qpPlan) ? qpPlan : null;

  const [phase, setPhase] = React.useState<"form" | "district" | "done">("form");
  const [name, setName] = React.useState("");
  const [dob, setDob] = React.useState<DobFields>(EMPTY_DOB);
  const [serverDobProblem, setServerDobProblem] = React.useState<DobProblem | null>(null);
  const [grade, setGrade] = React.useState<ExactGrade | "">("");
  const [iep, setIep] = React.useState<string>("");
  // FX10/AG5: the ZIP sets the curriculum; families outside the US give the country
  // and optional region/province instead (never a silent "US").
  const [zip, setZip] = React.useState("");
  const [outsideUs, setOutsideUs] = React.useState(false);
  const [country, setCountry] = React.useState("");
  const [region, setRegion] = React.useState("");
  const [choice, setChoice] = React.useState<DistrictChoice>({ kind: "none" });
  const [picked, setPicked] = React.useState<string | null>(null);
  const [districtBusy, setDistrictBusy] = React.useState(false);
  const [districtError, setDistrictError] = React.useState(false);
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [learnerId, setLearnerId] = React.useState<string | null>(null);
  // After a replayed save: the name actually stored, and edits that could not be written.
  const [savedName, setSavedName] = React.useState<string | null>(null);
  const [unapplied, setUnapplied] = React.useState<readonly string[]>([]);
  const pendingCreateRef = React.useRef<PendingLearnerCreate | null>(null);
  // A save whose answer was lost is also kept in this tab's storage, so a
  // reload retries it with the same operation key instead of creating the
  // child a second time (lib/api/pending-learner-create.ts).
  React.useEffect(() => {
    pendingCreateRef.current = readSessionPendingLearnerCreate();
  }, []);
  const keepPendingCreate = (pending: PendingLearnerCreate | null) => {
    pendingCreateRef.current = pending;
    writeSessionPendingLearnerCreate(pending);
  };
  // Leaving the form abandons the draft; its key must not meet a later child.
  const abandonDraft = () => keepPendingCreate(null);
  // "generic" = create failed; "limit" = a seat-licensed (school/district)
  // contract's seat limit was reached (409 LEARNER_LIMIT). Family accounts
  // never hit this — subscriptions are per learner, so parents can add as
  // many learners as they like.
  const [submitError, setSubmitError] = React.useState<null | "generic" | "limit" | "duplicate">(null);
  const [matching, setMatching] = React.useState<{ id: string; name: string; dob: string; grade: string } | null>(null);

  const zip5 = normalizeUsZip(zip);
  const countryCode = normalizeCountry(country);
  const regionState = normalizeRegion(region);
  const placeOk = outsideUs ? countryCode !== null && regionState.ok : zip5 !== null;
  const hasName = name.trim().length > 0;
  const dobState = readDob(dob);
  const dobOk = dobState.kind === "ok" && !serverDobProblem;
  const canSubmit = hasName && dobOk && grade !== "" && placeOk;
  const nameError = touched && !hasName;
  const countryError = touched && outsideUs && countryCode === null;
  const regionError = outsideUs && !regionState.ok;
  const zipError = touched && !outsideUs && zip5 === null;
  const place: SuggestionPlace = outsideUs
    ? countryCode
      ? { country: countryCode }
      : null
    : zip5
      ? { zipCode: zip5 }
      : null;

  const submit = async (allowDuplicate = false) => {
    setTouched(true);
    if (!canSubmit || busy) return;
    setBusy(true);
    setSubmitError(null);
    const { result: res, pending, unappliedCorrections } = await submitLearnerCreate(pendingCreateRef.current, {
      firstName: name.trim(),
      ...(allowDuplicate ? { allowDuplicate: true } : {}),
      ...(dobState.kind === "ok" ? { dateOfBirth: dobState.dateOfBirth } : {}),
      grade,
      iep,
      ...buildLearnerLocationPayload({
        outsideUs,
        zip5,
        countryCode,
        region: regionState.ok ? regionState.value : undefined,
      }),
    }, (input) => api.createLearner(input));
    keepPendingCreate(pending);
    if (res.status === "success" && res.data) {
      setLearnerId(res.data.id);
      setUnapplied(unappliedCorrections ?? []);
      setSavedName(unappliedCorrections?.includes("firstName") ? res.data.firstName : null);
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
      const dobProblem = res.status === "error" ? dobProblemOf(res.error) : null;
      if (dobProblem) {
        setServerDobProblem(dobProblem);
        return;
      }
      if (res.status === "error" && res.error?.code === "DUPLICATE_LEARNER") {
        const match = res.error.details?.existingLearnerId;
        if (typeof match === "string" && match) {
          setMatching({ id: match, name: name.trim(), dob: dobState.kind === "ok" ? dobState.dateOfBirth : "", grade });
          setSubmitError("duplicate");
          return;
        }
      }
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

  const content = (
    <div
      className="theme-warm flex min-h-screen flex-col items-center px-5 text-ink"
      style={switched ? undefined : {
        background:
          "radial-gradient(ellipse 100% 60% at 50% 0%, var(--brand-wash) 0%, transparent 55%), var(--canvas)",
      }}
    >
      {!switched && (
        <header className="flex w-full max-w-[560px] items-center justify-between py-5">
          <AivoLogo className="h-[30px] w-auto" />
          <Link href="/parent/home" onClick={abandonDraft} className="text-sm font-extrabold text-muted">
            {t("maybeLater")}
          </Link>
        </header>
      )}

      <main className="flex w-full max-w-[560px] flex-1 flex-col justify-center pb-10">
        {!switched && (
          <div className="mb-[22px]">
            <StepperRow steps={steps} />
          </div>
        )}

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
                maxLength={LEARNER_NAME_MAX_LENGTH}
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
                    aria-invalid={countryError || undefined}
                    aria-describedby="ln-place-why"
                    className={cn(
                      "h-[50px] w-full rounded-lg border-[1.5px] bg-white px-[15px] text-base uppercase text-ink outline-none focus:ring-4",
                      countryError ? "border-error focus:ring-error/15" : "border-border focus:border-primary focus:ring-primary/15",
                    )}
                  />
                  {countryError && <FieldError>{ta("countryInvalid")}</FieldError>}
                  <label htmlFor="ln-region" className="mb-1.5 mt-3 block text-sm font-extrabold text-ink">
                    {ta("regionLabel")}
                  </label>
                  <input
                    id="ln-region"
                    value={region}
                    maxLength={REGION_MAX_LENGTH}
                    autoComplete="address-level1"
                    onChange={(e) => setRegion(e.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder={ta("regionPlaceholder")}
                    aria-invalid={regionError || undefined}
                    aria-describedby="ln-place-why"
                    data-testid="onboarding-region"
                    className={cn(
                      "h-[50px] w-full rounded-lg border-[1.5px] bg-white px-[15px] text-base text-ink outline-none focus:ring-4",
                      regionError ? "border-error focus:ring-error/15" : "border-border focus:border-primary focus:ring-primary/15",
                    )}
                  />
                  {regionError && <FieldError>{ta("regionInvalid")}</FieldError>}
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
                    aria-invalid={zipError || undefined}
                    aria-describedby="ln-place-why"
                    data-testid="onboarding-zip"
                    className={cn(
                      "h-[50px] w-full rounded-lg border-[1.5px] bg-white px-[15px] text-base text-ink outline-none focus:ring-4",
                      zipError ? "border-error focus:ring-error/15" : "border-border focus:border-primary focus:ring-primary/15",
                    )}
                  />
                  {zipError && <FieldError>{ta("zipInvalid")}</FieldError>}
                </>
              )}
              <p id="ln-place-why" className="mt-2 text-xs text-muted-faint">{ta("zipWhy")}</p>
              <button
                type="button"
                onClick={() => {
                  setOutsideUs((v) => !v);
                  setZip("");
                  setCountry("");
                  setRegion("");
                }}
                data-testid="onboarding-outside-us"
                className="mt-1.5 min-h-[44px] text-sm font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {outsideUs ? ta("useUsZip") : ta("outsideUs")}
              </button>
            </div>

            <DobGradeFields
              idPrefix="ln"
              who={name.trim() || ta("yourLearner")}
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
            />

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
              onClick={() => void submit()}
            >
              {busy ? ta("creating") : ta("cta")}
            </Button>
            {submitError === "duplicate" && matching && matching.name === name.trim() &&
              dobState.kind === "ok" && matching.dob === dobState.dateOfBirth && matching.grade === grade && <div role="alert" className="mt-3 space-y-2">
              <p className="font-bold">{profile("duplicateLearner")}</p>
              <Link href={`/onboarding/pin-gate?learnerId=${encodeURIComponent(matching.id)}`} className="block font-bold text-primary underline">{profile("useExistingProfile")}</Link>
              <button type="button" disabled={busy} onClick={() => void submit(true)} className="min-h-[44px] text-sm underline">{profile("createDifferentLearner")}</button>
            </div>}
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
              <Link href="/parent/home" onClick={abandonDraft} className="font-bold text-muted">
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
            <img src="/assets/cloud-coach/wave.svg" alt="" className="ph-mask mx-auto mb-1 h-[140px] w-auto" aria-hidden />
            <h1 className="font-heading text-2xl font-bold text-ink">
              {ta("doneTitle", { name: savedName ?? name.trim() })}
            </h1>
            {unapplied.length > 0 && learnerId && (
              <div role="status" data-testid="corrections-not-applied" className="mx-auto mt-3 max-w-sm rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <p className="font-bold">{ta("correctionsNotApplied", { name: savedName ?? name.trim() })}</p>
                <Link href={`/parent/learners/${learnerId}/edit`} className="mt-1 inline-block font-extrabold underline">
                  {ta("correctionsFix", { name: savedName ?? name.trim() })}
                </Link>
              </div>
            )}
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
                  voucher && learnerId ? `/parent/billing/upgrade?learnerId=${encodeURIComponent(learnerId)}&voucher=${encodeURIComponent(voucher)}` :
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

  return (
    <SetupFrame progress={{ current: phase === "done" ? "plan" : "addLearner", learnerConfirmed: phase === "done" }} onExit={abandonDraft}>
      {content}
    </SetupFrame>
  );
}
