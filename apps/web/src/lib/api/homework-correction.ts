import type { HomeworkConfirmationState, Result } from "../contracts/types";
import { viaServiceWrite } from "./wire/transport";

export interface HomeworkCorrection {
  assignmentId: string;
  version: number;
  subject: string;
  tutorSlug: string;
  intakeId: string;
  recognition: Record<string, unknown>;
  provenance: Record<string, unknown>;
  questionsChanged?: string[];
  confirmation?: HomeworkConfirmationState | null;
}

export type HomeworkCorrectionErrorCode =
  | "stale_version"
  | "subject_not_supported_for_upload"
  | "forbidden"
  | "not_found"
  | "unavailable";

export interface HomeworkQuestionCorrectionInput {
  questionIndex?: number | undefined;
  index?: number | undefined;
  text?: string | undefined;
  promptText?: string | undefined;
  choices?: string[] | undefined;
  visualSupports?: string[] | undefined;
}

export interface HomeworkCorrectionInput {
  learnerId: string;
  expectedVersion: number;
  confirmationContract?: "homework-confirmation/1" | undefined;
  subject?: string | undefined;
  questionIndex?: number | undefined;
  questionEdits?: HomeworkQuestionCorrectionInput[] | undefined;
  questionCorrections?: HomeworkQuestionCorrectionInput[] | undefined;
}

const unavailable = <T>(): Promise<Result<T>> => Promise.resolve({
  status: "error",
  error: {
    code: "unavailable",
    message: "Changing the subject of this uploaded page is unavailable.",
    ref: "AIVO-HOMEWORK-CORRECTION-UNAVAILABLE",
  },
});

function objectOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function parseCorrection(value: unknown): HomeworkCorrection | null {
  const outer = objectOf(value);
  const data = objectOf(outer?.data) ?? outer;
  if (
    !data ||
    typeof data.assignmentId !== "string" ||
    typeof data.version !== "number" ||
    !Number.isFinite(data.version) ||
    typeof data.subject !== "string" ||
    typeof data.tutorSlug !== "string" ||
    typeof data.intakeId !== "string"
  ) {
    return null;
  }
  const recognition = objectOf(data.recognition);
  const provenance = objectOf(data.provenance);
  if (!recognition || !provenance) return null;
  return {
    assignmentId: data.assignmentId,
    version: data.version,
    subject: data.subject,
    tutorSlug: data.tutorSlug,
    intakeId: data.intakeId,
    recognition,
    provenance,
    ...(Array.isArray(data.questionsChanged)
      ? { questionsChanged: data.questionsChanged.filter((item): item is string => typeof item === "string") }
      : {}),
    ...(data.confirmation && typeof data.confirmation === "object"
      ? { confirmation: data.confirmation as HomeworkConfirmationState }
      : {}),
  };
}

function codeOf(details: Record<string, unknown> | undefined): string | null {
  if (!details) return null;
  if (typeof details.code === "string") return details.code;
  if (typeof details.error === "string") return details.error;
  const nested = objectOf(details.error);
  return typeof nested?.code === "string" ? nested.code : null;
}

function mapFailure<T>(result: Result<T>): Result<T> {
  if (result.status !== "error" || !result.error) return result;
  const details = result.error.details;
  const wireCode = codeOf(details);
  const code = wireCode === "stale_version" ||
    wireCode === "subject_not_supported_for_upload" ||
    wireCode === "forbidden" ||
    wireCode === "not_found"
    ? wireCode
    : result.error.code === "SVC_403"
      ? "forbidden"
      : result.error.code === "SVC_404"
        ? "unavailable"
        : result.error.code === "NETWORK" ||
          result.error.code === "SERVICE_UNREACHABLE" ||
          result.error.code === "SERVICE_UNCONFIGURED" ||
          result.error.code === "SVC_502" ||
          result.error.code === "SVC_503" ||
          result.error.code === "SVC_504"
          ? "unavailable"
          : null;
  if (!code) return result;
  const normalizedDetails: Record<string, unknown> = { ...(details ?? {}), code };
  if (code === "subject_not_supported_for_upload") {
    const supportedSubjects = Array.isArray(normalizedDetails.supportedSubjects)
      ? normalizedDetails.supportedSubjects.filter((subject): subject is string => typeof subject === "string")
      : [];
    normalizedDetails.supportedSubjects = supportedSubjects;
  }
  return {
    ...result,
    error: { ...result.error, code, details: normalizedDetails },
  };
}

export async function correctHomeworkAssignment(
  assignmentId: string,
  input: HomeworkCorrectionInput,
  idempotencyKey: string,
): Promise<Result<HomeworkCorrection>> {
  const rawEdits = input.questionEdits ?? input.questionCorrections;
  const normalizedEdits = Array.isArray(rawEdits)
    ? rawEdits
        .map((e) => {
          const idx = typeof e.questionIndex === "number" ? e.questionIndex : typeof e.index === "number" ? e.index : -1;
          const text = typeof e.text === "string" ? e.text : typeof e.promptText === "string" ? e.promptText : undefined;
          if (idx < 0) return null;
          return {
            questionIndex: idx,
            ...(text !== undefined ? { text } : {}),
            ...(Array.isArray(e.choices) ? { choices: e.choices } : {}),
            ...(Array.isArray(e.visualSupports) ? { visualSupports: e.visualSupports } : {}),
          };
        })
        .filter((e): e is NonNullable<typeof e> => e !== null)
    : undefined;
  const wireBody: Record<string, unknown> = {
    learnerId: input.learnerId,
    expectedVersion: input.expectedVersion,
    ...(input.confirmationContract ? { confirmationContract: input.confirmationContract } : {}),
    ...(input.subject !== undefined ? { subject: input.subject } : {}),
    ...(input.questionIndex !== undefined ? { questionIndex: input.questionIndex } : {}),
    ...(normalizedEdits !== undefined ? { questionEdits: normalizedEdits, questionCorrections: rawEdits } : {}),
  };
  const response = await viaServiceWrite<unknown, unknown>(
    "tutor",
    `/api/tutors/homework/${encodeURIComponent(assignmentId)}/correction`,
    {
      method: "POST",
      body: wireBody,
      headers: { "Idempotency-Key": idempotencyKey },
    },
    (wire) => wire,
    unavailable<unknown>,
  );
  if (response.status === "success") {
    const correction = parseCorrection(response.data);
    if (correction) return { status: "success", data: correction };
    return {
      status: "error",
      error: {
        code: "SVC_PARSE",
        message: "Homework correction returned an invalid response.",
        ref: "AIVO-HOMEWORK-CORRECTION-PARSE",
      },
    };
  }
  return mapFailure(response) as Result<HomeworkCorrection>;
}
