import { apiUrl, authHeaders } from "./wire/base";

export async function readLearnerStageEnabled(): Promise<boolean | null> {
  try {
    const response = await fetch(apiUrl("/api/learner/stage-config"), {
      headers: authHeaders(),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { learnerStageV1?: unknown };
    if (typeof body?.learnerStageV1 !== "boolean") return null;
    return body.learnerStageV1;
  } catch {
    return null;
  }
}

export async function getLearnerStageEnabled(): Promise<boolean> {
  return (await readLearnerStageEnabled()) === true;
}
