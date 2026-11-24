export function sageCompQuestionId(question: unknown, index: number): string {
  const id = question && typeof question === "object"
    ? (question as { id?: unknown }).id
    : undefined;
  return typeof id === "string" && id ? id : String(index);
}

export function buildSageCompResponse(
  construct: string,
  answers: Record<string, string>,
): { construct: string; answers: Record<string, string> } {
  return { construct, answers };
}
