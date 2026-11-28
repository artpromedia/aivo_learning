/**
 * Per-route Fastify JSON Schema definitions for `comms-svc`.
 * See `services/learning-svc/src/routes/schemas.ts` for the 5.2 reference.
 */

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;

const passthroughObject = {
  type: "object",
  additionalProperties: true,
} as const;

const passthroughArray = {
  type: "array",
  items: passthroughObject,
} as const;

// Generic "queued / sent / dev_mode / logged_only / failed" envelope used by
// most send-mail endpoints. Most fields are optional because each handler
// returns a subtly different subset — keeping the response permissive avoids
// blowing up valid responses through Fastify's serializer.
const sendStatusResponse = {
  type: "object",
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    messageId: { type: "string" },
    channel: { type: "string" },
    template: { type: "string" },
    recipient: { type: "string" },
    to: { type: "string" },
    subject: { type: "string" },
    queuedAt: { type: "string", format: "date-time" },
    code: { type: "string" },
  },
} as const;

// ── /api/comms/send + /api/comms/email* + /api/comms/push ───────────────────

export const sendNotificationSchema = {
  tags: ["Comms"],
  operationId: "sendNotification",
  summary: "Send a notification through a channel + template (internal key or PLATFORM_ADMIN only)",
  body: {
    type: "object",
    required: ["channel", "recipient", "template"],
    additionalProperties: true,
    properties: {
      channel: { type: "string" },
      recipient: { type: "string" },
      template: { type: "string" },
      data: passthroughObject,
    },
  },
  response: {
    200: sendStatusResponse,
    202: sendStatusResponse,
    400: errorResponse,
    403: errorResponse,
    429: errorResponse,
    500: errorResponse,
    503: errorResponse,
  },
} as const;

export const sendEmailSchema = {
  tags: ["Comms"],
  operationId: "sendEmail",
  summary: "Send a single transactional email (internal key, or PLATFORM_ADMIN with a template)",
  body: {
    type: "object",
    required: ["to"],
    additionalProperties: true,
    properties: {
      to: { type: "string" },
      subject: { type: "string" },
      template: { type: "string" },
      data: passthroughObject,
      htmlBody: { type: "string" },
      textBody: { type: "string" },
    },
  },
  response: {
    202: sendStatusResponse,
    400: errorResponse,
    403: errorResponse,
    429: errorResponse,
    500: errorResponse,
    503: errorResponse,
  },
} as const;

export const sendBatchEmailSchema = {
  tags: ["Comms"],
  operationId: "sendBatchEmail",
  summary:
    "Send up to 500 emails in one batch (internal key; PLATFORM_ADMIN / DISTRICT_ADMIN templates only, district admins to own-tenant users only)",
  body: {
    type: "object",
    required: ["emails"],
    additionalProperties: true,
    properties: {
      emails: {
        type: "array",
        maxItems: 500,
        items: passthroughObject,
      },
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    429: errorResponse,
    500: errorResponse,
    503: errorResponse,
  },
} as const;

export const sendPushSchema = {
  tags: ["Comms"],
  operationId: "sendPush",
  summary: "Push a notification to one user's registered devices (admin only)",
  body: {
    type: "object",
    required: ["userId", "title"],
    additionalProperties: true,
    properties: {
      userId: { type: "string" },
      title: { type: "string" },
      body: { type: "string" },
      data: passthroughObject,
    },
  },
  // X28 made an unknown user the same 403 as another tenant's, so the route
  // sends no 404 (routes/notifications.ts POST /api/comms/push).
  response: {
    200: sendStatusResponse,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    429: errorResponse,
  },
} as const;

// ── device tokens (push)──────────────────────────────────────────────────

export const registerDeviceSchema = {
  tags: ["Comms"],
  operationId: "registerDevice",
  summary: "Register or refresh the caller's push device token",
  body: {
    type: "object",
    required: ["token", "kind"],
    additionalProperties: false,
    properties: {
      token: { type: "string", minLength: 1 },
      kind: { type: "string", enum: ["fcm", "apns"] },
      platform: { type: "string", enum: ["ios", "android", "web"] },
      topic: { type: "string" },
    },
  },
  response: {
    200: sendStatusResponse,
    400: errorResponse,
    401: errorResponse,
  },
} as const;

export const deleteDeviceSchema = {
  tags: ["Comms"],
  operationId: "deleteDevice",
  summary: "Unregister one of the caller's push device tokens",
  params: {
    type: "object",
    required: ["token"],
    properties: { token: { type: "string" } },
  },
  response: {
    200: sendStatusResponse,
    401: errorResponse,
    404: errorResponse,
  },
} as const;

// ── preferences ─────────────────────────────────────────────────────────────

export const getPreferencesSchema = {
  tags: ["Comms"],
  operationId: "getNotificationPreferences",
  summary: "Get a user's notification preferences",
  params: {
    type: "object",
    required: ["userId"],
    additionalProperties: true,
    properties: { userId: { type: "string" } },
  },
  response: {
    200: passthroughObject,
    401: errorResponse,
    403: errorResponse,
    // X27: a support read whose audit row could not be written is refused.
    503: errorResponse,
  },
} as const;

export const updatePreferencesSchema = {
  tags: ["Comms"],
  operationId: "updateNotificationPreferences",
  summary: "Update a user's notification preferences",
  params: {
    type: "object",
    required: ["userId"],
    additionalProperties: true,
    properties: { userId: { type: "string" } },
  },
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
  },
} as const;

// ── templates ───────────────────────────────────────────────────────────────

export const listTemplatesSchema = {
  tags: ["Comms"],
  operationId: "listEmailTemplates",
  summary: "List available rendered email templates",
  response: {
    200: {
      type: "object",
      required: ["templates"],
      additionalProperties: true,
      properties: {
        templates: { type: "array", items: { type: "string" } },
      },
    },
    401: errorResponse,
  },
} as const;

// ── internal endpoints (x-internal-key) ─────────────────────────────────────

const internalSendBody = {
  type: "object",
  additionalProperties: true,
} as const;

function internalSchema(operationId: string, summary: string) {
  return {
    tags: ["Comms-Internal"],
    operationId,
    summary,
    body: internalSendBody,
    response: {
      200: passthroughObject,
      202: passthroughObject,
      400: errorResponse,
      401: errorResponse,
      500: errorResponse,
      503: errorResponse,
    },
  } as const;
}

export const internalMfaCodeSchema = internalSchema(
  "internalSendMfaCode",
  "Internal: deliver an MFA code email",
);
export const internalInAppNotifySchema = internalSchema(
  "internalCreateInAppNotification",
  "Internal: create an in-app notification for a parent",
);
export const internalIepNotifySchema = internalSchema(
  "internalSendIepNotification",
  "Internal: send an IEP-related email to a parent or team member",
);
export const internalTeamInviteSchema = internalSchema(
  "internalSendTeamInvite",
  "Internal: send a learning-team invite email",
);
export const internalCurriculumUpdateSchema = internalSchema(
  "internalSendCurriculumUpdate",
  "Internal: send a curriculum request/publication update email to a parent",
);
export const internalPasswordResetSchema = internalSchema(
  "internalSendPasswordReset",
  "Internal: send a password-reset email",
);
export const internalVerifyEmailSchema = internalSchema(
  "internalSendVerifyEmail",
  "Internal: send an email-verification link",
);
export const internalDistrictAdminInviteSchema = internalSchema(
  "internalSendDistrictAdminInvite",
  "Internal: send a district-admin invite email",
);
export const internalParentInviteSchema = internalSchema(
  "internalSendParentInvite",
  "Internal: send a parent invite email (into a district tenant)",
);
export const internalTrialEndingSchema = internalSchema(
  "internalSendTrialEnding",
  "Internal: send a trial-ending reminder (email + in-app)",
);
export const internalRenewalReminderSchema = internalSchema(
  "internalSendRenewalReminder",
  "Internal: send a subscription renewal reminder (email + in-app)",
);
export const internalSchoolAdminInviteSchema = internalSchema(
  "internalSendSchoolAdminInvite",
  "Internal: send a school-admin invite email",
);
export const internalTeacherInviteSchema = internalSchema(
  "internalSendTeacherInvite",
  "Internal: send a teacher invite email",
);
export const internalStaffCredentialsSchema = internalSchema(
  "internalSendStaffCredentials",
  "Internal: send a staff temp-password welcome email",
);
export const internalTeacherInviteParentSchema = internalSchema(
  "internalSendTeacherInviteParent",
  "Internal: send a teacher → parent invitation email",
);
export const internalContributionNudgeSchema = internalSchema(
  "internalSendContributionNudge",
  "Internal: send a team-contribution nudge email",
);
export const internalInviteExpiryWarningSchema = internalSchema(
  "internalSendInviteExpiryWarning",
  "Internal: send a teacher→parent invite expiry-warning email",
);
export const internalInviteRequestNewSchema = internalSchema(
  "internalSendInviteRequestNew",
  "Internal: notify an inviter that a fresh invite link was requested (token already rotated)",
);
export const internalBrainChangeReminderSchema = internalSchema(
  "internalSendBrainChangeReminder",
  "Internal: send a brain-profile structural-change review reminder email",
);
export const internalContributionAcknowledgedSchema = internalSchema(
  "internalSendContributionAcknowledged",
  "Internal: send a contributor 'your input shaped X' acknowledgement email (role-aware)",
);
export const internalAdminAlertSchema = internalSchema(
  "internalSendAdminSafetyAlert",
  "Internal: dispatch an admin safety alert email",
);
export const internalSpeechBuddySafetySchema = internalSchema(
  "internalSendSpeechBuddySafetyAlert",
  "Internal: dispatch a Speech Buddy safety alert (no transcript)",
);
export const internalBillingAlertSchema = internalSchema(
  "internalSendBillingAlert",
  "Internal: dispatch a billing alert (e.g. seat-self-service)",
);
export const internalSupportAckSchema = {
  ...internalSchema(
    "internalSendSupportAck",
    "Internal: acknowledge a help-center support request to the requester",
  ),
  body: {
    type: "object",
    required: ["to", "requestId"],
    additionalProperties: true,
    properties: {
      to: { type: "string", maxLength: 254 },
      requestId: { type: "string", maxLength: 64 },
      name: { type: "string" },
      subject: { type: "string" },
    },
  },
  response: {
    202: {
      type: "object",
      required: ["status", "messageId"],
      additionalProperties: true,
      properties: { status: { type: "string" }, messageId: { type: "string" } },
    },
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    429: errorResponse,
    500: errorResponse,
    503: errorResponse,
  },
} as const;
export const internalNewsletterConfirmSchema = internalSchema(
  "internalSendNewsletterConfirm",
  "Internal: send a newsletter subscription confirmation email",
);
export const internalStatusNotificationSchema = internalSchema(
  "internalSendStatusNotification",
  "Internal: notify a status-page subscriber (incident opened/resolved, maintenance scheduled)",
);

// ── in-app notifications (parent dashboard) ─────────────────────────────────

export const listInAppNotificationsSchema = {
  tags: ["Comms"],
  operationId: "listInAppNotifications",
  summary: "List the signed-in parent's in-app notifications",
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: {
      unread: { type: "string" },
      learnerId: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["items", "unreadCount"],
      additionalProperties: true,
      properties: {
        items: { type: "array", items: passthroughObject },
        unreadCount: { type: "integer" },
      },
    },
    401: errorResponse,
  },
} as const;

export const markInAppNotificationsReadSchema = {
  tags: ["Comms"],
  operationId: "markInAppNotificationsRead",
  summary: "Mark notifications as read (specific ids or all)",
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      ids: { type: "array", items: { type: "string" } },
      all: { type: "boolean" },
      learnerId: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status", "updated"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        updated: { type: "integer" },
      },
    },
    400: errorResponse,
    401: errorResponse,
  },
} as const;

// ── threaded messaging (/api/comms/threads) ─────────────────────────────────

// One member of a thread. `displayName` / `role` are `users.name` / `users.role`
// resolved inside the thread's tenant (null when the member's user row is
// outside it); `self` marks the caller. No email or phone is ever part of it.
// C02: `accessState` / `accessEndedAt` / `accessEndedReason` are the member's
// FROZEN seat as stored — "ended" once the service recorded that their
// authority over the thread's learner ended, with the reason it proved
// (access_revoked | access_expired). `accessEndedAt` is when that member's
// AUTHORITY ended (their immutable cutoff; null when none is trustworthy),
// never the instant the service recorded it. A reader whose own view is
// bounded (an ended, suspended or pending seat) sees co-members' seats AS
// THEY STOOD at their own boundary: an end recorded after it reads as
// "current".
const threadParticipant = {
  type: "object",
  required: ["id", "displayName", "role", "self", "accessState", "accessEndedAt", "accessEndedReason"],
  additionalProperties: false,
  properties: {
    id: { type: "string" },
    displayName: { type: ["string", "null"] },
    role: { type: ["string", "null"] },
    self: { type: "boolean" },
    accessState: { type: "string", enum: ["current", "ended"] },
    accessEndedAt: { type: ["string", "null"] },
    accessEndedReason: { type: ["string", "null"] },
  },
} as const;

// C02 — the CALLER's access to a thread, on every thread-scoped response:
//   state            current | suspended | pending | ended
//   reason           null while current; access_suspended while paused;
//                    access_pending while the ledger holds an unanswered
//                    invitation for the caller's relationship kind;
//                    access_revoked | access_expired once a proven end is
//                    recorded; access_absent when no relationship row exists
//                    at all (fail-closed, re-evaluated every request, never
//                    recorded)
//   endedAt          when the caller's AUTHORITY ended — the proven cutoff
//                    (the ledger's revoked_at / expires_at, or the pause the
//                    relationship ended in) — never the instant the service
//                    recorded it (that instant is whichever request observed
//                    the end first, and a co-member's send would disclose
//                    when a post-cutoff message landed). Null unless a proven
//                    end with a trustworthy cutoff is recorded
//   visibleThrough   the immutable cutoff: nothing created after it is ever
//                    returned to this caller. Null while current (unbounded)
//                    or when no trustworthy cutoff exists (then
//                    `historyWithheld` is true and the messages are empty).
//   historyWithheld  true when the history is withheld pending reconciliation
const threadAccess = {
  type: "object",
  required: ["state", "reason", "endedAt", "visibleThrough", "historyWithheld"],
  additionalProperties: false,
  properties: {
    state: { type: "string", enum: ["current", "suspended", "pending", "ended"] },
    reason: { type: ["string", "null"] },
    endedAt: { type: ["string", "null"] },
    visibleThrough: { type: ["string", "null"] },
    historyWithheld: { type: "boolean" },
  },
} as const;

const threadMessage = {
  type: "object",
  additionalProperties: true,
  properties: {
    id: { type: "string" },
    senderUserId: { type: "string" },
    body: { type: "string" },
    createdAt: { type: "string", format: "date-time" },
    mine: { type: "boolean" },
  },
} as const;

// A refused thread call. The reason is derived from the caller's own
// membership and relationship rows, never from the request:
//   not_participant           the caller is not a member of the thread
//   access_revoked            a member whose relationship with the thread's
//                             learner was ended by a person
//   access_expired            …ran out
//   access_absent             …no longer exists at all (C02: an absence is
//                             reported as an absence, never as a revocation,
//                             and never recorded as an end)
//   access_suspended          …is paused
//   access_pending            …is an unanswered invitation in the ledger
//   messaging_not_permitted   a current member whose seat carries no
//                             messaging action towards the other members
// Refusals of a member (everything but not_participant) also carry `access`.
// Reads answer only `not_participant`: an ended relationship keeps the
// history readable up to the caller's cutoff. Thread creation answers
// `not_authorized_for_learner`, `recipient_not_on_care_team`,
// `messaging_not_permitted`, `recipient_messaging_not_permitted` or
// `recipient_out_of_tenant` (A03 / C02).
const threadAccessRefusal = {
  ...errorResponse,
  properties: { error: { type: "string" }, access: threadAccess },
  description:
    "Refused: not_participant | access_revoked | access_expired | access_absent | access_suspended | access_pending | messaging_not_permitted — see the route notes.",
} as const;

export const listThreadsSchema = {
  tags: ["Comms"],
  operationId: "listMessageThreads",
  summary: "The caller's threads, newest first (optionally narrowed to one learner)",
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["threads"],
      additionalProperties: true,
      properties: {
        threads: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: true,
            properties: {
              id: { type: "string" },
              subject: { type: "string" },
              learnerId: { type: ["string", "null"] },
              lastMessageAt: { type: "string", format: "date-time" },
              unread: { type: "integer" },
              participantUserIds: { type: "array", items: { type: "string" } },
              participants: { type: "array", items: threadParticipant },
              lastMessage: {
                type: ["object", "null"],
                additionalProperties: true,
                properties: {
                  body: { type: "string" },
                  senderUserId: { type: "string" },
                  createdAt: { type: "string", format: "date-time" },
                },
              },
              access: threadAccess,
            },
          },
        },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

const parentThreadParams = {
  type: "object", required: ["learnerId"],
  properties: { learnerId: { type: "string", format: "uuid" } },
} as const;

export const parentRecipientsSchema = {
  tags: ["Comms"], operationId: "listParentMessageRecipients", params: parentThreadParams,
  response: {
    200: { type: "object", required: ["recipients"], properties: { recipients: { type: "array", items: {
      type: "object", required: ["userId", "name", "role"],
      properties: { userId: { type: "string" }, name: { type: "string" }, role: { type: "string" } },
    } } } }, 400: errorResponse, 401: errorResponse, 403: errorResponse,
  },
} as const;

export const startParentThreadSchema = {
  tags: ["Comms"], operationId: "startParentMessageThread", params: parentThreadParams,
  body: { type: "object", additionalProperties: false, required: ["subject", "body", "participantUserIds", "operationKey"],
    properties: {
      subject: { type: "string", pattern: "\\S", maxLength: 200 }, body: { type: "string", pattern: "\\S", maxLength: 4000 },
      participantUserIds: { type: "array", minItems: 1, maxItems: 1, items: { type: "string", format: "uuid" } },
      operationKey: { type: "string", pattern: "^[A-Za-z0-9_.:-]{16,128}$" },
    } },
  response: { 201: { type: "object", required: ["threadId"], properties: { threadId: { type: "string" } } },
    400: errorResponse, 401: errorResponse, 403: errorResponse, 409: errorResponse },
} as const;

export const createThreadSchema = {
  tags: ["Comms"],
  operationId: "createMessageThread",
  summary: "Start a thread (recipients resolved against the learner's current care team)",
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      subject: { type: "string" },
      participantUserIds: { type: "array", items: { type: "string" } },
      learnerId: { type: "string" },
      body: { type: "string" },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["thread"],
      additionalProperties: true,
      properties: {
        thread: {
          type: "object",
          additionalProperties: true,
          properties: {
            id: { type: "string" },
            subject: { type: "string" },
            learnerId: { type: ["string", "null"] },
            participantUserIds: { type: "array", items: { type: "string" } },
          },
        },
        message: { type: ["object", "null"], additionalProperties: true },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: threadAccessRefusal,
  },
} as const;

const threadParams = {
  type: "object",
  required: ["threadId"],
  properties: { threadId: { type: "string" } },
} as const;

export const listThreadMessagesSchema = {
  tags: ["Comms"],
  operationId: "listMessageThreadMessages",
  summary: "Messages in a thread the caller belongs to, with the thread's members",
  params: threadParams,
  response: {
    200: {
      type: "object",
      required: ["threadId", "messages"],
      additionalProperties: true,
      properties: {
        threadId: { type: "string" },
        participantUserIds: { type: "array", items: { type: "string" } },
        participants: { type: "array", items: threadParticipant },
        messages: { type: "array", items: threadMessage },
        access: threadAccess,
      },
    },
    401: errorResponse,
    403: threadAccessRefusal,
    404: errorResponse,
  },
} as const;

export const sendThreadMessageSchema = {
  tags: ["Comms"],
  operationId: "sendMessageThreadMessage",
  summary: "Send a message into a thread (refused with a provable reason)",
  params: threadParams,
  body: {
    type: "object",
    additionalProperties: true,
    properties: {
      body: { type: "string" },
      forLearnerId: { type: "string" },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["message"],
      additionalProperties: true,
      properties: { message: threadMessage },
    },
    400: errorResponse,
    401: errorResponse,
    403: threadAccessRefusal,
    404: errorResponse,
    // learner_mismatch — carries `detail` and `threadLearnerId` (GL-F07).
    409: errorResponse,
  },
} as const;

export const markThreadReadSchema = {
  tags: ["Comms"],
  operationId: "markMessageThreadRead",
  summary: "Mark a thread read for the caller",
  params: threadParams,
  response: {
    200: {
      type: "object",
      required: ["ok"],
      additionalProperties: true,
      properties: { ok: { type: "boolean" }, access: threadAccess },
    },
    401: errorResponse,
    403: threadAccessRefusal,
    404: errorResponse,
  },
} as const;

// ── public ──────────────────────────────────────────────────────────────────

export const publicContactSchema = {
  tags: ["Public"],
  operationId: "submitContactForm",
  summary: "Public website contact form",
  body: {
    type: "object",
    required: ["email", "message"],
    additionalProperties: true,
    properties: {
      name: { type: "string", maxLength: 255 },
      email: { type: "string", format: "email", maxLength: 255 },
      message: { type: "string", maxLength: 5000 },
      source: { type: "string", maxLength: 100 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["success"],
      additionalProperties: true,
      properties: { success: { type: "boolean" } },
    },
    500: errorResponse,
  },
} as const;

// Shared by the demo-request and partner-enquiry intakes. `idempotencyKey` is
// minted once per mounted form and resent verbatim on every retry; the reply
// carries the visitor-facing reference and whether this was a replay.
const publicIntakeBody = {
  type: "object",
  required: ["email", "name"],
  additionalProperties: true,
  properties: {
    name: { type: "string", maxLength: 255 },
    email: { type: "string", format: "email", maxLength: 255 },
    company: { type: "string", maxLength: 255 },
    role: { type: "string", maxLength: 100 },
    schoolSize: { type: "string", maxLength: 50 },
    message: { type: "string", maxLength: 5000 },
    source: { type: "string", maxLength: 100 },
    idempotencyKey: { type: "string", pattern: "^[A-Za-z0-9-]{8,64}$" },
  },
} as const;

const publicIntakeResponse = {
  200: {
    type: "object",
    required: ["success", "reference", "duplicate"],
    additionalProperties: true,
    properties: {
      success: { type: "boolean" },
      reference: { type: "string" },
      duplicate: { type: "boolean" },
    },
  },
  400: errorResponse,
  // C12: same idempotency key, different normalized payload — the original
  // receipt is returned with the correction path (resubmit with a fresh key).
  409: {
    type: "object",
    required: ["error", "reference", "correction"],
    additionalProperties: true,
    properties: {
      error: { type: "string" },
      reference: { type: "string" },
      correction: { type: "string" },
    },
  },
  500: errorResponse,
} as const;

export const publicDemoRequestSchema = {
  tags: ["Public"],
  operationId: "submitDemoRequest",
  summary: "Public website demo request form",
  body: publicIntakeBody,
  response: publicIntakeResponse,
} as const;

export const publicPartnerEnquirySchema = {
  tags: ["Public"],
  operationId: "submitPartnerEnquiry",
  summary: "Public website partner enquiry form",
  body: publicIntakeBody,
  response: publicIntakeResponse,
} as const;

export const publicNewsletterSchema = {
  tags: ["Public"],
  operationId: "submitNewsletterSignup",
  summary: "Public website newsletter signup",
  body: {
    type: "object",
    required: ["email"],
    additionalProperties: true,
    properties: {
      email: { type: "string", format: "email", maxLength: 255 },
      source: { type: "string", maxLength: 100 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["success"],
      additionalProperties: true,
      properties: { success: { type: "boolean" } },
    },
    500: errorResponse,
  },
} as const;

const unsubscribeQuery = {
  type: "object",
  additionalProperties: true,
  properties: { token: { type: "string", maxLength: 512 } },
} as const;

const unsubscribeResponse = {
  type: "object",
  required: ["status", "category"],
  additionalProperties: false,
  properties: { status: { type: "string" }, category: { type: "string" } },
} as const;

/** GET shows a confirm page / `confirm_required`; POST (RFC 8058 one-click) unsubscribes. */
export const publicUnsubscribeSchema = {
  get: {
    tags: ["Public"],
    operationId: "getUnsubscribeConfirmation",
    summary: "Verify a signed unsubscribe token and show the confirm step (never unsubscribes)",
    querystring: unsubscribeQuery,
    response: { 200: unsubscribeResponse, 400: errorResponse },
  },
  post: {
    tags: ["Public"],
    operationId: "unsubscribe",
    summary: "RFC 8058 one-click unsubscribe for the (recipient, category) a signed token names; idempotent",
    querystring: unsubscribeQuery,
    response: { 200: unsubscribeResponse, 400: errorResponse },
  },
} as const;

export const internalMfaRecoveryUsedSchema = {
  ...internalSchema(
    "internalSendMfaRecoveryUsed",
    "Internal: security notice that a backup (recovery) code completed a sign-in",
  ),
  body: {
    type: "object",
    required: ["to"],
    additionalProperties: true,
    properties: {
      to: { type: "string", maxLength: 254 },
      name: { type: "string" },
      remaining: { type: "integer", minimum: 0 },
    },
  },
} as const;

export const internalOpsAlertSchema = {
  ...internalSchema(
    "internalSendOpsAlert",
    "Internal: operations alert (service down, queue not draining) to the on-call mailbox",
  ),
  body: {
    type: "object",
    required: ["title", "message"],
    additionalProperties: true,
    properties: {
      severity: { type: "string", enum: ["info", "warning", "critical"] },
      title: { type: "string", minLength: 1, maxLength: 200 },
      message: { type: "string", minLength: 1, maxLength: 2000 },
      source: { type: "string", maxLength: 64 },
    },
  },
} as const;

// ── status + webhooks ───────────────────────────────────────────────────────

export const commsStatusSchema = {
  tags: ["Comms"],
  operationId: "getCommsStatus",
  summary: "Provider connectivity snapshot for comms-svc backends",
  response: {
    200: {
      type: "object",
      additionalProperties: true,
      properties: {
        postmark: { type: "string" },
        push: { type: "string" },
        sms: { type: "string" },
      },
    },
  },
} as const;

export const emailEventsWebhookSchema = {
  tags: ["Comms-Internal"],
  operationId: "receiveEmailProviderWebhook",
  summary: "Email provider webhook (Postmark / Mailgun / SES / SendGrid) — signature-verified",
  response: {
    200: {
      type: "object",
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        event: passthroughObject,
      },
    },
    202: {
      type: "object",
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        ignored: { type: "boolean" },
      },
    },
    400: errorResponse,
    401: errorResponse,
  },
} as const;

// ── health ──────────────────────────────────────────────────────────────────

const healthResponseSchema = {
  type: "object",
  required: ["status", "service", "timestamp"],
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    service: { type: "string" },
    timestamp: { type: "string", format: "date-time" },
  },
} as const;

export const healthRootSchema = {
  tags: ["Health"],
  operationId: "commsHealthRoot",
  summary: "Service health probe (root)",
  response: { 200: healthResponseSchema },
} as const;

export const healthSchema = {
  tags: ["Health"],
  operationId: "commsHealth",
  summary: "Service health probe",
  response: { 200: healthResponseSchema },
} as const;
