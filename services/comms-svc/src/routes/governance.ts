/**
 * comms-svc governance subscriber (B07 / G-008).
 *
 * Owns `comms_messages`, `in_app_notifications`, `device_tokens`,
 * `email_outbox` and `contact_submissions`.
 *
 * Erase semantics:
 *   - A thread whose every participant is the subject is deleted outright
 *     (messages, participant rows, thread).
 *   - A thread with OTHER participants keeps their history: the subject's
 *     message bodies are redacted to `[deleted]` and the subject's own
 *     participant rows are removed — other people's messages are never
 *     destroyed.
 *   - A thread ABOUT the subject learner loses the learner linkage and its
 *     subject line is redacted to `[deleted]`.
 *   - In-app notifications, device tokens, outbox rows addressed to the
 *     subject and contact submissions from the subject's address are purged.
 *
 * `email_suppressions` rows are a DO-NOT-CONTACT record keyed by a one-way
 * address hash and deliberately SURVIVE erasure (GDPR Art. 17(3)(b)):
 * deleting them would make the platform resume mailing a person who
 * bounced, complained or unsubscribed. See the `email_suppressions` data
 * class in data-governance-svc's catalog.
 */
import type { FastifyInstance } from "fastify";
import {
  exportProjection,
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import {
  contactSubmissions,
  deviceTokens,
  emailOutbox,
  learners,
  messages,
  messageThreadParticipants,
  messageThreads,
  notificationTasks,
  parentInAppNotifications,
  users,
} from "@aivo/db";
import { and, eq, inArray, notInArray, or, sql } from "drizzle-orm";

const REDACTED = "[deleted]";

const EXPORT_FIELDS = {
  messageThreads: ["id", "subject", "learnerId", "createdAt", "lastMessageAt"],
  messages: ["id", "threadId", "body", "createdAt"],
  parentInAppNotifications: [
    "id",
    "learnerId",
    "category",
    "template",
    "title",
    "body",
    "link",
    "readAt",
    "createdAt",
  ],
  notificationTasks: ["id", "learnerId", "audienceRole", "kind", "title", "status", "createdAt"],
  // The token itself is a push credential and never leaves the database.
  deviceTokens: ["id", "kind", "platform", "createdAt", "lastSeenAt"],
  emailOutbox: ["id", "toEmail", "subject", "templateAlias", "tag", "status", "createdAt", "sentAt"],
  contactSubmissions: [
    "id",
    "type",
    "name",
    "email",
    "company",
    "role",
    "message",
    "source",
    "reference",
    "createdAt",
  ],
} as const;

interface ResolvedSubject {
  /** users.id aliases: the subject user plus any learner-profile user ids. */
  userIds: string[];
  /** learners.id aliases. */
  learnerIds: string[];
  /** Lowercased email addresses of the subject's user rows. */
  emails: string[];
}

/**
 * Resolve the subject to user ids, learner ids and addresses. comms data is
 * keyed three ways (user id, learner id, email), so all interpretations are
 * collected. An alias that resolves to nothing fails closed UNLESS the
 * request carries nothing resolvable because the identity rows are already
 * gone — comms still erases by the raw subject id so a re-run stays clean.
 */
async function resolveSubject(db: any, req: GovernanceSubjectRequest): Promise<ResolvedSubject> {
  const uid = req.subjectId;
  if (!/^[0-9a-f-]{36}$/i.test(uid)) throw new Error("comms_subject_resolution_required");
  const learnerRows = await db
    .select({ id: learners.id, userId: learners.userId, tenantId: learners.tenantId })
    .from(learners)
    .where(
      and(
        or(eq(learners.id, uid), eq(learners.userId, uid)),
        req.tenantId ? eq(learners.tenantId, req.tenantId) : undefined,
      ),
    );
  const userIds = new Set<string>([uid]);
  const learnerIds = new Set<string>();
  for (const row of learnerRows) {
    learnerIds.add(row.id);
    if (row.userId) userIds.add(row.userId);
  }
  const userRows = await db
    .select({ email: users.email })
    .from(users)
    .where(inArray(users.id, [...userIds]));
  const emails = [
    ...new Set<string>(
      userRows
        .map((r: { email: string | null }) => r.email?.trim().toLowerCase() ?? "")
        .filter(Boolean),
    ),
  ];
  return { userIds: [...userIds], learnerIds: [...learnerIds], emails };
}

/** Thread ids the subject participates in, split by whether anyone else does. */
async function subjectThreads(
  db: any,
  userIds: string[],
): Promise<{ solo: string[]; shared: string[] }> {
  const participantRows = await db
    .select({ threadId: messageThreadParticipants.threadId })
    .from(messageThreadParticipants)
    .where(inArray(messageThreadParticipants.userId, userIds));
  const threadIds = [...new Set<string>(participantRows.map((r: any) => r.threadId))];
  if (!threadIds.length) return { solo: [], shared: [] };
  const otherRows = await db
    .select({ threadId: messageThreadParticipants.threadId })
    .from(messageThreadParticipants)
    .where(
      and(
        inArray(messageThreadParticipants.threadId, threadIds),
        notInArray(messageThreadParticipants.userId, userIds),
      ),
    );
  const sharedSet = new Set<string>(otherRows.map((r: any) => r.threadId));
  return {
    solo: threadIds.filter((id) => !sharedSet.has(id)),
    shared: threadIds.filter((id) => sharedSet.has(id)),
  };
}

export function registerGovernanceRoutes(app: FastifyInstance, db: any): void {
  registerGovernanceSubscriber(app, {
    service: "comms-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) throw new Error("comms_lifecycle_store_unavailable");
      const { userIds, learnerIds, emails } = await resolveSubject(db, req);
      const counts: Record<string, number> = {};
      const anonymizedCounts: Record<string, number> = {};

      const { solo, shared } = await subjectThreads(db, userIds);
      // Threads with no other participant go entirely.
      if (solo.length) {
        const soloMessages = await db
          .delete(messages)
          .where(inArray(messages.threadId, solo))
          .returning({ id: messages.id });
        await db
          .delete(messageThreadParticipants)
          .where(inArray(messageThreadParticipants.threadId, solo));
        const soloThreads = await db
          .delete(messageThreads)
          .where(inArray(messageThreads.id, solo))
          .returning({ id: messageThreads.id });
        counts.messages = soloMessages.length;
        counts.message_threads = soloThreads.length;
      } else {
        counts.messages = 0;
        counts.message_threads = 0;
      }
      // Threads with other participants: redact the subject's bodies, drop
      // the subject's own seat, keep everyone else's history intact.
      if (shared.length) {
        const redacted = await db
          .update(messages)
          .set({ body: REDACTED })
          .where(
            and(inArray(messages.threadId, shared), inArray(messages.senderUserId, userIds)),
          )
          .returning({ id: messages.id });
        anonymizedCounts.messages = redacted.length;
        const seats = await db
          .delete(messageThreadParticipants)
          .where(
            and(
              inArray(messageThreadParticipants.threadId, shared),
              inArray(messageThreadParticipants.userId, userIds),
            ),
          )
          .returning({ id: messageThreadParticipants.id });
        counts.message_thread_participants = seats.length;
      } else {
        counts.message_thread_participants = 0;
      }
      // Threads ABOUT the subject learner (whoever opened them): drop the
      // learner linkage and the subject line that may name the child.
      if (learnerIds.length) {
        const unlinked = await db
          .update(messageThreads)
          .set({ subject: REDACTED, learnerId: null, learnerTenantId: null })
          .where(inArray(messageThreads.learnerId, learnerIds))
          .returning({ id: messageThreads.id });
        anonymizedCounts.message_threads = unlinked.length;
      }

      const inApp = await db
        .delete(parentInAppNotifications)
        .where(
          or(
            inArray(parentInAppNotifications.parentId, userIds),
            learnerIds.length
              ? inArray(parentInAppNotifications.learnerId, learnerIds)
              : sql`false`,
          ),
        )
        .returning({ id: parentInAppNotifications.id });
      counts.parent_in_app_notifications = inApp.length;

      const tasks = await db
        .delete(notificationTasks)
        .where(
          or(
            inArray(notificationTasks.audienceUserId, userIds),
            learnerIds.length ? inArray(notificationTasks.learnerId, learnerIds) : sql`false`,
          ),
        )
        .returning({ id: notificationTasks.id });
      counts.notification_tasks = tasks.length;

      const tokens = await db
        .delete(deviceTokens)
        .where(inArray(deviceTokens.userId, userIds))
        .returning({ id: deviceTokens.id });
      counts.device_tokens = tokens.length;

      if (emails.length) {
        const outbox = await db
          .delete(emailOutbox)
          .where(inArray(sql`lower(${emailOutbox.toEmail})`, emails))
          .returning({ id: emailOutbox.id });
        counts.email_outbox = outbox.length;
        const submissions = await db
          .delete(contactSubmissions)
          .where(inArray(sql`lower(${contactSubmissions.email})`, emails))
          .returning({ id: contactSubmissions.id });
        counts.contact_submissions = submissions.length;
      } else {
        counts.email_outbox = 0;
        counts.contact_submissions = 0;
      }
      // email_suppressions rows are address-hash do-not-contact records and
      // intentionally survive erasure — see the module doc.
      return { counts, anonymizedCounts };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) throw new Error("comms_lifecycle_store_unavailable");
      const { userIds, learnerIds, emails } = await resolveSubject(db, req);
      const { solo, shared } = await subjectThreads(db, userIds);
      const threadIds = [...solo, ...shared];

      const [threads, ownMessages, inApp, tasks, tokens, outbox, submissions] = await Promise.all([
        threadIds.length
          ? db
              .select(exportProjection(messageThreads, EXPORT_FIELDS.messageThreads))
              .from(messageThreads)
              .where(inArray(messageThreads.id, threadIds))
          : [],
        db
          .select(exportProjection(messages, EXPORT_FIELDS.messages))
          .from(messages)
          .where(inArray(messages.senderUserId, userIds)),
        db
          .select(
            exportProjection(parentInAppNotifications, EXPORT_FIELDS.parentInAppNotifications),
          )
          .from(parentInAppNotifications)
          .where(
            or(
              inArray(parentInAppNotifications.parentId, userIds),
              learnerIds.length
                ? inArray(parentInAppNotifications.learnerId, learnerIds)
                : sql`false`,
            ),
          ),
        db
          .select(exportProjection(notificationTasks, EXPORT_FIELDS.notificationTasks))
          .from(notificationTasks)
          .where(
            or(
              inArray(notificationTasks.audienceUserId, userIds),
              learnerIds.length ? inArray(notificationTasks.learnerId, learnerIds) : sql`false`,
            ),
          ),
        db
          .select(exportProjection(deviceTokens, EXPORT_FIELDS.deviceTokens))
          .from(deviceTokens)
          .where(inArray(deviceTokens.userId, userIds)),
        emails.length
          ? db
              .select(exportProjection(emailOutbox, EXPORT_FIELDS.emailOutbox))
              .from(emailOutbox)
              .where(inArray(sql`lower(${emailOutbox.toEmail})`, emails))
          : [],
        emails.length
          ? db
              .select(exportProjection(contactSubmissions, EXPORT_FIELDS.contactSubmissions))
              .from(contactSubmissions)
              .where(inArray(sql`lower(${contactSubmissions.email})`, emails))
          : [],
      ]);

      return {
        counts: {
          message_threads: threads.length,
          messages: ownMessages.length,
          parent_in_app_notifications: inApp.length,
          notification_tasks: tasks.length,
          device_tokens: tokens.length,
          email_outbox: outbox.length,
          contact_submissions: submissions.length,
        },
        bundle: {
          message_threads: threads,
          messages: ownMessages,
          parent_in_app_notifications: inApp,
          notification_tasks: tasks,
          device_tokens: tokens,
          email_outbox: outbox,
          contact_submissions: submissions,
        },
      };
    },
  });
}
