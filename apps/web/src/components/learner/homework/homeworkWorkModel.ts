import type { HomeworkWorkEnvelope, HomeworkWorkRecord } from "@/lib/contracts/types";

export interface HomeworkWorkDraft {
  selectedChoiceIndex: number | null;
  answerText: string;
  notes: string;
  disposition?: "response" | "skipped";
}

export function buildHomeworkWorkEnvelope(draft: HomeworkWorkDraft): HomeworkWorkEnvelope {
  const parts: Array<Record<string, unknown>> = [];
  if (draft.answerText.length > 0) {
    parts.push({ kind: "typed_step", id: "answer", text: draft.answerText });
  }
  if (draft.notes.length > 0) {
    parts.push({ kind: "typed_step", id: "work-notes", text: draft.notes });
  }
  if (draft.selectedChoiceIndex !== null) {
    parts.push({
      kind: "selection",
      id: "selected-choice",
      surfaceId: "homework-choice",
      ids: [`choice-${draft.selectedChoiceIndex}`],
    });
  }
  return {
    contractVersion: "learner-work/v1",
    disposition: draft.disposition ?? "response",
    ...(draft.disposition === "skipped"
      ? {}
      : { responseMode: draft.selectedChoiceIndex !== null && !draft.answerText && !draft.notes ? "tap" as const : "type" as const }),
    parts,
  };
}

export function homeworkWorkDraftOf(record: HomeworkWorkRecord | undefined, choiceCount: number): HomeworkWorkDraft | null {
  if (!record) return null;
  const draft: HomeworkWorkDraft = { selectedChoiceIndex: null, answerText: "", notes: "" };
  const parts = Array.isArray(record.value?.parts) ? record.value.parts : [];
  for (const value of parts) {
    if (!value || typeof value !== "object") continue;
    const part = value as Record<string, unknown>;
    if (part.kind === "selection" && Array.isArray(part.ids)) {
      const match = part.ids.find((id): id is string => typeof id === "string" && /^choice-\d+$/.test(id));
      if (match) {
        const index = Number(match.slice("choice-".length));
        if (index >= 0 && index < choiceCount) draft.selectedChoiceIndex = index;
      }
    }
    if (part.kind !== "typed_step" && part.kind !== "edit") continue;
    if (typeof part.text !== "string") continue;
    if (part.id === "answer") draft.answerText = part.text;
    else if (part.id === "work-notes") draft.notes = part.text;
    else draft.notes = draft.notes ? `${draft.notes}\n${part.text}` : part.text;
  }
  return draft;
}

export function homeworkWorkStepText(record: HomeworkWorkRecord | undefined, stepId: string): string {
  const parts = record?.value?.parts;
  if (!Array.isArray(parts)) return "";
  const part = parts.find((value) => value && typeof value === "object" && (value as Record<string, unknown>).id === stepId) as Record<string, unknown> | undefined;
  if (typeof part?.text === "string") return part.text;
  const interpretation = part?.interpretation as Record<string, unknown> | undefined;
  return part?.kind === "artifact" && interpretation?.status === "confirmed" && typeof interpretation.text === "string"
    ? interpretation.text
    : "";
}
