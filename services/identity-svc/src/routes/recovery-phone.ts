import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import { adultRecoveryPhones as phones, appendAudit, auditEvents, districtSettings, emailOutbox, identityLinks, tenantMemberships, userRoles, users, type Database } from '@aivo/db';
import { encryptSecret, decryptSecret, isEnterpriseAdminRole, isPlatformRole } from '@aivo/security';
import { reverificationError } from '@clerk/backend/internal';
import { verifyClerkSessionToken } from '../lib/clerk/verify.js';
import { consumeAuthBucket } from '../lib/auth-abuse.js';
import { authEntryV2 } from '../lib/auth-entry.js';
import { identityRouteLog } from '../lib/route-log.js';
import { recentContactProof, recoveryPhoneProvider } from '../services/recovery-phone.js';

const root = '/api/account/recovery-contact';
const cleared = { challengeId: null, pendingNumber: null, providerReference: null, expiresAt: null, pendingSession: null };
type Actor = { id: string; email: string; sessionId: string; tenantId: string | null };

async function actor(db: Database, req: FastifyRequest, res: FastifyReply, mutate: boolean): Promise<Actor | undefined> {
  res.header('Cache-Control', 'no-store');
  if (!authEntryV2()) { res.code(404).send(); return; }
  const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  const proof = bearer ? await verifyClerkSessionToken(bearer) : null;
  if (!proof?.ok) { res.code(401).send({ error: 'sign_in_required' }); return; }
  const [user] = await db.select({ id: users.id, email: users.email, tenantId: users.tenantId,
    verified: users.emailVerified, role: users.role, inactive: users.deactivatedAt, mfa: users.mfaEnabled })
    .from(identityLinks).innerJoin(users, eq(users.id, identityLinks.userId))
    .where(and(eq(identityLinks.provider, 'clerk'), eq(identityLinks.status, 'active'),
      eq(identityLinks.issuer, proof.token.issuer), eq(identityLinks.externalId, proof.token.subject))).limit(1);
  if (!user || user.inactive || user.role === 'LEARNER' || isPlatformRole(user.role) || !user.email || !user.verified) {
    res.code(403).send({ error: 'verified_adult_required' }); return;
  }
  // The phone belongs to the whole account. Apply its strongest assigned role,
  // including a privileged secondary role in another tenant.
  const [roles, memberships] = await Promise.all([
    db.select({ role: userRoles.role, tenantId: userRoles.tenantId }).from(userRoles)
      .where(eq(userRoles.userId, user.id)),
    db.select({ role: tenantMemberships.role, tenantId: tenantMemberships.tenantId }).from(tenantMemberships)
      .where(and(eq(tenantMemberships.userId, user.id), eq(tenantMemberships.status, 'active'))),
  ]);
  const assignments = [...roles, ...memberships];
  if (assignments.some(({ role }) => isPlatformRole(role))) {
    res.code(403).send({ error: 'verified_adult_required' }); return;
  }
  const tenants = [...new Set([user.tenantId, ...assignments.map(r => r.tenantId)].filter((id): id is string => !!id))];
  const policies = mutate && tenants.length ? await db.select({ overrides: districtSettings.featureOverrides })
    .from(districtSettings).where(inArray(districtSettings.tenantId, tenants)) : [];
  const second = user.mfa === true || isEnterpriseAdminRole(user.role) ||
    assignments.some(({ role }) => isEnterpriseAdminRole(role)) ||
    policies.some(({ overrides }) => (overrides as { forceMfa?: boolean } | null)?.forceMfa === true);
  if (mutate && !recentContactProof(proof.token.factorAge, second)) {
    res.code(403).send({ error: 'reverification_required', ...reverificationError({ level: second ? 'second_factor' : 'first_factor', afterMinutes: 10 }) }); return;
  }
  return { id: user.id, email: user.email, sessionId: proof.token.sessionId, tenantId: user.tenantId };
}

async function limited(db: Database, res: FastifyReply, purpose: string, subject: string, maximum: number, window: number) {
  const bucket = await consumeAuthBucket(db, purpose, subject, maximum, window);
  if (!bucket.allowed) res.header('Retry-After', String(bucket.retryAfterSeconds)).code(429).send({ error: 'try_later' });
  return !bucket.allowed;
}

function emailNotice(user: Actor, removed: boolean) {
  const subject = removed ? 'Your AIVO recovery phone was removed' : 'Your AIVO recovery phone was verified';
  return { tenantId: user.tenantId, toEmail: user.email, subject, sendKind: 'raw', tag: 'recovery_contact_change',
    textBody: subject + '. If you did not make this change, open AIVO and contact support from Account security.' };
}

export function registerRecoveryPhoneRoutes(app: FastifyInstance, db: Database, providerForRequest = recoveryPhoneProvider) {
  // Unfinished challenges expire even when the account never returns.
  const cleanup = setInterval(async () => {
    if (!authEntryV2()) return;
    try {
      await db.execute(sql`UPDATE adult_recovery_phones SET challenge_id = NULL, pending_number = NULL,
        provider_reference = NULL, pending_session = NULL, expires_at = NULL
        WHERE expires_at <= now() AND user_id IN (SELECT user_id FROM adult_recovery_phones
          WHERE expires_at <= now() ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED)`);
    } catch {
      identityRouteLog.logger.error({ event: 'recovery_contact_expiry_failed' }, 'Recovery contact expiry failed');
    }
  }, 60_000);
  cleanup.unref();
  app.addHook('onClose', async () => { clearInterval(cleanup); });

  app.get(root, async (req, res) => {
    const user = await actor(db, req, res, false);
    if (!user) return;
    const [row] = await db.select({ ending: phones.lastFour }).from(phones).where(eq(phones.userId, user.id));
    return { phone: row?.ending ? { ending: row.ending } : null, available: Boolean(providerForRequest()) };
  });

  app.post<{ Body: { phoneNumber: string } }>(root + '/phone', { schema: { body: {
    type: 'object', additionalProperties: false, required: ['phoneNumber'], properties: { phoneNumber: { type: 'string', pattern: '^\\+[1-9][0-9]{7,14}$' } },
  } } }, async (req, res) => {
    const user = await actor(db, req, res, true);
    if (!user) return;
    const provider = providerForRequest();
    if (!provider) return res.code(503).send({ error: 'contact_verification_unavailable' });
    const number = req.body.phoneNumber;
    if (await limited(db, res, 'recovery-contact-ip', req.ip, 60, 900) ||
        await limited(db, res, 'recovery-contact-actor', user.id, 5, 900) ||
        await limited(db, res, 'recovery-contact-destination', number, 5, 900)) return;
    const challengeId = randomUUID();
    const pending = { challengeId, pendingNumber: encryptSecret(number), pendingSession: user.sessionId,
      expiresAt: new Date(Date.now() + 600_000), providerReference: null };
    await db.transaction(async (tx) => {
      await tx.insert(phones).values({ userId: user.id, ...pending }).onConflictDoUpdate({ target: phones.userId, set: pending });
      await appendAudit(tx, 'audit_events', auditEvents, { userId: user.id, tenantId: user.tenantId,
        eventType: 'recovery_contact_challenge_requested', resourceType: 'account_recovery_contact' });
    });
    let reference: string | null;
    try { reference = await provider.start(number); } catch { return res.code(503).send({ error: 'contact_verification_unavailable' }); }
    if (!reference) return res.code(422).send({ error: 'cannot_verify_number' });
    const [owned] = await db.update(phones).set({ providerReference: reference })
      .where(and(eq(phones.userId, user.id), eq(phones.challengeId, challengeId))).returning({ id: phones.challengeId });
    if (!owned) return res.code(409).send({ error: 'verification_replaced' });
    return res.code(202).send({ challengeId, ending: number.slice(-4) });
  });

  app.post<{ Body: { challengeId: string; code: string } }>(root + '/phone/confirm', { schema: { body: {
    type: 'object', additionalProperties: false, required: ['challengeId','code'], properties: {
      challengeId: { type: 'string', format: 'uuid' }, code: { type: 'string', pattern: '^[0-9]{4,10}$' },
    },
  } } }, async (req, res) => {
    const user = await actor(db, req, res, true);
    if (!user) return;
    const provider = providerForRequest();
    if (!provider) return res.code(503).send({ error: 'contact_verification_unavailable' });
    if (await limited(db, res, 'recovery-contact-check', user.id, 10, 600)) return;
    const { challengeId, code } = req.body;
    const match = () => and(eq(phones.userId, user.id), eq(phones.pendingSession, user.sessionId),
      eq(phones.challengeId, challengeId), gt(phones.expiresAt, new Date()));
    const [row] = await db.select().from(phones).where(match()).limit(1);
    if (!row?.providerReference || !row.pendingNumber) return res.code(422).send({ error: 'verification_failed' });
    const number = decryptSecret(row.pendingNumber);
    let approved: boolean;
    try { approved = await provider.check(row.providerReference, number, code); } catch { return res.code(503).send({ error: 'contact_verification_unavailable' }); }
    if (!approved) return res.code(422).send({ error: 'verification_failed' });
    const ending = number.slice(-4);
    const updated = await db.transaction(async (tx) => {
      const [current] = await tx.update(phones).set({ ...cleared, encryptedNumber: row.pendingNumber,
        verifiedAt: new Date(), lastFour: ending }).where(match()).returning({ id: phones.userId });
      if (current) {
        await appendAudit(tx, 'audit_events', auditEvents, { userId: user.id, tenantId: user.tenantId,
          eventType: 'recovery_contact_verified', resourceType: 'account_recovery_contact' });
        await tx.insert(emailOutbox).values(emailNotice(user, false));
      }
      return Boolean(current);
    });
    return updated ? { phone: { ending } } : res.code(409).send({ error: 'verification_replaced' });
  });

  app.delete(root + '/phone', async (req, res) => {
    const user = await actor(db, req, res, true);
    if (!user) return;
    await db.transaction(async (tx) => {
      const [removed] = await tx.delete(phones).where(eq(phones.userId, user.id)).returning({ verifiedAt: phones.verifiedAt });
      if (removed) {
        await appendAudit(tx, 'audit_events', auditEvents, { userId: user.id, tenantId: user.tenantId,
          eventType: removed.verifiedAt ? 'recovery_contact_removed' : 'recovery_contact_challenge_canceled',
          resourceType: 'account_recovery_contact' });
        if (removed.verifiedAt) await tx.insert(emailOutbox).values(emailNotice(user, true));
      }
    });
    return { phone: null };
  });
}
