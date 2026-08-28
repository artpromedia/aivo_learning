"use client";

/**
 * GEN-ED Curriculum Alignment — shared school/district affiliation form.
 * Used by BOTH the onboarding "School & curriculum" step and the parent
 * Curriculum hub's "Change school or location" modal.
 *
 * Design invariants honored here:
 *  - homeschool / not_in_school / unknown NEVER see a district search
 *  - a street address is NEVER asked for (ZIP or city+state only)
 *  - confirmation is ALWAYS an explicit parent action: the confirm CTA is
 *    gated on the confirmation checkbox even when exactly one candidate
 *    resolves — nothing is auto-confirmed
 *  - the post-selection preview always carries the "School pacing is not
 *    connected." disclaimer
 *  - zero candidates is never a dead end: retry, search-by-name and (in
 *    onboarding) skip all remain available
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Search, MapPin, Lock } from "lucide-react";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  buildAffiliationPayload,
  confirmFailureFrom,
  hasSchoolBinding,
  type ConfirmFailure,
} from "@/lib/onboarding/build-affiliation-payload";
import {
  EDUCATION_CURRICULUM_FRAMEWORKS,
  EDUCATION_SCHEDULE_RHYTHMS,
  EDUCATION_SUBJECTS,
} from "@/lib/assessment/constructs";
import { Button, Badge, Input, Label } from "@/components/primitives";
import { FieldError } from "@/components/states/FieldError";
import { RateLimited } from "@/components/states/SyncStates";

const MODES = ["in_school", "homeschool", "hybrid", "not_in_school", "unknown"] as const;
export type SchoolingMode = (typeof MODES)[number];

const SCHOOL_BOUND: ReadonlySet<string> = new Set(["in_school", "hybrid"]);
const SCHOOL_TYPES = ["public", "charter", "private", "virtual", "homeschool_program"] as const;
const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
const YEARS = ["2025-2026", "2026-2027", "2027-2028"] as const;
export const DEFAULT_ACADEMIC_YEAR = "2026-2027";

/** School identity the COLLECT variant reports upward (assessment cell). */
export interface CollectedSchoolBinding {
  districtId?: string;
  districtName?: string;
  externalSchool?: { name: string; type?: string };
  gradeLevel?: string;
  classroomHint?: string;
  evidence: {
    candidates: number;
    pickedRank: number | null;
    queryKind: string | null;
    dataSource: "nces_database" | "parent_external_school";
  };
}

export interface SchoolAffiliationFormProps {
  learnerId: string;
  learnerName?: string | null;
  /** Prefill when changing an existing affiliation (hub modal). */
  initial?: Partial<api.LearnerAffiliation> | null;
  /** Fired only after the PATCH persisted (real confirmed write). */
  onConfirmed?: (affiliation: api.LearnerAffiliation) => void;
  /** Renders the skip CTA when provided (onboarding step). */
  onSkip?: () => void;
  /**
   * "editor" (default): the full canonical editor — mode selector, explicit
   * confirmation checkbox, and the PATCH write on confirm.
   * "collect" (assessment-embedded details mode, CTX program): the schooling
   * mode is SUPPLIED via `fixedMode` (never re-asked — no second mode
   * selector exists), nothing is written here, and every school-identity
   * change is reported through `onCollect` for the assessment cell; the
   * single projection at submit persists it. The academic year is owned by
   * the assessment's own question, so the year select is hidden too.
   */
  variant?: "editor" | "collect";
  /** collect: the schooling mode chosen in the assessment section. */
  fixedMode?: string;
  /** collect: reports the current school identity (or null when empty). */
  onCollect?: (binding: CollectedSchoolBinding | null) => void;
}

export function SchoolAffiliationForm({
  learnerId,
  learnerName,
  initial,
  onConfirmed,
  onSkip,
  variant = "editor",
  fixedMode,
  onCollect,
}: SchoolAffiliationFormProps) {
  const t = useTranslations("onboarding.school");
  // Framework/rhythm option labels are shared with the assessment section.
  const ti = useTranslations("assessmentEcosystem.instrument");
  const name = learnerName?.trim() || "";
  const collect = variant === "collect";

  const [modeState, setMode] = React.useState<string>(initial?.schoolingMode ?? "");
  const mode = collect ? (fixedMode ?? "") : modeState;
  const schoolBound = SCHOOL_BOUND.has(mode);

  // ---- location + resolve state (school-bound modes only)
  const [country, setCountry] = React.useState("US");
  const [zip, setZip] = React.useState("");
  const [city, setCity] = React.useState("");
  const [region, setRegion] = React.useState("");
  const [resolving, setResolving] = React.useState(false);
  const [resolved, setResolved] = React.useState<api.AffiliationResolveResult | null>(null);
  const [resolveErr, setResolveErr] = React.useState<null | "error" | "rateLimited">(null);
  const [nameSearchOpen, setNameSearchOpen] = React.useState(false);
  const [nameQuery, setNameQuery] = React.useState("");
  const [picked, setPicked] = React.useState(-1);
  const lastQueryRef = React.useRef<{ kind: "location" | "name"; label: string }>({ kind: "location", label: "" });

  // ---- details + confirmation state
  const [externalName, setExternalName] = React.useState(initial?.externalSchool?.name ?? "");
  const [externalType, setExternalType] = React.useState(initial?.externalSchool?.type ?? "public");
  const [grade, setGrade] = React.useState(initial?.gradeLevel ?? "");
  const [year, setYear] = React.useState(initial?.academicYear ?? DEFAULT_ACADEMIC_YEAR);
  const [classroomHint, setClassroomHint] = React.useState(initial?.classroomHint ?? "");
  // Education-context CTX fields (editor only): framework / rhythm /
  // effective date / hybrid subject map — same canonical command on confirm.
  const [frameworkChoice, setFrameworkChoice] = React.useState(initial?.curriculumFramework ?? "");
  const [rhythm, setRhythm] = React.useState(initial?.scheduleRhythm ?? "");
  const [effectiveFrom, setEffectiveFrom] = React.useState("");
  const [subjectPolicies, setSubjectPolicies] = React.useState<Record<string, string>>(
    () => ({ ...((initial?.subjectSourcePolicies as Record<string, string>) ?? {}) }),
  );
  const [checked, setChecked] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [confirmErr, setConfirmErr] = React.useState<ConfirmFailure | null>(null);

  const radioRefs = React.useRef<Array<HTMLDivElement | null>>([]);
  const checkboxId = React.useId();
  const resultsId = React.useId();

  const candidates = React.useMemo(() => resolved?.candidates ?? [], [resolved]);
  const framework = resolved?.frameworkFallback?.framework ?? null;
  const canFind = zip.trim().length > 0 || city.trim().length > 0;

  // COLLECT variant: report the current school identity upward on every
  // change. A previously collected district (rehydrated via `initial`) is
  // KEPT while no new candidate is picked — mirroring the editor's partial-
  // PATCH semantics — and dropped only when the parent replaces it with a
  // NEW external-only school (same intent split as buildAffiliationPayload).
  const onCollectRef = React.useRef(onCollect);
  onCollectRef.current = onCollect;
  const initialDistrictId = initial?.districtId ?? null;
  const initialDistrictName = initial?.districtName ?? null;
  const initialExternalName = (initial?.externalSchool?.name ?? "").trim();
  React.useEffect(() => {
    if (!collect) return;
    const emit = onCollectRef.current;
    if (!emit) return;
    const externalNameTrim = externalName.trim();
    const picked_ = picked >= 0 ? candidates[picked] : null;
    const replacesDistrictWithExternal =
      !picked_ && !!externalNameTrim && externalNameTrim !== initialExternalName;
    const kept =
      !picked_ && initialDistrictId && !replacesDistrictWithExternal
        ? { districtId: initialDistrictId, districtName: initialDistrictName ?? "" }
        : null;
    const candidate = picked_
      ? { districtId: picked_.districtId, districtName: picked_.districtName }
      : kept;
    const gradeTrim = grade.trim();
    const hintTrim = classroomHint.trim();
    if (!candidate && !externalNameTrim && !gradeTrim && !hintTrim) {
      emit(null);
      return;
    }
    emit({
      ...(candidate ? { districtId: candidate.districtId, districtName: candidate.districtName } : {}),
      ...(externalNameTrim
        ? { externalSchool: { name: externalNameTrim, ...(externalType ? { type: externalType } : {}) } }
        : {}),
      ...(gradeTrim ? { gradeLevel: gradeTrim } : {}),
      ...(hintTrim ? { classroomHint: hintTrim } : {}),
      evidence: {
        candidates: candidates.length,
        pickedRank: picked_ ? picked : null,
        queryKind: resolved?.queryKind ?? null,
        dataSource: candidate ? "nces_database" : "parent_external_school",
      },
    });
  }, [
    collect,
    picked,
    candidates,
    externalName,
    externalType,
    grade,
    classroomHint,
    resolved,
    initialDistrictId,
    initialDistrictName,
    initialExternalName,
  ]);

  const runResolve = async (input: { schoolName?: string }) => {
    setResolving(true);
    setResolveErr(null);
    setPicked(-1);
    setChecked(false);
    const byName = !!input.schoolName?.trim();
    lastQueryRef.current = byName
      ? { kind: "name", label: input.schoolName!.trim() }
      : { kind: "location", label: zip.trim() || city.trim() };
    const res = await api.resolveAffiliation({
      country: country.trim().toUpperCase() || "US",
      // Search-by-name intentionally drops the ZIP: the resolver only falls
      // through to name matching when the location produced no candidates.
      ...(byName
        ? { city: city.trim() || input.schoolName!.trim(), schoolName: input.schoolName!.trim() }
        : {
            ...(zip.trim() ? { postalCode: zip.trim() } : {}),
            ...(city.trim() ? { city: city.trim() } : {}),
          }),
      ...(region.trim() ? { region: region.trim() } : {}),
      ...(grade ? { gradeLevel: grade } : {}),
    });
    setResolving(false);
    if (res.status === "success" && res.data) {
      setResolved(res.data);
    } else {
      setResolved(null);
      setResolveErr(res.status === "error" && res.error?.code === "SVC_429" ? "rateLimited" : "error");
    }
  };

  const onRadioKeyDown = (e: React.KeyboardEvent, i: number) => {
    let next: number | null = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (i + 1) % candidates.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (i - 1 + candidates.length) % candidates.length;
    else if (e.key === " " || e.key === "Enter") next = i;
    if (next === null) return;
    e.preventDefault();
    setPicked(next);
    radioRefs.current[next]?.focus();
  };

  const confirm = async () => {
    if (confirming) return;
    setConfirming(true);
    setConfirmErr(null);
    // The shared builder OMITS district fields when no candidate is picked —
    // an external-school-only confirmation must never send districtId: null
    // (identity-svc's schema rejects nulls it can't treat as "clear").
    const res = await api.confirmAffiliation(
      learnerId,
      buildAffiliationPayload({
        schoolingMode: mode,
        schoolBound,
        pickedCandidate: picked >= 0 ? candidates[picked] : null,
        pickedRank: picked,
        candidateCount: candidates.length,
        externalSchoolName: externalName,
        externalSchoolType: externalType,
        // Editing an existing affiliation: erasing the prefilled school name
        // is an explicit clear (externalSchool: null on the wire), and
        // replacing a bound district with a NEW external-only school clears
        // the district explicitly instead of silently keeping it.
        initialExternalSchoolName: initial?.externalSchool?.name ?? null,
        initialDistrictId: initial?.districtId ?? null,
        academicYear: year,
        gradeLevel: grade,
        classroomHint,
        queryKind: resolved?.queryKind ?? null,
        // Education-context CTX fields: the state reflects the parent's
        // intent verbatim ("" = explicit clear); hybrid carries its map.
        curriculumFramework: frameworkChoice,
        scheduleRhythm: rhythm,
        ...(effectiveFrom ? { effectiveFrom } : {}),
        ...(mode === "hybrid" ? { subjectSourcePolicies: subjectPolicies } : {}),
      }),
    );
    setConfirming(false);
    if (res.status === "success" && res.data) {
      onConfirmed?.(res.data.affiliation);
    } else {
      setConfirmErr(confirmFailureFrom(res.status === "error" ? res.error : null));
    }
  };

  // Hybrid completion gate (CTX): a hybrid confirmation needs the subject
  // map — who leads each subject is the authority-bearing fact.
  const hybridMapComplete = mode !== "hybrid" || Object.keys(subjectPolicies).length > 0;

  const canConfirmSchoolBound =
    checked &&
    hybridMapComplete &&
    hasSchoolBinding({
      pickedCandidate: picked >= 0 ? candidates[picked] : null,
      externalSchoolName: externalName,
      // Hub modal: the learner's existing district stays bound on a partial
      // PATCH, so grade/year-only updates remain confirmable (the server
      // enforces the same merged-state invariant).
      initialDistrictId: initial?.districtId ?? null,
    });

  const confirmErrNotice = confirmErr ? (
    <div aria-live="polite">
      <FieldError>
        {confirmErr.kind === "generic" ? t("confirmError") : t(`confirmErrors.${confirmErr.kind}`)}
      </FieldError>
      {/* Sanitized support reference (AIVO-SVC-<status>) — dev/staging only,
          and never learner ids, school names, emails, or tokens. */}
      {confirmErr.ref && process.env.NODE_ENV !== "production" ? (
        <p className="mt-1 select-all font-mono text-[11.5px] text-muted-faint">
          {t("confirmErrorRef", { ref: confirmErr.ref })}
        </p>
      ) : null}
    </div>
  ) : null;

  return (
    <div className="space-y-5">
      {/* ---- schooling mode (NEVER in collect: the assessment supplies it —
              a second mode selector must not exist) ---- */}
      {!collect && (
      <div>
        <span id={`${checkboxId}-mode`} className="mb-2 block text-[13px] font-extrabold text-ink">
          {t("modeLabel")}
        </span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-labelledby={`${checkboxId}-mode`}>
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                setChecked(false);
                setConfirmErr(null);
              }}
              className={cn(
                "min-h-[44px] rounded-xl border-[1.5px] px-3.5 py-2.5 text-left text-[13.5px] font-extrabold text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                mode === m ? "border-primary bg-primary/5" : "border-default bg-card hover:border-primary-light",
              )}
            >
              {t(`modes.${m}`)}
            </button>
          ))}
        </div>
      </div>
      )}

      {/* ---- learning-context details (editor only, CTX): framework /
              rhythm / effective date, plus the hybrid subject map. Same
              canonical command on confirm; the assessment owns INITIAL
              capture, this owns later changes. ---- */}
      {!collect && mode ? (
        <fieldset className="space-y-3 rounded-[14px] border border-default bg-surface p-4">
          <legend className="px-1 text-[13px] font-extrabold text-ink">{t("context.legend")}</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={`${checkboxId}-year`}>{t("yearLabel")}</Label>
              <select
                id={`${checkboxId}-year`}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor={`${checkboxId}-framework`}>{t("context.frameworkLabel")}</Label>
              <select
                id={`${checkboxId}-framework`}
                value={frameworkChoice}
                onChange={(e) => setFrameworkChoice(e.target.value)}
                className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">{t("context.none")}</option>
                {EDUCATION_CURRICULUM_FRAMEWORKS.map((f) => (
                  <option key={f} value={f}>
                    {ti(`opts.${f}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor={`${checkboxId}-rhythm`}>{t("context.rhythmLabel")}</Label>
              <select
                id={`${checkboxId}-rhythm`}
                value={rhythm}
                onChange={(e) => setRhythm(e.target.value)}
                className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">{t("context.none")}</option>
                {EDUCATION_SCHEDULE_RHYTHMS.map((r) => (
                  <option key={r} value={r}>
                    {ti(`opts.${r}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor={`${checkboxId}-effective`}>{t("context.effectiveLabel")}</Label>
              <input
                id={`${checkboxId}-effective`}
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              <p className="mt-1 text-[12px] text-muted-faint">{t("context.effectiveHint")}</p>
            </div>
          </div>

          {mode === "hybrid" ? (
            <div>
              <p className="text-[13px] font-extrabold text-ink">{t("context.subjectsLegend")}</p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{t("context.subjectsHint")}</p>
              <p className="mt-1 text-[12px] font-bold text-muted-faint" aria-live="polite">
                {t("context.subjectsProgress", {
                  mapped: Object.keys(subjectPolicies).length,
                  total: EDUCATION_SUBJECTS.length,
                })}
              </p>
              <div className="mt-2 space-y-2">
                {EDUCATION_SUBJECTS.map((subject) => {
                  const current = subjectPolicies[subject];
                  return (
                    <div
                      key={subject}
                      className="flex items-center justify-between gap-3 rounded-[12px] border-[1.5px] border-default bg-card px-3 py-2"
                    >
                      <span className="text-[13.5px] font-extrabold text-ink">{ti(`opts.${subject}`)}</span>
                      <div className="flex gap-1.5" role="group" aria-label={ti(`opts.${subject}`)}>
                        {(["school", "home"] as const).map((source) => {
                          const on = current === source;
                          return (
                            <button
                              key={source}
                              type="button"
                              aria-pressed={on}
                              onClick={() =>
                                setSubjectPolicies((prev) => {
                                  const next = { ...prev };
                                  if (on) delete next[subject];
                                  else next[subject] = source;
                                  return next;
                                })
                              }
                              className={cn(
                                "rounded-full border-[1.5px] px-3 py-1.5 text-[12.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                on ? "border-primary bg-primary/5 text-primary" : "border-default bg-card text-muted",
                              )}
                            >
                              {t(source === "school" ? "context.subjectSchool" : "context.subjectHome")}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              {Object.keys(subjectPolicies).length === 0 ? (
                // Hybrid completion gate — the confirm CTA stays disabled
                // until at least one subject has an owner.
                <p className="mt-2 text-[12.5px] font-bold text-amber-700">{t("context.subjectsRequired")}</p>
              ) : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {/* ---- non-school modes: NO district search, ever (the collect host
              renders its own no-school note) ---- */}
      {!collect && mode && !schoolBound && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-[14px] border border-teal-100 bg-teal-50 px-4 py-3">
            <Lock className="mt-0.5 size-[18px] shrink-0 text-teal-700" aria-hidden />
            <p className="text-[13px] leading-relaxed text-teal-800">{t("homeschoolNote")}</p>
          </div>
          {confirmErrNotice}
          <div className="flex flex-wrap items-center gap-2.5">
            <Button shape="rounded" loading={confirming} disabled={confirming} onClick={() => void confirm()}>
              {t("confirmCta")}
            </Button>
            {onSkip && (
              <Button variant="ghost" shape="rounded" onClick={onSkip}>
                {t("skipCta")}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* ---- school-bound modes: location → resolve → confirm ---- */}
      {schoolBound && (
        <div className="space-y-5">
          <fieldset>
            <legend className="mb-2 block text-[13px] font-extrabold text-ink">{t("locationLabel")}</legend>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor={`${checkboxId}-country`}>{t("countryLabel")}</Label>
                <Input
                  id={`${checkboxId}-country`}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  autoComplete="country"
                />
              </div>
              <div>
                <Label htmlFor={`${checkboxId}-zip`}>{t("zipLabel")}</Label>
                <Input
                  id={`${checkboxId}-zip`}
                  value={zip}
                  onChange={(e) => setZip(e.target.value)}
                  inputMode="numeric"
                  autoComplete="postal-code"
                />
              </div>
              <div>
                <Label htmlFor={`${checkboxId}-city`}>{t("cityLabel")}</Label>
                <Input id={`${checkboxId}-city`} value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div>
                <Label htmlFor={`${checkboxId}-region`}>{t("regionLabel")}</Label>
                <Input id={`${checkboxId}-region`} value={region} onChange={(e) => setRegion(e.target.value)} />
              </div>
            </div>
            {/* Privacy invariant: ZIP is enough — no street-address field exists. */}
            <p className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-muted">
              <Lock className="size-3.5 shrink-0" aria-hidden /> {t("privacy")}
            </p>
          </fieldset>

          <Button
            shape="rounded"
            variant="secondary"
            disabled={!canFind || resolving}
            leftIcon={<Search className="size-4" aria-hidden />}
            onClick={() => void runResolve({})}
          >
            {t("findDistricts")}
          </Button>

          {/* ---- async results (announced) ---- */}
          <div aria-live="polite" id={resultsId} className="space-y-4">
            {resolving && <p className="text-[13.5px] font-bold text-muted">{t("searching")}</p>}

            {resolveErr === "rateLimited" && <RateLimited seconds={60} onExpire={() => setResolveErr(null)} />}
            {resolveErr === "error" && (
              <div role="alert" className="rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="text-[13px] font-bold leading-relaxed text-amber-900">{t("resolveError")}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" shape="rounded" onClick={() => void runResolve({})}>
                    {t("findDistricts")}
                  </Button>
                  <Button size="sm" variant="ghost" shape="rounded" onClick={() => setNameSearchOpen(true)}>
                    {t("noneOfThese")}
                  </Button>
                </div>
              </div>
            )}

            {!resolving && resolved && candidates.length > 0 && (
              <div>
                <h2 className="mb-2 font-heading text-[15px] font-bold text-ink">
                  {t("candidatesTitle", { location: lastQueryRef.current.label })}
                </h2>
                <div role="radiogroup" aria-label={t("candidatesTitle", { location: lastQueryRef.current.label })} className="space-y-2">
                  {candidates.map((c, i) => {
                    const selected = picked === i;
                    const zipEvidence = c.evidence?.includes("postal_code_overlap");
                    return (
                      <div
                        key={`${c.districtId}-${i}`}
                        ref={(el) => {
                          radioRefs.current[i] = el;
                        }}
                        role="radio"
                        aria-checked={selected}
                        tabIndex={selected || (picked < 0 && i === 0) ? 0 : -1}
                        onClick={() => setPicked(i)}
                        onKeyDown={(e) => onRadioKeyDown(e, i)}
                        className={cn(
                          "min-h-[44px] cursor-pointer rounded-[14px] border-[1.5px] px-4 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          selected ? "border-primary bg-primary/5" : "border-default bg-card hover:border-primary-light",
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14.5px] font-extrabold text-ink">{c.districtName}</span>
                          {c.region && <span className="text-[12.5px] font-bold text-muted">{c.region}</span>}
                          {zipEvidence && zip.trim() && (
                            <Badge tone={c.confidence >= 0.6 ? "success" : "warning"} dot>
                              {t(c.confidence >= 0.6 ? "confidenceMost" : "confidenceBorders", { zip: zip.trim() })}
                            </Badge>
                          )}
                        </div>
                        {c.schoolName && <div className="mt-0.5 text-[12.5px] text-muted">{c.schoolName}</div>}
                        <div className="mt-1 flex items-center gap-1 text-[11.5px] font-semibold text-muted-faint">
                          <MapPin className="size-3" aria-hidden /> {t("candidateSource")}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setNameSearchOpen(true)}
                  className="mt-2.5 min-h-[44px] text-[13px] font-extrabold text-primary hover:underline"
                >
                  {t("noneOfThese")}
                </button>
              </div>
            )}

            {/* NO_MATCH — honest, and never a dead end */}
            {!resolving && resolved && candidates.length === 0 && (
              <div className="rounded-[14px] border border-default bg-surface px-4 py-4">
                <h2 className="font-heading text-[15px] font-bold text-ink">{t("noMatchTitle")}</h2>
                <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
                  {framework && name
                    ? t("noMatchBody", { name, framework })
                    : t("noMatchBodyNoFramework")}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" shape="rounded" onClick={() => void runResolve({})}>
                    {t("findDistricts")}
                  </Button>
                  <Button size="sm" variant="ghost" shape="rounded" onClick={() => setNameSearchOpen(true)}>
                    {t("noneOfThese")}
                  </Button>
                  {onSkip && (
                    <Button size="sm" variant="ghost" shape="rounded" onClick={onSkip}>
                      {t("skipCta")}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ---- free district-name search ---- */}
          {nameSearchOpen && (
            <div className="flex items-end gap-2.5">
              <div className="flex-1">
                <Label htmlFor={`${checkboxId}-namesearch`}>{t("searchDistrictPlaceholder")}</Label>
                <Input
                  id={`${checkboxId}-namesearch`}
                  value={nameQuery}
                  onChange={(e) => setNameQuery(e.target.value)}
                  placeholder={t("searchDistrictPlaceholder")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && nameQuery.trim()) void runResolve({ schoolName: nameQuery });
                  }}
                />
              </div>
              <Button
                shape="rounded"
                variant="secondary"
                disabled={!nameQuery.trim() || resolving}
                onClick={() => void runResolve({ schoolName: nameQuery })}
              >
                {t("findDistricts")}
              </Button>
            </div>
          )}

          {/* ---- honest preview after a district selection ---- */}
          {picked >= 0 && (
            <div className="rounded-[14px] border border-primary-light/50 bg-primary/5 px-4 py-3">
              <p className="text-[13.5px] font-bold text-ink">
                {framework && t("previewAligned", { framework })}{" "}
                <span className="font-semibold text-muted">{t("previewDisclaimer")}</span>
              </p>
            </div>
          )}

          {/* ---- optional school + details ---- */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor={`${checkboxId}-school`}>{t("schoolLabel")}</Label>
              <div className="flex gap-2.5">
                <Input
                  id={`${checkboxId}-school`}
                  containerClassName="flex-1"
                  value={externalName}
                  onChange={(e) => setExternalName(e.target.value)}
                  placeholder={t("schoolPlaceholder")}
                />
                <select
                  aria-label={t("schoolLabel")}
                  value={externalType}
                  onChange={(e) => setExternalType(e.target.value)}
                  className="min-h-[48px] rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {SCHOOL_TYPES.map((s) => (
                    <option key={s} value={s}>
                      {t(`schoolTypes.${s}`)}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-1.5 text-[12px] text-muted-faint">{t("externalSchoolHint")}</p>
            </div>
            <div>
              <Label htmlFor={`${checkboxId}-grade`}>{t("gradeLabel")}</Label>
              <select
                id={`${checkboxId}-grade`}
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">—</option>
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            {/* The academic year lives in the learning-context fieldset
                above (every mode has one); collect mode's year belongs to
                the assessment's own EDU-YEAR question. */}
            <div className="sm:col-span-2">
              <Label htmlFor={`${checkboxId}-classroom`}>{t("classroomLabel")}</Label>
              <Input
                id={`${checkboxId}-classroom`}
                value={classroomHint}
                onChange={(e) => setClassroomHint(e.target.value)}
              />
            </div>
          </div>

          {/* ---- explicit confirmation gate (never auto-confirmed).
                  collect: confirmation lives in the assessment's own
                  EDU-CONFIRM question; nothing is written from here. ---- */}
          {!collect && (
            <>
              <div className="flex items-start gap-2.5">
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  className="mt-0.5 size-5 shrink-0 accent-primary"
                />
                <label
                  htmlFor={checkboxId}
                  id={`${checkboxId}-label`}
                  className="min-h-[44px] cursor-pointer text-[13.5px] font-bold leading-snug text-ink"
                >
                  {t("confirmCheck")}
                </label>
              </div>

              {confirmErrNotice}

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  shape="rounded"
                  loading={confirming}
                  disabled={!canConfirmSchoolBound || confirming}
                  // The unchecked confirmation box IS the visible reason the CTA
                  // is disabled; expose the same reason to AT.
                  aria-describedby={`${checkboxId}-label`}
                  onClick={() => void confirm()}
                >
                  {t("confirmCta")}
                </Button>
                {onSkip && (
                  <Button variant="ghost" shape="rounded" onClick={onSkip}>
                    {t("skipCta")}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Mode not chosen yet: skip stays available so onboarding is never blocked. */}
      {!mode && onSkip && (
        <div>
          <Button variant="ghost" shape="rounded" onClick={onSkip}>
            {t("skipCta")}
          </Button>
        </div>
      )}
    </div>
  );
}
