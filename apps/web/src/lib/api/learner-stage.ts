import { apiUrl, authHeaders } from "./wire/base";

export interface LearnerStageConfig {
  learnerStageV1: boolean;
  learnerExperienceV2: boolean;
}

const FAIL_CLOSED_CONFIG: LearnerStageConfig = {
  learnerStageV1: false,
  learnerExperienceV2: false,
};

/**
 * D7-B1: Read server-resolved tenant flags (`learnerStageV1`,
 * `learnerExperienceV2`) from `GET /api/learner/stage-config` (`no-store`).
 * Always fails closed to `false` on any error or non-boolean value.
 */
export async function getLearnerStageConfig(): Promise<LearnerStageConfig> {
  try {
    const response = await fetch(apiUrl("/api/learner/stage-config"), {
      headers: authHeaders(),
      cache: "no-store",
    });
    if (!response.ok) return FAIL_CLOSED_CONFIG;
    const body = (await response.json()) as {
      learnerStageV1?: unknown;
      learnerExperienceV2?: unknown;
    } | null;
    if (!body || typeof body !== "object") return FAIL_CLOSED_CONFIG;
    return {
      learnerStageV1: body.learnerStageV1 === true,
      learnerExperienceV2: body.learnerExperienceV2 === true,
    };
  } catch {
    return FAIL_CLOSED_CONFIG;
  }
}

export async function getLearnerStageEnabled(): Promise<boolean> {
  return (await getLearnerStageConfig()).learnerStageV1;
}

export async function getLearnerExperienceV2Enabled(): Promise<boolean> {
  return (await getLearnerStageConfig()).learnerExperienceV2;
}

