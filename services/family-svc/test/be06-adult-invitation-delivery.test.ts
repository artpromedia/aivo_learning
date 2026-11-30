/**
 * BE-06 — family-team invitation issue/resend hands the link to the durable
 * team-invite mail path and reports what actually happened.
 *
 * The adult-journey issue/resend routes used to record `deliveries[].status
 * = "queued"` and return the raw token, while no code handed the link to a
 * mail service: the parent saw success and the invitee received nothing.
 * Pinned here on real Postgres with a stubbed comms-svc:
 *
 *   • issue → the link goes to the RECIPIENT's address (a mailbox separate
 *     from the parent's) through comms-svc and the email_outbox row records
 *     it; the invitee accepts with the link exactly as delivered;
 *   • comms-svc unset (dev) → a durable pending outbox row, reported as
 *     queued (held for the drain), never "sent";
 *   • comms-svc failing → emailDelivery "failed" + retryable, the invitation
 *     stays pending, the failed outbox row is left for the comms drain;
 *   • resend → the earlier undelivered outbox row is superseded so the drain
 *     cannot mail the dead link, the old link no longer resolves or accepts,
 *     the new link is delivered and accepts.
 *
 * Skips without DATABASE_URL (repo pattern).
 */
import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { dbSuiteSkip } from './helpers/db-gate.js';
import { assignConsumerPlan } from './helpers/plan.js';

const SKIP = dbSuiteSkip();
const realFetch = globalThis.fetch;
const savedComms = process.env.COMMS_SVC_URL;
const savedKey = process.env.INTERNAL_SERVICE_KEY;

let shared: { app: any; db: any } | null = null;
async function bootstrap() {
  if (shared) return shared;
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

afterEach(() => {
  globalThis.fetch = realFetch;
  if (savedComms === undefined) delete process.env.COMMS_SVC_URL;
  else process.env.COMMS_SVC_URL = savedComms;
  if (savedKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
  else process.env.INTERNAL_SERVICE_KEY = savedKey;
});

type Sent = { to: string; acceptUrl: string; role: string; learnerName: string };

/** Stub comms-svc. `mode` decides each call's outcome; every call is captured. */
function stubComms(mode: () => 'sent' | 'http500' | 'unreachable') {
  process.env.COMMS_SVC_URL = 'http://comms.stub';
  process.env.INTERNAL_SERVICE_KEY = process.env.INTERNAL_SERVICE_KEY || 'be06-internal-key-for-tests-only';
  const mailbox: Sent[] = [];
  globalThis.fetch = (async (url: any, init?: any) => {
    const target = String(url);
    if (!target.startsWith('http://comms.stub')) return realFetch(url, init);
    const m = mode();
    if (m === 'unreachable') throw new Error('connect ECONNREFUSED');
    if (m === 'http500') return new Response('boom', { status: 500 });
    const body = JSON.parse(String(init?.body ?? '{}'));
    mailbox.push({ to: body.to, acceptUrl: body.acceptUrl, role: body.role, learnerName: body.learnerName });
    return new Response(JSON.stringify({ status: 'sent', messageId: `msg-${mailbox.length}` }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return mailbox;
}

async function bearer(claims: Record<string, unknown>) {
  const { signJWT } = await import('@aivo/security');
  return `Bearer ${await signJWT(claims, '15m')}`;
}

async function seed(app: any, db: any) {
  const { tenants, users } = await import('@aivo/db');
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(tenants).values({ name: `be06-${stamp}`, type: 'B2C_FAMILY' } as any).returning();
  const mk = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `${name.toLowerCase().replace(/\s+/g, '-')}-${stamp}@be06.test`, emailVerified: true } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mk('PARENT', 'BE06 Parent');
  const caregiver = await mk('CAREGIVER', 'BE06 Caregiver');
  const authP = await bearer({ sub: parent.id, tenantId: tenant.id, role: 'PARENT', email: parent.email });
  const authC = await bearer({ sub: caregiver.id, tenantId: tenant.id, role: 'CAREGIVER', email: caregiver.email });
  const ob = await app.inject({
    method: 'POST',
    url: '/api/family/adult-journeys/onboarding',
    headers: { authorization: authP },
    payload: { learnerName: 'Delivery Kid', declared: true },
  });
  assert.equal(ob.statusCode, 200, ob.body);
  const learnerId = ob.json().learnerId as string;
  await assignConsumerPlan(db, { learnerId, tenantId: tenant.id, accountOwnerId: parent.id, planId: 'premium' });
  return { stamp, parent, caregiver, authP, authC, learnerId };
}

function issue(app: any, s: Awaited<ReturnType<typeof seed>>, op: string) {
  return app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/learners/${s.learnerId}/invitations`,
    headers: { authorization: s.authP },
    payload: { source: 'family', flow: 'parent-caregiver', recipientEmail: s.caregiver.email, scopes: ['progress'], operationId: op },
  });
}

function tokenFromUrl(acceptUrl: string): string {
  return new URL(acceptUrl).searchParams.get('token') ?? '';
}

async function invitationRow(db: any, id: string) {
  const { adultJourneyInvitations } = await import('@aivo/db');
  const { eq } = await import('drizzle-orm');
  const [row] = await db.select().from(adultJourneyInvitations).where(eq(adultJourneyInvitations.id, id));
  return row;
}

async function outboxRows(db: any, invitationId: string) {
  const { emailOutbox } = await import('@aivo/db');
  const { sql } = await import('drizzle-orm');
  return db.select().from(emailOutbox).where(sql`${emailOutbox.metadata}->>'invitationId' = ${invitationId}`);
}

test('issue delivers the link to the recipient mailbox and the invitee accepts with the delivered link', { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const s = await seed(app, db);
  const mailbox = stubComms(() => 'sent');

  const res = await issue(app, s, `be06-sent-${s.stamp}`);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().emailDelivery.status, 'sent');
  assert.equal(res.json().emailDelivery.retryable, false);

  assert.equal(mailbox.length, 1);
  assert.equal(mailbox[0].to, s.caregiver.email, 'delivered to the invitee, not the parent');
  assert.notEqual(mailbox[0].to, s.parent.email);
  assert.equal(mailbox[0].learnerName, 'Delivery Kid');
  const deliveredToken = tokenFromUrl(mailbox[0].acceptUrl);
  assert.ok(deliveredToken.length > 20, 'the delivered link carries the invitation secret');

  const row = await invitationRow(db, res.json().recordId);
  assert.equal(row.deliveries[0].status, 'sent');
  assert.equal(row.deliveries[0].outcome, 'sent');
  const outbox = await outboxRows(db, res.json().recordId);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].status, 'sent');
  assert.equal(outbox[0].toEmail, s.caregiver.email);

  // Idempotent replay of the same operation sends nothing twice.
  const replay = await issue(app, s, `be06-sent-${s.stamp}`);
  assert.equal(replay.statusCode, 200);
  assert.equal(replay.json().receipt, 'existing-pending');
  assert.equal(mailbox.length, 1);

  const accept = await app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/invitations/${res.json().recordId}/accept`,
    headers: { authorization: s.authC },
    payload: { revision: res.json().revision, token: deliveredToken },
  });
  assert.equal(accept.statusCode, 200, accept.body);
});

test('comms-svc unset in dev: durable pending outbox row, reported queued, never sent', { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const s = await seed(app, db);
  delete process.env.COMMS_SVC_URL;

  const res = await issue(app, s, `be06-dev-${s.stamp}`);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().emailDelivery.status, 'pending');
  const outbox = await outboxRows(db, res.json().recordId);
  assert.equal(outbox.length, 1, 'the link is held durably for the comms drain');
  assert.equal(outbox[0].status, 'pending');
  assert.equal(outbox[0].toEmail, s.caregiver.email);
  const row = await invitationRow(db, res.json().recordId);
  assert.equal(row.deliveries[0].status, 'queued');
  assert.equal(row.deliveries[0].outcome, 'pending');
});

test('a failed send is reported retryable; resend supersedes the dead link and delivers a working one', { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const s = await seed(app, db);
  let mode: 'sent' | 'http500' | 'unreachable' = 'http500';
  const mailbox = stubComms(() => mode);

  const res = await issue(app, s, `be06-fail-${s.stamp}`);
  assert.equal(res.statusCode, 200, 'the invitation itself committed');
  assert.equal(res.json().emailDelivery.status, 'failed');
  assert.equal(res.json().emailDelivery.retryable, true);
  const recordId = res.json().recordId as string;
  const firstToken = res.json().token as string;
  let row = await invitationRow(db, recordId);
  assert.equal(row.status, 'pending', 'still pending; recoverable');
  assert.equal(row.deliveries[0].status, 'failed');
  assert.equal(row.deliveries[0].retryable, true);
  let outbox = await outboxRows(db, recordId);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].status, 'failed', 'left for the comms drain to retry');

  // An unreachable messaging service is also loud and retryable.
  mode = 'unreachable';
  const res2 = await app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/invitations/${recordId}/resend`,
    headers: { authorization: s.authP },
    payload: { revision: res.json().revision },
  });
  assert.equal(res2.statusCode, 200, res2.body);
  assert.equal(res2.json().emailDelivery.status, 'failed');

  mode = 'sent';
  const resend = await app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/invitations/${recordId}/resend`,
    headers: { authorization: s.authP },
    payload: { revision: res2.json().revision },
  });
  assert.equal(resend.statusCode, 200, resend.body);
  assert.equal(resend.json().emailDelivery.status, 'sent');
  assert.equal(mailbox.length, 1);
  const newToken = tokenFromUrl(mailbox[0].acceptUrl);
  assert.notEqual(newToken, firstToken);

  outbox = await outboxRows(db, recordId);
  const byStatus = outbox.map((r: any) => r.status).sort();
  assert.deepEqual(byStatus, ['sent', 'superseded', 'superseded'], 'earlier undelivered links can no longer be drained');

  row = await invitationRow(db, recordId);
  const current = row.deliveries.filter((d: any) => d.current);
  assert.equal(current.length, 1);
  assert.equal(current[0].status, 'sent');
  assert.equal(row.deliveries.length, 3);

  // The superseded link is dead; the delivered one accepts.
  const oldResolve = await app.inject({
    method: 'POST',
    url: '/api/family/adult-journeys/invitations/resolve',
    headers: { authorization: s.authC },
    payload: { token: firstToken },
  });
  assert.notEqual(oldResolve.statusCode, 200, 'the superseded link no longer resolves');
  const oldAccept = await app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/invitations/${recordId}/accept`,
    headers: { authorization: s.authC },
    payload: { revision: resend.json().revision, token: firstToken },
  });
  assert.notEqual(oldAccept.statusCode, 200, 'the superseded link cannot accept');
  const accept = await app.inject({
    method: 'POST',
    url: `/api/family/adult-journeys/invitations/${recordId}/accept`,
    headers: { authorization: s.authC },
    payload: { revision: resend.json().revision, token: newToken },
  });
  assert.equal(accept.statusCode, 200, accept.body);
});
