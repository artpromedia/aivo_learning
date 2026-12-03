/**
 * Live lane of lesson:eval (B24): the REAL ai-svc `POST /api/ai/generate`
 * call, request-for-request the shape of
 * src/services/content-generator.ts#generateLessonContent, plus ONE field
 * the eval must declare and production traffic never sends:
 * `traffic_data_class: "synthetic"`. The self-hosted gateway admits
 * internal-eval traffic only under that class (EVALUATION_RUNBOOK.md §10),
 * and an eval that let its calls be mistaken for learner traffic would be
 * mislabelled evidence. ai-svc (B08) forwards the declared class to the
 * model-serving gateway.
 *
 * Kept in evals/ so the eval harness owns its one extra field without
 * touching the production client; if content-generator's request shape
 * changes, change this file with it.
 */
import type { GenerateFn, GenerateParams, GenerateResult } from "./runner.js";

export const EVAL_TRAFFIC_DATA_CLASS = "synthetic";

export function makeLiveGenerator(env: NodeJS.ProcessEnv = process.env): GenerateFn {
  const aiSvcUrl = env.AI_SVC_URL;
  const token = env.INTERNAL_AI_TOKEN;
  if (!aiSvcUrl || !token) {
    throw new Error("lesson-eval live lane requires AI_SVC_URL and INTERNAL_AI_TOKEN");
  }
  return async (params: GenerateParams): Promise<GenerateResult> => {
    const res = await fetch(`${aiSvcUrl}/api/ai/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Internal-Auth": token },
      body: JSON.stringify({
        subject: params.subject,
        topic: params.topic,
        grade_target: params.gradeTarget,
        delivery_level: params.deliveryLevel,
        functioning_level: params.functioningLevel,
        brain_context: params.brainContext,
        content_type: params.contentType || "LESSON",
        ...(params.currentMastery !== undefined ? { current_mastery: params.currentMastery } : {}),
        ...(params.masteryTrend !== undefined ? { mastery_trend: params.masteryTrend } : {}),
        // C9: the generated-activity plan the result is validated against,
        // and the learner context when the cell carries one. Without the
        // plan ai-svc would write its band default and every cell would fail
        // the activity-contract gate.
        ...(params.activityPlan ? { activity_plan: params.activityPlan } : {}),
        ...(params.learnerContext ? { learner_context: params.learnerContext } : {}),
        ...(params.curriculumContext ? { curriculum_context: params.curriculumContext } : {}),
        traffic_data_class: EVAL_TRAFFIC_DATA_CLASS,
      }),
    });
    if (!res.ok) {
      throw new Error(`ai-svc returned ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as Record<string, unknown>;
    return {
      content: data.content as string,
      model: data.model as string,
      promptTokens: data.prompt_tokens as number,
      completionTokens: data.completion_tokens as number,
      qualityScore: data.quality_score as number,
      qualityGatePassed: data.quality_gate_passed as boolean,
      qualityGateLog: (data.quality_gate_log ?? {}) as Record<string, unknown>,
    };
  };
}
