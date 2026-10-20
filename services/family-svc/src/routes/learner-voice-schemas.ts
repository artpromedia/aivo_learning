/**
 * OpenAPI contracts for E5 learner-voice routes (contract learner-voice/v1).
 * Bodies are validated strictly in the route (closed shapes, refusal of
 * unknown keys) — the schemas here document the wire and give every
 * response a typed envelope for the coverage ratchet. Response objects stay
 * open (`additionalProperties: true`) so the serializer never silently drops
 * a contract field.
 */
const open = { type: "object", additionalProperties: true } as const;
const errorEnvelope = {
  type: "object",
  additionalProperties: true,
  properties: {
    error: {
      type: "object",
      additionalProperties: true,
      properties: {
        code: { type: "string" },
        message: { type: "string" },
        retryable: { type: "boolean" },
        currentVersion: { type: "number" },
      },
    },
  },
} as const;
const errors = { 400: errorEnvelope, 401: errorEnvelope, 403: errorEnvelope, 404: errorEnvelope, 409: errorEnvelope, 422: errorEnvelope, 503: errorEnvelope } as const;
const learnerParam = {
  type: "object",
  required: ["learnerId"],
  properties: { learnerId: { type: "string", format: "uuid" } },
} as const;
const learnerAndId = {
  type: "object",
  required: ["learnerId", "id"],
  properties: { learnerId: { type: "string", format: "uuid" }, id: { type: "string", format: "uuid" } },
} as const;
const idParam = { type: "object", required: ["id"], properties: { id: { type: "string", format: "uuid" } } } as const;
const body = { type: "object" } as const;

function route(operationId: string, summary: string, extra: Record<string, unknown>, success: 200 | 201 = 200) {
  return { tags: ["Learner voice"], operationId, summary, ...extra, response: { [success]: open, ...(success === 201 ? { 200: open } : {}), ...errors } };
}

export const learnerVoiceOverviewSchema = route("getLearnerVoice", "The signed-in learner's goals, support card, shares and review status", {});
export const createLearnerGoalSchema = route("createLearnerGoal", "Set a learner-owned goal linked to an authorized objective/project", { body }, 201);
export const updateLearnerGoalSchema = route("updateLearnerGoal", "Revise, pause, finish or withdraw a goal (compare-and-swap)", { params: idParam, body });
export const createLearnerReflectionSchema = route("createLearnerReflection", "Record an optional reflection about real work (skipping is first-class)", { body }, 201);
export const getLearnerSupportCardSchema = route("getLearnerSupportCard", "The learner's current support card revision", {});
export const createSupportCardRevisionSchema = route("createSupportCardRevision", "Save a new immutable support-card revision; conflicts route to adult review", { body }, 201);
export const previewLearnerVoiceShareSchema = route("previewLearnerVoiceShare", "Preview exactly what an audience would see, and who that audience is", { body });
export const createLearnerVoiceShareSchema = route("createLearnerVoiceShare", "Share the previewed projection with an authorized audience", { body }, 201);
export const revokeLearnerVoiceShareSchema = route("revokeLearnerVoiceShare", "Revoke a share (idempotent)", { params: idParam });
export const adultSharedVoiceSchema = route("listSharedLearnerVoice", "Shares visible to this adult (relationship re-checked on every read)", { params: learnerParam });
export const acknowledgeLearnerVoiceShareSchema = route("acknowledgeLearnerVoiceShare", "Acknowledge a share or route it for review", { params: learnerAndId, body });
export const adultSupportCardViewSchema = route("getSharedSupportCardView", "The latest support-card projection shared with this adult", { params: learnerParam });
export const adultAssistedGoalSchema = route("createAdultAssistedGoal", "Record a goal in the learner's words with adult help (attributed)", { params: learnerParam, body }, 201);
export const adultAssistedReflectionSchema = route("createAdultAssistedReflection", "Record a reflection with adult help (attributed)", { params: learnerParam, body }, 201);
export const adultAssistedSupportCardSchema = route("createAdultAssistedSupportCardRevision", "Save a support-card revision with adult help (attributed)", { params: learnerParam, body }, 201);
export const adultReviewItemsSchema = route("listLearnerVoiceReviewItems", "Review items routed from learner voice, with the routed owner's live status", { params: learnerParam });
export const resolveReviewItemSchema = route("resolveLearnerVoiceReviewItem", "Resolve a review task routed to this adult (never changes accommodations)", { params: learnerAndId, body });
