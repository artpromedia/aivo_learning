export interface CorrectionExplanation {
  incidentId: string;
  learnerId: string;
  affected: boolean;
  status: string;
  summary: string;
  skills: Array<{ outcome: string; before: unknown; after: unknown }>;
  humanReviewPending: boolean;
  asOf: string;
}
