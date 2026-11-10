export const COMPOSER_EFFECTS = ["improves_meaning", "form_only", "changes_voice", "breaks_register", "missing_transition", "drops_attribution", "off_purpose", "adds_unsupported_claim"] as const;
export const COMPOSER_MISCONCEPTIONS = ["form_fix_as_meaning", "overwrites_voice", "register_mismatch", "missing_transition", "unattributed_source", "off_purpose", "unsupported_claim"] as const;
export type ComposerEffect = typeof COMPOSER_EFFECTS[number];
export type ComposerMisconception = typeof COMPOSER_MISCONCEPTIONS[number];
export interface ComposerSpan { start: number; end: number; text: string }
export interface ComposerChoice { effect: ComposerEffect; goal: string; span: ComposerSpan; replacement: string; reason: string }
export interface ComposerSource {
  id: string;
  plan: { purpose: string; audience: string; register: string; voice: string; goal: string };
  draft: string;
  meaning: { span: ComposerSpan; replacement: string; reason: string };
  form: { before: string; after: string; reason: string };
  sources: { label: string; excerpt: string }[];
}
export type ComposerStage = "plan" | "meaning" | "form";
export function composerPlanning(source: ComposerSource): string { return `I plan this fictional model for ${source.plan.audience}. Purpose: ${source.plan.purpose}. I will ${source.plan.goal} I will keep the writer's ${source.plan.voice} voice and ${source.plan.register} register, revise one meaning-related span, then correct form separately.`; }
export function composerSpan(draft: string, text: string): ComposerSpan { const start = draft.indexOf(text); return { start, end: start + text.length, text }; }
export function composerRevise(draft: string, span: ComposerSpan, replacement: string): string | null {
  if (!span.text || !replacement || !Number.isInteger(span.start) || !Number.isInteger(span.end) || span.start < 0 || span.end <= span.start || span.end > draft.length || draft.slice(span.start, span.end) !== span.text || [draft, span.text, replacement].some(s => s !== s.normalize("NFC"))) return null;
  return draft.slice(0, span.start) + replacement + draft.slice(span.end);
}
export function composerSatisfies(source: ComposerSource, choice: ComposerChoice): boolean {
  return choice.effect === "improves_meaning" && choice.goal === source.plan.goal && JSON.stringify(choice.span) === JSON.stringify(source.meaning.span) && choice.replacement === source.meaning.replacement && composerRevise(source.draft, choice.span, choice.replacement) !== null;
}
export function composerLabel(choice: ComposerChoice): string { return `${choice.span.text} → ${choice.replacement}`; }
export function composerMisconception(effect: ComposerEffect): ComposerMisconception {
  return ({ improves_meaning: "off_purpose", form_only: "form_fix_as_meaning", changes_voice: "overwrites_voice", breaks_register: "register_mismatch", missing_transition: "missing_transition", drops_attribution: "unattributed_source", off_purpose: "off_purpose", adds_unsupported_claim: "unsupported_claim" } as const)[effect];
}
const effectLabels: Record<ComposerEffect, string> = { improves_meaning: "This revision improves the intended meaning.", form_only: "This is a form correction, not the requested meaning revision.", changes_voice: "This revision overwrites the model writer's voice.", breaks_register: "This revision does not fit the planned audience and register.", missing_transition: "This revision loses the connection between ideas.", drops_attribution: "This revision removes needed attribution to a fictional source.", off_purpose: "This revision does not serve the planned purpose.", adds_unsupported_claim: "This revision adds a claim not supported by the fictional evidence." };
export function composerDisplay(source: ComposerSource, choice?: ComposerChoice, stage: ComposerStage = "plan") {
  const meaningDraft = choice ? composerRevise(source.draft, choice.span, choice.replacement) ?? "" : "";
  const form = stage === "form" && !!choice && composerSatisfies(source, choice);
  return {
    notice: "Fictional authored model draft — not AI-written learner text and not your writing. Form errors are intentional. Choices rehearse revision; they do not assess independent writing.",
    plan: [`Purpose: ${source.plan.purpose}`, `Audience: ${source.plan.audience}`, `Register: ${source.plan.register}`, `Writer's voice: ${source.plan.voice}`, `Meaning goal: ${source.plan.goal}`],
    original: source.draft,
    meaningTitle: "Meaning revision: change one message-related detail for the plan while preserving the model writer's voice.",
    from: choice?.span.text ?? source.meaning.span.text, to: choice?.replacement ?? "", selection: choice ? composerLabel(choice) : "", effect: choice ? effectLabels[choice.effect] : "", reason: choice?.reason ?? "", meaningDraft,
    formTitle: form ? "Separate form correction: repair only the marked spelling or punctuation after the meaning revision; keep the revised message." : "",
    formBefore: form ? source.form.before : "", formAfter: form ? source.form.after : "", formReason: form ? source.form.reason : "",
    finalDraft: form ? composerRevise(meaningDraft, composerSpan(meaningDraft, source.form.before), source.form.after) ?? "" : "",
    sources: source.sources.map(s => ({ label: s.label, excerpt: s.excerpt })),
  };
}
