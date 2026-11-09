/**
 * Teacher will-teach preview API (syllabus-sync S3). family-svc resolves
 * each learner through the SAME canonical brain-svc resolver lessons use,
 * so this preview can never disagree with the runtime. Split module —
 * pages import directly (prod-surface-contract + parity classification).
 */
import type { Result } from "../contracts/types";
import { viaService } from "./wire/transport";

export interface WillTeachResolution {
  deliveryMode: string | null;
  curriculumSource: string | null;
  sourceStatus: string | null;
  curriculumVersionId: string | null;
  framework: string | null;
  unitTitle: string | null;
  objectiveTexts: string[];
  degradationReason: string | null;
  resolutionState: string;
}

export interface WillTeachRow {
  learner: { id: string; name: string; gradeLevel: string | null };
  resolution: WillTeachResolution;
}

export interface WillTeachResponse {
  subject: string;
  on: string;
  generatedAt: string;
  rows: WillTeachRow[];
  /** Learners whose resolution failed — reported, never fabricated. */
  failures: Array<{ learnerId: string; error: string }>;
}

export async function getTeacherWillTeach(
  subject: string,
  on?: string,
): Promise<Result<WillTeachResponse>> {
  const qs = new URLSearchParams({ subject });
  if (on) qs.set("on", on);
  return viaService<WillTeachResponse, WillTeachResponse>(
    "family",
    `/api/teacher/will-teach?${qs.toString()}`,
    (w) => w,
    async () => ({
      status: "error",
      error: {
        code: "FAMILY_SERVICE_UNAVAILABLE",
        message: "The will-teach preview is unavailable right now.",
        ref: "AIVO-WILLTEACH-503",
      },
    }),
  );
}
