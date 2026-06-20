/**
 * LTI 1.3 Assignment & Grade Services (AGS) grade write-back — payload formatting ported from
 * the legacy integration-svc lti routes. `postScore` records the line-item write-back; the actual
 * OAuth2 token exchange + POST to the platform's `lineitem/scores` endpoint is the deployment seam.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { ltiLineItems } from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";

/** IMS LTI role URI → AIVO role (lti/role-mapping.ts). */
export function mapLtiRole(roles: string[]): "DISTRICT_ADMIN" | "TEACHER" | "LEARNER" | "CAREGIVER" {
  const joined = roles.join(" ").toLowerCase();
  if (joined.includes("administrator")) return "DISTRICT_ADMIN";
  if (joined.includes("instructor") || joined.includes("teachingassistant") || joined.includes("contentdeveloper")) return "TEACHER";
  if (joined.includes("mentor") || joined.includes("guardian") || joined.includes("parent")) return "CAREGIVER";
  return "LEARNER";
}

export interface AgsScore { userId: string; scoreGiven: number; scoreMaximum: number; timestamp?: string; }

/** Format the AGS Score per the IMS spec (sent to {lineitem}/scores). */
export function formatAgsScore(score: AgsScore): Record<string, unknown> {
  return {
    userId: score.userId,
    scoreGiven: score.scoreGiven,
    scoreMaximum: score.scoreMaximum,
    activityProgress: "Completed",
    gradingProgress: "FullyGraded",
    timestamp: score.timestamp ?? new Date().toISOString(),
  };
}

/** Record an AGS grade write-back against a registered platform line item. */
export async function postScore(db: Db, actor: Actor, platformId: string, resourceLinkId: string, score: AgsScore): Promise<{ lineItemId: string; payload: Record<string, unknown> }> {
  const lineItemUrl = `lti://${platformId}/${resourceLinkId}/lineitem`;
  const existing = await db.select().from(ltiLineItems).where(and(eq(ltiLineItems.tenantId, actor.tenantId), eq(ltiLineItems.resourceLinkId, resourceLinkId)));
  let id: string;
  if (existing.length === 0) {
    const [row] = await db.insert(ltiLineItems).values({
      tenantId: actor.tenantId, platformId, resourceLinkId, lineItemUrl, label: "AIVO lesson",
      scoreMaximum: score.scoreMaximum, lastScore: score.scoreGiven, lastUserId: score.userId, lastPostedAt: new Date(),
    }).returning();
    id = row.id;
  } else {
    id = existing[0].id;
    await db.update(ltiLineItems).set({ lastScore: score.scoreGiven, lastUserId: score.userId, lastPostedAt: new Date() }).where(eq(ltiLineItems.id, id));
  }
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "lti_ags_score", resource: `lti/${platformId}/${resourceLinkId}`, details: { score: score.scoreGiven } });
  return { lineItemId: id, payload: formatAgsScore(score) };
}
