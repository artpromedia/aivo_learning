/**
 * Scoped loaders for E2 routes: look the record up by id, then authorize the
 * caller against the record's OWN learner through the canonical relationship
 * gate (requireLearnerRelationshipAccess) on every request. A record id never
 * grants scope by itself, and the record's tenant must equal the learner's
 * tenant.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import type { LearnerRelationship } from "@aivo/db";
import {
  learnerPortfolioEntries,
  learnerPortfolioShares,
  learnerProjectArtifactRevisions,
  learnerProjectArtifacts,
  learnerProjectMedia,
  learnerProjectSuggestions,
  learnerProjects,
} from "@aivo/db";
import { UUID_RE, refuse, requireLearnerRelationshipAccess, type AuthorizedLearnerScope } from "../../lib/learning-experience.js";

export const READ_RELS: readonly LearnerRelationship[] = ["self", "guardian", "teacher", "caregiver", "therapist"];
export const CREATE_PROJECT_RELS: readonly LearnerRelationship[] = ["self", "guardian", "teacher"];
export const WRITE_RELS: readonly LearnerRelationship[] = ["self", "guardian", "teacher", "caregiver", "therapist"];
export const ADULT_RELS: readonly LearnerRelationship[] = ["guardian", "teacher", "caregiver", "therapist"];
export const REVIEW_RELS: readonly LearnerRelationship[] = ["teacher", "therapist", "school_admin", "sped_lead", "guardian", "caregiver"];
export const OWNER_RELS: readonly LearnerRelationship[] = ["self", "guardian"];

type Scoped<T> = { row: T; scope: AuthorizedLearnerScope } | null;

async function scopedBy<T extends { learnerId: string; tenantId: string }>(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  table: any,
  id: string,
  notFound: string,
  rels: readonly LearnerRelationship[],
  opts: { allowService?: boolean } = {},
): Promise<Scoped<T>> {
  if (!UUID_RE.test(id)) {
    refuse(reply, 404, notFound, "not found");
    return null;
  }
  const [row] = await db.select().from(table).where(eq(table.id, id)).limit(1);
  if (!row) {
    refuse(reply, 404, notFound, "not found");
    return null;
  }
  const scope = await requireLearnerRelationshipAccess(db, req, reply, row.learnerId, rels, opts);
  if (!scope) return null;
  if (scope.tenantId !== row.tenantId) {
    refuse(reply, 404, notFound, "not found");
    return null;
  }
  return { row, scope };
}

export const loadProject = (db: any, req: FastifyRequest, reply: FastifyReply, id: string, rels: readonly LearnerRelationship[], opts?: { allowService?: boolean }) =>
  scopedBy<any>(db, req, reply, learnerProjects, id, "project_not_found", rels, opts);
export const loadArtifact = (db: any, req: FastifyRequest, reply: FastifyReply, id: string, rels: readonly LearnerRelationship[], opts?: { allowService?: boolean }) =>
  scopedBy<any>(db, req, reply, learnerProjectArtifacts, id, "artifact_not_found", rels, opts);
export const loadRevision = (db: any, req: FastifyRequest, reply: FastifyReply, id: string, rels: readonly LearnerRelationship[], opts?: { allowService?: boolean }) =>
  scopedBy<any>(db, req, reply, learnerProjectArtifactRevisions, id, "revision_not_found", rels, opts);
export const loadMedia = (db: any, req: FastifyRequest, reply: FastifyReply, id: string, rels: readonly LearnerRelationship[]) =>
  scopedBy<any>(db, req, reply, learnerProjectMedia, id, "media_not_found", rels);
export const loadSuggestion = (db: any, req: FastifyRequest, reply: FastifyReply, id: string, rels: readonly LearnerRelationship[]) =>
  scopedBy<any>(db, req, reply, learnerProjectSuggestions, id, "suggestion_not_found", rels);
export const loadEntry = (db: any, req: FastifyRequest, reply: FastifyReply, id: string, rels: readonly LearnerRelationship[]) =>
  scopedBy<any>(db, req, reply, learnerPortfolioEntries, id, "entry_not_found", rels);
export const loadShare = (db: any, req: FastifyRequest, reply: FastifyReply, id: string, rels: readonly LearnerRelationship[]) =>
  scopedBy<any>(db, req, reply, learnerPortfolioShares, id, "share_not_found", rels);

export const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ? String(d) : null);
