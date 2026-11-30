/**
 * BE-04 — effective term of a parent-granted adult-journey membership.
 *
 * `adult_journey_memberships` stores the parent's chosen term as a label
 * (`duration_id`: ongoing | school-year | 90-days | 30-days) and no expiry
 * column. The label used to be display-only: a delegate kept the learner's
 * name and permission context for as long as `status = 'active'`. The term
 * is now derived from the grant time (`created_at`, the moment the
 * invitation was accepted and the membership row inserted) and enforced on
 * every read and write, so an already-open session loses access on its next
 * request after the term ends.
 *
 * School year: the grant ends at the first 1 July 00:00 UTC after it was
 * created (a July–June academic year). A grant made on 1 July itself runs to
 * the following 1 July. This boundary is a product decision recorded in the
 * BE-04 handoff for confirmation; it is deliberately conservative (never
 * longer than twelve months).
 *
 * An unknown label fails closed: it is treated as already expired rather
 * than as ongoing.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type MembershipTermInput = {
  durationId: string | null | undefined;
  createdAt: Date | string | null | undefined;
};

function toDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Next 1 July 00:00 UTC strictly after `start`. */
export function schoolYearEndAfter(start: Date): Date {
  const year = start.getUTCFullYear();
  const thisYearBoundary = Date.UTC(year, 6, 1, 0, 0, 0, 0);
  return new Date(start.getTime() < thisYearBoundary ? thisYearBoundary : Date.UTC(year + 1, 6, 1, 0, 0, 0, 0));
}

/**
 * When the membership stops granting access. `null` = no end (ongoing).
 * Returns the epoch (always expired) for an unknown label or missing grant
 * time, so a malformed row never grants open-ended access.
 */
export function membershipExpiresAt(input: MembershipTermInput): Date | null {
  const durationId = (input.durationId ?? 'ongoing').trim() || 'ongoing';
  if (durationId === 'ongoing') return null;
  const start = toDate(input.createdAt);
  if (!start) return new Date(0);
  switch (durationId) {
    case '30-days':
      return new Date(start.getTime() + 30 * DAY_MS);
    case '90-days':
      return new Date(start.getTime() + 90 * DAY_MS);
    case 'school-year':
      return schoolYearEndAfter(start);
    default:
      return new Date(0);
  }
}

/** True once the membership's term has ended at `now`. */
export function isMembershipExpired(input: MembershipTermInput, now: Date = new Date()): boolean {
  const end = membershipExpiresAt(input);
  return end !== null && now.getTime() >= end.getTime();
}

/** An `active` row whose term has not ended. Revoked/removed rows are never effective. */
export function isMembershipEffective(
  row: MembershipTermInput & { status: string | null | undefined },
  now: Date = new Date(),
): boolean {
  return row.status === 'active' && !isMembershipExpired(row, now);
}
