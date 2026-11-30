/**
 * BE-04 — finite adult-journey grant terms are enforced on reads and writes.
 *
 * `adult_journey_memberships.duration_id` used to be a display label: a
 * delegate kept the learner's name and permission context for as long as the
 * row stayed `active`. These cases pin the derived term:
 *
 *   • pure term arithmetic for ongoing, school-year, 90-day and 30-day grants
 *     and fail-closed handling of an unknown label;
 *   • on real Postgres, a delegate whose term has ended (simulated by moving
 *     the grant time back) loses the learner context on the NEXT request
 *     made with the SAME bearer token that saw it before (an already-open
 *     session), is dropped from the parent's team view, and cannot be
 *     edited back to life; an ongoing grant of the same age stays; a revoked
 *     grant stays revoked; a fresh invitation after expiry starts a fresh term.
 *
 * Real-Postgres cases skip without DATABASE_URL (repo pattern).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dbSuiteSkip } from './helpers/db-gate.js';
import { assignConsumerPlan } from './helpers/plan.js';
import {
  isMembershipEffective,
  isMembershipExpired,
  membershipExpiresAt,
  schoolYearEndAfter,
} from '../src/lib/adult-journey-term.js';

const SKIP = dbSuiteSkip();
const DAY = 24 * 60 * 60 * 1000;

test('term arithmetic: ongoing never ends; 30/90 days from grant; school year ends the next 1 July UTC', () => {
  const granted = new Date('2026-11-30T12:00:00Z');
  assert.equal(membershipExpiresAt({ durationId: 'ongoing', createdAt: granted }), null);
  assert.equal(membershipExpiresAt({ durationId: null, createdAt: granted }), null);
  assert.equal(
    membershipExpiresAt({ durationId: '30-days', createdAt: granted })?.toISOString(),
    '2026-12-30T12:00:00.000Z',
  );
  assert.equal(
    membershipExpiresAt({ durationId: '90-days', createdAt: granted })?.toISOString(),
    '2027-02-28T12:00:00.000Z',
  );
  assert.equal(
    membershipExpiresAt({ durationId: 'school-year', createdAt: granted })?.toISOString(),
    '2027-07-01T00:00:00.000Z',
  );
  assert.equal(schoolYearEndAfter(new Date('2027-03-01T00:00:00Z')).toISOString(), '2027-07-01T00:00:00.000Z');
  assert.equal(schoolYearEndAfter(new Date('2027-07-01T00:00:00Z')).toISOString(), '2028-07-01T00:00:00.000Z');
  assert.equal(schoolYearEndAfter(new Date('2027-06-30T23:59:59Z')).toISOString(), '2027-07-01T00:00:00.000Z');

  const row = { durationId: '30-days', createdAt: granted, status: 'active' };
  assert.equal(isMembershipEffective(row, new Date(granted.getTime() + 29 * DAY)), true);
  assert.equal(isMembershipEffective(row, new Date(granted.getTime() + 30 * DAY)), false, 'the boundary instant is already expired');
  assert.equal(isMembershipEffective({ ...row, status: 'removed' }, granted), false, 'a revoked grant is never effective');
  assert.equal(isMembershipEffective({ durationId: 'ongoing', createdAt: granted, status: 'active' }, new Date('2099-01-01')), true);
});

test('term arithmetic fails closed on unknown labels and missing grant times', () => {
  assert.equal(isMembershipExpired({ durationId: 'forever', createdAt: new Date() }), true);
  assert.equal(isMembershipExpired({ durationId: '30-days', createdAt: null }), true);
  assert.equal(isMembershipExpired({ durationId: '30-days', createdAt: 'not-a-date' }), true);
  assert.equal(isMembershipExpired({ durationId: 'ongoing', createdAt: null }), false);
});

async function bootstrap() {
  const Fastify = (await import('fastify')).default;
  const { createDb } = await import('@aivo/db');
  const { initKeys } = await import('@aivo/security');
  const { registerAdultJourneyRoutes } = await import('../src/routes/adult-journeys.js');
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAdultJourneyRoutes(app);
  await app.ready();
  return { app, db };
}

async function bearer(claims: Record<string, unknown>) {
  const { signJWT } = await import('@aivo/security');
  return `Bearer ${await signJWT(claims, '15m')}`;
}

test('finite terms end access on the next request; ongoing, revoked and re-invited grants behave correctly', { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const { tenants, users, adultJourneyMemberships } = await import('@aivo/db');
    const { eq } = await import('drizzle-orm');
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [tenant] = await db.insert(tenants).values({ name: `be04-${stamp}`, type: 'B2C_FAMILY' } as any).returning();
    const mkUser = async (role: string, name: string) => {
      const [u] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name, role, email: `${name.toLowerCase().replace(/\s+/g, '-')}-${stamp}@be04.test`, emailVerified: true } as any)
        .returning();
      return u as { id: string; email: string };
    };
    const parent = await mkUser('PARENT', 'BE04 Parent');
    const shortCg = await mkUser('CAREGIVER', 'BE04 Short Caregiver');
    const ongoingCg = await mkUser('CAREGIVER', 'BE04 Ongoing Caregiver');
    const yearTherapist = await mkUser('THERAPIST', 'BE04 Year Therapist');
    const authP = await bearer({ sub: parent.id, tenantId: tenant.id, role: 'PARENT', email: parent.email });
    const authShort = await bearer({ sub: shortCg.id, tenantId: tenant.id, role: 'CAREGIVER', email: shortCg.email });
    const authOngoing = await bearer({ sub: ongoingCg.id, tenantId: tenant.id, role: 'CAREGIVER', email: ongoingCg.email });
    const authYear = await bearer({ sub: yearTherapist.id, tenantId: tenant.id, role: 'THERAPIST', email: yearTherapist.email });

    const ob = await app.inject({
      method: 'POST',
      url: '/api/family/adult-journeys/onboarding',
      headers: { authorization: authP },
      payload: { learnerName: 'Term Kid', declared: true },
    });
    assert.equal(ob.statusCode, 200, ob.body);
    const learnerId = ob.json().learnerId as string;
    await assignConsumerPlan(db, { learnerId, tenantId: tenant.id, accountOwnerId: parent.id, planId: 'premium' });

    const inviteAndAccept = async (flow: string, email: string, auth: string, duration: string, op: string, scopes: string[]) => {
      const inv = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${learnerId}/invitations`,
        headers: { authorization: authP },
        payload: { source: 'family', flow, recipientEmail: email, scopes, duration, operationId: op },
      });
      assert.equal(inv.statusCode, 200, inv.body);
      const acc = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/invitations/${inv.json().recordId}/accept`,
        headers: { authorization: auth },
        payload: { revision: inv.json().revision, token: inv.json().token },
      });
      assert.equal(acc.statusCode, 200, acc.body);
      return acc.json().membershipId as string;
    };

    const shortId = await inviteAndAccept('parent-caregiver', shortCg.email, authShort, '30-days', `be04-short-${stamp}`, ['progress']);
    const ongoingId = await inviteAndAccept('parent-caregiver', ongoingCg.email, authOngoing, 'ongoing', `be04-ongoing-${stamp}`, ['progress']);
    const yearId = await inviteAndAccept('parent-therapist', yearTherapist.email, authYear, 'school-year', `be04-year-${stamp}`, ['progress']);

    const contexts = (authorization: string) =>
      app.inject({ method: 'GET', url: '/api/family/adult-journeys/contexts', headers: { authorization } });
    const teamIds = async () => {
      const team = await app.inject({
        method: 'GET',
        url: `/api/family/adult-journeys/learners/${learnerId}/team?source=family`,
        headers: { authorization: authP },
      });
      assert.equal(team.statusCode, 200, team.body);
      return team.json().members.map((m: any) => m.recordId) as string[];
    };

    // Inside the term: the open session sees the learner.
    const before = await contexts(authShort);
    assert.equal(before.statusCode, 200);
    assert.equal(before.json().contexts.length, 1);
    assert.equal(before.json().contexts[0].learnerName, 'Term Kid');
    assert.ok((await teamIds()).includes(shortId));

    // Move every grant back 400 days: the 30-day and school-year terms have
    // ended, the ongoing one has not. Status stays 'active' in the row.
    const past = new Date(Date.now() - 400 * DAY);
    for (const id of [shortId, ongoingId, yearId]) {
      await db.update(adultJourneyMemberships).set({ createdAt: past } as any).where(eq(adultJourneyMemberships.id, id));
    }

    // Same bearer tokens as before (already-open sessions).
    const afterShort = await contexts(authShort);
    assert.equal(afterShort.statusCode, 200);
    assert.deepEqual(afterShort.json().contexts, [], 'expired delegate gets no learner name or permissions');
    assert.equal(afterShort.json().hasEndedRelationships, true);
    assert.equal((await contexts(authYear)).json().contexts.length, 0, 'school-year grant ended at the 1 July boundary');
    const afterOngoing = await contexts(authOngoing);
    assert.equal(afterOngoing.json().contexts.length, 1, 'ongoing grant of the same age is still effective');

    const ids = await teamIds();
    assert.ok(!ids.includes(shortId), 'expired member is off the team view');
    assert.ok(!ids.includes(yearId));
    assert.ok(ids.includes(ongoingId));

    // A write cannot silently renew an ended term.
    const [shortRow] = await db.select().from(adultJourneyMemberships).where(eq(adultJourneyMemberships.id, shortId));
    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/family/adult-journeys/learners/${learnerId}/memberships/${shortId}`,
      headers: { authorization: authP },
      payload: { source: 'family', scopes: ['progress'], duration: 'ongoing', revision: String(shortRow.revision) },
    });
    assert.equal(patch.statusCode, 409, patch.body);
    assert.equal(patch.json().code, 'membership_expired');
    const [unchanged] = await db.select().from(adultJourneyMemberships).where(eq(adultJourneyMemberships.id, shortId));
    assert.equal(unchanged.durationId, '30-days', 'the refused edit changed nothing');

    // The expired delegate cannot file a stop request against an ended term.
    const stop = await app.inject({
      method: 'POST',
      url: `/api/family/adult-journeys/learners/${learnerId}/stop-own-access`,
      headers: { authorization: authShort },
      payload: { source: 'family' },
    });
    assert.equal(stop.statusCode, 404, stop.body);

    // A fresh invitation after expiry starts a fresh term and retires the old row.
    const renewedId = await inviteAndAccept('parent-caregiver', shortCg.email, authShort, '30-days', `be04-renew-${stamp}`, ['progress']);
    assert.notEqual(renewedId, shortId);
    const [retired] = await db.select().from(adultJourneyMemberships).where(eq(adultJourneyMemberships.id, shortId));
    assert.equal(retired.status, 'removed');
    assert.ok(retired.removedAt, 'retired row records its term boundary');
    assert.equal((await contexts(authShort)).json().contexts.length, 1, 'the renewed grant is effective');

    // A revoked grant stays revoked regardless of its term.
    const [ongoingRow] = await db.select().from(adultJourneyMemberships).where(eq(adultJourneyMemberships.id, ongoingId));
    const del = await app.inject({
      method: 'DELETE',
      url: `/api/family/adult-journeys/learners/${learnerId}/memberships/${ongoingId}`,
      headers: { authorization: authP },
      payload: { source: 'family', revision: String(ongoingRow.revision) },
    });
    assert.equal(del.statusCode, 200, del.body);
    assert.equal((await contexts(authOngoing)).json().contexts.length, 0);
  } finally {
    await app.close();
    try {
      await (db as any).$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  }
});
