/** Assessment-svc owns these records; clients never supply scores or claims. */
export interface SubjectEntryDiagnostic {
  version: "subject-entry/1";
  attemptId: string;
  subject: string;
  status: "IN_PROGRESS" | "COMPLETED";
  construct: string;
  prompt: string;
  objective: string;
  evidenceKind: "direct_task_performance" | "adult_report";
  responseMode: "text_or_partner_transcription";
  accommodationRule: string;
  rubric: string[];
  measurement: "not_assessed" | "provisional";
  uncertainty: "unquantified";
  pendingReview: boolean;
  boundedInstruction: true;
  exactGradeEquivalent: null;
}
