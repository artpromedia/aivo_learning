/**
 * work-evidence/v1: what a submission on a generated activity, a studio task
 * or an evidence form was read against, and the one thing to revisit.
 *
 * Three existing mechanisms each cover one shape, and this module is where
 * they meet (it replaces none of them):
 *   - the answer transaction's keyed scorer (`scoreAnswer`) reads a choice,
 *     an order and a placement against the stored step's key. It says right
 *     or wrong and reveals the step's own hint; it does not say WHICH mark
 *     to look at again, and it reads a blank as wrong;
 *   - the sentence rubric (`task-support/rubric.ts`) reads one short
 *     sentence against bounded patterns and reports anything else as
 *     outside the rubric. It is used here through a constructed-response
 *     definition, for a sentence field; it does not read a paragraph;
 *   - the practice classifier (`practice-evidence.ts`) decides one thing:
 *     whether a keyed choice step is the item an explainer narrated. It
 *     stays the source of that fact. Which help a step received is read
 *     from the receipt's `assistance`, which already folds it in.
 *
 * This module adds the pure parts every runtime shares:
 *   - `evidenceBindingOf`: the served content version, the rubric, the
 *     approved scorer and the response method of a step, for the receipt;
 *   - `approvedActivityScorer`: the closed list of rubric and response pairs
 *     a scored claim may rest on;
 *   - `keyedMissTarget`: the learner's own mark a missed criterion points to
 *     (never the keyed one);
 *   - `WorkEvidenceReceipt`: the answer response's `workEvidence` block.
 *
 * Client-safe. Nothing here holds a key: `keyedMissTarget` is run by a
 * runtime on the stored step and returns only an id the learner chose.
 */
import { z } from "zod";
import { expandedSources, expandedZones } from "@aivo/content-pack/scene-answer";
import { evidenceFormSurfaceId, evidenceFormTag } from "./constructed-response.js";
import { GROUPED_BOARD_TEMPLATES, activityTemplateTag, getActivityTemplate, groupedBoardOf, groupedBoardWireOrder, groupedPlacementsFromWire } from "./generated-activity.js";
import { LEARNER_WORK_EVIDENCE_OUTCOMES, LEARNER_WORK_RESPONSE_MODES, type LearnerWorkEvidence, type LearnerWorkResponseMode } from "./learner-work.js";
import { STUDIO_DISPOSITIONS, STUDIO_RESPONSE_CONTRACT, studioScoringResponse, type StudioResponse } from "./studio-response.js";
import { TURN_IN_WORK_MODES } from "./work-mode.js";
import type { Step } from "./types.js";

export const WORK_EVIDENCE_CONTRACT_VERSION = "work-evidence/v1" as const;

/** The scorer of a keyed generated activity: the answer transaction's deterministic keyed scorer. */
export const KEYED_STEP_SCORER = "keyed-step/1" as const;

/** Where a cue points: something the learner made or chose, by the id the client already holds. */
export const WORK_EVIDENCE_TARGET_KINDS = ["option", "item", "source", "field", "part", "step"] as const;
export const workEvidenceTargetSchema = z.object({ kind: z.enum(WORK_EVIDENCE_TARGET_KINDS), id: z.string().min(1).max(200) }).strict();
export type WorkEvidenceTarget = z.infer<typeof workEvidenceTargetSchema>;

export const WORK_EVIDENCE_CRITERION_OUTCOMES = ["met", "not_met", "blank", "outside_rubric", "not_read"] as const;

const workEvidenceBlockSchema = z
  .object({
    contractVersion: z.literal(WORK_EVIDENCE_CONTRACT_VERSION),
    /** The same word as `workReceipt.evidence.outcome`. */
    outcome: z.enum(LEARNER_WORK_EVIDENCE_OUTCOMES),
    rubricId: z.string().min(1).max(200).nullable(),
    /** Each criterion's id and how it read. `not_read`: no approved scorer reads it. Never the criterion's text or an accepted value. */
    criteria: z.array(z.object({ id: z.string().min(1).max(40), outcome: z.enum(WORK_EVIDENCE_CRITERION_OUTCOMES) }).strict()).max(16),
    /** The one thing to revisit: which criterion, where it points, and one cue. Null when there is nothing to revisit. */
    feedback: z
      .object({ criterionId: z.string().min(1).max(40), target: workEvidenceTargetSchema, cue: z.string().min(1).max(400) })
      .strict()
      .nullable(),
    /** aivo.studio-response.v1: the review projection of a studio submission. Present only on a step with a studio task. */
    studio: z
      .object({
        contract: z.literal(STUDIO_RESPONSE_CONTRACT),
        taskId: z.string().min(1).max(160),
        version: z.number().int().min(1).max(999),
        disposition: z.enum(STUDIO_DISPOSITIONS),
        feedbackCue: z.string().min(1).max(400).optional(),
        /** The durable verdict row: the same id as `receipt.receiptId`. */
        receiptId: z.string().min(1).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
const turnInWorkEvidenceSchema = z.object({
  status: z.enum(["missing", "attached"]),
  workMode: z.enum(TURN_IN_WORK_MODES),
}).strict();
const workEvidenceWithTurnInSchema = workEvidenceBlockSchema.extend({
  status: z.enum(["missing", "attached"]),
  workMode: z.enum(TURN_IN_WORK_MODES),
}).strict();
export const workEvidenceSchema = z.union([
  workEvidenceBlockSchema,
  workEvidenceWithTurnInSchema,
  turnInWorkEvidenceSchema,
]);
export type WorkEvidenceBlock = z.infer<typeof workEvidenceBlockSchema>;
export type WorkEvidenceReceipt = z.infer<typeof workEvidenceSchema>;

/** Does the step carry anything this adapter binds evidence to? */
export function hasEvidenceBinding(step: Pick<Step, "activity" | "studioTask" | "evidenceForm">): boolean {
  return !!(step.activity || step.studioTask || step.evidenceForm);
}

/**
 * The approved scorer of a generated activity, or null. A scored claim on a
 * generated step rests on exactly these pairs: a template REGISTERED in this
 * build whose registered scoring is `keyed`, read by the keyed scorer. A
 * stored activity that calls itself keyed under a template or version this
 * build does not hold has no approved scorer here.
 */
export function approvedActivityScorer(step: Pick<Step, "activity">): typeof KEYED_STEP_SCORER | null {
  const activity = step.activity;
  if (!activity || activity.responseBinding.scoring !== "keyed") return null;
  const template = getActivityTemplate(activity.template);
  return template && template.scoring === "keyed" ? KEYED_STEP_SCORER : null;
}

/**
 * The receipt's binding for a step, without the outcome (which a runtime
 * adds from the committed verdict). Null for a step with no generated
 * activity, studio task or evidence form: its receipts stay as they were.
 * `formScorer` is the scorer of the step's evidence form when its definition
 * is registered, else null.
 */
export function evidenceBindingOf(
  step: Pick<Step, "id" | "kind" | "activity" | "studioTask" | "evidenceForm">,
  input: { inputMode?: string | null; formScorer?: string | null },
): Omit<LearnerWorkEvidence, "outcome"> | null {
  if (!hasEvidenceBinding(step)) return null;
  const mode = (LEARNER_WORK_RESPONSE_MODES as readonly string[]).includes(input.inputMode ?? "") ? (input.inputMode as LearnerWorkResponseMode) : null;
  const activity = step.activity;
  const route: LearnerWorkEvidence["method"]["route"] =
    !activity || mode === null
      ? "primary"
      : activity.responseBinding.modes.includes(mode)
        ? "primary"
        : activity.accessibleEquivalent.modes.includes(mode)
          ? "accessible"
          : "other";
  const method = (surfaceId: string, carrier: string): LearnerWorkEvidence["method"] => ({ surfaceId, carrier, mode, route });
  if (step.evidenceForm) {
    return {
      content: { kind: "evidence_form", id: step.evidenceForm.formId, version: step.evidenceForm.version },
      rubricId: evidenceFormTag(step.evidenceForm),
      scorer: input.formScorer ?? null,
      method: method(evidenceFormSurfaceId(step.id), "form"),
    };
  }
  const surfaceId = activity?.responseBinding.surfaceId ?? `${step.id}:studio`;
  const carrier = activity?.responseBinding.carrier ?? step.kind;
  return {
    content: step.studioTask
      ? { kind: "studio_task", id: step.studioTask.taskId, version: step.studioTask.version }
      : { kind: "generated_activity", id: activityTemplateTag(activity!.template), version: activity!.template.version },
    rubricId: activity?.rubric.id ?? null,
    scorer: approvedActivityScorer(step),
    method: method(surfaceId, carrier),
  };
}

/**
 * A generated activity that is worked WITH the tutor by design: the
 * `guided` role (the modelled example the learner completes). A success on
 * it is supported practice on the receipt, never an independent
 * demonstration, whether or not a hint was used.
 */
export function activityGuidedByDesign(step: Pick<Step, "activity">): boolean {
  return step.activity?.role === "guided";
}

/**
 * The learner-work surface a studio response on this step is saved on: the
 * generated activity's own surface, the work surface of a studio practice
 * try (studio-practice-turn/v1), else `<stepId>:studio`.
 */
export function studioSurfaceId(step: Pick<Step, "id" | "activity" | "practiceTurn">): string {
  return step.activity?.responseBinding.surfaceId ?? step.practiceTurn?.work?.surfaceId ?? `${step.id}:studio`;
}

/**
 * The mark a missed keyed criterion points to: something the LEARNER did,
 * named by the id the client already holds. It never names a keyed choice,
 * a position or a group:
 *   - a choice: the option the learner marked (`option:<index>`);
 *   - an order: the first item of the learner's order that is out of place
 *     (`item:<index>`);
 *   - a placement: the first item that is not placed yet, else the first
 *     item resting where it does not belong (`source:<index>`).
 * Null when the response names nothing to point at.
 */
export function keyedMissTarget(
  step: Pick<Step, "kind" | "choices" | "items" | "answer" | "scene">,
  response: { choiceIndex?: unknown; order?: unknown; sceneResponse?: { placements?: unknown } | null },
): WorkEvidenceTarget | null {
  if (step.scene && step.scene.answer.kind === "placement") {
    const placements = Array.isArray(response.sceneResponse?.placements) ? (response.sceneResponse!.placements as unknown[]) : [];
    const sources = expandedSources(step.scene);
    const zones = expandedZones(step.scene);
    const needsHome = (index: number): boolean => sources[index]!.category !== "x";
    const unplaced = sources.findIndex((_, index) => needsHome(index) && !(typeof placements[index] === "number" && (placements[index] as number) >= 0));
    if (unplaced >= 0) return { kind: "source", id: `source:${unplaced}` };
    const misplaced = sources.findIndex((source, index) => {
      const zone = zones[placements[index] as number];
      return needsHome(index) && (!zone || (zone.accepts !== "*" && zone.accepts !== source.category));
    });
    return misplaced >= 0 ? { kind: "source", id: `source:${misplaced}` } : null;
  }
  if (typeof response.choiceIndex === "number" && Number.isInteger(response.choiceIndex) && step.choices?.[response.choiceIndex]) {
    return { kind: "option", id: `option:${response.choiceIndex}` };
  }
  if (Array.isArray(response.order) && step.answer) {
    const order = response.order as unknown[];
    const at = order.findIndex((value, index) => value !== step.answer![index]);
    return at >= 0 && typeof order[at] === "number" ? { kind: "item", id: `item:${order[at]}` } : null;
  }
  return null;
}

/* ------------------------------ Grouped boards ----------------------------- */

/**
 * The keyed scorer's `response` for a studio response on a keyed generated
 * activity, or null when the response does not name exactly what the scorer
 * reads (the runtime then asks for clarification; nothing is scored as a
 * miss):
 *   - `mark` and `order`: the choice index or the order
 *     (`studioScoringResponse`);
 *   - `board` on a grouped board (sort-into-groups, build-the-model): the
 *     scene placement the Stage sends, `placements[source] = zone`. The
 *     piece ids are mapped back to the stored scene's sources and each
 *     column to its zone, on the server. Every piece must be placed, once;
 *     a board with a piece still off it is incomplete, never a miss. The row
 *     a piece rests on is not read.
 * The keyed scorer then reads the placement against the stored scene's
 * constraints (each piece in a zone that accepts it, no zone over its
 * capacity), so any board that keeps them is correct: there is no single
 * canonical board.
 */
export function studioKeyedResponse(
  step: Pick<Step, "id" | "choices" | "items" | "scene" | "activity">,
  response: StudioResponse,
): { choiceIndex: number } | { order: number[] } | { sceneResponse: { placements: number[] } } | null {
  if (response.action !== "board") {
    const optionCount = response.action === "order" ? (step.items?.length ?? 0) : (step.choices?.length ?? 0);
    return studioScoringResponse(response, { optionCount });
  }
  if (!step.activity || !GROUPED_BOARD_TEMPLATES.includes(step.activity.template.id)) return null;
  const grouped = groupedBoardOf(step);
  if (!grouped) return null;
  const sourceOf = new Map(grouped.pieces.map((piece) => [piece.id, piece.sourceIndex]));
  const placements = new Array<number>(grouped.pieces.length).fill(-1);
  for (const placement of response.placements) {
    const source = sourceOf.get(placement.pieceId);
    if (source === undefined || placement.col >= grouped.groups.length || placements[source] !== -1) return null;
    placements[source] = placement.col;
  }
  return placements.every((zone) => zone >= 0) ? { sceneResponse: { placements } } : null;
}

/**
 * A missed criterion's target in the ids the client holds. On a grouped
 * board the keyed scorer names a STORED scene source (`source:<index>`):
 *   - a studio client only knows the piece, so the target is that piece
 *     (`item`, `piece:<8 hex>`);
 *   - a Stage client holds the sources in served (piece-id) order, so the
 *     target is the source at its served position.
 * Every other target is returned as it is.
 */
export function studioMissTarget(step: Pick<Step, "id" | "scene" | "studioTask" | "activity">, target: WorkEvidenceTarget | null, opts: { studio?: boolean } = {}): WorkEvidenceTarget | null {
  if (!target || target.kind !== "source") return target;
  const order = groupedBoardWireOrder(step);
  if (!order) return target;
  const index = Number(/^source:(\d+)$/.exec(target.id)?.[1] ?? NaN);
  if (opts.studio !== false && step.studioTask?.action === "board") {
    const piece = groupedBoardOf(step)?.pieces.find((p) => p.sourceIndex === index);
    return piece ? { kind: "item", id: piece.id } : { kind: "step", id: step.id };
  }
  const served = order.indexOf(index);
  return served >= 0 ? { kind: "source", id: `source:${served}` } : { kind: "step", id: step.id };
}

/**
 * A plain (Stage) response on a grouped-board step, with its scene
 * placements mapped from the served source order back to the stored scene
 * (`groupedBoardWireOrder`). Every other response is returned as it is. A
 * placement array of the wrong length is passed on unchanged: the keyed
 * scorer reads it as incomplete.
 */
export function groupedResponseFromWire<T extends Record<string, unknown>>(step: Pick<Step, "id" | "scene" | "activity">, response: T): T {
  const order = groupedBoardWireOrder(step);
  const scene = response.sceneResponse as { placements?: unknown } | undefined;
  if (!order || !scene || !Array.isArray(scene.placements) || !scene.placements.every((p) => typeof p === "number")) return response;
  const stored = groupedPlacementsFromWire(order, scene.placements as number[]);
  return stored ? { ...response, sceneResponse: { ...scene, placements: stored } } : response;
}
