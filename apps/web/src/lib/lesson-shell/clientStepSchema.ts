import { sceneBandActivitySchema, sceneSpecSchema } from "@aivo/content-pack";
import { choiceSchema, stepSchema } from "@aivo/lesson-shell";
import { z } from "zod";
import { servedSurfaceIdSchema } from "@/lib/tutor-stage/surfaceScoring";

const clientAnswer = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("choice"), options: z.array(z.union([z.number(), z.string()])).min(2), question: z.string().optional(), reduced: z.array(z.number().int().nonnegative()).optional() }).strict(),
  z.object({ kind: z.literal("count") }).strict(),
  z.object({ kind: z.literal("placement") }).strict(),
  z.object({ kind: z.literal("echo"), pattern: z.array(z.number().int().nonnegative()).min(1) }).strict(),
  z.object({ kind: z.literal("range"), target: z.number().finite() }).strict(),
  z.object({ kind: z.literal("values") }).strict(),
  z.object({ kind: z.literal("goal") }).strict(),
  z.object({ kind: z.literal("none") }).strict(),
]);
const coordplot = z.object({ kind: z.literal("coordplot"), given: z.array(z.tuple([z.number(), z.number()])).min(3) }).strict();
const clientBandActivity = z.union([coordplot, sceneBandActivitySchema.options[0], sceneBandActivitySchema.options[1], sceneBandActivitySchema.options[2], sceneBandActivitySchema.options[4], sceneBandActivitySchema.options[5]]);
const clientScene = sceneSpecSchema.innerType().omit({ win: true, nudge: true, another: true }).extend({
  answer: clientAnswer,
  bandActivity: clientBandActivity.optional(),
}).strict().superRefine((scene, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  const hero = (scene.manipulatives?.length ?? 0) > 0 && !!scene.container;
  const explicit = (scene.sources?.length ?? 0) > 0 && (scene.zones?.length ?? 0) > 0;
  if ((scene.primitive === "manipulate" || scene.primitive === "order") && !scene.bandActivity) {
    if (!hero && !explicit) issue("scene needs manipulatives and container, sources and zones, or a band activity");
    if (hero && scene.container && (scene.manipulatives ?? []).reduce((sum, group) => sum + group.count, 0) > scene.container.slots) issue("container capacity exceeded");
    if (explicit && scene.zones) {
      const capacity = scene.zones.reduce((sum, zone) => sum + (zone.capacity ?? 1), 0);
      const placeable = (scene.sources ?? []).filter((source) => source.category !== "x" && scene.zones!.some((zone) => zone.accepts === "*" || zone.accepts === source.category)).length;
      if (placeable > capacity) issue("zone capacity exceeded");
    }
  }
  if (scene.answer.kind === "placement" && !hero && !explicit) issue("placement answer needs targets");
  if (scene.primitive === "speak" && !scene.speech) issue("speak scene needs speech");
  if (scene.primitive === "pads" && scene.answer.kind !== "echo" && scene.answer.kind !== "none") issue("pads scene needs echo or none");
  if (scene.answer.kind === "goal" && scene.primitive !== "code") issue("goal answer needs code");
});

export const clientStepSchema = stepSchema.omit({ answer: true, masteryDelta: true, hints: true, anotherWay: true, feedbackRight: true }).extend({
  servedSurfaceId: servedSurfaceIdSchema.optional(),
  surfaceId: z.string().min(1).optional(),
  choices: z.array(choiceSchema.omit({ correct: true }).strict()).optional(),
  subjects: z.array(choiceSchema.omit({ correct: true }).strict()).optional(),
  scene: clientScene.optional(),
  hintCount: z.number().int().nonnegative().optional(),
  hasAnotherWay: z.boolean().optional(),
}).strict();
