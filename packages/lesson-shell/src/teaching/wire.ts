/**
 * worked-model/v1 — the client-safe block a compiled teaching step carries.
 *
 * Additive and optional on `Step`: a client that does not render it still
 * receives the step's legacy `visual` (bars) plus its `chunks`, which are the
 * same beats as reviewed text — compatible instruction, never an unknown
 * scene rendered as a generic acknowledgement. A client that does render it
 * draws each beat's semantic state in the realization's art and steps through
 * the beats with Back / Next / Replay, captions in sync with narration.
 *
 * Contains NO assessment key: demonstration beats are public by design, and
 * a `stimulus` block only carries unlabeled pictures.
 */
import { z } from "zod";

export const wireStateSchema = z.object({
  shape: z.enum(["bar", "circle"]),
  /** Relative part sizes summing to 1; null = an uncut whole. */
  parts: z.array(z.number().positive()).nullable(),
  shaded: z.array(z.number().int().min(0)),
  label: z.string().nullable(),
});
export type WireModelState = z.infer<typeof wireStateSchema>;

export const workedModelSchema = z.object({
  schema: z.literal("worked-model/v1"),
  /** "demonstration": ordered reasoning beats. "stimulus": the unlabeled pictures of an item. */
  mode: z.enum(["demonstration", "stimulus"]),
  programId: z.string().min(1),
  programVersion: z.number().int().min(1),
  nodeId: z.string().min(1),
  representation: z.string().min(1),
  skin: z.object({
    contextId: z.string().min(1),
    art: z.enum(["plain", "cargo_panel", "orange", "apple"]),
    wholeNoun: z.string().min(1),
    partNoun: z.string().min(1),
  }),
  beats: z
    .array(
      z.object({
        id: z.string().min(1),
        action: z.string().min(1),
        state: wireStateSchema,
        /** Optional short tag drawn under a stimulus picture ("A", "B"). */
        tag: z.string().max(12).optional(),
        narration: z.string(),
        caption: z.string(),
        why: z.string(),
        staticEquivalent: z.string().min(1),
        focus: z.array(z.string()),
      }),
    )
    .min(1)
    .max(8),
});
export type WorkedModel = z.infer<typeof workedModelSchema>;

/** Public provenance of a compiled teaching lesson (no learner data). */
export const lessonTeachingSchema = z.object({
  schema: z.literal("teaching-program/v1"),
  programId: z.string().min(1),
  programVersion: z.number().int().min(1),
  programDigest: z.string().min(1),
  compilerVersion: z.string().min(1),
  targetSkillId: z.string().min(1),
  realization: z.object({
    contextId: z.string().min(1),
    version: z.number().int().min(1),
    register: z.enum(["early", "child", "teen"]),
    quiet: z.boolean(),
    digest: z.string().min(1),
  }),
});
export type LessonTeaching = z.infer<typeof lessonTeachingSchema>;
