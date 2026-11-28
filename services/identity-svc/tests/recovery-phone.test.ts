import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { recentContactProof, recoveryPhoneProvider } from '../src/services/recovery-phone.js';

test('contact changes require the appropriate fresh factor', () => {
  assert.equal(recentContactProof(undefined, false), false);
  assert.equal(recentContactProof([10, -1], false), false);
  assert.equal(recentContactProof([0, -1], false), true);
  assert.equal(recentContactProof([0, -1], true), false);
  assert.equal(recentContactProof([14, 0], true), true);
});

test('provider approval binds to both the intended reference and destination', async () => {
  assert.equal(recoveryPhoneProvider({}), null);
  const env = { TWILIO_ACCOUNT_SID: 'AC' + '0'.repeat(32), TWILIO_AUTH_TOKEN: 'test', RECOVERY_PHONE_VERIFY_SERVICE_SID: 'VA' + '0'.repeat(32) };
  const ref = 'VE' + '0'.repeat(32), number = '+12025550127';
  let response = { sid: ref, status: 'pending', to: number };
  const requests: string[] = [];
  const provider = recoveryPhoneProvider(env, async (url, init) => {
    requests.push(String(url));
    assert.equal(init?.method, 'POST');
    return Response.json(response);
  })!;
  assert.equal(await provider.start(number), ref);
  response = { sid: ref, status: 'approved', to: number };
  assert.equal(await provider.check(ref, number, '123456'), true);
  assert.equal(await provider.check(ref, '+12025550128', '123456'), false);
  assert.equal(await provider.check('another-reference', number, '123456'), false);
  assert.match(requests[0], /\/Verifications$/);
  assert.match(requests[1], /\/VerificationCheck$/);
});

test('enroll, replace, remove and audit a verified adult contact', { skip: !process.env.DATABASE_URL }, async (t) => {
  const Fastify = (await import('fastify')).default;
  const { createDb, closeDb, users, tenants, tenantMemberships, districtSettings, identityLinks, adultRecoveryPhones, emailOutbox, auditEvents } = await import('@aivo/db');
  const { eq } = await import('drizzle-orm');
  const { SignJWT } = await import('jose');
  const { registerRecoveryPhoneRoutes } = await import('../src/routes/recovery-phone.js');
  const { _resetClerkConfigCache } = await import('../src/lib/clerk/config.js');
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const issuer = 'https://clerk.recovery.example';
  process.env.AUTH_PROVIDER = 'dual';
  process.env.CLERK_SECRET_KEY = 'sk_test_recovery_fixture';
  process.env.CLERK_JWT_KEY = publicKey.export({ format: 'pem', type: 'spki' }).toString();
  process.env.CLERK_AUTHORIZED_PARTIES = 'https://app.recovery.example';
  process.env.CLERK_ISSUER = issuer;
  process.env.AIVO_AUTH_ENTRY_V2 = 'true';
  _resetClerkConfigCache();

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  const actor = randomUUID(), sub = 'user_' + actor, email = actor + '@example.test';
  const number = '+12025550127', replacement = '+12025550128';
  const root = '/api/account/recovery-contact';
  const provider = { start: async (n: string) => 'fixture-' + n, check: async (r: string, n: string, c: string) => r === 'fixture-' + n && c === '123456' };
  registerRecoveryPhoneRoutes(app, db, () => provider);
  t.after(async () => { await app.close(); await closeDb(db); });
  await db.insert(users).values({ id: actor, role: 'PARENT', email, emailVerified: true, name: 'Contact fixture' });
  await db.insert(identityLinks).values({ userId: actor, issuer, externalId: sub, provider: 'clerk' });
  async function headers(sid = 'sess_contact', fva = [0, -1]) {
    const jwt = await new SignJWT({ sid, fva }).setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setSubject(sub).setIssuer(issuer).setIssuedAt().setNotBefore(0).setExpirationTime('5m').sign(privateKey);
    return { authorization: 'Bearer ' + jwt };
  }
  const fresh = await headers(), stale = await headers('sess_stale', [20, -1]);
  async function start(phoneNumber: string) {
    const res = await app.inject({ method: 'POST', url: root + '/phone', headers: fresh, payload: { phoneNumber } });
    assert.equal(res.statusCode, 202, res.body);
    return res.json().challengeId as string;
  }
  function confirm(challengeId: string, code: string, h = fresh) {
    return app.inject({ method: 'POST', url: root + '/phone/confirm', headers: h, payload: { challengeId, code } });
  }
  assert.equal((await app.inject({ method: 'GET', url: root })).statusCode, 401);
  assert.equal((await app.inject({ method: 'DELETE', url: root + '/phone', headers: stale })).statusCode, 403);
  const first = await start(number);
  assert.equal((await confirm(first, '000000')).statusCode, 422);
  assert.equal((await confirm(first, '123456', await headers('sess_other'))).statusCode, 422);
  assert.equal((await confirm(first, '123456')).statusCode, 200);
  assert.equal((await confirm(first, '123456')).statusCode, 422);
  const next = await start(replacement);
  assert.equal((await app.inject({ method: 'GET', url: root, headers: fresh })).json().phone.ending, '0127');
  assert.equal((await confirm(next, '123456')).json().phone.ending, '0128');
  const [stored] = await db.select().from(adultRecoveryPhones).where(eq(adultRecoveryPhones.userId, actor));
  assert.notEqual(stored.encryptedNumber, replacement);
  assert.equal(stored.pendingNumber, null);
  assert.equal((await app.inject({ method: 'DELETE', url: root + '/phone', headers: fresh })).json().phone, null);
  assert.equal((await db.select().from(adultRecoveryPhones).where(eq(adultRecoveryPhones.userId, actor))).length, 0);
  assert.equal((await db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email))).length, 3);
  await start(number);
  assert.equal((await app.inject({ method: 'DELETE', url: root + '/phone', headers: fresh })).json().phone, null);
  assert.equal((await db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email))).length, 3);
  const receipts = await db.select().from(auditEvents).where(eq(auditEvents.userId, actor));
  assert.deepEqual(receipts.map(r => r.eventType).sort(), [
    'recovery_contact_challenge_canceled', 'recovery_contact_challenge_requested',
    'recovery_contact_challenge_requested', 'recovery_contact_challenge_requested', 'recovery_contact_removed',
    'recovery_contact_verified', 'recovery_contact_verified',
  ]);
  for (const receipt of receipts) {
    assert.equal(receipt.resourceType, 'account_recovery_contact');
    assert.equal(receipt.resourceId, null);
    assert.deepEqual(receipt.details, {});
  }
  const [district] = await db.insert(tenants).values({ name: 'Account policy fixture' }).returning({ id: tenants.id });
  await db.insert(tenantMemberships).values({ tenantId: district.id, userId: actor, role: 'SCHOOL_ADMIN' });
  const elevated = await app.inject({ method: 'DELETE', url: root + '/phone', headers: fresh });
  assert.equal(elevated.statusCode, 403);
  assert.equal(elevated.json().clerk_error.metadata.reverification.level, 'second_factor');
  assert.equal((await app.inject({ method: 'DELETE', url: root + '/phone', headers: await headers('sess_elevated', [1, 0]) })).statusCode, 200);
  await db.update(tenantMemberships).set({role:'TEACHER'}).where(eq(tenantMemberships.userId, actor));
  await db.insert(districtSettings).values({ tenantId: district.id, featureOverrides:{forceMfa:true} });
  assert.equal((await app.inject({ method:'DELETE', url:root + '/phone', headers:fresh })).statusCode, 403);
  await db.update(users).set({ role: 'LEARNER' }).where(eq(users.id, actor));
  assert.equal((await app.inject({ method: 'GET', url: root, headers: fresh })).statusCode, 403);
});
