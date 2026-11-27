import { createHash } from "node:crypto";
import type { createDb } from "@aivo/db";
import {
  registerGovernanceSubscriber,
  verifyFamilyErasureProof,
  type GovernanceSubjectRequest,
} from "@aivo/enterprise-core";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { safetyEmailCategory } from "../lib/safety-email-categories.js";

type Db = ReturnType<typeof createDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const deliveryOwner = "comms-delivery-processors";

async function changed(tx: Tx, statement: SQL) {
  const [row] = await tx.execute(sql`WITH changed AS (${statement} RETURNING 1)
    SELECT count(*)::int AS count FROM changed`);
  return Number(row.count);
}

async function erase(
  tx: Tx,
  { dsarId, tenantId, subjectId, subjectType }: GovernanceSubjectRequest,
) {
  if (
    ![dsarId, tenantId, subjectId].every((id) => typeof id === "string" && uuid.test(id)) ||
    !["learner", "user"].includes(subjectType)
  )
    throw new Error("invalid_family_scope");
  await tx.execute(sql`SELECT set_config('app.tenant_id',${tenantId},true)`);
  const [scope] = await tx.execute(sql`SELECT u.id AS actor_id,
    CASE WHEN u.email_verified AND NOT EXISTS (
      SELECT 1 FROM users other WHERE other.id<>u.id AND lower(trim(other.email))=lower(trim(u.email))
    ) THEN lower(trim(u.email)) END AS personal_email
    FROM family_deletion_subjects s JOIN account_deletion_requests q ON q.id=s.request_id
    JOIN dsar_requests d ON d.id=s.dsar_id AND d.tenant_id=q.tenant_id
      AND d.subject_type=s.subject_type AND d.subject_id=s.subject_id
    JOIN tenants t ON t.id=q.tenant_id
    LEFT JOIN learners l ON s.subject_type='learner' AND l.id=s.subject_id AND l.tenant_id=q.tenant_id
    LEFT JOIN users u ON u.id=CASE WHEN s.subject_type='learner' THEN l.user_id ELSE s.subject_id END
      AND u.tenant_id=q.tenant_id AND (s.subject_type='user' OR
        (u.role='LEARNER' AND NOT EXISTS(SELECT 1 FROM learners sibling WHERE sibling.user_id=u.id AND sibling.id<>l.id)))
    WHERE d.id=${dsarId}::uuid AND q.tenant_id=${tenantId}::uuid AND s.subject_id=${subjectId}::uuid
      AND s.subject_type=${subjectType} AND d.type='erasure' AND d.status IN ('approved','fulfilling')
      AND q.status='processing' AND q.billing_receipt IS NOT NULL AND s.disposition='erase'
      AND q.requested_at + interval '30 days' <= now()
      AND ((s.subject_type='learner' AND t.type='B2C_FAMILY' AND l.parent_id=q.user_id
          AND (q.scope='account' OR (q.scope='learner' AND q.learner_id=l.id)))
        OR (s.subject_type='user' AND q.scope='account' AND u.id=q.user_id AND u.role='PARENT'
          AND NOT EXISTS (SELECT 1 FROM learners child WHERE child.parent_id=u.id)))
      AND NOT EXISTS (SELECT 1 FROM legal_holds h WHERE h.tenant_id=q.tenant_id AND h.released_at IS NULL
        AND (h.expires_at IS NULL OR h.expires_at>now()) AND
        ((h.scope_type='tenant' AND h.scope_id=q.tenant_id::text) OR
         (h.scope_type='learner' AND h.scope_id=s.subject_id::text) OR
         (h.scope_type='district' AND h.scope_id IN (l.district_id,s.district_id))))`);
  if (!scope) throw new Error("family_erasure_not_authorized");

  const learnerId = subjectType === "learner" ? subjectId : null;
  const actor = typeof scope.actor_id === "string" ? scope.actor_id : null;
  const email = typeof scope.personal_email === "string" ? scope.personal_email : null;
  // ai-svc speech_buddy.events.hash_learner_id; never discard an undelivered safety page.
  const safetyHash = learnerId
    ? createHash("sha256")
        .update("aivo-spbuddy:" + learnerId)
        .digest("hex")
        .slice(0, 32)
    : null;
  const [safety] = await tx.execute(sql`SELECT EXISTS(SELECT 1 FROM safety_hard_flag_queue
    WHERE learner_id_hash=${safetyHash} AND sent_at IS NULL) AS pending`);
  if (safety.pending) throw new Error("safety_page_pending");
  const emailScope = sql`(tenant_id=${tenantId}::uuid OR tenant_id IS NULL) AND (
    lower(trim(to_email))=${email} OR metadata->>'learnerId'=${learnerId}
    OR template_model->>'learnerId'=${learnerId} OR metadata->>'userId'=${actor}
    OR dedupe_key IN (SELECT 'speech-buddy-safety:moderator:' || correlation_id
      FROM safety_hard_flag_queue WHERE learner_id_hash=${safetyHash}))`;
  const pushScope = sql`(learner_id=${learnerId}::uuid OR user_id=${actor}::uuid)`;

  // Lock before collecting external references and withdrawing queued sends.
  // A worker already handing a message to a provider must finish first.
  const mail = await tx.execute<{
    status: string;
    provider_message_id: string | null;
    tag: string | null;
    template_alias: string | null;
    dedupe_key: string | null;
  }>(
    sql`SELECT status,provider_message_id,tag,template_alias,dedupe_key FROM email_outbox WHERE ${emailScope} FOR UPDATE`,
  );
  const push = await tx.execute(
    sql`SELECT status FROM notification_push_dispatches WHERE ${pushScope} FOR UPDATE`,
  );
  if ([...mail, ...push].some((row) => row.status === "sending"))
    throw new Error("delivery_in_flight");
  if (
    mail.some(
      (row) =>
        safetyEmailCategory(row) && ["pending", "failed", "dead_letter"].includes(row.status),
    )
  ) {
    throw new Error("safety_delivery_unconfirmed");
  }
  const refs = [
    ...new Set(
      mail.flatMap((row) => {
        const ref = row.provider_message_id;
        return typeof ref === "string" &&
          /^[A-Za-z0-9_.:-]{1,160}$/.test(ref) &&
          ![tenantId, subjectId, dsarId, actor].includes(ref)
          ? [ref]
          : [];
      }),
    ),
  ];
  // Direct SMS, push and historical mail may already have left the transport
  // ledger. The delivery custodian reconciles all rails even with zero local rows.
  await tx.execute(sql`INSERT INTO family_erasure_owner_tasks (tenant_id,dsar_id,owner,provider_refs)
    VALUES (${tenantId}::uuid,${dsarId}::uuid,${deliveryOwner},${JSON.stringify(refs)}::jsonb)
    ON CONFLICT (dsar_id,owner) DO UPDATE
    SET status='queued', dispatched_at=NULL, dispatched_by=NULL, case_digest=NULL, next_attempt_at=now(),
      provider_refs=(SELECT jsonb_agg(DISTINCT ref) FROM jsonb_array_elements(
      family_erasure_owner_tasks.provider_refs || excluded.provider_refs) ref)
    WHERE NOT family_erasure_owner_tasks.provider_refs @> excluded.provider_refs`);
  const [proof] = await tx.execute(sql`SELECT p.proof FROM family_erasure_owner_tasks w
    JOIN family_erasure_owner_proofs p USING (dsar_id,tenant_id,owner)
    WHERE w.tenant_id=${tenantId}::uuid AND w.dsar_id=${dsarId}::uuid AND w.owner=${deliveryOwner}
      AND w.status='confirmed' AND w.dispatched_at IS NOT NULL AND p.proof->>'subjectId'=${subjectId}
      AND p.proof->>'subjectType'=${subjectType} AND p.proof->>'tenantId'=${tenantId}
      AND p.proof->>'dsarId'=${dsarId} AND p.proof->>'owner'=${deliveryOwner}
      AND p.proof->>'disposition' IN ('erased','no_records')
      AND (p.proof->>'confirmedAt')::timestamptz>=w.dispatched_at`);
  // A webhook or a newly attempted push after sign-off needs fresh dispatch
  // and evidence. Do not let an immutable prior receipt cover a later transfer.
  const confirmation = proof?.proof;
  if (!verifyFamilyErasureProof(confirmation)) {
    // Keep completed rows as evidence and withdraw unsent retries while the
    // custodian reconciles historical transfers.
    await tx.execute(sql`UPDATE email_outbox SET status='superseded',updated_at=now()
      WHERE ${emailScope} AND status IN ('pending','failed')`);
    await tx.execute(sql`UPDATE notification_push_dispatches SET status='suppressed',reason='subject_erasure'
      WHERE ${pushScope} AND status IN ('queued','deferred')`);
    return null;
  }
  const [later] = await tx.execute(sql`SELECT EXISTS(
    SELECT 1 FROM email_outbox WHERE ${emailScope} AND status NOT IN ('pending','superseded')
      AND updated_at>${confirmation.confirmedAt}::timestamptz
    UNION ALL SELECT 1 FROM notification_push_dispatches WHERE ${pushScope}
      AND attempted_at>${confirmation.confirmedAt}::timestamptz) AS found`);
  if (later.found) {
    await tx.execute(sql`UPDATE family_erasure_owner_tasks SET status='queued', dispatched_at=NULL,
      dispatched_by=NULL,case_digest=NULL,next_attempt_at=now() WHERE tenant_id=${tenantId}::uuid
      AND dsar_id=${dsarId}::uuid AND owner=${deliveryOwner}`);
    return null;
  }

  const threads = sql`SELECT id FROM message_threads WHERE learner_id=${learnerId}::uuid
    AND (learner_tenant_id=${tenantId}::uuid OR (learner_tenant_id IS NULL AND tenant_id=${tenantId}::uuid))`;
  const personalThreads = sql`SELECT id FROM message_threads WHERE learner_tenant_id=${tenantId}::uuid OR
    (tenant_id=${tenantId}::uuid AND learner_tenant_id IS NULL AND
      (learner_id IS NULL OR EXISTS(SELECT 1 FROM learners WHERE id=message_threads.learner_id AND tenant_id=${tenantId}::uuid)))`;
  const messages = sql`thread_id IN (${threads}) OR (sender_user_id=${actor}::uuid AND thread_id IN (${personalThreads}))`;
  const counts: Record<string, number> = {};
  counts.message_replays = await changed(
    tx,
    sql`DELETE FROM idempotency_keys WHERE
    (route LIKE 'POST /api/comms/threads/:threadId/messages|actor:%' AND
      response_body#>>'{response,message,id}' IN (SELECT id::text FROM messages WHERE ${messages}))
    OR (route LIKE 'parent-thread:%' AND response_body->>'threadId' IN (SELECT id::text FROM (${threads}) owned))
    OR (tenant_id=${tenantId} AND route='parent-thread:' || ${actor} AND response_body->>'threadId' IN
      (SELECT id::text FROM (${personalThreads}) owned))`,
  );
  counts.messages = await changed(tx, sql`DELETE FROM messages WHERE ${messages}`);
  counts.message_thread_participants = await changed(
    tx,
    sql`DELETE FROM message_thread_participants WHERE
    thread_id IN (${threads}) OR (user_id=${actor}::uuid AND thread_id IN (${personalThreads}))`,
  );
  counts.message_threads = await changed(
    tx,
    sql`DELETE FROM message_threads WHERE id IN (${threads})`,
  );
  const anonymized = await changed(
    tx,
    sql`UPDATE message_threads SET created_by_user_id=gen_random_uuid(),subject='Conversation'
    WHERE created_by_user_id=${actor}::uuid AND id IN (${personalThreads})`,
  );
  counts.lesson_readiness_subscriptions = await changed(
    tx,
    sql`DELETE FROM lesson_readiness_subscriptions WHERE
    tenant_id=${tenantId}::uuid AND (learner_id=${learnerId}::uuid OR recipient_user_id=${actor}::uuid)`,
  );
  counts.notification_tasks = await changed(
    tx,
    sql`DELETE FROM notification_tasks WHERE
    tenant_id=${tenantId}::uuid AND (learner_id=${learnerId}::uuid OR audience_user_id=${actor}::uuid)`,
  );
  counts.parent_notifications = await changed(
    tx,
    sql`DELETE FROM parent_notifications WHERE
    parent_id=${actor}::uuid OR learner_id=${learnerId}::uuid`,
  );
  counts.parent_in_app_notifications = await changed(
    tx,
    sql`DELETE FROM parent_in_app_notifications WHERE
    parent_id=${actor}::uuid OR learner_id=${learnerId}::uuid`,
  );
  counts.parent_notification_preferences = await changed(
    tx,
    sql`DELETE FROM parent_notification_preferences WHERE parent_id=${actor}::uuid`,
  );
  counts.device_tokens = await changed(
    tx,
    sql`DELETE FROM device_tokens WHERE user_id=${actor}::uuid`,
  );
  counts.notification_push_dispatches = await changed(
    tx,
    sql`DELETE FROM notification_push_dispatches WHERE ${pushScope}`,
  );
  counts.email_outbox = await changed(tx, sql`DELETE FROM email_outbox WHERE ${emailScope}`);
  counts.safety_hard_flag_queue = await changed(
    tx,
    sql`DELETE FROM safety_hard_flag_queue WHERE learner_id_hash=${safetyHash}`,
  );
  counts.contact_submissions = await changed(
    tx,
    sql`DELETE FROM contact_submissions WHERE lower(trim(email))=${email}`,
  );
  return { counts, anonymizedCounts: { message_threads: anonymized } };
}

export function registerCommsErasure(app: FastifyInstance, db: Db) {
  registerGovernanceSubscriber(app, {
    service: "comms-svc",
    erase: async (subject) => {
      const receipt = await db.transaction((tx) => erase(tx, subject));
      if (!receipt) throw new Error("delivery_confirmation_pending");
      return receipt;
    },
  });
}
