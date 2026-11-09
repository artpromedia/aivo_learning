/**
 * LTI 1.3 Assignment & Grade Services (AGS) grade passback (PROMPT 3). Ports the legacy
 * routes/lti AGS logic: build the spec-shaped Score publish payload for the AGS Scores endpoint,
 * and the resource-link line item. Pure + unit-tested (the actual JWT/OAuth2 client-credentials
 * exchange is the transport; the mapping/shape is what we certify here).
 */
export type ActivityProgress = "Initialized" | "Started" | "InProgress" | "Submitted" | "Completed";
export type GradingProgress = "NotReady" | "Failed" | "Pending" | "PendingManual" | "FullyGraded";

export interface AgsScoreInput {
  userId: string;            // LTI `sub` of the learner in the platform
  scoreGiven: number;
  scoreMaximum: number;
  comment?: string;
  activityProgress?: ActivityProgress;
  gradingProgress?: GradingProgress;
  timestamp?: string;
}

/** Build the IMS LTI-AGS Score JSON posted to `${lineItemUrl}/scores`. */
export function buildAgsScore(input: AgsScoreInput): Record<string, unknown> {
  const clampedMax = input.scoreMaximum > 0 ? input.scoreMaximum : 100;
  const given = Math.max(0, Math.min(input.scoreGiven, clampedMax));
  return {
    timestamp: input.timestamp ?? new Date().toISOString(),
    scoreGiven: given,
    scoreMaximum: clampedMax,
    comment: input.comment ?? "",
    activityProgress: input.activityProgress ?? "Completed",
    gradingProgress: input.gradingProgress ?? "FullyGraded",
    userId: input.userId,
    "https://purl.imsglobal.org/spec/lti-ags/claim/scope": "https://purl.imsglobal.org/spec/lti-ags/scope/score",
  };
}

/** The AGS Scores POST URL for a line item (spec: append `/scores`, preserve query string). */
export function agsScoresUrl(lineItemUrl: string): string {
  const [base, query] = lineItemUrl.split("?");
  return `${base.replace(/\/$/, "")}/scores${query ? `?${query}` : ""}`;
}

/** Build an AGS line item (resource link → gradebook column). */
export function buildLineItem(input: { resourceLinkId: string; label: string; scoreMaximum: number; tag?: string }): Record<string, unknown> {
  return {
    scoreMaximum: input.scoreMaximum,
    label: input.label,
    resourceLinkId: input.resourceLinkId,
    tag: input.tag ?? "aivo",
  };
}
