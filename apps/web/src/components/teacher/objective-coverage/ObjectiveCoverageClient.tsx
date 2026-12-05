"use client";

/**
 * AG2 (I2) — Teacher Objective Coverage screen.
 *
 * Reads GET /api/learning/teacher/classes/:classId/objective-coverage:
 * - Class summary view (default, projector-safe): counts ONLY (`taught`,
 *   `building_toward`, `practice_only`, `not_started`), never student IDs or
 *   delivery levels.
 * - By-student view (`include=students`): per-child × per-objective matrix
 *   showing coverage state, DV10 learning status (`secure`, `developing`,
 *   `insufficient_evidence`) when evidence exists, and a child's `deliveryBand`
 *   ONLY on their own `building_toward` cell.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { BarChart3, BookOpen, Users } from "lucide-react";
import { listTeacherClasses, type TeacherClass } from "@/lib/api/learning-experience/classroom";
import {
  getClassroomObjectiveCoverage,
  visibleDeliveryBand,
  type ObjectiveCoverageCell,
  type ObjectiveCoveragePayload,
  type ObjectiveCoverageState,
} from "@/lib/api/objective-coverage";
import { useResult } from "@/lib/api/useResult";
import { formatDate } from "@/lib/time";
import { Badge, Button, Card, Label, type BadgeTone } from "@/components/primitives";
import { EmptyState, ErrorState, Loading } from "@/components/states";

const SUBJECT_OPTIONS = ["math", "reading", "science", "social_studies"] as const;
const COVERAGE_STATES: readonly ObjectiveCoverageState[] = [
  "taught",
  "building_toward",
  "practice_only",
  "not_started",
];

function stateTone(state: ObjectiveCoverageState): BadgeTone {
  switch (state) {
    case "taught":
      return "success";
    case "building_toward":
      return "info";
    case "practice_only":
      return "warning";
    case "not_started":
      return "neutral";
  }
}

function learningTone(status: "secure" | "developing" | "insufficient_evidence"): BadgeTone {
  if (status === "secure") return "success";
  if (status === "developing") return "warning";
  return "neutral";
}

function normalizeSubjectOption(raw: string | null | undefined): string {
  const s = (raw ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  if ((SUBJECT_OPTIONS as readonly string[]).includes(s)) return s;
  if (s === "ela" || s === "english") return "reading";
  return "math";
}

export interface ObjectiveCoverageClientProps {
  initialClassId?: string;
  initialSubject?: string;
  initialWeek?: string;
}

export function ObjectiveCoverageClient({
  initialClassId,
  initialSubject,
  initialWeek,
}: ObjectiveCoverageClientProps) {
  const t = useTranslations("teacher.objectiveCoverage");
  const tsn = useTranslations("teacher.curriculum.subjects");
  const tc = useTranslations("common");

  const classesRes = useResult(() => listTeacherClasses(), []);
  const classes: TeacherClass[] = classesRes.data?.classes ?? [];

  const [selectedClassId, setSelectedClassId] = React.useState<string>(initialClassId ?? "");
  const [subject, setSubject] = React.useState<string>(initialSubject ? normalizeSubjectOption(initialSubject) : "");
  const [week, setWeek] = React.useState<string>(initialWeek ?? "");
  const [viewMode, setViewMode] = React.useState<"class" | "students">("class");

  React.useEffect(() => {
    if (selectedClassId || classes.length === 0) return;
    const first = classes[0];
    setSelectedClassId(first.classroomId);
    if (!subject) setSubject(normalizeSubjectOption(first.subject));
  }, [classes, selectedClassId, subject]);

  const activeSubject = subject || "math";

  const coverageRes = useResult<ObjectiveCoveragePayload | null>(
    () =>
      selectedClassId
        ? getClassroomObjectiveCoverage({
            classroomId: selectedClassId,
            subject: activeSubject,
            week: week || undefined,
            includeStudents: viewMode === "students",
          })
        : Promise.resolve({ status: "success" as const, data: null }),
    [selectedClassId, activeSubject, week, viewMode],
  );

  const onSelectClass = (nextId: string) => {
    setSelectedClassId(nextId);
    const match = classes.find((c) => c.classroomId === nextId);
    if (match?.subject) setSubject(normalizeSubjectOption(match.subject));
  };

  const payload = coverageRes.status === "success" ? coverageRes.data : null;

  return (
    <div className="space-y-5" data-testid="objective-coverage-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-1 text-base text-muted">{t("subtitle")}</p>
        </div>
        <Link
          href="/teacher/syllabus"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-input border border-default bg-card px-4 text-sm font-extrabold text-muted-strong hover:bg-surface"
        >
          <BookOpen className="size-4" aria-hidden />
          {t("backToCurriculum")}
        </Link>
      </div>

      {classesRes.status === "loading" && <Loading label={tc("states.loading")} />}

      {classesRes.status === "error" && (
        <ErrorState onRetry={classesRes.reload} retryLabel={tc("actions.tryAgain")} />
      )}

      {classesRes.status === "success" && classes.length === 0 && (
        <EmptyState
          variant="compact"
          icon={<Users className="size-7" aria-hidden />}
          title={t("noClassesTitle")}
          body={t("noClassesBody")}
        />
      )}

      {classesRes.status === "success" && classes.length > 0 && (
        <>
          <Card padding="sm" className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1">
              <Label htmlFor="cov-classroom">{t("controls.classroom")}</Label>
              <select
                id="cov-classroom"
                value={selectedClassId}
                onChange={(e) => onSelectClass(e.target.value)}
                data-testid="coverage-classroom-select"
                className="h-10 w-full rounded-input border border-default bg-white px-3 text-sm font-bold text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {classes.map((c) => (
                  <option key={c.classroomId} value={c.classroomId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[160px]">
              <Label htmlFor="cov-subject">{t("controls.subject")}</Label>
              <select
                id="cov-subject"
                value={activeSubject}
                onChange={(e) => setSubject(e.target.value)}
                data-testid="coverage-subject-select"
                className="h-10 w-full rounded-input border border-default bg-white px-3 text-sm font-bold text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {SUBJECT_OPTIONS.map((key) => (
                  <option key={key} value={key}>
                    {tsn(key)}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[160px]">
              <Label htmlFor="cov-week">{t("controls.week")}</Label>
              <input
                id="cov-week"
                type="date"
                value={week}
                onChange={(e) => setWeek(e.target.value)}
                data-testid="coverage-week-input"
                className="h-10 w-full rounded-input border border-default bg-white px-3 text-sm font-bold text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="flex items-center gap-1.5" role="group" aria-label={t("controls.viewMode")}>
              <Button
                size="sm"
                shape="rounded"
                variant={viewMode === "class" ? "primary" : "secondary"}
                aria-pressed={viewMode === "class"}
                data-testid="coverage-view-class"
                leftIcon={<BarChart3 className="size-4" aria-hidden />}
                onClick={() => setViewMode("class")}
              >
                {t("controls.byClass")}
              </Button>
              <Button
                size="sm"
                shape="rounded"
                variant={viewMode === "students" ? "primary" : "secondary"}
                aria-pressed={viewMode === "students"}
                data-testid="coverage-view-students"
                leftIcon={<Users className="size-4" aria-hidden />}
                onClick={() => setViewMode("students")}
              >
                {t("controls.byStudent")}
              </Button>
            </div>
          </Card>

          {coverageRes.status === "loading" && <Loading label={tc("states.loading")} />}

          {coverageRes.status === "error" && (
            <ErrorState onRetry={coverageRes.reload} retryLabel={tc("actions.tryAgain")} />
          )}

          {payload && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-muted-strong">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    {t("weekWindow", {
                      start: formatDate(payload.week.start),
                      end: formatDate(payload.week.end),
                    })}
                  </span>
                  {payload.objectiveSource && (
                    <Badge tone="teal" dot>
                      {payload.objectiveSource === "weekly_plan"
                        ? t("source.weeklyPlan")
                        : t("source.syllabusUnit")}
                    </Badge>
                  )}
                </div>
                {viewMode === "class" && (
                  <span data-testid="class-privacy-note" className="text-muted">
                    {t("privacyClassNote")}
                  </span>
                )}
              </div>

              {payload.objectives.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={<BookOpen className="size-7" aria-hidden />}
                  title={t("noObjectiveTitle")}
                  body={t("noObjectiveBody")}
                  action={
                    <Link
                      href="/teacher/syllabus"
                      className="inline-flex min-h-[40px] items-center rounded-input bg-primary px-4 text-sm font-extrabold text-white"
                    >
                      {t("manageCurriculumCta")}
                    </Link>
                  }
                />
              ) : (
                <>
                  {/* Class-level counts summary — strictly counts only, no student IDs or delivery bands */}
                  <section
                    aria-label={t("classSummaryTitle")}
                    data-testid="coverage-class-summary"
                    className="grid gap-3 md:grid-cols-2"
                  >
                    {payload.objectives.map((obj) => (
                      <Card key={obj.objectiveKey} padding="sm" className="flex flex-col gap-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h2 className="min-w-0 flex-1 font-heading text-base font-bold text-ink">
                            {obj.text}
                          </h2>
                          <Badge tone={obj.steering ? "success" : "warning"} dot>
                            {obj.steering ? t("steeringActive") : t("steeringPracticeOnly")}
                          </Badge>
                        </div>

                        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {COVERAGE_STATES.map((stateKey) => (
                            <div
                              key={stateKey}
                              data-coverage-count={stateKey}
                              className="rounded-input border border-default bg-surface/50 px-3 py-2"
                            >
                              <dt className="text-xs font-bold text-muted-strong">
                                {t(`states.${stateKey}`)}
                              </dt>
                              <dd className="mt-1 font-heading text-xl font-bold text-ink">
                                {obj.counts[stateKey]}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </Card>
                    ))}
                  </section>

                  {/* Per-child matrix — shown ONLY when teacher selected By student and server returned student rows */}
                  {viewMode === "students" && payload.studentRowsVisible && payload.students && (
                    <Card padding="sm" as="section" aria-label={t("studentMatrixTitle")} data-testid="coverage-student-matrix">
                      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                        <h2 className="font-heading text-base font-bold text-ink">{t("studentMatrixTitle")}</h2>
                        <p className="text-xs text-muted">{t("privacyStudentNote")}</p>
                      </div>
                      {payload.students.length === 0 ? (
                        <p className="py-4 text-sm text-muted">{t("noStudentsBody")}</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-default text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                                <th scope="col" className="py-2 pr-4">{t("columns.student")}</th>
                                {payload.objectives.map((obj) => (
                                  <th key={obj.objectiveKey} scope="col" className="px-3 py-2">
                                    {obj.text}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-default">
                              {payload.students.map((student) => {
                                const byKey = new Map<string, ObjectiveCoverageCell>(
                                  student.cells.map((c) => [c.objectiveKey, c]),
                                );
                                return (
                                  <tr key={student.learnerId} data-testid={`student-row-${student.learnerId}`}>
                                    <th scope="row" className="py-3 pr-4 align-top font-bold text-ink">
                                      {student.displayName}
                                    </th>
                                    {payload.objectives.map((obj) => {
                                      const cell = byKey.get(obj.objectiveKey);
                                      if (!cell) {
                                        return (
                                          <td key={obj.objectiveKey} className="px-3 py-3 align-top text-xs text-muted">
                                            —
                                          </td>
                                        );
                                      }
                                      const band = visibleDeliveryBand(cell);
                                      return (
                                        <td
                                          key={obj.objectiveKey}
                                          data-testid={`cell-${student.learnerId}-${obj.objectiveKey}`}
                                          data-coverage-state={cell.state}
                                          className="px-3 py-3 align-top"
                                        >
                                          <div className="flex flex-col items-start gap-1.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <Badge tone={stateTone(cell.state)} dot>
                                                {t(`states.${cell.state}`)}
                                              </Badge>
                                              {cell.inProgress && (
                                                <Badge tone="neutral">{t("inProgress")}</Badge>
                                              )}
                                            </div>
                                            {band && (
                                              <span
                                                data-testid={`delivery-band-${student.learnerId}-${obj.objectiveKey}`}
                                                className="text-xs font-bold text-blue-800"
                                              >
                                                {t("deliveryBandLabel", { band })}
                                              </span>
                                            )}
                                            {cell.learning && (
                                              <div
                                                data-testid={`learning-${student.learnerId}-${obj.objectiveKey}`}
                                                className="flex flex-wrap items-center gap-1.5 text-xs"
                                              >
                                                <Badge tone={learningTone(cell.learning.learningStatus)} dot>
                                                  {t(`learning.${cell.learning.learningStatus}`)}
                                                </Badge>
                                                <span className="text-muted-strong">
                                                  {t("learning.evidenceCount", {
                                                    independent: cell.learning.independentCorrect,
                                                    attempts: cell.learning.gradedAttempts,
                                                  })}
                                                </span>
                                              </div>
                                            )}
                                          </div>
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </Card>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
