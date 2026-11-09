import { FastifyInstance } from "fastify";
import { eq, or, and, desc, sql } from "drizzle-orm";
import { siblingLinks, leaderboardEntries, xpEvents } from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { emitEngagementAudit } from "../lib/audit.js";
import { requireLearnerAccess } from "../lib/learner-access.js";

// Sibling links are family structure: the learner or a guardian decides.
const FAMILY = ["self", "guardian"] as const;
import {
  siblingsLinkSchema,
  getSiblingsByLearnerIdSchema,
  getSiblingsByLearnerIdLeaderboardSchema,
  deleteSiblingsUnlinkSchema,
} from "./schemas.js";

export function registerSiblingRoutes(
  app: FastifyInstance,
  db: ReturnType<typeof import("@aivo/db").createDb>,
) {
  app.post(
    "/api/engagement/siblings/link",
    { schema: siblingsLinkSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const body = request.body as {
        learnerAId: string;
        learnerBId: string;
        familyLeaderboard?: boolean;
      };
      const { familyLeaderboard } = body;

      // Linking exposes each learner's XP to the other: the caller must hold
      // the relationship on BOTH learners.
      const ownerA = await requireLearnerAccess(db, reply, claims, body.learnerAId, {
        action: "write",
        relationships: FAMILY,
      });
      if (!ownerA) return;
      const ownerB = await requireLearnerAccess(db, reply, claims, body.learnerBId, {
        action: "write",
        relationships: FAMILY,
      });
      if (!ownerB) return;
      const learnerAId = ownerA.learnerId;
      const learnerBId = ownerB.learnerId;

      const existing = await db
        .select()
        .from(siblingLinks)
        .where(
          or(
            and(eq(siblingLinks.learnerAId, learnerAId), eq(siblingLinks.learnerBId, learnerBId)),
            and(eq(siblingLinks.learnerAId, learnerBId), eq(siblingLinks.learnerBId, learnerAId)),
          ),
        );

      if (existing.length > 0) {
        return reply.status(400).send({ error: "Sibling link already exists" });
      }

      const [link] = await db
        .insert(siblingLinks)
        .values({
          learnerAId,
          learnerBId,
          familyLeaderboard: familyLeaderboard ?? true,
        })
        .returning();

      await emitEngagementAudit({
        db,
        request,
        eventType: "SIBLING_LINK_CREATED",
        tenantId: ownerA.tenantId,
        learnerId: learnerAId,
        resourceId: link.id,
        resourceType: "sibling_link",
        details: { learnerAId, learnerBId, familyLeaderboard: familyLeaderboard ?? true },
      });

      return link;
    },
  );

  app.get(
    "/api/engagement/siblings/:learnerId",
    { schema: getSiblingsByLearnerIdSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId: rawLearnerId } = request.params as { learnerId: string };
      const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
        action: "read",
        relationships: FAMILY,
      });
      if (!ownership) return;
      const learnerId = ownership.learnerId;

      const links = await db
        .select()
        .from(siblingLinks)
        .where(or(eq(siblingLinks.learnerAId, learnerId), eq(siblingLinks.learnerBId, learnerId)));

      const siblingIds = links.map((l) =>
        l.learnerAId === learnerId ? l.learnerBId : l.learnerAId,
      );

      return { siblings: siblingIds, links };
    },
  );

  app.get(
    "/api/engagement/siblings/:learnerId/leaderboard",
    { schema: getSiblingsByLearnerIdLeaderboardSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId: rawLearnerId } = request.params as { learnerId: string };
      const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
        action: "read",
        relationships: FAMILY,
      });
      if (!ownership) return;
      const learnerId = ownership.learnerId;

      const links = await db
        .select()
        .from(siblingLinks)
        .where(
          and(
            or(eq(siblingLinks.learnerAId, learnerId), eq(siblingLinks.learnerBId, learnerId)),
            eq(siblingLinks.familyLeaderboard, true),
          ),
        );

      const familyIds = new Set<string>([learnerId]);
      links.forEach((l) => {
        familyIds.add(l.learnerAId);
        familyIds.add(l.learnerBId);
      });

      const results = [];
      for (const id of familyIds) {
        const [xpResult] = await db
          .select({ total: sql<number>`COALESCE(SUM(${xpEvents.xpAmount}), 0)` })
          .from(xpEvents)
          .where(eq(xpEvents.learnerId, id));
        results.push({ learnerId: id, totalXp: Number(xpResult.total) });
      }

      results.sort((a, b) => b.totalXp - a.totalXp);
      return results;
    },
  );

  app.delete(
    "/api/engagement/siblings/unlink",
    { schema: deleteSiblingsUnlinkSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerAId: rawLearnerAId, learnerBId } = request.body as {
        learnerAId: string;
        learnerBId: string;
      };

      // Removing a link only narrows what each learner sees: authority over
      // learner A suffices (B may have left the family).
      const ownerA = await requireLearnerAccess(db, reply, claims, rawLearnerAId, {
        action: "write",
        relationships: FAMILY,
      });
      if (!ownerA) return;
      const learnerAId = ownerA.learnerId;

      await db
        .delete(siblingLinks)
        .where(
          or(
            and(eq(siblingLinks.learnerAId, learnerAId), eq(siblingLinks.learnerBId, learnerBId)),
            and(eq(siblingLinks.learnerAId, learnerBId), eq(siblingLinks.learnerBId, learnerAId)),
          ),
        );

      await emitEngagementAudit({
        db,
        request,
        eventType: "SIBLING_LINK_REMOVED",
        tenantId: ownerA.tenantId,
        learnerId: learnerAId,
        resourceType: "sibling_link",
        details: { learnerAId, learnerBId },
      });

      return { unlinked: true };
    },
  );
}
