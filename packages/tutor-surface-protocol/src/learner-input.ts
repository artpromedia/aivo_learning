import { z } from "zod";

const id = z.string().min(1).max(160).regex(/^[A-Za-z0-9_.:-]+$/);
const label = z.string().min(1).max(400).refine((s) => !/<\/?[a-z!]|javascript:/i.test(s));
const unit = z.number().finite().min(0).max(1);
export const SpatialObjectIdSchema = id.brand<"SpatialObjectId">();
export const SpatialTargetIdSchema = id.brand<"SpatialTargetId">();
export const SpatialOperationIdSchema = id.brand<"SpatialOperationId">();
export const StagePointSchema = z.object({ x: unit, y: unit, tMs: z.number().finite().nonnegative(), pressure: unit.optional() }).strict();
export const InputPointerSchema = z.enum(["pen", "touch", "mouse", "unknown"]);
export const SpatialMoveSchema = z.object({
  operationId: SpatialOperationIdSchema, objectId: SpatialObjectIdSchema, targetId: SpatialTargetIdSchema,
  method: z.enum(["drag", "select-place", "keyboard", "switch", "accessibility"]),
}).strict();
export const InkDraftSchema = z.object({
  draftVersion: z.literal(1), answerRegionId: id.optional(),
  strokes: z.array(z.object({ strokeId: id, pointer: InputPointerSchema, points: z.array(StagePointSchema).max(512).superRefine((points, ctx) => {
    if (points.some((p, i) => i > 0 && p.tMs < points[i - 1].tMs)) ctx.addIssue({ code: "custom", message: "timestamps must be monotonic" });
  }) }).strict()).max(128),
}).strict().superRefine((draft, ctx) => {
  if (new TextEncoder().encode(JSON.stringify(draft)).length > 262144) ctx.addIssue({ code: "custom", message: "draft exceeds work budget" });
  if (new Set(draft.strokes.map((s) => s.strokeId)).size !== draft.strokes.length) ctx.addIssue({ code: "custom", message: "duplicate stroke" });
});
const anchor = z.object({ x: unit, y: unit }).strict();
const fraction = z.object({ numerator: z.number().int().min(0).max(100), denominator: z.number().int().min(1).max(100) }).strict();
export const SpatialSceneSchema = z.object({
  version: z.literal(1), sceneId: id, representation: z.enum(["fraction-bar", "regrouping", "prism_faces", "sequence_board"]),
  name: label, description: label, modelText: label,
  gradeBand: z.enum(["early", "primary", "secondary"]),
  acceptedModalities: z.array(z.enum(["drag", "select-place", "keyboard", "switch", "accessibility", "type", "ink"])).min(1).max(7),
  answer: z.object({ regionId: id, label, format: z.enum(["number", "text"]), maxLength: z.number().int().min(1).max(400) }).strict().optional(),
  objects: z.array(z.object({ id: SpatialObjectIdSchema, label, description: label, home: anchor, targetClass: id, fraction: fraction.optional(), placeValue: z.number().int().min(1).max(1000).optional() }).strict()).min(1).max(32),
  targets: z.array(z.object({ id: SpatialTargetIdSchema, label, description: label, targetClass: id, x: unit, y: unit, width: unit.positive(), height: unit.positive(), fraction: fraction.optional(), placeValue: z.number().int().min(1).max(1000).optional() }).strict()).min(1).max(32),
  rawInkPersistence: z.literal("memory-only"),
}).strict().superRefine((scene, ctx) => {
  const ids = [...scene.objects.map((o) => o.id), ...scene.targets.map((t) => t.id)];
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "IDs must be unique" });
  if (scene.targets.some((t) => t.x + t.width > 1.00001 || t.y + t.height > 1.00001)) ctx.addIssue({ code: "custom", message: "target outside work area" });
  if (!scene.acceptedModalities.includes("select-place") || !scene.acceptedModalities.includes("accessibility")) ctx.addIssue({ code: "custom", message: "accessible placement required" });
});
export type InputPointer = z.infer<typeof InputPointerSchema>;
export type StagePoint = z.infer<typeof StagePointSchema>;
export type InkDraft = z.infer<typeof InkDraftSchema>;
export type SpatialMove = z.infer<typeof SpatialMoveSchema>;
export type SpatialScene = z.infer<typeof SpatialSceneSchema>;
export type InkInterpretation = { kind: "candidate"; answerText: string; confidence: number; source: "verified-recognizer" } | { kind: "needs_confirmation"; reason: "unclear" | "unavailable" | "unsupported" };
