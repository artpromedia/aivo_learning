/**
 * Give a test learner an active consumer plan so care-team invitations are
 * judged against that plan's seat caps (Free has no caregiver, therapist or
 * teacher seats). Synthetic rows only.
 */
export async function assignConsumerPlan(
  db: any,
  args: { learnerId: string; tenantId: string; accountOwnerId: string; planId: 'free' | 'pro' | 'premium' },
): Promise<void> {
  const { learnerPlanAssignments } = await import('@aivo/db');
  const { PLAN_CATALOG_VERSION } = await import('@aivo/billing-entitlements');
  await db.insert(learnerPlanAssignments).values({
    learnerId: args.learnerId,
    tenantId: args.tenantId,
    accountOwnerId: args.accountOwnerId,
    planId: args.planId,
    planVersion: PLAN_CATALOG_VERSION,
    status: 'active',
    sponsorshipType: 'consumer',
  } as any);
}
