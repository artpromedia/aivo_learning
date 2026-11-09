import "server-only";
import { z } from "zod";
import { svcJsonMeta } from "./server";
import {
  tutorCertificationSchema,
  tutorCoverageSchema,
  type TutorEvidenceRead,
} from "./tutor-release-evidence";

async function readTutorEvidence<T>(
  path: string,
  schema: z.ZodType<T>,
  empty: (data: T) => boolean,
): Promise<TutorEvidenceRead<T>> {
  const provenance = {
    source: `tutor-svc · ${path}`,
    readAt: new Date().toISOString(),
  };
  try {
    const result = await svcJsonMeta("tutor", path);
    if (!result.ok) {
      const reason = result.reason;
      const state =
        reason === "http_401" || reason === "no_session"
          ? "unauthorized"
          : reason === "forbidden" || reason === "http_403"
            ? "permission_limited"
            : reason === "http_404" ||
                reason === "http_501" ||
                reason === "unconfigured"
              ? "unavailable"
              : "unreadable";
      return {
        ...provenance,
        state,
        data: null,
        reasonCode: reason,
        retryable: state === "unreadable",
      };
    }
    const parsed = schema.safeParse(result.body);
    if (!parsed.success)
      return {
        ...provenance,
        state: "unreadable",
        data: null,
        reasonCode: "invalid_response",
        retryable: true,
      };
    return {
      ...provenance,
      state: empty(parsed.data) ? "empty" : "ok",
      data: parsed.data,
    };
  } catch {
    return {
      ...provenance,
      state: "unreadable",
      data: null,
      reasonCode: "network",
      retryable: true,
    };
  }
}

export function readTutorCertification() {
  return readTutorEvidence(
    "/api/tutors/certification-state",
    tutorCertificationSchema,
    () => false,
  );
}
export function readTutorCoverage() {
  return readTutorEvidence(
    "/api/tutors/coverage-matrix",
    tutorCoverageSchema,
    (data) => data.cells.length === 0,
  );
}
