import rawPayload from "../data/public_case_study_payload.json";
import { assertPublicPayloadSafety, type PublicCaseStudyPayload } from "./types";

export function getValidatedCaseStudyPayload(): PublicCaseStudyPayload {
  const typed = rawPayload as unknown as PublicCaseStudyPayload;
  assertPublicPayloadSafety(typed);
  return typed;
}
