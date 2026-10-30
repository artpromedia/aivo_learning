"use client";

/**
 * EducationContextSection — the Parent Assessment's education-context
 * section (CTX program). The ONE initial capture surface for the canonical
 * learner context:
 *
 *  - EDU-MODE is the ONLY schooling-mode question in onboarding; the
 *    embedded SchoolAffiliationForm runs in `collect` variant with the mode
 *    SUPPLIED (no second selector), and homeschool / not_in_school / unknown
 *    never see a district search — the inapplicable cells are recorded as
 *    explicit `not_applicable`, never silently skipped.
 *  - EDU-SCHOOL / EDU-SUBJECTS are structured JSON cells (closed
 *    vocabularies); nothing here writes to any service — the single
 *    projection inside the submit route persists the context through
 *    identity-svc's canonical affiliation command.
 *  - EDU-CONFIRM is the explicit parent confirmation; "I'm not ready yet"
 *    is a first-class answer that leaves the context visibly unconfirmed.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, Info, Lock } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  EDUCATION_SCHOOL_BOUND_MODES,
  EDUCATION_SUBJECTS,
  KNOWLEDGE_STATES,
  academicYearOptions,
  optSlug,
  type ConstructAnswer,
  type ConstructQuestion,
  type ConstructSection,
} from "@/lib/assessment/constructs";
import {
  SchoolAffiliationForm,
  type CollectedSchoolBinding,
} from "@/components/parent/curriculum/SchoolAffiliationForm";

const S = "educationContext";

interface SubjectMapEntry {
  subject: string;
  source: "school" | "home";
}

/** Parse a structured JSON cell value; null on absence or bad JSON. */
function parseCellJson(v: unknown): unknown {
  if (typeof v !== "string" || !v.trim()) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

/** Human summary of an EDU-SCHOOL binding cell for the review pane. */
export function summarizeSchoolBinding(v: unknown): string | null {
  const parsed = parseCellJson(v);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const rec = parsed as {
    districtName?: string;
    districtId?: string;
    externalSchool?: { name?: string };
  };
  const parts = [
    rec.districtName?.trim() || rec.districtId?.trim() || null,
    rec.externalSchool?.name?.trim() || null,
  ].filter(Boolean) as string[];
  return parts.length ? parts.join(" · ") : null;
}

/** Parse an EDU-SUBJECTS cell into its entries for display/toggling. */
export function parseSubjectMap(v: unknown): SubjectMapEntry[] {
  const parsed = parseCellJson(v);
  if (!Array.isArray(parsed)) return [];
  const out: SubjectMapEntry[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { subject?: unknown; source?: unknown };
    const subject = typeof rec.subject === "string" ? rec.subject : null;
    const source = rec.source === "home" ? "home" : rec.source === "school" ? "school" : null;
    if (subject && source) out.push({ subject, source });
  }
  return out;
}

export interface EducationContextSectionProps {
  section: ConstructSection;
  learnerId: string;
  learnerName: string;
  getCell: (sectionKey: string, qId: string) => ConstructAnswer;
  setCell: (sectionKey: string, qId: string, patch: Partial<ConstructAnswer>) => void;
  /** Renders a standard construct card (EDU-RHYTHM / EDU-FRAME). */
  renderQuestion: (q: ConstructQuestion) => React.ReactNode;
}

export function EducationContextSection({
  section,
  learnerId,
  learnerName,
  getCell,
  setCell,
  renderQuestion,
}: EducationContextSectionProps) {
  const ti = useTranslations("assessmentEcosystem.instrument");
  const te = useTranslations("assessmentEcosystem.educationSection");
  const sk = (field: string) => ti(`sections.parent.educationContext.${field}`, { name: learnerName });
  const q = (id: string) => section.questions.find((x) => x.id === id)!;

  // Latest cell accessors behind a ref so the collect callback stays stable
  // (a fresh identity each render would re-fire the embedded form's report
  // effect and loop).
  const cellsRef = React.useRef({ getCell, setCell });
  cellsRef.current = { getCell, setCell };

  const modeCell = getCell(S, "EDU-MODE");
  const mode = typeof modeCell.v === "string" ? modeCell.v : "";
  const schoolBound = EDUCATION_SCHOOL_BOUND_MODES.has(mode);

  const pickMode = (m: string) => {
    setCell(S, "EDU-MODE", { v: mode === m ? null : m, k: null });
    const next = mode === m ? "" : m;
    const nextBound = EDUCATION_SCHOOL_BOUND_MODES.has(next);
    // Inapplicable structured cells become an EXPLICIT "doesn't apply" —
    // honest in review, complete for the submission gate, absent from the
    // projection. Becoming applicable again clears the auto-mark only.
    const schoolCell = cellsRef.current.getCell(S, "EDU-SCHOOL");
    if (!nextBound) setCell(S, "EDU-SCHOOL", { v: null, k: "not_applicable" });
    else if (schoolCell.k) setCell(S, "EDU-SCHOOL", { v: schoolCell.v ?? null, k: null });
    const subjectsCell = cellsRef.current.getCell(S, "EDU-SUBJECTS");
    if (next !== "hybrid") setCell(S, "EDU-SUBJECTS", { v: null, k: "not_applicable" });
    else if (subjectsCell.k) setCell(S, "EDU-SUBJECTS", { v: subjectsCell.v ?? null, k: null });
  };

  const handleCollect = React.useCallback((binding: CollectedSchoolBinding | null) => {
    const { getCell: get, setCell: set } = cellsRef.current;
    const next = binding ? JSON.stringify(binding) : null;
    const cur = get(S, "EDU-SCHOOL");
    const curV = typeof cur.v === "string" && cur.v ? cur.v : null;
    if (curV === next && !cur.k) return;
    set(S, "EDU-SCHOOL", { v: next, k: null });
  }, []);

  // Rehydrate a previously collected binding as the embedded form's prefill
  // (resume keeps the picked district / typed school). Frozen at the FIRST
  // render where the school card is actually applicable — on a resumed
  // draft that render happens only after the runner's async answer
  // hydration, so the prefill sees the saved binding (a mount-time snapshot
  // would memoize the pre-hydration empty bag and the form's report effect
  // would then wipe the saved cell). The form owns its own state after that.
  const initialBindingRef = React.useRef<Record<string, unknown> | null | undefined>(undefined);
  if (schoolBound && initialBindingRef.current === undefined) {
    const parsed = parseCellJson(cellsRef.current.getCell(S, "EDU-SCHOOL").v);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      initialBindingRef.current = null;
    } else {
      const rec = parsed as CollectedSchoolBinding;
      initialBindingRef.current = {
        ...(rec.districtId ? { districtId: rec.districtId, districtName: rec.districtName ?? "" } : {}),
        ...(rec.externalSchool?.name ? { externalSchool: rec.externalSchool } : {}),
        ...(rec.gradeLevel ? { gradeLevel: rec.gradeLevel } : {}),
        ...(rec.classroomHint ? { classroomHint: rec.classroomHint } : {}),
      };
    }
  }
  const initialBinding = initialBindingRef.current ?? null;

  const yearCell = getCell(S, "EDU-YEAR");
  const yearValue = typeof yearCell.v === "string" ? yearCell.v : "";
  const yearOptions = React.useMemo(() => academicYearOptions(), []);

  const subjectsCell = getCell(S, "EDU-SUBJECTS");
  const subjectEntries = parseSubjectMap(subjectsCell.v);
  const setSubject = (subject: string, source: "school" | "home" | null) => {
    const next = subjectEntries.filter((e) => e.subject !== subject);
    if (source) next.push({ subject, source });
    setCell(S, "EDU-SUBJECTS", { v: next.length ? JSON.stringify(next) : null, k: null });
  };

  const confirmCell = getCell(S, "EDU-CONFIRM");
  const confirmed = confirmCell.v === "confirm_accurate";
  const notReady = confirmCell.k != null;

  const card = (id: string, children: React.ReactNode) => (
    <div className="mb-7 rounded-[22px] border-[1.5px] border-subtle bg-white p-6 shadow-[0_3px_10px_rgba(60,40,110,0.04)]">
      <div className="mb-2 flex items-center gap-2.5">
        <span className="rounded-md bg-[#F4F1FB] px-2 py-0.5 font-mono text-[12px] font-bold text-primary-dark">
          {id}
        </span>
        <span className="text-[13px] font-bold text-muted-faint">
          {ti(`q.parent.educationContext.${id}.label`, { name: learnerName })}
        </span>
      </div>
      <h3 className="font-heading text-[21px] font-semibold leading-snug text-ink">
        {ti(`q.parent.educationContext.${id}.stem`, { name: learnerName })}
      </h3>
      {children}
    </div>
  );

  const chip = (selected: boolean, onClick: () => void, label: React.ReactNode, key?: string) => (
    <button
      key={key}
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex min-h-[52px] w-full items-center gap-3 rounded-[14px] border-[1.5px] px-4 py-3 text-left text-[15px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        selected
          ? "border-primary bg-[#F6F0FF] text-primary-dark"
          : "border-subtle bg-white text-ink hover:border-primary-light",
      )}
    >
      <span
        className={cn(
          "grid size-[22px] shrink-0 place-items-center rounded-full border-2",
          selected ? "border-primary bg-primary" : "border-[#D8D0EA] bg-white",
        )}
      >
        {selected && <Check className="size-3 text-white" strokeWidth={3.5} aria-hidden />}
      </span>
      {label}
    </button>
  );

  return (
    <div>
      <span className="mb-5 inline-block rounded-full bg-teal-50 px-[18px] py-2 text-sm font-bold text-teal-600">
        {sk("eyebrow")}
      </span>
      <h1 className="font-heading text-[36px] font-bold leading-[1.05] tracking-tight text-ink sm:text-[44px]">
        {sk("title")}
      </h1>
      <p className="mb-6 mt-4 max-w-[560px] text-lg leading-relaxed text-muted">{sk("sub")}</p>
      <div className="mb-8 flex max-w-[620px] gap-3 rounded-[18px] bg-primary/5 p-5">
        <Info className="mt-0.5 size-[22px] shrink-0 text-primary" aria-hidden />
        <p className="text-[15px] leading-relaxed text-[#4B4364]">{sk("info")}</p>
      </div>

      {/* EDU-MODE — the ONLY schooling-mode question anywhere in onboarding. */}
      {card(
        "EDU-MODE",
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(q("EDU-MODE").opts ?? []).map((opt) =>
            chip(mode === opt, () => pickMode(opt), ti(`opts.${optSlug(opt)}`), opt),
          )}
        </div>,
      )}

      {/* EDU-YEAR — closed year chips (stored as the plain YYYY-YYYY id). */}
      {card(
        "EDU-YEAR",
        <>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {yearOptions.map((y) =>
              chip(
                yearValue === y,
                () => setCell(S, "EDU-YEAR", { v: yearValue === y ? null : y, k: null }),
                y.replace("-", "–"),
                y,
              ),
            )}
          </div>
          <div className="mt-3.5 flex flex-wrap gap-2">
            {KNOWLEDGE_STATES.filter((ks) => ks.id === "unsure").map((ks) => (
              <button
                key={ks.id}
                type="button"
                aria-pressed={yearCell.k === ks.id}
                onClick={() =>
                  setCell(S, "EDU-YEAR", { k: yearCell.k === ks.id ? null : ks.id, v: null })
                }
                className={cn(
                  "rounded-full border-[1.5px] px-4 py-2 text-[13.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  yearCell.k === ks.id
                    ? "border-primary bg-[#F6F0FF] text-primary-dark"
                    : "border-dashed border-[#C9BEE8] bg-white text-muted",
                )}
              >
                {ti(`knowledge.${ks.id}`)}
              </button>
            ))}
          </div>
        </>,
      )}

      {renderQuestion(q("EDU-RHYTHM"))}
      {renderQuestion(q("EDU-FRAME"))}

      {/* EDU-SCHOOL — embedded details form ONLY for school-bound modes;
          homeschool / not_in_school / unknown see an honest no-school note,
          never a district search. */}
      {mode &&
        card(
          "EDU-SCHOOL",
          schoolBound ? (
            <div className="mt-4">
              <SchoolAffiliationForm
                variant="collect"
                fixedMode={mode}
                learnerId={learnerId}
                learnerName={learnerName}
                initial={initialBinding}
                onCollect={handleCollect}
              />
              <button
                type="button"
                aria-pressed={getCell(S, "EDU-SCHOOL").k === "unsure"}
                onClick={() => {
                  const cur = cellsRef.current.getCell(S, "EDU-SCHOOL");
                  // v is PRESERVED under the unsure mark (the server ignores
                  // v while k is set) so toggling the chip off restores the
                  // collected binding instead of stranding a form that still
                  // displays a district the cell no longer carries.
                  setCell(S, "EDU-SCHOOL", {
                    k: cur.k === "unsure" ? null : "unsure",
                    v: cur.v ?? null,
                  });
                }}
                className={cn(
                  "mt-4 rounded-full border-[1.5px] px-4 py-2 text-[13.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  getCell(S, "EDU-SCHOOL").k === "unsure"
                    ? "border-primary bg-[#F6F0FF] text-primary-dark"
                    : "border-dashed border-[#C9BEE8] bg-white text-muted",
                )}
              >
                {te("schoolUnsure")}
              </button>
            </div>
          ) : (
            <div className="mt-4 flex items-start gap-2.5 rounded-[14px] border border-teal-100 bg-teal-50 px-4 py-3">
              <Lock className="mt-0.5 size-[18px] shrink-0 text-teal-700" aria-hidden />
              <p className="text-[13px] leading-relaxed text-teal-800">{te("schoolNaNote")}</p>
            </div>
          ),
        )}

      {/* EDU-SUBJECTS — hybrid only: the first subject-source mapping.
          The Curriculum Builder READS this; it never re-asks ownership. */}
      {mode === "hybrid" &&
        card(
          "EDU-SUBJECTS",
          <>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">{te("subjectsHint")}</p>
            <p className="mt-2 text-[13px] font-bold text-muted-faint" aria-live="polite">
              {te("subjectsProgress", {
                mapped: subjectEntries.length,
                total: EDUCATION_SUBJECTS.length,
              })}
            </p>
            <div className="mt-4 space-y-2.5">
              {EDUCATION_SUBJECTS.map((subject) => {
                const entry = subjectEntries.find((e) => e.subject === subject);
                return (
                  <div
                    key={subject}
                    className="flex items-center justify-between gap-3 rounded-[14px] border-[1.5px] border-subtle bg-white px-4 py-2.5"
                  >
                    <span className="text-[14.5px] font-bold text-ink">
                      {ti(`opts.${subject}`)}
                    </span>
                    <div className="flex gap-1.5" role="group" aria-label={ti(`opts.${subject}`)}>
                      {(["school", "home"] as const).map((source) => {
                        const selected = entry?.source === source;
                        return (
                          <button
                            key={source}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setSubject(subject, selected ? null : source)}
                            className={cn(
                              "rounded-full border-[1.5px] px-3.5 py-1.5 text-[13px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                              selected
                                ? "border-primary bg-[#F6F0FF] text-primary-dark"
                                : "border-subtle bg-white text-muted",
                            )}
                          >
                            {te(source === "school" ? "subjectSchool" : "subjectHome")}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </>,
        )}

      {/* EDU-CONFIRM — the explicit confirmation act; never automatic. */}
      {card(
        "EDU-CONFIRM",
        <>
          <label className="mt-4 flex cursor-pointer items-start gap-3.5 rounded-[16px] border-[1.5px] border-subtle bg-[#FBFAFE] p-4">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={() =>
                setCell(S, "EDU-CONFIRM", confirmed ? { v: null, k: null } : { v: "confirm_accurate", k: null })
              }
              className="mt-0.5 size-[22px] accent-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <span className="text-[15px] font-bold leading-relaxed text-ink">
              {te("confirmLabel")}
            </span>
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={notReady}
              onClick={() =>
                setCell(S, "EDU-CONFIRM", { k: notReady ? null : "unsure", v: null })
              }
              className={cn(
                "rounded-full border-[1.5px] px-4 py-2 text-[13.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                notReady
                  ? "border-primary bg-[#F6F0FF] text-primary-dark"
                  : "border-dashed border-[#C9BEE8] bg-white text-muted",
              )}
            >
              {te("notReady")}
            </button>
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-muted-faint">{te("confirmHint")}</p>
        </>,
      )}
    </div>
  );
}
