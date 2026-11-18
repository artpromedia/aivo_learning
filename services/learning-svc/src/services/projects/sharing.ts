/**
 * E2 portfolio sharing: audience resolution and temporary media links.
 *
 * Audience = adults with a LIVE relationship of the right kind, resolved
 * through the canonical relationship resolver for each candidate (never a
 * supplied id alone). The resolved snapshot is stored on the share; every
 * read re-checks both the snapshot AND the live relationship, so a removed
 * caregiver or a revoked teacher grant loses access on the next request.
 *
 * Media links are bearer-FREE: an HMAC over (share, media, viewer, expiry).
 * The viewer must still be signed in as that viewer, so a forwarded link is
 * useless to anyone else; the short TTL bounds a leaked link to its viewer's
 * own session window.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import {
  caseloadAssignments,
  learnerAccessGrants,
  learnerCaregivers,
  learnerParents,
  learnerTeachers,
  learnerTherapists,
  learners,
  resolveLearnerAccess,
  users,
  type LearnerRelationship,
} from "@aivo/db";
import { PORTFOLIO_MEDIA_LINK_TTL_SECONDS, type PortfolioShareAudience } from "@aivo/aivo-intelligence-contracts";

export const AUDIENCE_RELATIONSHIPS: Record<PortfolioShareAudience, readonly LearnerRelationship[]> = {
  guardians: ["guardian"],
  teachers: ["teacher"],
  care_team: ["caregiver", "therapist"],
  specific_adult: ["guardian", "teacher", "caregiver", "therapist"],
};

export interface AudienceMember {
  userId: string;
  displayName: string;
  relationship: LearnerRelationship;
}

/** Live relationship of `userId` to the learner, evaluated with that user's own role and tenant. */
export async function liveRelationshipsOf(db: any, userId: string, learnerId: string): Promise<LearnerRelationship[]> {
  const [u] = await db.select({ id: users.id, role: users.role, tenantId: users.tenantId }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return [];
  const decision = await resolveLearnerAccess(db, {
    actorId: u.id,
    actorRole: String(u.role).toLowerCase(),
    actorTenantId: u.tenantId ?? undefined,
    learnerId,
  });
  return decision.allow ? decision.relationships : [];
}

async function candidateAdults(db: any, learnerId: string): Promise<string[]> {
  const ids = new Set<string>();
  const [learner] = await db.select({ parentId: learners.parentId }).from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (learner?.parentId) ids.add(learner.parentId);
  const add = (rows: Array<{ id: string | null }>) => rows.forEach((r) => r.id && ids.add(r.id));
  add(await db.select({ id: learnerParents.userId }).from(learnerParents).where(and(eq(learnerParents.learnerId, learnerId), inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]))));
  add(await db.select({ id: learnerAccessGrants.userId }).from(learnerAccessGrants).where(and(eq(learnerAccessGrants.learnerId, learnerId), eq(learnerAccessGrants.status, "ACCEPTED"))));
  add(await db.select({ id: learnerTeachers.teacherUserId }).from(learnerTeachers).where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.status, "ACCEPTED"), isNotNull(learnerTeachers.teacherUserId))));
  add(await db.select({ id: learnerCaregivers.caregiverUserId }).from(learnerCaregivers).where(and(eq(learnerCaregivers.learnerId, learnerId), eq(learnerCaregivers.status, "ACCEPTED"))));
  add(await db.select({ id: learnerTherapists.therapistUserId }).from(learnerTherapists).where(and(eq(learnerTherapists.learnerId, learnerId), eq(learnerTherapists.status, "ACCEPTED"))));
  add(await db.select({ id: caseloadAssignments.therapistUserId }).from(caseloadAssignments).where(and(eq(caseloadAssignments.learnerId, learnerId), eq(caseloadAssignments.status, "active"))));
  return [...ids];
}

/** Adults who would see a share to `audience` right now (learner excluded). */
export async function resolveShareAudience(
  db: any,
  learnerId: string,
  learnerUserId: string,
  audience: PortfolioShareAudience,
  specificUserId?: string | null,
): Promise<AudienceMember[]> {
  const wanted = AUDIENCE_RELATIONSHIPS[audience];
  const candidates = audience === "specific_adult" ? (specificUserId ? [specificUserId] : []) : await candidateAdults(db, learnerId);
  const out: AudienceMember[] = [];
  for (const userId of candidates) {
    if (userId === learnerUserId) continue;
    const rels = await liveRelationshipsOf(db, userId, learnerId);
    const match = wanted.find((r) => rels.includes(r));
    if (!match) continue;
    const [u] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
    out.push({ userId, displayName: u?.name ?? "An adult", relationship: match });
  }
  return out.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

const MIN_PORTFOLIO_LINK_KEY_LEN = 32;

function primaryLinkKey(): Buffer | null {
  const configured = (process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY || process.env.AIVO_PORTFOLIO_LINK_KEY || "").trim();
  if (configured.length >= MIN_PORTFOLIO_LINK_KEY_LEN) return Buffer.from(configured, "utf8");
  if (configured.length > 0) return null;
  if (process.env.NODE_ENV === "production") return null;
  return Buffer.from("aivo-portfolio-link-dev-key-not-for-production", "utf8");
}

function previousLinkKeys(): Buffer[] {
  const raw = process.env.AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS ?? "";
  if (!raw.trim()) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length >= MIN_PORTFOLIO_LINK_KEY_LEN)
    .map((entry) => Buffer.from(entry, "utf8"));
}

function verificationKeyRing(): Buffer[] {
  const primary = primaryLinkKey();
  if (!primary) return [];
  return [primary, ...previousLinkKeys()];
}

export function portfolioLinkSigningReadiness(): {
  configured: boolean;
  ready: boolean;
  rotationKeysActive: boolean;
} {
  const configuredRaw = (process.env.AIVO_PORTFOLIO_LINK_SIGNING_KEY || process.env.AIVO_PORTFOLIO_LINK_KEY || "").trim();
  const configured = configuredRaw.length >= MIN_PORTFOLIO_LINK_KEY_LEN;
  return {
    configured,
    ready: primaryLinkKey() !== null,
    rotationKeysActive: previousLinkKeys().length > 0,
  };
}

export function mediaLinksAvailable(): boolean {
  return primaryLinkKey() !== null;
}

function sign(key: Buffer, shareId: string, mediaId: string, viewerId: string, exp: number): string {
  return createHmac("sha256", key).update(`${shareId}.${mediaId}.${viewerId}.${exp}`).digest("base64url");
}

export function mintMediaLinkToken(shareId: string, mediaId: string, viewerId: string, now = new Date()): { token: string; expiresAt: string } | null {
  const key = primaryLinkKey();
  if (!key) return null;
  const exp = Math.floor(now.getTime() / 1000) + PORTFOLIO_MEDIA_LINK_TTL_SECONDS;
  return { token: `${exp}.${sign(key, shareId, mediaId, viewerId, exp)}`, expiresAt: new Date(exp * 1000).toISOString() };
}

export function verifyMediaLinkToken(
  token: unknown,
  shareId: string,
  mediaId: string,
  viewerId: string,
  now = new Date(),
): "valid" | "expired" | "invalid" | "unavailable" {
  const ring = verificationKeyRing();
  if (!ring.length) return "unavailable";
  if (typeof token !== "string") return "invalid";
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!Number.isInteger(exp) || !sig) return "invalid";
  const given = Buffer.from(sig);
  let matched = false;
  for (const key of ring) {
    const expected = Buffer.from(sign(key, shareId, mediaId, viewerId, exp));
    if (expected.length === given.length && timingSafeEqual(expected, given)) {
      matched = true;
    }
  }
  if (!matched) return "invalid";
  return exp * 1000 < now.getTime() ? "expired" : "valid";
}

export const PORTFOLIO_COPY_NOTICE =
  "Sharing shows the version you chose. If someone downloaded or printed it while it was shared, AIVO cannot take that copy back. Stopping a share removes access inside AIVO straight away.";
