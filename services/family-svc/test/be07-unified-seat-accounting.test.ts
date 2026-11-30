/**
 * BE-07 — the adult-journey workspace and the plan seat calculator count ONE
 * set of records under ONE reservation contract.
 *
 * Before: adult-journey invitations and memberships lived outside
 * `countRoleSeats`, and issuing one never took a seat reservation, so a Free
 * family could invite caregivers the plan does not include, and the two
 * surfaces disagreed about how many seats were used. Pinned here on real
 * Postgres:
 *
 *   • an adult-journey invitation reserves a seat visible to the calculator
 *     and to the legacy learner-team route, in both directions;
 *   • N concurrent invitations for the LAST seat produce exactly one winner;
 *   • Free / Pro / Premium caps hold for caregiver, therapist and co-parent;
 *   • withdraw and lapse release the reservation; a resend of a lapsed
 *     invitation re-checks the seat; acceptance converts its own reservation;
 *   • an ended finite term (BE-04) releases its seat;
 *   • a district-sourced (school-provided) relationship never consumes a
 *     family seat.
 *
 * Skips without DATABASE_URL (repo pattern).
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { dbSuiteSkip } from './helpers/db-gate.js';
import { assignConsumerPlan } from './helpers/plan.js';

const SKIP = dbSuiteSkip();

let shared: { app: any; db: any } | null = null;
async function bootstrap() {
  if (shared) return shared;
  const Fastify = (await import('fastify')).default;
  const { createDb } = await import('@aivo/db');
  const { initKeys } = await import('@aivo/security');
  const { registerAdultJourneyRoutes } = await import('../src/routes/adult-journeys.js');
  const { registerLearnerTeamRoutes } = await import('../src/routes/learner-team.js');
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAdultJourneyRoutes(app);
  await registerLearnerTeamRoutes(app);
  await app.ready();
  shared = { app, db };
  return shared;
}

after(async () => {
  if (!shared) return;
  await shared.app.close();
  try {
    await (shared.db as any).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore */
  }
  shared = null;
});

async function bearer(claims: Record<string, unknown>) {
  const { signJWT } = await import('@aivo/security');
  return `Bearer ${await signJWT(claims, '15m')}`;
}

let n = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${++n}-${Math.random().toString(16).slice(2, 6)}`;

async function family(planId: 'free' | 'pro' | 'premium' | null) {
  const { app, db } = await bootstrap();
  const { tenants, users } = await import('@aivo/db');
  const [tenant] = await db.insert(tenants).values({ name: uniq('be07'), type: 'B2C_FAMILY' } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: 'BE07 Parent', role: 'PARENT', email: `${uniq('p')}@be07.test`, emailVerified: true } as any)
    .returning();
  const authP = await bearer({ sub: parent.id, tenantId: tenant.id, role: 'PARENT', email: parent.email });
  const ob = await app.inject({
    method: 'POST',
    url: '/api/family/adult-journeys/onboarding',
    headers: { authorization: authP },
    payload: { learnerName: 'Seat Kid', declared: true },
  });
  assert.equal(ob.statusCode, 200, ob.body);
  const learnerId = ob.json().learnerId as string;
  if (planId) await assignConsumerPlan(db, { learnerId, tenantId: tenant.id, accountOwnerId: parent.id, planId });
  const mkAdult = async (role: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: `BE07 ${role}`, role, email: `${uniq(role.toLowerCase())}@be07.test`, emailVerified: true } as any)
      .returning();
    return { ...(u as { id: string; email: string }), auth: await bearer({ sub: u.id, tenantId: tenant.id, role, email: u.email }) };
  };
  return { app, db, tenantId: tenant.id as string, parent, authP, learnerId, mkAdult };
}

type Fam = Awaited<ReturnType<typeof family>>;

function invite(f: Fam, flow: string, email: string, extra: Record<string, unknown> = {}) {
  return f.app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/learners/${f.learnerId}/invitations`,
    headers: { authorization: f.authP },
    payload: { source: 'family', flow, recipientEmail: email, scopes: ['progress'], operationId: uniq('op'), ...extra },
  });
}

async function seats(f: Fam, role: 'parent' | 'caregiver' | 'therapist' | 'teacher') {
  const { withTenantContext } = await import('@aivo/db');
  const { countRoleSeats } = await import('../src/lib/collaboration-seats.js');
  return withTenantContext(f.db, f.tenantId, (tx: any) => countRoleSeats(tx, f.learnerId, role));
}

test('an adult-journey invitation reserves the seat the calculator and the legacy route see (both directions)', { skip: SKIP }, async () => {
  // Pro: one caregiver seat.
  const f = await family('pro');
  const first = await invite(f, 'parent-caregiver', `${uniq('cg1')}@be07.test`);
  assert.equal(first.statusCode, 200, first.body);
  assert.deepEqual(await seats(f, 'caregiver'), { activeCount: 0, pendingReservedCount: 1, suspendedCount: 0 });

  const second = await invite(f, 'parent-caregiver', `${uniq('cg2')}@be07.test`);
  assert.equal(second.statusCode, 409, second.body);
  assert.equal(second.json().code, 'policy.denied_seat_limit');

  const legacy = await f.app.inject({
    method: 'POST',
    url: `/api/learners/${f.learnerId}/team/caregivers/invite`,
    headers: { authorization: f.authP },
    payload: { email: `${uniq('cg3')}@be07.test` },
  });
  assert.equal(legacy.statusCode, 409, `legacy route sees the adult-journey reservation: ${legacy.body}`);

  // Reverse direction: a legacy reservation blocks the adult-journey path.
  const g = await family('pro');
  const legacyFirst = await g.app.inject({
    method: 'POST',
    url: `/api/learners/${g.learnerId}/team/caregivers/invite`,
    headers: { authorization: g.authP },
    payload: { email: `${uniq('cg4')}@be07.test` },
  });
  assert.equal(legacyFirst.statusCode, 201, legacyFirst.body);
  const ajAfter = await invite(g, 'parent-caregiver', `${uniq('cg5')}@be07.test`);
  assert.equal(ajAfter.statusCode, 409, ajAfter.body);
});

test('concurrent invitations for the last seat produce exactly one winner', { skip: SKIP }, async () => {
  const f = await family('pro');
  const results = await Promise.all(
    Array.from({ length: 6 }, (_, i) => invite(f, 'parent-caregiver', `${uniq(`race${i}`)}@be07.test`)),
  );
  const codes = results.map((r: any) => r.statusCode).sort();
  assert.deepEqual(codes, [200, 409, 409, 409, 409, 409], results.map((r: any) => r.body).join('\n'));
  assert.equal((await seats(f, 'caregiver')).pendingReservedCount, 1);
});

test('Free, Pro and Premium caps hold on the adult-journey path', { skip: SKIP }, async () => {
  // Free: no caregiver/therapist seat; primary + one co-parent.
  const free = await family(null);
  const freeCg = await invite(free, 'parent-caregiver', `${uniq('fcg')}@be07.test`);
  assert.equal(freeCg.statusCode, 409, freeCg.body);
  assert.equal(freeCg.json().code, 'policy.denied_seat_limit');
  assert.equal((await invite(free, 'parent-second', `${uniq('fco1')}@be07.test`)).statusCode, 200);
  assert.equal((await invite(free, 'parent-second', `${uniq('fco2')}@be07.test`)).statusCode, 409, 'two-parent cap includes the primary parent');

  // Pro: one caregiver, no therapist.
  const pro = await family('pro');
  assert.equal((await invite(pro, 'parent-therapist', `${uniq('pth')}@be07.test`)).statusCode, 409);

  // Premium: three caregivers, one therapist.
  const prem = await family('premium');
  for (let i = 0; i < 3; i++) {
    const r = await invite(prem, 'parent-caregiver', `${uniq(`pcg${i}`)}@be07.test`);
    assert.equal(r.statusCode, 200, r.body);
  }
  assert.equal((await invite(prem, 'parent-caregiver', `${uniq('pcg4')}@be07.test`)).statusCode, 409);
  assert.equal((await invite(prem, 'parent-therapist', `${uniq('pth1')}@be07.test`)).statusCode, 200);
  assert.equal((await invite(prem, 'parent-therapist', `${uniq('pth2')}@be07.test`)).statusCode, 409);
});

test('withdraw and lapse release the seat; resend re-checks a lapsed reservation; acceptance converts its own', { skip: SKIP }, async () => {
  const { adultJourneyInvitations } = await import('@aivo/db');
  const { eq } = await import('drizzle-orm');
  const f = await family('pro');

  // Withdraw releases.
  const a = await invite(f, 'parent-caregiver', `${uniq('wa')}@be07.test`);
  assert.equal(a.statusCode, 200, a.body);
  const wd = await f.app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/invitations/${a.json().recordId}/withdraw`,
    headers: { authorization: f.authP },
    payload: { revision: a.json().revision },
  });
  assert.equal(wd.statusCode, 200, wd.body);
  assert.equal((await seats(f, 'caregiver')).pendingReservedCount, 0);

  // Lapse releases; resend of the lapsed one re-checks and is refused once the seat is taken.
  const b = await invite(f, 'parent-caregiver', `${uniq('lb')}@be07.test`);
  assert.equal(b.statusCode, 200, b.body);
  await f.db.update(adultJourneyInvitations).set({ expiresAt: new Date(Date.now() - 60_000) } as any).where(eq(adultJourneyInvitations.id, b.json().recordId));
  assert.equal((await seats(f, 'caregiver')).pendingReservedCount, 0, 'a lapsed invitation holds no seat');
  const cg = await f.mkAdult('CAREGIVER');
  const c = await invite(f, 'parent-caregiver', cg.email);
  assert.equal(c.statusCode, 200, c.body);
  const resendLapsed = await f.app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/invitations/${b.json().recordId}/resend`,
    headers: { authorization: f.authP },
    payload: { revision: b.json().revision },
  });
  assert.equal(resendLapsed.statusCode, 409, resendLapsed.body);
  assert.equal(resendLapsed.json().code, 'policy.denied_seat_limit');

  // Acceptance converts the reservation: one active, none pending.
  const acc = await f.app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/invitations/${c.json().recordId}/accept`,
    headers: { authorization: cg.auth },
    payload: { revision: c.json().revision, token: c.json().token },
  });
  assert.equal(acc.statusCode, 200, acc.body);
  assert.deepEqual(await seats(f, 'caregiver'), { activeCount: 1, pendingReservedCount: 0, suspendedCount: 0 });
});

test('an ended finite term releases its seat; district-sourced relationships never consume a family seat', { skip: SKIP }, async () => {
  const { adultJourneyMemberships } = await import('@aivo/db');
  const { eq } = await import('drizzle-orm');
  const f = await family('pro');
  const cg = await f.mkAdult('CAREGIVER');
  const inv = await invite(f, 'parent-caregiver', cg.email, { duration: '30-days' });
  assert.equal(inv.statusCode, 200, inv.body);
  const acc = await f.app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/invitations/${inv.json().recordId}/accept`,
    headers: { authorization: cg.auth },
    payload: { revision: inv.json().revision, token: inv.json().token },
  });
  assert.equal(acc.statusCode, 200, acc.body);
  assert.equal((await seats(f, 'caregiver')).activeCount, 1);
  assert.equal((await invite(f, 'parent-caregiver', `${uniq('full')}@be07.test`)).statusCode, 409);

  await f.db
    .update(adultJourneyMemberships)
    .set({ createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) } as any)
    .where(eq(adultJourneyMemberships.id, acc.json().membershipId));
  assert.equal((await seats(f, 'caregiver')).activeCount, 0, 'the ended term released the seat');
  assert.equal((await invite(f, 'parent-caregiver', `${uniq('next')}@be07.test`)).statusCode, 200);

  // A school-provided (district) caregiver relationship is not a family seat.
  const g = await family('pro');
  const schoolCg = await g.mkAdult('CAREGIVER');
  await g.db.insert(adultJourneyMemberships).values({
    tenantId: g.tenantId,
    learnerId: g.learnerId,
    source: 'district',
    userId: schoolCg.id,
    role: 'caregiver',
    originLabel: 'School provided',
    scopes: ['progress'],
    grantedBy: g.parent.id,
  } as any);
  assert.equal((await seats(g, 'caregiver')).activeCount, 0);
  assert.equal((await invite(g, 'parent-caregiver', `${uniq('fam')}@be07.test`)).statusCode, 200, 'the family seat is still open');
});

const RUNTIME_URL = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;

test(
  'on the non-bypassing app_runtime role the adult-journey seat count and last-seat race hold under RLS',
  { skip: SKIP || !RUNTIME_URL ? 'needs DATABASE_URL and AIVO_RLS_RUNTIME_DATABASE_URL' : false },
  async () => {
    const Fastify = (await import('fastify')).default;
    const { createDb } = await import('@aivo/db');
    const { registerAdultJourneyRoutes } = await import('../src/routes/adult-journeys.js');
    // Fixtures are seeded with the owner connection; every request runs on app_runtime.
    const f = await family('pro');
    const runtimeDb = createDb(RUNTIME_URL!);
    const runtimeApp = Fastify({ logger: false });
    (runtimeApp as any).db = runtimeDb;
    await registerAdultJourneyRoutes(runtimeApp);
    await runtimeApp.ready();
    try {
      const rf = { ...f, app: runtimeApp, db: runtimeDb };
      const results = await Promise.all(
        Array.from({ length: 4 }, (_, i) => invite(rf, 'parent-caregiver', `${uniq(`rt${i}`)}@be07.test`)),
      );
      assert.deepEqual(results.map((r: any) => r.statusCode).sort(), [200, 409, 409, 409], results.map((r: any) => r.body).join('\n'));
      assert.equal((await seats(rf, 'caregiver')).pendingReservedCount, 1, 'RLS-scoped count sees the adult-journey reservation');
    } finally {
      await runtimeApp.close();
      try {
        await (runtimeDb as any).$client?.end?.({ timeout: 2 });
      } catch {
        /* ignore */
      }
    }
  },
);
