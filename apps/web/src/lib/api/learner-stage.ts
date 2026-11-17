import { apiUrl, authHeaders } from "./wire/base";

export async function getLearnerStageEnabled(): Promise<boolean> {
  try {
    const response = await fetch(apiUrl("/api/learner/stage-config"), { headers: authHeaders(), cache: "no-store" });
    if (!response.ok) return false;
    const body = await response.json() as { learnerStageV1?: boolean };
    return body.learnerStageV1 === true;
  } catch { return false; }
}
