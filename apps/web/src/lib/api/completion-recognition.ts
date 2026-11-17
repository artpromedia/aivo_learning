import { LearnerRecognitionProjectionSchema, StampDtoSchema, type LearnerRecognitionProjection, type SendStamp, type StampDto } from "@aivo/tutor-surface-protocol";
import type { Result } from "@/lib/contracts/types";
import { z } from "zod";
import { jsonCall } from "./lesson-shell";

export async function getCompletionRecognition(sessionId: string): Promise<Result<LearnerRecognitionProjection>> {
  const result = await jsonCall<unknown>(`/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/recognition`, undefined, undefined, "RECOGNITION");
  if (result.status !== "success") return result as Result<LearnerRecognitionProjection>;
  const parsed = LearnerRecognitionProjectionSchema.safeParse(result.data);
  return parsed.success && parsed.data.receipt.sessionId === sessionId ? { status: "success", data: parsed.data }
    : { status: "error", error: { code: "INVALID_RECOGNITION", message: "Invalid recognition response" } };
}

export interface StampTarget { completionId: string; sessionId: string; grantedAt: string; alreadySent: boolean }
const targetsSchema = z.object({ learnerId: z.string(), targets: z.array(z.object({ completionId: z.string().uuid(), sessionId: z.string(), grantedAt: z.string().datetime(), alreadySent: z.boolean() }).strict()) }).strict();
export async function getStampTargets(learnerId: string): Promise<Result<{ learnerId: string; targets: StampTarget[] }>> {
  const result = await jsonCall<unknown>(`/api/bff/family/api/family/learners/${encodeURIComponent(learnerId)}/recognition/stamp-targets`, undefined, undefined, "STAMPS");
  if (result.status !== "success") return result as Result<{ learnerId: string; targets: StampTarget[] }>;
  const parsed = targetsSchema.safeParse(result.data);
  return parsed.success && parsed.data.learnerId === learnerId ? { status: "success", data: parsed.data }
    : { status: "error", error: { code: "INVALID_STAMP_TARGETS", message: "Invalid stamp targets response" } };
}
export async function sendRecognitionStamp(learnerId: string, command: SendStamp): Promise<Result<StampDto>> {
  const result = await jsonCall<unknown>(`/api/bff/family/api/family/learners/${encodeURIComponent(learnerId)}/recognition/stamps`, command, "POST", "STAMPS");
  if (result.status !== "success") return result as Result<StampDto>;
  const parsed = StampDtoSchema.safeParse(result.data);
  return parsed.success && parsed.data.completionId === command.completionId ? { status: "success", data: parsed.data }
    : { status: "error", error: { code: "INVALID_STAMP", message: "Invalid stamp response" } };
}
