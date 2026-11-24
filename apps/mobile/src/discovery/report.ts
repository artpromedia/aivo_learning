import type {
  DiscoveryEvidenceReport,
  DiscoveryResultsReport,
  DiscoveryReviewContext,
} from "@aivo/aivo-intelligence-contracts";
type Printable = DiscoveryEvidenceReport | DiscoveryResultsReport;
type Translate = (key: string, values?: Record<string, string | number>) => string;
/** Row status → its label key in the mobileDiscovery.review overlay group. */
export const resultStatus = {
  measured_point: "statusMeasuredPoint",
  measured_range: "statusMeasuredRange",
  instructional_start: "statusInstructionalStart",
  provisional: "statusProvisional",
  observed: "statusObserved",
  insufficient: "statusInsufficient",
  pending: "statusPending",
  not_assessed: "statusNotAssessed",
} as const;
export function reportMatches(
  report: Printable,
  learnerId: string,
  sessionId?: string,
) {
  return (
    report.learnerId === learnerId &&
    (!sessionId || report.sessionId === sessionId)
  );
}
/** Child-scoped, report-only document. Preserve Unicode, every strand and the
 * evidence limitations. `t` is bound to the `mobileDiscovery.review` group, so
 * the shared document reads in the viewer's locale. */
export function reportText(
  t: Translate,
  report: Printable,
  context?: DiscoveryReviewContext,
): string {
  return [
    t("shareHeader"),
    report.learnerName,
    t("shareEnrolledGrade", { grade: report.enrolledGrade }),
    t("shareAssessmentDate", { date: report.completedAt }),
    report.profileVersion == null
      ? t("shareEvidenceOnly")
      : t("shareProfileVersion", { version: report.profileVersion }),
    ...report.rows.flatMap((row) => [
      "",
      row.domain + " · " + row.strand,
      t(resultStatus[row.status]) + ": " + row.result,
      t("shareEvidence", { value: row.evidence }),
      t("shareConfidence", { value: row.confidence }),
      t("shareNextStep", { value: row.nextStep }),
      ...(row.measurement
        ? [
            t("shareMeasurementScale", {
              key: row.measurement.scaleKey,
              version: row.measurement.scaleVersion,
            }),
          ]
        : []),
      ...(row.sourceRefs.length
        ? [t("shareSources", { value: row.sourceRefs.join(", ") })]
        : []),
    ]),
    ...(context?.fields.length
      ? [
          "",
          t("shareReportedInformation"),
          ...context.fields.map(
            (row) => row.field + ": " + row.value + " (" + row.source + ")",
          ),
        ]
      : []),
    ...(context?.conflicts.length
      ? [
          "",
          t("differentReports"),
          ...context.conflicts.flatMap((row) => [
            row.field,
            ...row.values.map((pair) => pair.source + ": " + pair.value),
          ]),
        ]
      : []),
    ...(report.supports.length
      ? ["", t("learningSupports"), ...report.supports]
      : []),
  ].join("\n");
}
