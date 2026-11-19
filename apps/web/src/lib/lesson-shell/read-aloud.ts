import type { ClientStep } from "@aivo/lesson-shell/client";

export type ReadAloudScope = "directions" | "stimulus" | "choices";
export type ReadAloudOptions = { lang?: string; scope?: ReadAloudScope };

export function stageReadAloudScope(
  step: Pick<ClientStep, "readAloud" | "readAloudScope"> | null | undefined,
  text: string,
): ReadAloudScope {
  return step?.readAloudScope === "directions_only" && step.readAloud?.trim() === text.trim()
    ? "directions"
    : "stimulus";
}

export function stepReadAloud(
  step: Pick<ClientStep, "readAloud" | "readAloudScope">,
  prompt: string,
  repeat = false,
  automatic = false,
): { text: string; scope: ReadAloudScope } | null {
  const script = step.readAloud?.trim();
  if (step.readAloudScope === "directions_only") {
    if (script) return { text: script, scope: "directions" };
    if (automatic) return null;
    return prompt.trim() ? { text: prompt, scope: "stimulus" } : null;
  }
  const text = repeat && script && script !== prompt && prompt.trim() ? `${prompt}. ${script}` : script || prompt;
  return text.trim() ? { text, scope: "stimulus" } : null;
}
