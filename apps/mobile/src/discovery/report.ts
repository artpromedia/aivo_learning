import type {
  DiscoveryEvidenceReport,
  DiscoveryResultsReport,
  DiscoveryReviewContext,
} from "@aivo/aivo-intelligence-contracts";
type Printable = DiscoveryEvidenceReport | DiscoveryResultsReport;
export const resultStatus = {
  measured_point: "Measured level",
  measured_range: "Measured range",
  instructional_start: "Instructional starting point",
  provisional: "Provisional",
  observed: "Observation",
  insufficient: "More evidence needed",
  pending: "Pending",
  not_assessed: "Not assessed",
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
/** Child-scoped, report-only document. Preserve Unicode, every strand and the evidence limitations. */
export function reportText(
  report: Printable,
  context?: DiscoveryReviewContext,
): string {
  return [
    "Aivo Learning · Discovery results",
    report.learnerName,
    "Enrolled grade: " + report.enrolledGrade,
    "Assessment date: " + report.completedAt,
    report.profileVersion == null
      ? "Evidence only · awaiting more observations"
      : "Profile version: " + report.profileVersion,
    ...report.rows.flatMap((row) => [
      "",
      row.domain + " · " + row.strand,
      resultStatus[row.status] + ": " + row.result,
      "Evidence: " + row.evidence,
      "Confidence: " + row.confidence,
      "Next step: " + row.nextStep,
      ...(row.measurement
        ? [
            "Measurement scale: " +
              row.measurement.scaleKey +
              ", version " +
              row.measurement.scaleVersion,
          ]
        : []),
      ...(row.sourceRefs.length
        ? ["Sources: " + row.sourceRefs.join(", ")]
        : []),
    ]),
    ...(context?.fields.length
      ? [
          "",
          "Reported information",
          ...context.fields.map(
            (row) => row.field + ": " + row.value + " (" + row.source + ")",
          ),
        ]
      : []),
    ...(context?.conflicts.length
      ? [
          "",
          "Different reports",
          ...context.conflicts.flatMap((row) => [
            row.field,
            ...row.values.map((pair) => pair.source + ": " + pair.value),
          ]),
        ]
      : []),
    ...(report.supports.length ? ["", "Supports", ...report.supports] : []),
  ].join("\n");
}
