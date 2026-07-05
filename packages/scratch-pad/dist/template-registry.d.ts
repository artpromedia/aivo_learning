/**
 * Scratch pad template registry — reusable canvas backgrounds/guides.
 *
 * Templates define background, guides, snapping, allowed tools, subject
 * usage, accessibility flags, and export/recognition defaults. Adaptation
 * (line spacing, guide thickness, contrast) is applied on top of these base
 * definitions by resolveAdaptation() — templates hold learner-neutral bases.
 */
import type { ScratchPadTemplate, ScratchPadTemplateDefinition } from "./types.js";
export declare const SCRATCH_PAD_TEMPLATES: Record<ScratchPadTemplate, ScratchPadTemplateDefinition>;
export declare const ALL_SCRATCH_PAD_TEMPLATES: ScratchPadTemplate[];
export declare function getTemplateDefinition(template: ScratchPadTemplate): ScratchPadTemplateDefinition;
export interface TemplateRegistryIssue {
    template: string;
    code: string;
    detail: string;
}
export declare function validateTemplateRegistry(): TemplateRegistryIssue[];
//# sourceMappingURL=template-registry.d.ts.map