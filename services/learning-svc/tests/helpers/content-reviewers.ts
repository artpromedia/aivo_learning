/**
 * Synthetic content-reviewer fixtures for the reviewer-identity rules
 * (migration 0451). Every fixture is a TEST account bound to a TEST registry
 * entry; none names a real person, and no fixture is ever written outside a
 * test database.
 *
 *   createReviewerAccount  a PLATFORM_ADMIN user account, registered in
 *                          `content_reviewers` (bound to that account, by a
 *                          different admin) with a token to record reviews
 *                          through the real route as that reviewer.
 *   seedVerifiedApproval   a registry entry plus an approval row that passes
 *                          the 0451 checks, for suites that seed approvals
 *                          directly instead of through the route.
 */
import { randomUUID } from "node:crypto";

export interface ReviewerAccount {
  userId: string;
  reviewerId: string;
  token: string;
  qualification: string;
  registryRowId: string;
}

export async function createReviewerAccount(input: {
  db: any;
  dbm: any;
  signJWT: (claims: Record<string, unknown>) => Promise<string>;
  /** Reviewer ids start with it, so a suite can delete its own entries. */
  prefix: string;
  tenantId: string;
  registeredByUserId: string;
  qualifications: string[];
  subjectKeys?: string[];
  active?: boolean;
}): Promise<ReviewerAccount> {
  const reviewerId = `${input.prefix}${randomUUID()}@test.local`;
  const [user] = await input.db
    .insert(input.dbm.users)
    .values({ tenantId: input.tenantId, role: "PLATFORM_ADMIN", name: "Synthetic Reviewer", email: reviewerId } as any)
    .returning();
  const [entry] = await input.db
    .insert(input.dbm.contentReviewers)
    .values({
      reviewerId,
      userId: user.id,
      reviewerName: "Synthetic Reviewer",
      qualifications: input.qualifications,
      qualificationDetail: "Synthetic test fixture; not a real reviewer",
      subjectKeys: input.subjectKeys ?? [],
      active: input.active ?? true,
      registeredByUserId: input.registeredByUserId,
    } as any)
    .returning();
  const token = await input.signJWT({ sub: user.id, tenantId: input.tenantId, role: "PLATFORM_ADMIN" });
  return { userId: user.id, reviewerId, token, qualification: input.qualifications[0], registryRowId: entry.id };
}

/**
 * A registry entry and ONE approval that satisfies the 0451 identity rules
 * (recorded by the reviewer's own bound account, active, qualification held).
 * Returns both ids so the suite can remove exactly what it wrote.
 */
export async function seedVerifiedApproval(input: {
  db: any;
  dbm: any;
  prefix: string;
  contentKind: string;
  contentKey: string;
  contentVersion: number;
  contentDigest: string;
  qualification: string;
  qualificationDetail: string;
  subjectKeys?: string[];
}): Promise<{ reviewId: string; registryRowId: string; reviewerId: string; userId: string }> {
  const reviewerId = `${input.prefix}${input.qualification}-${randomUUID()}@aivo.test`;
  const userId = randomUUID();
  const [entry] = await input.db
    .insert(input.dbm.contentReviewers)
    .values({
      reviewerId,
      userId,
      reviewerName: `Educator ${input.qualification}`,
      qualifications: [input.qualification],
      qualificationDetail: input.qualificationDetail,
      subjectKeys: input.subjectKeys ?? [],
      registeredByUserId: randomUUID(),
    } as any)
    .returning({ id: input.dbm.contentReviewers.id });
  const [row] = await input.db
    .insert(input.dbm.learningContentReviews)
    .values({
      contentKind: input.contentKind,
      contentKey: input.contentKey,
      contentVersion: input.contentVersion,
      contentDigest: input.contentDigest,
      reviewerId,
      reviewerName: `Educator ${input.qualification}`,
      reviewerQualification: input.qualification,
      qualificationDetail: input.qualificationDetail,
      decision: "approved",
      reviewedAt: new Date(),
      recordedByUserId: userId,
      reviewerUserId: userId,
      clientRequestId: randomUUID(),
    })
    .returning({ id: input.dbm.learningContentReviews.id });
  return { reviewId: row.id, registryRowId: entry.id, reviewerId, userId };
}
