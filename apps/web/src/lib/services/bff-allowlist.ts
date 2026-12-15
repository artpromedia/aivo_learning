/**
 * BFF route allowlist (B01). The generic proxy at
 * app/api/bff/[svc]/[...path]/route.ts forwards a request ONLY when
 * (svc, method, path) matches an entry below; anything else gets the 404
 * envelope without the upstream being contacted. Hard denials (further down)
 * win over the allowlist.
 *
 * The entries were generated from the real call sites in apps/web/src and
 * apps/mobile/src by `node apps/web/scripts/extract-bff-calls.mjs`, and CI
 * (`--check`, verify-static job) fails when a frontend call has no entry.
 *
 * Adding a route (a new frontend call, or a browser-facing route another
 * change introduces):
 *   1. Add `{ method, pattern }` under the service key, in path order.
 *      `pattern` is the upstream path; `:name` matches exactly one segment and
 *      a trailing `/*` matches any remaining segments (prefer `:name`).
 *      Query strings are never part of a pattern.
 *   2. Run `node apps/web/scripts/extract-bff-calls.mjs --check`. If it lists
 *      the call as unresolvable (the path or method is built at runtime, e.g.
 *      a server-advertised route), add a MANUAL_REVIEW entry with the exact
 *      `file` + `expr` it prints and the narrowest `covers` patterns.
 *   3. Never allowlist internal/admin-only service routes: the proxy attaches
 *      the caller's own identity, so any signed-in browser (a learner's too)
 *      can reach whatever is listed here.
 *
 * Mobile reaches this same proxy (it reuses apps/web/src/lib/api), so its
 * call sites are part of the generated list. Routes only the release/staging
 * harnesses need live in HARNESS_ROUTES, not here.
 *
 * Kept free of runtime imports: the --check script loads this file directly.
 */
import type { ServiceKey } from "./registry";

export type BffMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface BffRoute {
  method: BffMethod;
  pattern: string;
}

export interface ManualReviewEntry {
  /** Repo-relative file of the call site the extractor cannot resolve. */
  file: string;
  /** The site's expression exactly as `--check` prints it. */
  expr: string;
  /** "METHOD svc /pattern" entries (each must also be in BFF_ALLOWLIST). */
  covers: string[];
  note: string;
}

export const BFF_ALLOWLIST: Record<ServiceKey, BffRoute[]> = {
  admin: [
    { method: "GET", pattern: "/admin/districts/:param/overview" },
    { method: "GET", pattern: "/admin/schools/:param/caseload/:param" },
    { method: "GET", pattern: "/admin/schools/:param/classrooms" },
    { method: "GET", pattern: "/admin/schools/:param/classrooms/:param/roster" },
    { method: "POST", pattern: "/admin/schools/:param/classrooms/:param/roster" },
    { method: "POST", pattern: "/admin/schools/:param/consent/:param/resend" },
    { method: "POST", pattern: "/admin/schools/:param/iep/:param/escalate" },
    { method: "GET", pattern: "/admin/schools/:param/learners/import/:param" },
    { method: "POST", pattern: "/admin/schools/:param/learners/import/run" },
    { method: "POST", pattern: "/admin/schools/:param/learners/import/validate" },
    { method: "GET", pattern: "/admin/schools/:param/notifications" },
    { method: "PUT", pattern: "/admin/schools/:param/notifications" },
    { method: "GET", pattern: "/admin/schools/:param/overview" },
    { method: "GET", pattern: "/admin/schools/:param/reports" },
    { method: "POST", pattern: "/admin/schools/:param/reports/:param/run" },
    // B12. School administrators read and reconcile only their authorized campus queue.
    { method: "GET", pattern: "/admin/schools/:param/roster-discrepancies" },
    { method: "PATCH", pattern: "/admin/schools/:param/roster-discrepancies/:param" },
    { method: "GET", pattern: "/api/admin-svc/district/:param/adaptive-daily" },
    { method: "GET", pattern: "/api/admin-svc/platform/system-health" },
    { method: "POST", pattern: "/api/admin-svc/schools/import/run" },
    { method: "POST", pattern: "/api/admin-svc/schools/import/validate" },
    { method: "GET", pattern: "/api/admin-svc/scim-activity" },
    { method: "GET", pattern: "/api/admin-svc/scim-activity/rows" },
    { method: "GET", pattern: "/api/admin-svc/scim-tokens" },
    { method: "POST", pattern: "/api/admin-svc/scim-tokens" },
    { method: "POST", pattern: "/api/admin-svc/scim-tokens/:param/revoke" },
    { method: "POST", pattern: "/api/admin-svc/scim-tokens/:param/rotate" },
    { method: "GET", pattern: "/api/admin-svc/scim-unmapped-groups" },
    { method: "POST", pattern: "/api/admin-svc/scim-unmapped-groups/:param/resolve" },
    { method: "POST", pattern: "/api/admin-svc/settings/admin-mfa-required" },
    { method: "GET", pattern: "/api/admin-svc/settings/platform" },
    { method: "POST", pattern: "/api/admin-svc/teachers/import/run" },
    { method: "POST", pattern: "/api/admin-svc/teachers/import/validate" },
    { method: "GET", pattern: "/api/admin-svc/tenants/:param" },
  ],
  assessment: [
    { method: "GET", pattern: "/api/discovery/:learnerId/state" },
    { method: "GET", pattern: "/api/discovery/:learnerId/report" },
    { method: "POST", pattern: "/api/discovery/:learnerId/start" },
    { method: "POST", pattern: "/api/discovery/:learnerId/answer" },
    { method: "POST", pattern: "/api/discovery/:learnerId/pause" },
    { method: "POST", pattern: "/api/discovery/:learnerId/approve" },
    { method: "POST", pattern: "/api/discovery/:learnerId/revision" },
    { method: "POST", pattern: "/api/prelearner/command" },
    { method: "GET", pattern: "/api/prelearner/requests/:requestId/draft" },
    { method: "PUT", pattern: "/api/prelearner/requests/:requestId/draft" },
    // B14: baseline access-mode states + access preferences (optimistic concurrency).
    { method: "GET", pattern: "/api/assessment/baseline/access-modes" },
    { method: "PUT", pattern: "/api/assessment/baseline/access-preferences" },
    // K6: kindergarten facilitator observations + the PreK observation summary (B07).
    // The GET prek/observations entry also serves the K4 parent screen (PreK statuses beside K progress).
    { method: "GET", pattern: "/api/assessment/k/observations" },
    { method: "POST", pattern: "/api/assessment/k/observations" },
    { method: "GET", pattern: "/api/assessment/prek/observations" },
    { method: "POST", pattern: "/api/assessment/prek/observations" },
    { method: "POST", pattern: "/api/assessments/accessibility-preferences" },
    { method: "GET", pattern: "/api/assessments/accessibility-preferences/:param" },
    { method: "GET", pattern: "/api/assessments/accessibility-preferences/:param/aac-board" },
    { method: "GET", pattern: "/api/assessments/baseline-policy-exceptions" },
    { method: "POST", pattern: "/api/assessments/baseline-policy-exceptions" },
    { method: "POST", pattern: "/api/assessments/baseline-policy-exceptions/:param/approve" },
    { method: "POST", pattern: "/api/assessments/baseline-policy-exceptions/:param/deny" },
    { method: "GET", pattern: "/api/assessments/baseline-policy-locks" },
    { method: "GET", pattern: "/api/assessments/baseline/:param/readiness" },
    { method: "GET", pattern: "/api/assessments/baseline/:param/requirements" },
    { method: "PUT", pattern: "/api/assessments/baseline/:param/requirements" },
    { method: "POST", pattern: "/api/assessments/baseline/:param/requirements/:param/reinstate" },
    { method: "POST", pattern: "/api/assessments/baseline/:param/requirements/:param/waive" },
    { method: "GET", pattern: "/api/assessments/learner/:param/profile/care-team-view" },
    { method: "GET", pattern: "/api/assessments/learner/:param/profile/evidence" },
    { method: "GET", pattern: "/api/assessments/learner/:param/profile/family-view" },
    { method: "GET", pattern: "/api/assessments/learner/:param/profile/revisions" },
    { method: "POST", pattern: "/api/assessments/learner/:param/profile/revisions/:param/acknowledge" },
    { method: "POST", pattern: "/api/assessments/learner/:param/profile/revisions/:param/review" },
    { method: "GET", pattern: "/api/assessments/learner/:param/profile/revisions/latest" },
    { method: "POST", pattern: "/api/assessments/learner/:param/profile/synthesize" },
    // The caller's own obligations and one typed next action (contract ledger 2.3).
    { method: "GET", pattern: "/api/assessments/onboarding/:param/next-action" },
    { method: "GET", pattern: "/api/assessments/onboarding/:param/projection" },
    { method: "POST", pattern: "/api/assessments/onboarding/stages" },
    { method: "GET", pattern: "/api/assessments/parent/:param/insights" },
    { method: "GET", pattern: "/api/baseline/:param/discovery" },
    // Canonical run reads (contract ledger 1.6, 1.7, 6.4). Without these three
    // entries no browser or native client could reach them through the proxy.
    { method: "GET", pattern: "/api/baseline/:param/finalization" },
    { method: "POST", pattern: "/api/baseline/:param/finalize" },
    { method: "POST", pattern: "/api/baseline/:param/pause" },
    // IX01: "Here is where you start" + parent brain review (BX02 item 4).
    { method: "GET", pattern: "/api/baseline/:param/placements" },
    { method: "POST", pattern: "/api/baseline/:param/respond" },
    { method: "POST", pattern: "/api/baseline/:param/start" },
    { method: "GET", pattern: "/api/baseline/:param/state" },
    { method: "GET", pattern: "/api/baseline/:param/waiting" },
    { method: "POST", pattern: "/api/iep/documents" },
    { method: "GET", pattern: "/api/iep/ingestions/:param" },
    { method: "POST", pattern: "/api/iep/ingestions/:param/finalize" },
    { method: "POST", pattern: "/api/iep/ingestions/:param/items/:param/decision" },
    { method: "GET", pattern: "/health" },
  ],
  billing: [
    { method: "POST", pattern: "/api/billing/:param/allocate" },
    { method: "GET", pattern: "/api/billing/:param/pool" },
    { method: "POST", pattern: "/api/billing/apple/restore" },
    { method: "POST", pattern: "/api/billing/apple/verify" },
    { method: "POST", pattern: "/api/billing/checkout/session" },
    { method: "POST", pattern: "/api/billing/coupons/redeem" },
    { method: "POST", pattern: "/api/billing/coupons/validate" },
    { method: "POST", pattern: "/api/billing/free/activate" },
    { method: "POST", pattern: "/api/billing/google/restore" },
    { method: "POST", pattern: "/api/billing/google/verify" },
    { method: "GET", pattern: "/api/billing/households/mine/summary" },
    { method: "GET", pattern: "/api/billing/invoices/:param" },
    { method: "POST", pattern: "/api/billing/learners/:param/cancel" },
    { method: "POST", pattern: "/api/billing/learners/:param/cancellation-preview" },
    { method: "POST", pattern: "/api/billing/learners/:param/checkout" },
    { method: "POST", pattern: "/api/billing/learners/:param/downgrade" },
    { method: "POST", pattern: "/api/billing/learners/:param/trial" },
    { method: "GET", pattern: "/api/billing/learners/:param/entitlements" },
    { method: "GET", pattern: "/api/billing/learners/:param/plan" },
    { method: "GET", pattern: "/api/billing/learners/:param/sponsor-privacy" },
    { method: "PUT", pattern: "/api/billing/learners/:param/sponsor-privacy" },
    { method: "POST", pattern: "/api/billing/learners/:param/price-preview" },
    { method: "POST", pattern: "/api/billing/learners/:param/restore" },
    { method: "GET", pattern: "/api/billing/learners/:param/subjects" },
    { method: "PUT", pattern: "/api/billing/learners/:param/subjects" },
    { method: "POST", pattern: "/api/billing/learners/:param/upgrade-requests" },
    { method: "GET", pattern: "/api/billing/learners/:param/usage" },
    { method: "GET", pattern: "/api/billing/plans" },
    { method: "POST", pattern: "/api/billing/portal/session" },
    { method: "POST", pattern: "/api/billing/:param/seats/assign" },
    { method: "POST", pattern: "/api/billing/:param/seats/revoke" },
    { method: "POST", pattern: "/api/billing/:param/seats/reassign" },
    { method: "POST", pattern: "/api/billing/:param/seat-requests/:param/approve" },
    { method: "POST", pattern: "/api/billing/:param/seat-requests/:param/deny" },
    { method: "GET", pattern: "/api/billing/sponsors/:param/dashboard" },
    { method: "GET", pattern: "/api/billing/sponsors/:param/impact-report" },
    { method: "POST", pattern: "/api/billing/sponsors/:param/renewal-request" },
    { method: "GET", pattern: "/api/billing/sponsors/:param/vouchers" },
    { method: "POST", pattern: "/api/billing/sponsors/:param/vouchers" },
    { method: "POST", pattern: "/api/billing/sponsors/vouchers/redeem" },
    { method: "GET", pattern: "/api/billing/subscription/:param" },
    { method: "POST", pattern: "/api/billing/subscription/:param/cancel" },
    { method: "POST", pattern: "/api/billing/subscription/:param/plan-change" },
    { method: "POST", pattern: "/api/billing/subscription/:param/resume" },
  ],
  brain: [
    { method: "POST", pattern: "/api/brain/pacing/calendars/:param/:param/import" },
  ],
  comms: [
    // External entry points (B05): email one-click unsubscribe links and the
    // SendGrid signed event webhook reach comms-svc only through this proxy
    // (production has no public ingress to the service). No frontend call
    // site exists for these three, by design.
    { method: "GET", pattern: "/api/comms/public/unsubscribe" },
    { method: "POST", pattern: "/api/comms/public/unsubscribe" },
    { method: "POST", pattern: "/api/comms/webhook/email-events" },
    { method: "POST", pattern: "/api/comms/devices" },
    { method: "DELETE", pattern: "/api/comms/devices/:param" },
    { method: "GET", pattern: "/api/comms/in-app-notifications" },
    { method: "POST", pattern: "/api/comms/in-app-notifications/mark-read" },
    { method: "GET", pattern: "/api/comms/preferences/:param" },
    { method: "PUT", pattern: "/api/comms/preferences/:param" },
    { method: "GET", pattern: "/api/comms/safety-excerpts" },
    { method: "POST", pattern: "/api/comms/safety-excerpts/:param/read" },
    { method: "POST", pattern: "/api/comms/safety-record-requests" },
    { method: "GET", pattern: "/api/comms/safety-records/decisions" },
    { method: "POST", pattern: "/api/comms/safety-records/:param/destroy" },
    { method: "POST", pattern: "/api/comms/safety-records/:param/keep" },
    { method: "POST", pattern: "/api/comms/safety-records/:param/decision-destroy" },
    { method: "GET", pattern: "/api/comms/tasks" },
    { method: "POST", pattern: "/api/comms/tasks/:param/complete" },
    { method: "POST", pattern: "/api/comms/tasks/:param/read" },
    { method: "GET", pattern: "/api/comms/threads" },
    { method: "GET", pattern: "/api/comms/learners/:param/recipients" },
    { method: "POST", pattern: "/api/comms/learners/:param/threads" },
    { method: "GET", pattern: "/api/comms/threads/:param/messages" },
    { method: "POST", pattern: "/api/comms/threads/:param/messages" },
  ],
  engagement: [
    { method: "POST", pattern: "/api/engagement/break/log" },
    { method: "GET", pattern: "/api/engagement/breaks/catalog" },
    { method: "GET", pattern: "/api/engagement/challenges/learner/:param" },
    // IX01: per-tutor level rows for the hub (BX04 item 3).
    { method: "GET", pattern: "/api/engagement/learners/:param/levels" },
    { method: "GET", pattern: "/api/engagement/learners/:param/state" },
    // RT D03 (PROPOSED engagement-cohort-outcomes.v1): server enforces district-admin read, tenant from auth.
    { method: "GET", pattern: "/api/engagement/operator/cohort-outcomes" },
    { method: "GET", pattern: "/api/engagement/quests/progress/:param" },
    { method: "GET", pattern: "/api/engagement/quests/worlds" },
    { method: "GET", pattern: "/api/engagement/shop/items" },
    { method: "POST", pattern: "/api/engagement/shop/purchase" },
    { method: "GET", pattern: "/api/engagement/siblings/:param/leaderboard" },
    { method: "POST", pattern: "/api/engagement/xp/award" },
  ],
  family: [
    { method: "GET", pattern: "/api/family/facilitator/workspace" },
    { method: "POST", pattern: "/api/family/facilitator/checkins" },
    { method: "POST", pattern: "/api/family/facilitator/activate" },
    { method: "GET", pattern: "/api/family/sponsor/facilitators" },
    { method: "POST", pattern: "/api/family/sponsor/facilitators" },
    { method: "POST", pattern: "/api/family/sponsor/facilitators/:param/revoke" },
    { method: "POST", pattern: "/api/family/sponsor/cohorts/:param/learners" },
    { method: "DELETE", pattern: "/api/family/sponsor/cohorts/:param/learners/:param" },
    { method: "POST", pattern: "/api/access/caseload" },
    { method: "DELETE", pattern: "/api/access/caseload/:param" },
    { method: "POST", pattern: "/api/access/caseload/:param/reassign" },
    { method: "GET", pattern: "/api/access/caseload/me" },
    { method: "GET", pattern: "/api/access/catalogue" },
    { method: "GET", pattern: "/api/access/grants/:param/history" },
    { method: "PATCH", pattern: "/api/access/grants/:param/permissions" },
    { method: "POST", pattern: "/api/access/grants/:param/restore" },
    { method: "POST", pattern: "/api/access/grants/:param/revoke" },
    { method: "POST", pattern: "/api/access/grants/:param/suspend" },
    { method: "DELETE", pattern: "/api/access/invitations/:param" },
    { method: "POST", pattern: "/api/access/invitations/:param/accept" },
    { method: "POST", pattern: "/api/access/invitations/:param/decline" },
    { method: "POST", pattern: "/api/access/invitations/:param/resend" },
    { method: "GET", pattern: "/api/access/invitations/me" },
    { method: "POST", pattern: "/api/access/invitations/resolve" },
    { method: "GET", pattern: "/api/access/learner/:param/effective" },
    { method: "GET", pattern: "/api/access/learner/:param/grants" },
    { method: "GET", pattern: "/api/access/learner/:param/invitations" },
    { method: "POST", pattern: "/api/access/learner/:param/invite/caregiver" },
    { method: "POST", pattern: "/api/access/learner/:param/invite/therapist" },
    { method: "GET", pattern: "/api/access/learners" },
    { method: "PATCH", pattern: "/api/curriculum-requests/:param" },
    { method: "POST", pattern: "/api/curriculum-requests/:param/cancel" },
    { method: "POST", pattern: "/api/curriculum-requests/:param/resend" },
    { method: "POST", pattern: "/api/family/accommodation-change-request" },
    { method: "GET", pattern: "/api/family/accommodation-change-requests/:param" },
    { method: "POST", pattern: "/api/family/accommodation-change-requests/:param/:param/cancel" },
    { method: "GET", pattern: "/api/family/activity-feed/:param" },
    { method: "GET", pattern: "/api/family/adult-journeys/contexts" },
    { method: "POST", pattern: "/api/family/adult-journeys/district/guardian-roster/import" },
    { method: "POST", pattern: "/api/family/adult-journeys/guardian-requests/:param/confirm" },
    { method: "POST", pattern: "/api/family/adult-journeys/guardian-requests/:param/resend" },
    { method: "POST", pattern: "/api/family/adult-journeys/guardian-requests/:param/withdraw" },
    { method: "GET", pattern: "/api/family/adult-journeys/invitations/:param" },
    { method: "POST", pattern: "/api/family/adult-journeys/invitations/:param/accept" },
    { method: "POST", pattern: "/api/family/adult-journeys/invitations/:param/decline" },
    { method: "POST", pattern: "/api/family/adult-journeys/invitations/:param/request-replacement" },
    { method: "POST", pattern: "/api/family/adult-journeys/invitations/:param/resend" },
    { method: "POST", pattern: "/api/family/adult-journeys/invitations/:param/withdraw" },
    { method: "POST", pattern: "/api/family/adult-journeys/invitations/resolve" },
    { method: "POST", pattern: "/api/family/adult-journeys/learners/:param/guardian-requests" },
    { method: "POST", pattern: "/api/family/adult-journeys/learners/:param/guardian-requests/:param/decision" },
    { method: "POST", pattern: "/api/family/adult-journeys/learners/:param/invitations" },
    { method: "DELETE", pattern: "/api/family/adult-journeys/learners/:param/memberships/:param" },
    { method: "PATCH", pattern: "/api/family/adult-journeys/learners/:param/memberships/:param" },
    { method: "POST", pattern: "/api/family/adult-journeys/learners/:param/memberships/:param/parent-authority" },
    { method: "POST", pattern: "/api/family/adult-journeys/learners/:param/stop-own-access" },
    { method: "GET", pattern: "/api/family/adult-journeys/learners/:param/team" },
    { method: "GET", pattern: "/api/family/adult-journeys/onboarding" },
    { method: "POST", pattern: "/api/family/adult-journeys/onboarding" },
    { method: "GET", pattern: "/api/family/adult-journeys/ownership" },
    { method: "POST", pattern: "/api/family/adult-journeys/ownership/cases" },
    { method: "POST", pattern: "/api/family/adult-journeys/ownership/cases/:param/cancel" },
    { method: "POST", pattern: "/api/family/adult-journeys/ownership/cases/:param/decide" },
    { method: "GET", pattern: "/api/family/adult-journeys/settings" },
    { method: "PUT", pattern: "/api/family/adult-journeys/settings" },
    { method: "POST", pattern: "/api/family/aivo-context" },
    { method: "POST", pattern: "/api/family/calendar" },
    { method: "POST", pattern: "/api/family/change-request" },
    { method: "GET", pattern: "/api/family/collaboration/:param/contributions" },
    { method: "DELETE", pattern: "/api/family/collaboration/:param/member/:param" },
    { method: "GET", pattern: "/api/family/collaboration/:param/members" },
    { method: "POST", pattern: "/api/family/collaboration/accept-invite" },
    { method: "POST", pattern: "/api/family/collaboration/decline-invite" },
    { method: "POST", pattern: "/api/family/collaboration/guardian-request-status" },
    { method: "POST", pattern: "/api/family/collaboration/invite-parent" },
    { method: "GET", pattern: "/api/family/collaboration/invite/:param" },
    { method: "POST", pattern: "/api/family/collaboration/invite/:param/respond" },
    { method: "POST", pattern: "/api/family/collaboration/invites/:param/:param/resend" },
    { method: "GET", pattern: "/api/family/collaboration/pending-invites" },
    { method: "GET", pattern: "/api/family/school-support/learners/:param/team" },
    { method: "POST", pattern: "/api/family/school-support/learners/:param/team/members" },
    { method: "DELETE", pattern: "/api/family/school-support/learners/:param/team/members/:param" },
    { method: "GET", pattern: "/api/family/school-support/memberships/:param/work" },
    { method: "POST", pattern: "/api/family/school-support/memberships/:param/work" },
    { method: "GET", pattern: "/api/family/school-support/mine" },
    { method: "GET", pattern: "/api/family/continuity/destinations" },
    { method: "GET", pattern: "/api/family/continuity/inbox" },
    { method: "GET", pattern: "/api/family/continuity/links" },
    { method: "GET", pattern: "/api/family/continuity/transitions" },
    { method: "POST", pattern: "/api/family/continuity/transitions" },
    { method: "GET", pattern: "/api/family/continuity/transitions/:param" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/cancel" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/commit" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/compensate" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/decisions" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/preview" },
    { method: "POST", pattern: "/api/family/iep/:param/contribute" },
    { method: "GET", pattern: "/api/family/iep/:param/profile" },
    { method: "GET", pattern: "/api/family/iep/:param/progress" },
    { method: "POST", pattern: "/api/family/invite-guardian" },
    // IX03: the family's teacherAlignment + holidayLearning settings (BX06/BX08, D-28).
    { method: "GET", pattern: "/api/family/learner-settings/:param" },
    { method: "PUT", pattern: "/api/family/learner-settings/:param" },
    { method: "GET", pattern: "/api/family/learner/capture-policy" },
    { method: "GET", pattern: "/api/family/learner/interests" },
    { method: "POST", pattern: "/api/family/learner/interests/:param/action" },
    { method: "GET", pattern: "/api/family/learner/quizzes" },
    { method: "GET", pattern: "/api/family/learner/voice" },
    { method: "POST", pattern: "/api/family/learner/voice/goals" },
    { method: "PATCH", pattern: "/api/family/learner/voice/goals/:param" },
    { method: "POST", pattern: "/api/family/learner/voice/reflections" },
    { method: "POST", pattern: "/api/family/learner/voice/shares" },
    { method: "POST", pattern: "/api/family/learner/voice/shares/:param/revoke" },
    { method: "POST", pattern: "/api/family/learner/voice/shares/preview" },
    { method: "GET", pattern: "/api/family/learner/voice/support-card" },
    { method: "POST", pattern: "/api/family/learner/voice/support-card/revisions" },
    { method: "GET", pattern: "/api/family/learners/:param/activity" },
    { method: "GET", pattern: "/api/family/learners/:param/brain" },
    { method: "GET", pattern: "/api/family/learners/:param/brain/corrections" },
    { method: "POST", pattern: "/api/family/learners/:param/brain/corrections" },
    { method: "GET", pattern: "/api/family/learners/:param/brain/lens" },
    { method: "GET", pattern: "/api/family/learners/:param/calendar" },
    { method: "GET", pattern: "/api/family/learners/:param/curriculum" },
    { method: "GET", pattern: "/api/family/learners/:param/curriculum/effective-sources" },
    { method: "GET", pattern: "/api/family/learners/:param/dashboard" },
    { method: "GET", pattern: "/api/family/learners/:param/detail" },
    { method: "GET", pattern: "/api/family/learners/:param/education-context" },
    { method: "GET", pattern: "/api/family/learners/:param/engagement" },
    { method: "GET", pattern: "/api/family/learners/:param/gradebook" },
    { method: "POST", pattern: "/api/family/learners/:param/holiday-assistant/sessions" },
    { method: "GET", pattern: "/api/family/learners/:param/holiday-assistant/sessions/:param" },
    { method: "POST", pattern: "/api/family/learners/:param/holiday-assistant/sessions/:param/cancel" },
    { method: "POST", pattern: "/api/family/learners/:param/holiday-assistant/sessions/:param/proposals/:param/apply" },
    { method: "POST", pattern: "/api/family/learners/:param/holiday-assistant/sessions/:param/turns" },
    { method: "GET", pattern: "/api/family/learners/:param/holiday-plans" },
    { method: "POST", pattern: "/api/family/learners/:param/holiday-plans" },
    { method: "GET", pattern: "/api/family/learners/:param/holiday-plans/:param" },
    // FX-backend §19 (FX08 item 2): edit a DRAFT plan and move one item. Today's PATCH replaces
    // every item from the body's text, as POST create already does; FAM-HOL makes it keep the
    // server-authored fields. Owner-only, audited, and 409 while AIVO_FEATURE_HOLIDAY_PLANS is off.
    { method: "PATCH", pattern: "/api/family/learners/:param/holiday-plans/:param" },
    { method: "POST", pattern: "/api/family/learners/:param/holiday-plans/:param/:param" },
    { method: "POST", pattern: "/api/family/learners/:param/holiday-plans/:param/items/:param/mark" },
    { method: "POST", pattern: "/api/family/learners/:param/holiday-plans/:param/items/:param/move" },
    { method: "GET", pattern: "/api/family/learners/:param/holiday-plans/eligibility" },
    { method: "POST", pattern: "/api/family/learners/:param/holiday-plans/preview" },
    // Versioned family offer (2026-11-21.1): parent IEP access status & scheduled report bundles.
    { method: "GET", pattern: "/api/family/learners/:param/iep-access" },
    { method: "GET", pattern: "/api/family/learners/:param/iep-reports" },
    { method: "GET", pattern: "/api/family/learners/:param/iep-reports/:param" },
    { method: "GET", pattern: "/api/family/learners/:param/iep-reports/:param/export" },
    { method: "POST", pattern: "/api/family/learners/:param/learning-periods" },
    { method: "GET", pattern: "/api/family/learners/:param/lesson-runs" },
    { method: "GET", pattern: "/api/family/learners/:param/mastery" },
    { method: "GET", pattern: "/api/family/learners/:param/recognition" },
    { method: "GET", pattern: "/api/family/learners/:param/recognition/stamp-targets" },
    { method: "POST", pattern: "/api/family/learners/:param/recognition/stamps" },
    { method: "GET", pattern: "/api/family/learners/:param/reports" },
    { method: "POST", pattern: "/api/family/learners/:param/reports/request" },
    { method: "GET", pattern: "/api/family/learners/:param/rewards" },
    { method: "GET", pattern: "/api/family/learners/:param/sessions" },
    { method: "DELETE", pattern: "/api/family/learners/:param/speech-capture/consent" },
    { method: "GET", pattern: "/api/family/learners/:param/speech-capture/consent" },
    { method: "PUT", pattern: "/api/family/learners/:param/speech-capture/consent" },
    { method: "GET", pattern: "/api/family/learners/:param/voice/review-items" },
    { method: "POST", pattern: "/api/family/learners/:param/voice/review-items/:param/resolve" },
    { method: "GET", pattern: "/api/family/learners/:param/voice/shared" },
    { method: "POST", pattern: "/api/family/learners/:param/voice/shares/:param/acknowledge" },
    { method: "GET", pattern: "/api/family/learners/:param/voice/support-card/shared-view" },
    // Whole-learner (health & SEL) parent consent per topic and the PPRA materials inspection view.
    { method: "GET", pattern: "/api/family/learners/:param/whole-learner/consents" },
    { method: "PUT", pattern: "/api/family/learners/:param/whole-learner/consents" },
    { method: "GET", pattern: "/api/family/learners/:param/whole-learner/materials" },
    { method: "POST", pattern: "/api/family/notify" },
    { method: "GET", pattern: "/api/family/observations" },
    { method: "POST", pattern: "/api/family/observations" },
    { method: "POST", pattern: "/api/family/pin-gate/help-requested" },
    { method: "GET", pattern: "/api/family/planning-assistant/availability" },
    { method: "GET", pattern: "/api/family/quizzes/:param" },
    { method: "POST", pattern: "/api/family/quizzes/:param/submit" },
    // B01: the learner's (or linked adult's) own submission read, bound to the same actor/assignment rule as taking the quiz.
    { method: "GET", pattern: "/api/family/quizzes/:param/submissions/:param" },
    { method: "GET", pattern: "/api/family/recommendations/:param" },
    { method: "POST", pattern: "/api/family/recommendations/:param/:param/respond" },
    { method: "GET", pattern: "/api/family/task-requests" },
    { method: "POST", pattern: "/api/family/task-requests/:param/complete" },
    { method: "GET", pattern: "/api/family/tasks" },
    { method: "GET", pattern: "/api/family/teacher/attention-count" },
    { method: "GET", pattern: "/api/family/teacher/calendar" },
    { method: "GET", pattern: "/api/family/teacher/grade-assignments" },
    { method: "POST", pattern: "/api/family/teacher/grade-assignments" },
    { method: "PATCH", pattern: "/api/family/teacher/grade-assignments/:param" },
    { method: "DELETE", pattern: "/api/family/teacher/grade-assignments/:param" },
    { method: "GET", pattern: "/api/family/teacher/grade-assignments/:param/scores" },
    { method: "PUT", pattern: "/api/family/teacher/grade-assignments/:param/scores" },
    { method: "GET", pattern: "/api/family/teacher/grade-categories" },
    { method: "POST", pattern: "/api/family/teacher/grade-categories" },
    { method: "PATCH", pattern: "/api/family/teacher/grade-categories/:param" },
    { method: "DELETE", pattern: "/api/family/teacher/grade-categories/:param" },
    { method: "GET", pattern: "/api/family/teacher/grade-policy" },
    { method: "GET", pattern: "/api/family/teacher/gradebook" },
    { method: "GET", pattern: "/api/family/teacher/grades" },
    { method: "GET", pattern: "/api/family/teacher/kpis" },
    { method: "GET", pattern: "/api/family/teacher/quizzes" },
    { method: "POST", pattern: "/api/family/teacher/quizzes" },
    { method: "GET", pattern: "/api/family/teacher/quizzes/:param" },
    { method: "PATCH", pattern: "/api/family/teacher/quizzes/:param" },
    { method: "DELETE", pattern: "/api/family/teacher/quizzes/:param" },
    { method: "GET", pattern: "/api/family/teacher/quizzes/:param/impact" },
    { method: "POST", pattern: "/api/family/teacher/quizzes/:param/questions" },
    { method: "DELETE", pattern: "/api/family/teacher/quizzes/:param/questions/:param" },
    // B15: the complete question builder — edit, reorder, duplicate (author + tenant scoped, If-Match guarded).
    { method: "PATCH", pattern: "/api/family/teacher/quizzes/:param/questions/:param" },
    { method: "POST", pattern: "/api/family/teacher/quizzes/:param/questions/reorder" },
    { method: "POST", pattern: "/api/family/teacher/quizzes/:param/questions/:param/duplicate" },
    { method: "GET", pattern: "/api/family/teacher/quizzes/:param/results" },
    // Dashboard task exact-submission review; upstream reauthorizes author, tenant and learner.
    { method: "GET", pattern: "/api/family/teacher/quizzes/:param/submissions/:param" },
    { method: "POST", pattern: "/api/family/teacher/quizzes/:param/submissions/:param/review" },
    { method: "GET", pattern: "/api/family/teacher/report-kpis" },
    { method: "GET", pattern: "/api/family/teacher/reports" },
    { method: "GET", pattern: "/api/family/teacher/reports/:param/data" },
    { method: "GET", pattern: "/api/family/teacher/students" },
    { method: "GET", pattern: "/api/family/teacher/syllabus" },
    { method: "GET", pattern: "/api/family/therapist/caseload" },
    { method: "GET", pattern: "/api/family/therapist/goals/:param" },
    { method: "GET", pattern: "/api/family/therapist/kpis" },
    { method: "GET", pattern: "/api/family/therapist/notes-due-count" },
    { method: "GET", pattern: "/api/family/therapist/reports" },
    { method: "GET", pattern: "/api/family/therapist/session-notes" },
    { method: "POST", pattern: "/api/family/therapist/session-notes" },
    { method: "GET", pattern: "/api/family/therapist/session-notes/:param/history" },
    { method: "GET", pattern: "/api/family/therapist/sessions" },
    { method: "GET", pattern: "/api/family/therapist/today" },
    { method: "GET", pattern: "/api/learners/:param/curriculum-requests" },
    { method: "POST", pattern: "/api/learners/:param/curriculum-requests" },
    { method: "POST", pattern: "/api/learners/:param/team/caregivers/invite" },
    { method: "GET", pattern: "/api/learners/:param/team/entitlements" },
    { method: "POST", pattern: "/api/learners/:param/team/parents/invite" },
    { method: "POST", pattern: "/api/learners/:param/team/teachers/invite" },
    { method: "POST", pattern: "/api/learners/:param/team/therapists/invite" },
    // AG4 / DV3 (D2): parent homeschool curriculum upload, review, publish and archive.
    { method: "POST", pattern: "/api/parent/curriculum/learners/:param/documents" },
    { method: "POST", pattern: "/api/parent/curriculum/learners/:param/documents/:param/parse" },
    { method: "GET", pattern: "/api/parent/curriculum/learners/:param/versions/:param" },
    { method: "PUT", pattern: "/api/parent/curriculum/learners/:param/versions/:param/units" },
    { method: "POST", pattern: "/api/parent/curriculum/learners/:param/versions/:param/publish" },
    { method: "POST", pattern: "/api/parent/curriculum/learners/:param/versions/:param/archive" },
    { method: "GET", pattern: "/api/teacher/curriculum-requests" },
    { method: "GET", pattern: "/api/teacher/curriculum/assignable-learners" },
    { method: "POST", pattern: "/api/teacher/curriculum/assistant/sessions" },
    { method: "GET", pattern: "/api/teacher/curriculum/assistant/sessions/:param" },
    { method: "POST", pattern: "/api/teacher/curriculum/assistant/sessions/:param/cancel" },
    { method: "POST", pattern: "/api/teacher/curriculum/assistant/sessions/:param/proposals/:param/apply" },
    { method: "GET", pattern: "/api/teacher/curriculum/assistant/sessions/:param/source" },
    { method: "POST", pattern: "/api/teacher/curriculum/assistant/sessions/:param/source" },
    { method: "POST", pattern: "/api/teacher/curriculum/assistant/sessions/:param/turns" },
    { method: "GET", pattern: "/api/teacher/curriculum/documents" },
    { method: "POST", pattern: "/api/teacher/curriculum/documents" },
    { method: "GET", pattern: "/api/teacher/curriculum/documents/:param/download" },
    { method: "POST", pattern: "/api/teacher/curriculum/documents/:param/parse" },
    { method: "GET", pattern: "/api/teacher/curriculum/versions" },
    { method: "GET", pattern: "/api/teacher/curriculum/versions/:param" },
    // Syllabus→classroom alignment §3: the inert source excerpt behind one objective.
    { method: "GET", pattern: "/api/teacher/curriculum/versions/:param/objectives/:param/source" },
    { method: "PATCH", pattern: "/api/teacher/curriculum/versions/:param" },
    // Syllabus→classroom alignment §6: pacing application receipts for a published version.
    { method: "GET", pattern: "/api/teacher/curriculum/versions/:param/application-status" },
    { method: "POST", pattern: "/api/teacher/curriculum/versions/:param/archive" },
    // Syllabus→classroom alignment §1: title + units in one compare-and-set write.
    { method: "PUT", pattern: "/api/teacher/curriculum/versions/:param/content" },
    // IX03: the teacher's objective-mapping review screen (BX06).
    { method: "GET", pattern: "/api/teacher/curriculum/versions/:param/mappings" },
    { method: "PATCH", pattern: "/api/teacher/curriculum/versions/:param/mappings" },
    // FX-backend §14 (FX06 items 1 + 4): suggestions now, the skill picker, read-again.
    { method: "POST", pattern: "/api/teacher/curriculum/versions/:param/mappings/run" },
    // AG3 / DV2: batch confirm proposed objective mappings in a curriculum version.
    { method: "POST", pattern: "/api/teacher/curriculum/versions/:param/mappings/confirm-batch" },
    // FX-backend §15 (FX06 item 2): the pacing calendar.
    { method: "GET", pattern: "/api/teacher/curriculum/versions/:param/pacing" },
    { method: "POST", pattern: "/api/teacher/curriculum/versions/:param/pacing/acknowledge" },
    { method: "POST", pattern: "/api/teacher/curriculum/versions/:param/publish" },
    { method: "POST", pattern: "/api/teacher/curriculum/versions/:param/reparse" },
    { method: "GET", pattern: "/api/teacher/curriculum/versions/:param/skill-options" },
    { method: "PUT", pattern: "/api/teacher/curriculum/versions/:param/units" },
    { method: "PATCH", pattern: "/api/teacher/curriculum/versions/:param/units/:param/pacing" },
    { method: "POST", pattern: "/api/teacher/curriculum/versions/:param/validate-standards" },
    { method: "POST", pattern: "/api/teacher/enroll" },
    { method: "GET", pattern: "/api/teacher/learning-contexts" },
    { method: "GET", pattern: "/api/teacher/roster" },
    // B12. Upstream binds these commands to the authenticated teacher, section and term.
    { method: "GET", pattern: "/api/family/teacher/classes/:param/readiness" },
    { method: "PATCH", pattern: "/api/family/teacher/classes/:param/setup-preferences" },
    { method: "POST", pattern: "/api/family/teacher/classes/:param/roster-discrepancies" },
    { method: "POST", pattern: "/api/teacher/syllabus-link" },
    { method: "GET", pattern: "/api/teacher/sync-jobs/:param" },
    { method: "GET", pattern: "/api/teacher/weekly-plans" },
    { method: "POST", pattern: "/api/teacher/weekly-plans" },
    { method: "PATCH", pattern: "/api/teacher/weekly-plans/:param" },
    { method: "POST", pattern: "/api/teacher/weekly-plans/:param/resolve-conflict" },
    { method: "POST", pattern: "/api/teacher/weekly-plans/:param/retry" },
    { method: "POST", pattern: "/api/teacher/weekly-plans/:param/withdraw" },
    { method: "GET", pattern: "/api/teacher/will-teach" },
  ],
  governance: [
    { method: "GET", pattern: "/api/governance/org/exports" },
    { method: "POST", pattern: "/api/governance/org/exports" },
    { method: "POST", pattern: "/api/governance/org/exports/:param/cancel" },
    { method: "POST", pattern: "/api/governance/org/exports/:param/download-sign" },
    { method: "POST", pattern: "/api/governance/org/exports/:param/retry" },
    { method: "POST", pattern: "/api/governance/org/exports/estimate" },
  ],
  homework: [
    { method: "POST", pattern: "/api/homework-sessions" },
  ],
  identity: [
    { method: "POST", pattern: "/api/auth/accept-invite" },
    { method: "POST", pattern: "/api/auth/discover" },
    { method: "GET", pattern: "/api/auth/invite/:param" },
    { method: "POST", pattern: "/api/auth/invite/request-new" },
    { method: "POST", pattern: "/api/auth/learner-badge/issue" },
    { method: "POST", pattern: "/api/auth/learner-badge/login" },
    { method: "POST", pattern: "/api/auth/learner-badge/revoke" },
    { method: "GET", pattern: "/api/auth/links" },
    { method: "POST", pattern: "/api/auth/links/:param" },
    { method: "DELETE", pattern: "/api/auth/links/:param" },
    { method: "GET", pattern: "/api/auth/memberships" },
    { method: "POST", pattern: "/api/auth/mfa/resend" },
    { method: "POST", pattern: "/api/auth/mfa/totp/confirm" },
    { method: "POST", pattern: "/api/auth/mfa/totp/enroll" },
    { method: "PUT", pattern: "/api/auth/password" },
    { method: "POST", pattern: "/api/auth/pin-login" },
    { method: "PUT", pattern: "/api/auth/profile" },
    { method: "POST", pattern: "/api/auth/refresh" },
    { method: "POST", pattern: "/api/auth/send-verification-email" },
    { method: "GET", pattern: "/api/auth/sessions" },
    { method: "DELETE", pattern: "/api/auth/sessions/:param" },
    { method: "POST", pattern: "/api/auth/sessions/revoke-all" },
    { method: "POST", pattern: "/api/auth/step-up/initiate" },
    { method: "POST", pattern: "/api/auth/step-up/verify" },
    { method: "POST", pattern: "/api/auth/verify-mfa" },
    { method: "POST", pattern: "/api/curriculum/affiliations/resolve" },
    { method: "GET", pattern: "/api/curriculum/lookup" },
    { method: "GET", pattern: "/api/district/activity" },
    { method: "GET", pattern: "/api/district/analytics/cohorts" },
    { method: "GET", pattern: "/api/district/analytics/engagement" },
    { method: "GET", pattern: "/api/district/analytics/mastery" },
    { method: "GET", pattern: "/api/district/classrooms" },
    { method: "POST", pattern: "/api/district/classrooms" },
    { method: "GET", pattern: "/api/district/setup" },
    { method: "PATCH", pattern: "/api/district/settings/complete" },
    { method: "GET", pattern: "/api/district/curriculum" },
    { method: "GET", pattern: "/api/district/curriculum/library" },
    { method: "POST", pattern: "/api/district/curriculum/library/assignments/:param/end" },
    { method: "GET", pattern: "/api/district/curriculum/library/coverage" },
    { method: "GET", pattern: "/api/district/curriculum/library/documents" },
    { method: "GET", pattern: "/api/district/curriculum/library/versions/:param" },
    { method: "POST", pattern: "/api/district/curriculum/library/versions/:param/publish" },
    { method: "POST", pattern: "/api/district/curriculum/library/versions/:param/review" },
    { method: "GET", pattern: "/api/district/curriculum/location-preview" },
    { method: "PUT", pattern: "/api/district/curriculum/policy" },
    // FX-backend §28 (FX10 item 4): ZIP vs roster — tenant-scoped aggregates only.
    { method: "GET", pattern: "/api/district/curriculum/resolution-summary" },
    { method: "GET", pattern: "/api/district/curriculum/unmapped" },
    { method: "GET", pattern: "/api/district/families" },
    { method: "GET", pattern: "/api/district/interventions" },
    { method: "GET", pattern: "/api/district/invitations" },
    // B08. Validate before committing the same school-admin batch and scope revision.
    { method: "POST", pattern: "/api/district/admins/import/validate" },
    { method: "POST", pattern: "/api/district/admins/import/commit" },
    { method: "POST", pattern: "/api/district/invitations/:param/resend" },
    { method: "POST", pattern: "/api/district/invitations/:param/revoke" },
    // B02-B06, B17, B19. District launch readiness, revisioned policies, continuity handoff, and exit cases.
    { method: "GET", pattern: "/api/district/launch/continuity" },
    { method: "POST", pattern: "/api/district/launch/exit-cases" },
    { method: "POST", pattern: "/api/district/launch/exit-cases/:param/decide" },
    { method: "POST", pattern: "/api/district/launch/handoffs" },
    { method: "POST", pattern: "/api/district/launch/handoffs/:param/decide" },
    { method: "GET", pattern: "/api/district/launch/policies" },
    { method: "PUT", pattern: "/api/district/launch/policies" },
    { method: "GET", pattern: "/api/district/launch/readiness" },
    { method: "GET", pattern: "/api/district/learners" },
    { method: "GET", pattern: "/api/district/learners/:param" },
    { method: "GET", pattern: "/api/district/provisioning/batches" },
    { method: "POST", pattern: "/api/district/provisioning/batches" },
    { method: "GET", pattern: "/api/district/provisioning/batches/:param" },
    { method: "GET", pattern: "/api/district/provisioning/summary" },
    { method: "GET", pattern: "/api/district/school-assignments" },
    { method: "POST", pattern: "/api/district/school-assignments" },
    { method: "POST", pattern: "/api/district/school-assignments/:param/revoke" },
    { method: "GET", pattern: "/api/district/schools" },
    { method: "POST", pattern: "/api/district/schools" },
    { method: "GET", pattern: "/api/district/schools/:param" },
    { method: "POST", pattern: "/api/district/seats/request" },
    { method: "GET", pattern: "/api/district/seats/requests" },
    { method: "GET", pattern: "/api/district/settings" },
    { method: "PUT", pattern: "/api/district/settings" },
    { method: "GET", pattern: "/api/district/staff" },
    { method: "POST", pattern: "/api/district/staff" },
    { method: "GET", pattern: "/api/district/staff/:param" },
    { method: "POST", pattern: "/api/district/staff/:param/deactivate" },
    { method: "GET", pattern: "/api/district/usage" },
    // Whole-learner (health & SEL) district policy: jurisdiction + legal floors,
    // versioned proposals (step-up; a different user approves or rejects), revoke,
    // history. The admin client interpolates the decision segment
    // (`/proposals/${id}/${decision}`), so the extractor sees `:param/:param`;
    // identity-svc serves only approve|reject there and 404s anything else.
    { method: "GET", pattern: "/api/district/whole-learner/policy" },
    { method: "GET", pattern: "/api/district/whole-learner/policy/history" },
    { method: "POST", pattern: "/api/district/whole-learner/policy/proposals" },
    { method: "POST", pattern: "/api/district/whole-learner/policy/proposals/:param/:param" },
    { method: "POST", pattern: "/api/district/whole-learner/policy/revoke" },
    // Support view session consent (subject side). The caller's own requests
    // (the subject, or a minor's current guardian), their answer, and their
    // own support consents and revocation. identity-svc checks who answers on
    // every call and refuses a View As token.
    { method: "GET", pattern: "/api/impersonation/consent-requests" },
    { method: "POST", pattern: "/api/impersonation/consent-requests/:param/decision" },
    { method: "GET", pattern: "/api/impersonation/consents" },
    { method: "DELETE", pattern: "/api/impersonation/consents/:param" },
    { method: "GET", pattern: "/api/org/sso" },
    { method: "PUT", pattern: "/api/org/sso/config" },
    { method: "POST", pattern: "/api/org/sso/domains" },
    { method: "POST", pattern: "/api/org/sso/domains/:param/verify" },
    { method: "POST", pattern: "/api/org/sso/enforce" },
    { method: "PUT", pattern: "/api/org/sso/mappings" },
    { method: "POST", pattern: "/api/org/sso/suspend" },
    { method: "POST", pattern: "/api/org/sso/test" },
    { method: "GET", pattern: "/api/school/assignments" },
    // B04/B18. School administrator campus term and roster-source acknowledgment receipt.
    { method: "GET", pattern: "/api/school/launch/setup" },
    { method: "POST", pattern: "/api/school/launch/setup/confirm" },
    { method: "GET", pattern: "/api/school/learners" },
    { method: "GET", pattern: "/api/school/safeguarding-contacts" },
    { method: "POST", pattern: "/api/school/safeguarding-contacts" },
    { method: "DELETE", pattern: "/api/school/safeguarding-contacts/:param" },
    { method: "GET", pattern: "/api/school/safeguarding-contacts/access-list" },
    { method: "GET", pattern: "/api/school/teachers" },
    { method: "POST", pattern: "/api/school/teachers" },
    { method: "POST", pattern: "/api/school/teachers/:param/deactivate" },
    { method: "DELETE", pattern: "/api/school/teachers/invites/:param" },
    { method: "POST", pattern: "/api/school/teachers/invites/:param/link" },
    // B03. Existing verified staff account accept/decline for district admin invitation.
    { method: "POST", pattern: "/api/staff/district-invitations/decide" },
    { method: "POST", pattern: "/api/school/teachers/invites/:param/resend" },
    { method: "GET", pattern: "/api/school/therapists" },
    { method: "GET", pattern: "/api/school/views" },
    { method: "POST", pattern: "/api/school/views" },
    { method: "DELETE", pattern: "/api/school/views/:param" },
    { method: "POST", pattern: "/api/users/learners" },
    { method: "PUT", pattern: "/api/users/learners/:param" },
    { method: "GET", pattern: "/api/users/learners/:param/affiliation" },
    { method: "PATCH", pattern: "/api/users/learners/:param/affiliation" },
    { method: "PATCH", pattern: "/api/users/learners/:param/curriculum" },
    { method: "GET", pattern: "/api/users/me" },
    { method: "GET", pattern: "/api/users/me/flags" },
    { method: "GET", pattern: "/api/users/me/profile" },
    { method: "GET", pattern: "/health" },
  ],
  integrations: [
    { method: "GET", pattern: "/api/classroom-sync/connections/:param/capabilities" },
    { method: "GET", pattern: "/api/classroom-sync/connections/:param/convergence" },
    { method: "GET", pattern: "/api/classroom-sync/connections/:param/courses" },
    { method: "DELETE", pattern: "/api/classroom-sync/connections/:param/data" },
    { method: "POST", pattern: "/api/classroom-sync/connections/:param/discover" },
    { method: "GET", pattern: "/api/classroom-sync/connections/:param/health" },
    { method: "POST", pattern: "/api/classroom-sync/connections/:param/mappings/bulk-accept" },
    { method: "PUT", pattern: "/api/classroom-sync/connections/:param/policy" },
    { method: "GET", pattern: "/api/classroom-sync/connections/:param/readiness" },
    { method: "POST", pattern: "/api/classroom-sync/connections/:param/retry-failed" },
    { method: "POST", pattern: "/api/classroom-sync/connections/:param/sync" },
    { method: "GET", pattern: "/api/classroom-sync/learner/:param/classwork" },
    { method: "GET", pattern: "/api/classroom-sync/learner/:param/classwork/:param" },
    { method: "POST", pattern: "/api/classroom-sync/learner/:param/classwork/:param/state" },
    { method: "POST", pattern: "/api/classroom-sync/mappings/:param/confirm" },
    { method: "POST", pattern: "/api/classroom-sync/mappings/:param/ignore" },
    { method: "GET", pattern: "/api/classroom-sync/parent/learners/:param/classwork" },
    { method: "GET", pattern: "/api/classroom-sync/providers" },
    { method: "GET", pattern: "/api/classroom-sync/school/people" },
    { method: "POST", pattern: "/api/classroom-sync/school/people/:param/link" },
    { method: "DELETE", pattern: "/api/classroom-sync/school/people/:param/link" },
    { method: "POST", pattern: "/api/classroom-sync/teacher/alignments/:param/review" },
    { method: "POST", pattern: "/api/classroom-sync/teacher/alignments/bulk-review" },
    { method: "GET", pattern: "/api/classroom-sync/teacher/class-sync/:param/overview" },
    { method: "GET", pattern: "/api/classroom-sync/teacher/courses" },
    { method: "GET", pattern: "/api/classroom-sync/teacher/items" },
    { method: "GET", pattern: "/api/classroom-sync/teacher/items/:param" },
    { method: "GET", pattern: "/api/classroom-sync/teacher/items/:param/learners" },
    { method: "GET", pattern: "/api/integrations/connection/:param" },
    // FX-backend §31 (FX11 item 3): per-student passback (teacher of record / active co-teacher only).
    { method: "GET", pattern: "/api/lms/classrooms/:param/passback" },
    // IX04 contract §G3 (the FX11 activity picker and assignment pages). Each
    // route authenticates the caller itself: a learner reads only an enrolled
    // classroom's active assignments, edits need the creator or an admin, and
    // deep linking also needs the launch's signed deep_link_session.
    { method: "GET", pattern: "/api/lms/assignments" },
    { method: "POST", pattern: "/api/lms/assignments" },
    { method: "GET", pattern: "/api/lms/assignments/:param" },
    { method: "PATCH", pattern: "/api/lms/assignments/:param" },
    { method: "GET", pattern: "/api/lti/assignments/:param" },
    { method: "GET", pattern: "/api/lti/deeplinking/activities" },
    { method: "POST", pattern: "/api/lti/deeplinking/select" },
    // District LMS setup (LTI 1.3 platform registrations). Upstream enforces DISTRICT_ADMIN/PLATFORM_ADMIN and audits every write.
    { method: "POST", pattern: "/api/lti/dynamic-registration/tokens" },
    { method: "GET", pattern: "/api/lti/platforms" },
    { method: "POST", pattern: "/api/lti/platforms" },
    { method: "PUT", pattern: "/api/lti/platforms/:param" },
    { method: "DELETE", pattern: "/api/lti/platforms/:param" },
    { method: "GET", pattern: "/api/lti/posture" },
    { method: "GET", pattern: "/api/lti/tool-configuration" },
  ],
  learning: [
    { method: "GET", pattern: "/api/learning/admin/adaptive/conformance" },
    { method: "POST", pattern: "/api/learning/artifacts/:param/feedback" },
    { method: "POST", pattern: "/api/learning/artifacts/:param/reconcile" },
    { method: "GET", pattern: "/api/learning/artifacts/:param/revisions" },
    { method: "POST", pattern: "/api/learning/artifacts/:param/revisions" },
    { method: "GET", pattern: "/api/learning/assignments" },
    { method: "POST", pattern: "/api/learning/assignments" }, // MANUAL_REVIEW
    { method: "GET", pattern: "/api/learning/assignments/:param" },
    { method: "PATCH", pattern: "/api/learning/assignments/:param" },
    { method: "GET", pattern: "/api/learning/assignments/:param/withdraw" },
    { method: "POST", pattern: "/api/learning/assignments/:param/withdraw" },
    { method: "GET", pattern: "/api/learning/skills/picker" },
    { method: "GET", pattern: "/api/learning/teacher/assignment-targets" },
    { method: "GET", pattern: "/api/learning/teacher/classes/:param/mastery-groups" },
    { method: "GET", pattern: "/api/learning/classes/:param/groups" },
    { method: "POST", pattern: "/api/learning/classes/:param/groups" },
    { method: "POST", pattern: "/api/learning/classes/:param/live-sessions" },
    { method: "GET", pattern: "/api/learning/classes/:param/oversight/exceptions" },
    { method: "GET", pattern: "/api/learning/classes/:param/prepare" },
    { method: "GET", pattern: "/api/learning/classes/:param/roster" },
    { method: "GET", pattern: "/api/learning/classroom-sessions/:param" },
    { method: "POST", pattern: "/api/learning/classroom-sessions/:param/commands" },
    { method: "POST", pattern: "/api/learning/classroom-sessions/:param/join" },
    { method: "GET", pattern: "/api/learning/classroom-sessions/:param/me" },
    { method: "POST", pattern: "/api/learning/classroom-sessions/:param/me/ack" },
    { method: "GET", pattern: "/api/learning/classroom-sessions/:param/review" },
    { method: "GET", pattern: "/api/learning/classroom-sessions/:param/signals" },
    { method: "POST", pattern: "/api/learning/co-learning/join" },
    { method: "GET", pattern: "/api/learning/co-learning/learners/:param/live" },
    { method: "POST", pattern: "/api/learning/co-learning/sessions" },
    { method: "GET", pattern: "/api/learning/co-learning/sessions/:param" },
    { method: "POST", pattern: "/api/learning/co-learning/sessions/:param/accept" },
    { method: "POST", pattern: "/api/learning/co-learning/sessions/:param/actions" },
    { method: "GET", pattern: "/api/learning/co-learning/sessions/:param/coach" },
    { method: "GET", pattern: "/api/learning/co-learning/sessions/:param/debrief" },
    { method: "POST", pattern: "/api/learning/co-learning/sessions/:param/decline" },
    { method: "POST", pattern: "/api/learning/co-learning/sessions/:param/end" },
    { method: "POST", pattern: "/api/learning/co-learning/sessions/:param/heartbeat" },
    { method: "POST", pattern: "/api/learning/co-learning/sessions/:param/invite-code" },
    { method: "POST", pattern: "/api/learning/co-learning/sessions/:param/observations" },
    { method: "POST", pattern: "/api/learning/content/revalidate" },
    { method: "GET", pattern: "/api/learning/corrections/incidents" },
    { method: "GET", pattern: "/api/learning/corrections/incidents/:param" },
    { method: "GET", pattern: "/api/learning/corrections/incidents/:param/explanation" },
    { method: "GET", pattern: "/api/learning/domain-reviews" },
    { method: "POST", pattern: "/api/learning/domain-reviews/:param/decide" },
    { method: "PATCH", pattern: "/api/learning/groups/:param" },
    { method: "POST", pattern: "/api/learning/groups/:param/dissolve" },
    { method: "POST", pattern: "/api/learning/holiday-plans/:param/items/:param/:param" },
    { method: "GET", pattern: "/api/learning/learner/classroom-sessions" },
    { method: "GET", pattern: "/api/learning/learners/:param/adaptation-explainability" },
    { method: "GET", pattern: "/api/learning/learners/:param/adaptive/domains" },
    { method: "GET", pattern: "/api/learning/learners/:param/adaptive/domains/:param" },
    { method: "POST", pattern: "/api/learning/learners/:param/adaptive/domains/:param/objective-pin" },
    { method: "DELETE", pattern: "/api/learning/learners/:param/adaptive/domains/:param/objective-pin" },
    // BK-F2: one domain's skill tiles, paged / filtered / searchable (listAdaptiveDomainSkills).
    { method: "GET", pattern: "/api/learning/learners/:param/adaptive/domains/:param/skills" },
    { method: "GET", pattern: "/api/learning/learners/:param/adaptive/objective-pins" },
    { method: "GET", pattern: "/api/learning/learners/:param/adaptive/sessions/latest-summary" },
    { method: "GET", pattern: "/api/learning/learners/:param/assignments" },
    // FX-backend §17 (FX07 item 2): the parent "this week in class" card (guardians only).
    { method: "GET", pattern: "/api/learning/learners/:param/class-week" },
    { method: "GET", pattern: "/api/learning/learners/:param/cross-domain" },
    { method: "POST", pattern: "/api/learning/learners/:param/cross-domain/controls" },
    { method: "POST", pattern: "/api/learning/learners/:param/cross-domain/controls/:param/revoke" },
    { method: "GET", pattern: "/api/learning/learners/:param/enrichment" },
    { method: "POST", pattern: "/api/learning/learners/:param/enrichment" },
    { method: "POST", pattern: "/api/learning/learners/:param/enrichment/:param/done" },
    { method: "POST", pattern: "/api/learning/learners/:param/enrichment/:param/progress" },
    { method: "POST", pattern: "/api/learning/learners/:param/entry-check" },
    { method: "GET", pattern: "/api/learning/learners/:param/entry-check/:param" },
    { method: "POST", pattern: "/api/learning/learners/:param/entry-check/:param/:param" },
    { method: "PATCH", pattern: "/api/learning/learners/:param/entry-check/:param/access-check" },
    { method: "POST", pattern: "/api/learning/learners/:param/entry-check/:param/attempts" },
    { method: "GET", pattern: "/api/learning/learners/:param/holiday-today" },
    { method: "GET", pattern: "/api/learning/learners/:param/k-progress" },
    { method: "GET", pattern: "/api/learning/learners/:param/mastery-evidence" },
    { method: "GET", pattern: "/api/learning/learners/:param/mission" },
    { method: "GET", pattern: "/api/learning/learners/:param/oversight" },
    { method: "GET", pattern: "/api/learning/learners/:param/oversight/:param" },
    { method: "POST", pattern: "/api/learning/learners/:param/oversight/:param/review-requests" }, // MANUAL_REVIEW
    { method: "GET", pattern: "/api/learning/learners/:param/portfolio/entries" },
    { method: "POST", pattern: "/api/learning/learners/:param/portfolio/entries" },
    { method: "GET", pattern: "/api/learning/learners/:param/progress-to-grade-level" },
    { method: "GET", pattern: "/api/learning/learners/:param/projects" },
    { method: "POST", pattern: "/api/learning/learners/:param/projects" },
    { method: "GET", pattern: "/api/learning/learners/:param/sessions/:param/adaptation-explanation" },
    { method: "GET", pattern: "/api/learning/learners/:param/sessions/:param/adaptive-summary" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/answer" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/answer" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/adapt" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/complete" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/complete" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/recognition" },
    // RT D03 (PROPOSED lesson-engagement-events.v1): idempotent lifecycle batch write.
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/engagement-events" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/event" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/event" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/explainer" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/explainer/events" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/explainer/events" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/explainer/expanded" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/explainer/expanded" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/explainer/media/:param" }, // MANUAL_REVIEW
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/pause" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/pause" },
    // CR-B (learning-svc services/practice-run.ts): run the program on the current coding step.
    // Never assessed; learner-owned, like the draft route.
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/practice-run" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/reconcile" },
    // RT D01 (PROPOSED representation.v1, learning-svc): fail-closed until the backend ships.
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/representations" }, // MANUAL_REVIEW
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/representations" }, // MANUAL_REVIEW
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/representations/:param" }, // MANUAL_REVIEW
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/representations/:param/apply" }, // MANUAL_REVIEW
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/response-method" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/response-method" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/summary" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/support-delivery" },
    { method: "PUT", pattern: "/api/learning/lesson-shell/:param/task-draft" },
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/task-support" },
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/task-support" },
    { method: "GET", pattern: "/api/learning/lesson-shell/homework/intake" },
    { method: "POST", pattern: "/api/learning/lesson-shell/homework/intake" },
    { method: "GET", pattern: "/api/learning/lesson-shell/homework/intake/:param/confirm" },
    { method: "POST", pattern: "/api/learning/lesson-shell/homework/intake/:param/confirm" },
    { method: "GET", pattern: "/api/learning/lesson-shell/homework/intake/:param/reject" },
    { method: "POST", pattern: "/api/learning/lesson-shell/homework/intake/:param/reject" },
    // IX01: learner-presented topic intake (BX03 item 3; prepare re-validates).
    { method: "POST", pattern: "/api/learning/lesson-shell/intake" },
    { method: "GET", pattern: "/api/learning/lesson-shell/prepare" },
    { method: "POST", pattern: "/api/learning/lesson-shell/prepare" },
    { method: "GET", pattern: "/api/learning/lesson-shell/summaries/:param" },
    { method: "GET", pattern: "/api/learning/lesson-shell/tutors" },
    // LS-3: the aivo.lesson.v1 studio documents (@aivo/lesson-studio). The
    // internal assignment route is service-only and is not listed.
    { method: "GET", pattern: "/api/learning/lesson-reserve/envelopes" },
    { method: "POST", pattern: "/api/learning/lesson-reserve/responses" },
    { method: "POST", pattern: "/api/learning/lesson-studio/check" },
    { method: "POST", pattern: "/api/learning/lesson-studio/delivery" },
    { method: "POST", pattern: "/api/learning/lesson-studio/journey" },
    { method: "POST", pattern: "/api/learning/lesson-studio/journey/advance" },
    { method: "POST", pattern: "/api/learning/lesson-studio/prepare" },
    { method: "POST", pattern: "/api/learning/lesson-studio/work" },
    { method: "PUT", pattern: "/api/learning/lesson-studio/work" },
    { method: "PUT", pattern: "/api/learning/media/:param/content" }, // MANUAL_REVIEW
    { method: "PATCH", pattern: "/api/learning/milestones/:param" },
    { method: "GET", pattern: "/api/learning/offline/catalog" },
    { method: "POST", pattern: "/api/learning/offline/grants" },
    { method: "GET", pattern: "/api/learning/offline/grants/:param/assets/:param" }, // MANUAL_REVIEW
    { method: "POST", pattern: "/api/learning/offline/grants/:param/contact" },
    { method: "POST", pattern: "/api/learning/offline/grants/:param/ready" },
    { method: "POST", pattern: "/api/learning/offline/grants/:param/reconcile" },
    { method: "POST", pattern: "/api/learning/offline/grants/:param/remove" },
    { method: "GET", pattern: "/api/learning/offline/manifest-keys" },
    { method: "POST", pattern: "/api/learning/portfolio/entries/:param/shares" },
    { method: "POST", pattern: "/api/learning/portfolio/entries/:param/shares/preview" },
    { method: "GET", pattern: "/api/learning/portfolio/shared-with-me" },
    { method: "GET", pattern: "/api/learning/portfolio/shares/:param" },
    { method: "POST", pattern: "/api/learning/portfolio/shares/:param/revoke" },
    { method: "GET", pattern: "/api/learning/progress/:param" },
    { method: "POST", pattern: "/api/learning/progress/:param/probe" },
    { method: "GET", pattern: "/api/learning/projects/:param" },
    { method: "PATCH", pattern: "/api/learning/projects/:param" },
    { method: "GET", pattern: "/api/learning/projects/:param/goal-report" },
    { method: "POST", pattern: "/api/learning/projects/:param/media/intents" },
    { method: "GET", pattern: "/api/learning/projects/capabilities" },
    { method: "GET", pattern: "/api/learning/scratch-pad/learners/:param/history" },
    { method: "POST", pattern: "/api/learning/scratch-pad/sessions" },
    { method: "GET", pattern: "/api/learning/scratch-pad/sessions/:param" },
    { method: "POST", pattern: "/api/learning/scratch-pad/sessions/:param/autosave" },
    { method: "POST", pattern: "/api/learning/scratch-pad/sessions/:param/confirm" },
    { method: "POST", pattern: "/api/learning/scratch-pad/sessions/:param/feedback" },
    { method: "GET", pattern: "/api/learning/scratch-pad/sessions/:param/preview" },
    { method: "POST", pattern: "/api/learning/scratch-pad/sessions/:param/recognize" },
    { method: "POST", pattern: "/api/learning/scratch-pad/sessions/:param/reopen" },
    { method: "POST", pattern: "/api/learning/scratch-pad/sessions/:param/submit" },
    { method: "POST", pattern: "/api/learning/sessions" },
    { method: "GET", pattern: "/api/learning/sessions/:param" },
    { method: "POST", pattern: "/api/learning/sessions/:param/complete" },
    { method: "POST", pattern: "/api/learning/suggestions/:param/decision" },
    { method: "POST", pattern: "/api/learning/surface-telemetry" },
    // B12: durable ink/drawing artifact per math attempt (optimistic concurrency).
    { method: "GET", pattern: "/api/learning/surfaces/artifacts/:param" },
    { method: "PUT", pattern: "/api/learning/surfaces/artifacts/:param" },
    // B12: math surface task resolved through the per-subject instructional level, attempt answers, assignment launches.
    { method: "POST", pattern: "/api/learning/surfaces/math/attempts/:param/answer" },
    { method: "POST", pattern: "/api/learning/surfaces/math/launch" },
    { method: "GET", pattern: "/api/learning/surfaces/math/task" },
    { method: "GET", pattern: "/api/learning/surfaces/:param" },
    { method: "POST", pattern: "/api/learning/surfaces/:param" },
    { method: "GET", pattern: "/api/learning/task-support/learners/:param/evidence" },
    { method: "GET", pattern: "/api/learning/teacher/classes" },
    // IX03: taught vs labelled — this week's class objective per class / student (FX06 item 3).
    { method: "GET", pattern: "/api/learning/teacher/classes/:param/objective-coverage" },
    { method: "GET", pattern: "/api/learning/teacher/target-preview" },
  ],
  recommendations: [
    { method: "GET", pattern: "/api/findings/learner/:param" },
    { method: "POST", pattern: "/api/recommendations/:param/:param" },
    { method: "POST", pattern: "/api/recommendations/:param/amend" },
    { method: "GET", pattern: "/api/recommendations/:param/engagements" },
    { method: "POST", pattern: "/api/recommendations/:param/engagements" },
    { method: "GET", pattern: "/api/recommendations/learner/:param" },
    { method: "GET", pattern: "/api/support-cases" },
    { method: "GET", pattern: "/api/support-cases/:param" },
    { method: "POST", pattern: "/api/support-cases/:param/acknowledge" },
    { method: "POST", pattern: "/api/support-cases/:param/actions" },
    { method: "POST", pattern: "/api/support-cases/:param/actions/:param/outcome" },
    { method: "POST", pattern: "/api/support-cases/:param/assign" },
    { method: "POST", pattern: "/api/support-cases/:param/close" },
    { method: "POST", pattern: "/api/support-cases/:param/handoff" },
    { method: "POST", pattern: "/api/support-cases/:param/reopen" },
    { method: "POST", pattern: "/api/support-cases/:param/resolve" },
    { method: "GET", pattern: "/api/support-cases/learners/:param" },
    { method: "PUT", pattern: "/api/support-cases/reviewers/:param/availability" },
  ],
  research: [
    { method: "GET", pattern: "/api/research/measurement/learners/:param/participation" },
    { method: "POST", pattern: "/api/research/measurement/learners/:param/participation/:param/withdraw" },
    { method: "GET", pattern: "/api/research/measurement/protocols" },
    { method: "GET", pattern: "/api/research/measurement/protocols/:param" },
    { method: "GET", pattern: "/api/research/measurement/protocols/:param/exports/:param" },
  ],
  // FX-backend §29.7 (FX11 item 1 / IX04 "Needs a human" 6): the district's
  // student-data basis (tenant-svc src/routes/lms-consent.ts). The tenant comes
  // from the JWT; PUT + revoke are district_admin only, GET admits school and
  // platform admins too.
  tenant: [
    { method: "GET", pattern: "/api/lms/student-data-consent" },
    { method: "PUT", pattern: "/api/lms/student-data-consent" },
    { method: "POST", pattern: "/api/lms/student-data-consent/revoke" },
  ],
  tutor: [
    { method: "GET", pattern: "/api/tutor/agent/memories/:param" },
    { method: "DELETE", pattern: "/api/tutor/agent/memories/:param/:param" },
    { method: "POST", pattern: "/api/tutor/agent/session/:param/close" }, // MANUAL_REVIEW
    // RT D01: learner plan view (tutor-svc routes/learningPlan.ts learnerPlanView).
    { method: "GET", pattern: "/api/tutor/agent/session/:param/plan" }, // MANUAL_REVIEW
    { method: "POST", pattern: "/api/tutor/agent/session/:param/turn" }, // MANUAL_REVIEW
    { method: "POST", pattern: "/api/tutor/agent/session/open" }, // MANUAL_REVIEW
    { method: "GET", pattern: "/api/tutor/agent/sessions/:param/actions" },
    { method: "GET", pattern: "/api/tutor/agent/sessions/:param/evidence" },
    // K2/K5: kindergarten lesson sessions (tutor-svc routes/kLessons.ts) — server-projected steps,
    // server-scored answers, completion receipt; try-at-home tasks for adults. The internal
    // progress feed (/api/tutor/internal/...) is service-token only and is NOT listed here.
    // R15 / R6: the adult review of kept kindergarten artifacts (list, open by artifactRef,
    // note / seen), the photo list and a guardian's delete, the five-minute media read the
    // open route mints (bound to the adult who opened it), and the learner's photo capture.
    { method: "GET", pattern: "/api/tutor/k-lessons/artifact-reads/:param" },
    { method: "GET", pattern: "/api/tutor/k-lessons/eligibility" },
    { method: "GET", pattern: "/api/tutor/k-lessons/learners/:param/artifacts" },
    { method: "POST", pattern: "/api/tutor/k-lessons/learners/:param/artifacts/open" },
    { method: "PUT", pattern: "/api/tutor/k-lessons/learners/:param/artifacts/review" },
    { method: "GET", pattern: "/api/tutor/k-lessons/learners/:param/photos" },
    { method: "DELETE", pattern: "/api/tutor/k-lessons/learners/:param/photos/:param" },
    { method: "GET", pattern: "/api/tutor/k-lessons/learners/:param/try-at-home" },
    { method: "POST", pattern: "/api/tutor/k-lessons/learners/:param/try-at-home/ack" },
    { method: "POST", pattern: "/api/tutor/k-lessons/open" },
    { method: "POST", pattern: "/api/tutor/k-lessons/:param/complete" },
    { method: "GET", pattern: "/api/tutor/k-lessons/:param/receipt" },
    { method: "GET", pattern: "/api/tutor/k-lessons/:param/steps" },
    { method: "POST", pattern: "/api/tutor/k-lessons/:param/steps/:param/answer" },
    { method: "PUT", pattern: "/api/tutor/k-lessons/:param/steps/:param/draft" },
    { method: "POST", pattern: "/api/tutor/k-lessons/:param/steps/:param/draft/withdraw" },
    { method: "POST", pattern: "/api/tutor/k-lessons/:param/steps/:param/photo" },
    { method: "POST", pattern: "/api/tutor/k-lessons/:param/steps/:param/skip" },
    { method: "POST", pattern: "/api/tutor/k-lessons/:param/steps/:param/support-evidence" },
    // RT D02 scoring (REAL, tutor-svc routes ebd6ff6e/30a1355e): pinned idempotent submit, recovery read, adult confirmation.
    { method: "GET", pattern: "/api/tutor/surface-submissions/:param" },
    { method: "POST", pattern: "/api/tutor/surface-submit" },
    { method: "POST", pattern: "/api/tutor/scoring-receipts/:param/confirmation" },
    // IX03: tutor chat (BX07 answerWithholding on every reply).
    { method: "POST", pattern: "/api/tutor/session/:param/message" },
    { method: "POST", pattern: "/api/tutor/session/start" },
    { method: "GET", pattern: "/api/tutors/entitlements/:param" },
    // CC-1 / E2E-02 (tutor-svc routes/homework.ts): what the Homework Helper can do for a
    // learner now (photo reading, typed chat and why not). tutor-svc checks learner ownership.
    { method: "GET", pattern: "/api/tutors/homework/capabilities" },
    // CC-1 / E2E-02: a parent's children, their homework and what the helper cannot do for
    // each. tutor-svc serves only the parent themself (or an audited admin drilldown).
    { method: "GET", pattern: "/api/tutors/homework/parent/:param" },
    { method: "GET", pattern: "/api/tutors/homework/learner/:param" },
    { method: "GET", pattern: "/api/tutors/homework/session/:param/state" },
    { method: "PATCH", pattern: "/api/tutors/homework/session/:param/state" },
    { method: "POST", pattern: "/api/tutors/homework/session/:param/complete" },
    { method: "POST", pattern: "/api/tutors/homework/session/:param/message" },
    // C18 (tutor-svc routes/homework-work.ts): the attempt's saved work (learner-work/v1)
    // and its rebind to a corrected, confirmed question. Learner-owned, like the state routes.
    { method: "GET", pattern: "/api/tutors/homework/session/:param/work" },
    { method: "PUT", pattern: "/api/tutors/homework/session/:param/work" },
    { method: "POST", pattern: "/api/tutors/homework/session/:param/work/rebind" },
    // Homework ink (tutor-svc routes/homework-work.ts): the learner's ink on a confirmed
    // question (homework-ink/1), stored privately and read back on resume. Learner-owned.
    { method: "GET", pattern: "/api/tutors/homework/session/:param/ink" },
    { method: "PUT", pattern: "/api/tutors/homework/session/:param/ink" },
    // CR-F (tutor-svc routes/homework-solution.ts): the authorized worked solution for one
    // question, once the learner's own attempt and every hint are on record. Learner-owned.
    { method: "POST", pattern: "/api/tutors/homework/session/:param/solution-reveal" },
    { method: "POST", pattern: "/api/tutors/homework/session/start" },
    { method: "POST", pattern: "/api/tutors/homework/upload" },
    { method: "GET", pattern: "/api/tutors/homework/:param/recognition" },
    { method: "GET", pattern: "/api/tutors/homework/:param/artifact" },
    { method: "POST", pattern: "/api/tutors/homework/:param/cancel" },
    // C18: the learner (or an adult acting for them) confirms what a recognized question says.
    { method: "POST", pattern: "/api/tutors/homework/:param/confirmation" },
    { method: "POST", pattern: "/api/tutors/homework/:param/correction" },
    { method: "GET", pattern: "/api/tutors/homework/:param/oversight" },
    { method: "PATCH", pattern: "/api/tutors/homework/:param/teacher-sharing" },
    // IX03: "asked for the answer n times; got guidance instead" — adult counts only (FX09 item 4).
    { method: "GET", pattern: "/api/tutors/learners/:param/answer-requests" },
    // RT D02 availability (REAL B04, tutor-svc cc7fba46): per-tutor effective availability, learner scope-gated.
    { method: "GET", pattern: "/api/tutors/:param/availability" },
  ],
};

/**
 * Not frontend calls: routes the release/staging harnesses drive through this
 * proxy with a real session (or none). Keep this list short; each entry names
 * the harness that needs it.
 */
export const HARNESS_ROUTES: Record<ServiceKey, BffRoute[]> = {
  // scripts/e2e/staging-release-verify.mjs, scripts/e2e/fixture-route-diagnose.mjs
  identity: [{ method: "GET", pattern: "/health" }],
  family: [
    { method: "GET", pattern: "/health" },
    // scripts/ops/staging-fixture-controller.mts (fixture-team cleanup as the parent)
    { method: "GET", pattern: "/api/learners/:param/team/members" },
    { method: "DELETE", pattern: "/api/learners/:param/team/members/:param" },
    // D13: fixture re-arm removes the fixture teacher's older never-published
    // curriculum documents (family-svc refuses a document with a published
    // version, or anyone but the uploading teacher).
    { method: "DELETE", pattern: "/api/teacher/curriculum/documents/:param" },
  ],
  tutor: [{ method: "GET", pattern: "/health" }],
  learning: [
    { method: "GET", pattern: "/health" },
    // scripts/e2e/verify-lesson-completion-ledger.mjs
    { method: "GET", pattern: "/api/learning/lesson-shell/:param/completion-receipt" },
    // scripts/e2e/lesson-servability.mjs: the served-lesson probe archives the
    // session it prepared, so the stored lesson it took is not held open for
    // the flows that follow (Mobile E2E run 1633 left one open). learning-svc
    // requires write access to the session's learner.
    { method: "POST", pattern: "/api/learning/lesson-shell/:param/abandon" },
  ],
  // e2e/tests/staging/parent-write-journeys.spec.ts (baseline prerequisite self-heal)
  assessment: [{ method: "POST", pattern: "/api/assessments/parent" }],
};

/**
 * Staging fixture-control routes (`/api/__test__/*`, docs/ops/staging-fixture-routes.md)
 * on these services pass the `__test__` denial ONLY when the request clears
 * the web fixture triple gate (server/core/fixture-gate.ts: WEB_TEST_MODE=1,
 * AIVO_DEPLOY_ENV != production, x-fixture-auth). The proxy applies that
 * gate; production always refuses.
 *
 * iepCanonical is otherwise GENERIC_PROXY_EXCLUDED: only its fixture-route
 * shape passes, under the same gate (the canonical-IEP case-manager fixture).
 */
const FIXTURE_ROUTE_SERVICES = new Set(["identity", "family", "tutor", "learning", "comms", "iepCanonical"]);

/**
 * MANUAL_REVIEW: call sites whose path or method is only known at runtime.
 * Each was read by hand; `covers` names the narrowest patterns that serve it.
 */
export const MANUAL_REVIEW: ManualReviewEntry[] = [
  {
    file: "apps/web/src/components/district-launch/TeacherSetupGateway.ts",
    expr: "\"/api/bff/family/api/family/teacher/classes/\"",
    covers: ["GET family /api/family/teacher/classes/:param/readiness", "PATCH family /api/family/teacher/classes/:param/setup-preferences", "POST family /api/family/teacher/classes/:param/roster-discrepancies"],
    note: "b12() adds one encoded section ID. readiness paginates with the same path and a cursor. The two writes use fixed suffixes and methods; all three require the upstream active teaching assignment.",
  },
  {
    file: "apps/web/src/components/district-launch/TeacherSetupGateway.ts",
    expr: "\"/api/bff/identity/api/school/assignments\"",
    covers: ["GET identity /api/school/assignments"],
    note: "campuses(signal) reads the signed-in school administrator’s own assignments through a GET-only call.",
  },
  {
    file: "apps/web/src/components/district-launch/TeacherSetupGateway.ts",
    expr: "\"/api/bff/family/api/teacher/roster\"",
    covers: ["GET family /api/teacher/roster"],
    note: "sections(signal) reads the signed-in teacher’s roster. The classroom view strips family-only rows.",
  },
  {
    file: "apps/web/src/components/district-launch/TeacherSetupGateway.ts",
    expr: "\"/api/bff/assessment/api/assessments/onboarding/stages\"",
    covers: ["POST assessment /api/assessments/onboarding/stages"],
    note: "stage(id, signal) posts exactly one authorized roster learner ID to the authenticated stage projection.",
  },
  {
    file: "apps/web/src/lib/tutor-stage/useSurfaceSubmission.ts",
    expr: "run(op)",
    covers: ["POST tutor /api/tutor/surface-submit", "POST tutor /api/tutor/scoring-receipts/:param/confirmation", "GET tutor /api/tutor/surface-submissions/:param"],
    note: "op comes only from makeSurfaceOperation()/makeConfirmationOperation() (surfaceScoring.ts): the two fixed POSTs; sendSurfaceOperation(recover=true) is the fixed GET recovery read.",
  },
  {
    file: "apps/web/src/lib/tutor-stage/useSurfaceSubmission.ts",
    expr: "run(guard.operation)",
    covers: ["POST tutor /api/tutor/surface-submit", "POST tutor /api/tutor/scoring-receipts/:param/confirmation", "GET tutor /api/tutor/surface-submissions/:param"],
    note: "Recovery of the same stored operation (GET recovery read, or the exact same body + Idempotency-Key).",
  },
  {
    file: "apps/web/src/lib/api/lesson-representations.ts",
    expr: "dual(...p)",
    covers: [
      "GET learning /api/learning/lesson-shell/:param/representations",
      "POST learning /api/learning/lesson-shell/:param/representations",
      "GET learning /api/learning/lesson-shell/:param/representations/:param",
      "POST learning /api/learning/lesson-shell/:param/representations/:param/apply",
    ],
    note: "paths() spreads the [learning-svc, local-mirror] pair into dual(); each of the four exported calls fixes its own method (offers GET, request POST, receipt GET, apply POST). PROPOSED representation.v1 — the local mirror has no such route, so absence fails closed.",
  },
  {
    file: "apps/web/src/components/learner/lesson-shell/explainer/ExpandedExplanation.tsx",
    expr: "src={videoSrc}",
    covers: ["GET learning /api/learning/lesson-shell/:param/explainer/media/:param"],
    note: "explainerMediaHref() only proxies a server endpoint matching /api/learning/lesson-shell/<id>/explainer/media/<id> (lib/api/profile-visibility.ts).",
  },
  {
    file: "apps/web/src/components/learner/lesson-shell/explainer/ExpandedExplanation.tsx",
    expr: "src={captionsSrc}",
    covers: ["GET learning /api/learning/lesson-shell/:param/explainer/media/:param"],
    note: "Same explainerMediaHref() guard as the video rendition.",
  },
  {
    file: "apps/web/src/components/learner/lesson-shell/explainer/ExplainerCard.tsx",
    expr: "src={videoSrc}",
    covers: ["GET learning /api/learning/lesson-shell/:param/explainer/media/:param"],
    note: "explainerMediaHref() only proxies a server endpoint matching /api/learning/lesson-shell/<id>/explainer/media/<id> (lib/api/profile-visibility.ts).",
  },
  {
    file: "apps/web/src/components/learner/lesson-shell/explainer/ExplainerCard.tsx",
    expr: "src={captionsSrc}",
    covers: ["GET learning /api/learning/lesson-shell/:param/explainer/media/:param"],
    note: "Same explainerMediaHref() guard as the video rendition.",
  },
  {
    file: "apps/web/src/lib/lesson-shell/useLessonSession.ts",
    expr: "openAgentSession(sessionRoute)",
    covers: ["POST tutor /api/tutor/agent/session/open"],
    note: "sessionRoute is the server-advertised AGENT_SESSION_ROUTE (/api/tutor/agent/session, tutor-svc agent/agentic-availability.ts); agentPath() appends /open.",
  },
  {
    file: "apps/web/src/lib/lesson-shell/useLessonSession.ts",
    expr: "sendAgentObservation(entry.agent.sessionRoute)",
    covers: ["POST tutor /api/tutor/agent/session/:param/turn"],
    note: "Server-advertised AGENT_SESSION_ROUTE + /<agentSessionId>/turn (tutor-svc routes/agentSession.ts).",
  },
  {
    file: "apps/web/src/components/learner/lesson-shell/TeachingPlanChip.tsx",
    expr: "readAgentLearningPlan(source.sessionRoute)",
    covers: ["GET tutor /api/tutor/agent/session/:param/plan"],
    note: "Server-advertised AGENT_SESSION_ROUTE + /<agentSessionId>/plan (tutor-svc routes/learningPlan.ts); agentPlanPath() in lib/api/learner-plan.ts refuses any other shape.",
  },
  {
    file: "apps/mobile/src/components/TeachingPlanChip.tsx",
    expr: "readAgentLearningPlan(source.sessionRoute)",
    covers: ["GET tutor /api/tutor/agent/session/:param/plan"],
    note: "Native mirror of the web chip: server-advertised AGENT_SESSION_ROUTE + /<agentSessionId>/plan (tutor-svc routes/learningPlan.ts) via the shared @/lib/api/learner-plan (apps/web/src) parser.",
  },
  {
    file: "apps/web/src/lib/lesson-shell/useLessonSession.ts",
    expr: "closeAgentSession(agent.sessionRoute)",
    covers: ["POST tutor /api/tutor/agent/session/:param/close"],
    note: "Server-advertised AGENT_SESSION_ROUTE + /<agentSessionId>/close (tutor-svc routes/agentSession.ts).",
  },
  {
    file: "apps/web/src/components/learning-experience/ClassroomExperience.tsx",
    expr: "approveClassroomRecommendation(recommendation.approveVia)",
    covers: ["POST learning /api/learning/assignments"],
    note: "approveClassroomRecommendation() refuses anything but POST /api/learning/assignments.",
  },
  {
    file: "apps/mobile/src/screens/TeacherTeachReview.tsx",
    expr: "approveClassroomNextTeaching(approveVia)",
    covers: ["POST learning /api/learning/assignments"],
    note: "Reaches the same approveClassroomRecommendation() guard (POST /api/learning/assignments only).",
  },
  {
    file: "apps/web/src/lib/api/learning-experience/projects.ts",
    expr: "learningWrite(intent.data.upload.path)",
    covers: ["PUT learning /api/learning/media/:param/content"],
    note: "upload.path from POST .../media/intents is always /api/learning/media/<id>/content (learning-svc routes/projects.ts).",
  },
  {
    file: "apps/mobile/src/lib/learning-experience/api.ts",
    expr: "lxCall(uploadPath)",
    covers: ["PUT learning /api/learning/media/:param/content"],
    note: "Mobile twin of the media upload above.",
  },
  {
    file: "apps/web/src/lib/api/learning-experience/learner-voice.ts",
    expr: "\"/api/bff/family/api/family\"",
    covers: [],
    note: "Unused constant; the module calls family-svc through familyRead/familyWrite, which the extractor resolves.",
  },
  {
    file: "apps/web/src/lib/api/profile-visibility.ts",
    expr: "\"/api/bff/learning\"",
    covers: ["POST learning /api/learning/learners/:param/oversight/:param/review-requests", "POST learning /api/learning/learners/:param/adaptive/domains/:param/objective-pin", "POST learning /api/learning/assignments"],
    note: "runOversightAction() runs only permitted POST actions; the learning-svc ones are listed in learning-svc services/adult-oversight.ts.",
  },
  {
    file: "apps/web/src/lib/api/profile-visibility.ts",
    expr: "\"/api/bff/assessment\"",
    covers: ["POST assessment /api/assessments/learner/:param/profile/revisions/:param/acknowledge", "POST assessment /api/assessments/learner/:param/profile/revisions/:param/review"],
    note: "The assessment-svc POST oversight actions from learning-svc services/adult-oversight.ts (the GET family-view action is never run through runOversightAction).",
  },
  {
    file: "apps/web/src/lib/api/signupPlan.ts",
    expr: "\"/api/bff/billing/api/billing/plans\"",
    covers: ["GET billing /api/billing/plans"],
    note: "fetchSignupPlans() tries each path in a loop with a plain GET.",
  },
  {
    file: "apps/web/src/lib/api/signupPlan.ts",
    expr: "\"/api/bff/billing/api/billing/free/activate\"",
    covers: ["POST billing /api/billing/free/activate"],
    note: "activateFreePlan() POSTs each path in a loop.",
  },
  {
    file: "apps/web/src/lib/api/signupPlan.ts",
    expr: "\"/api/bff/billing/api/billing/checkout/session\"",
    covers: ["POST billing /api/billing/checkout/session"],
    note: "startSignupCheckout() POSTs each path in a loop, billing-svc first.",
  },
  {
    file: "apps/web/src/lib/offline/offlineOutbox.ts",
    expr: "`/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/complete`",
    covers: ["POST learning /api/learning/lesson-shell/:param/complete"],
    note: "Queued outbox endpoint, replayed later with its recorded method (POST).",
  },
  {
    file: "apps/web/src/lib/offline/offlineOutbox.ts",
    expr: "`/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/explainer/events`",
    covers: ["POST learning /api/learning/lesson-shell/:param/explainer/events"],
    note: "Queued outbox endpoint, replayed later with its recorded method (POST).",
  },
  {
    file: "apps/web/src/lib/offline/offlineOutbox.ts",
    expr: "`/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/event`",
    covers: ["POST learning /api/learning/lesson-shell/:param/event"],
    note: "Queued outbox endpoint, replayed later with its recorded method (POST).",
  },
  {
    file: "apps/mobile/src/lib/learning-experience/offlinePackages.ts",
    expr: "\"/api/bff/learning/api/learning\"",
    covers: ["GET learning /api/learning/offline/grants/:param/assets/:param"],
    note: "offlineAssetRequestPath() rewrites the manifest's asset URLs, which learning-svc builds as /api/learning/offline/grants/<id>/assets/<id> (routes/offline-packages.ts); downloaded with GET.",
  },
  {
    file: "apps/mobile/src/lib/offline.ts",
    expr: "`${apiUrl(\"\")}/api/bff/learning/api/learning/lesson-reserve/envelopes?${params.toString()}`",
    covers: ["GET learning /api/learning/lesson-reserve/envelopes"],
    note: "WS6.4 syncMobileReserveEnvelopes() downloads up to 3 lookahead reserve envelopes with GET.",
  },
  {
    file: "apps/mobile/src/lib/offline.ts",
    expr: "`${apiUrl(\"\")}/api/bff/learning/api/learning/lesson-reserve/responses`",
    covers: ["POST learning /api/learning/lesson-reserve/responses"],
    note: "WS6.4 flushMobileReserveResponses() replays queued offline reserve responses with POST.",
  },
  {
    file: "apps/web/src/components/adult-workspace/AdultWorkspace.tsx",
    expr: "'/api/bff/family/api/family/activity-feed/'",
    covers: ["GET family /api/family/activity-feed/:param"],
    note: "Passed through workspaceRequest() with fixed method GET and encodeURIComponent(principalId).",
  },
  {
    file: "apps/web/src/components/adult-workspace/AdultWorkspace.tsx",
    expr: "'/api/bff/billing/api/billing/households/mine/summary'",
    covers: ["GET billing /api/billing/households/mine/summary"],
    note: "Passed through workspaceRequest() with fixed method GET.",
  },
  {
    file: "apps/web/src/components/adult-workspace/AdultWorkspace.tsx",
    expr: "'/api/bff/family/api/teacher/roster'",
    covers: ["GET family /api/teacher/roster"],
    note: "Passed through workspaceRequest() with fixed method GET.",
  },
  {
    file: "apps/web/src/components/adult-workspace/SchoolStaffChooser.tsx",
    expr: "'/api/bff/family/api/family/school-support/mine'",
    covers: ["GET family /api/family/school-support/mine"],
    note: "Passed through workspaceRequest() with fixed method GET.",
  },
  {
    file: "apps/web/src/components/adult-workspace/requests.ts",
    expr: "'/api/bff/family/api/family/collaboration/guardian-request-status'",
    covers: ["POST family /api/family/collaboration/guardian-request-status"],
    note: "Passed through workspaceRequest() with fixed method POST.",
  },
  {
    file: "apps/web/src/components/discovery/player/service.ts",
    expr: "fetch(\"/api/bff/assessment\" + path)",
    covers: [
      "GET assessment /api/discovery/:learnerId/state",
      "GET assessment /api/discovery/:learnerId/report",
      "POST assessment /api/discovery/:learnerId/start",
      "POST assessment /api/discovery/:learnerId/answer",
      "POST assessment /api/discovery/:learnerId/pause",
      "POST assessment /api/discovery/:learnerId/approve",
      "POST assessment /api/discovery/:learnerId/revision",
    ],
    note: "Generated discovery player web transport: path is validated to start with /api/discovery/ and built exclusively by @aivo/aivo-intelligence-contracts createDiscoveryClient.",
  },
  {
    file: "apps/mobile/src/discovery/client.ts",
    expr: "fetch(apiUrl(\"/api/bff/assessment\" + path))",
    covers: [
      "GET assessment /api/discovery/:learnerId/state",
      "GET assessment /api/discovery/:learnerId/report",
      "POST assessment /api/discovery/:learnerId/start",
      "POST assessment /api/discovery/:learnerId/answer",
      "POST assessment /api/discovery/:learnerId/pause",
      "POST assessment /api/discovery/:learnerId/approve",
      "POST assessment /api/discovery/:learnerId/revision",
    ],
    note: "Generated discovery player mobile transport: path is validated to start with /api/discovery/ and built exclusively by @aivo/aivo-intelligence-contracts createDiscoveryClient.",
  },
  {
    file: "apps/web/src/components/district-launch/TeacherSetupGateway.ts",
    expr: "\"/api/bff/identity/api/school/launch/setup?schoolId=\"",
    covers: ["GET identity /api/school/launch/setup"],
    note: "B04/B18 campus setup read passes validated schoolId query segment through request() with fixed method GET.",
  },
  {
    file: "apps/web/src/components/district-launch/TeacherSetupGateway.ts",
    expr: "\"/api/bff/identity/api/school/launch/setup/confirm?schoolId=\"",
    covers: ["POST identity /api/school/launch/setup/confirm"],
    note: "B04/B18 campus setup confirmation passes validated schoolId query segment through request() with fixed method POST.",
  },
];

// ---------------------------------------------------------------------------
// Hard denials: win over the allowlist, so a too-broad entry or a `:param`
// that happens to equal one of these names still cannot reach them.

/** Services the generic proxy never reaches (iepCanonical has its own flag-gated route). */
export const GENERIC_PROXY_EXCLUDED: ReadonlySet<string> = new Set(["iepCanonical"]);

/** Any path with one of these segments, on any service. */
const DENIED_SEGMENTS = new Set(["internal", "__governance", "__test__"]);

/** comms-svc sending/fan-out endpoints are for service callers only (any method). */
const COMMS_DENIED_PATHS = new Set(["/api/comms/send", "/api/comms/email", "/api/comms/email/batch", "/api/comms/push"]);

/** data-governance-svc consent ledger writes are owned by the web consent flow. */
const GOVERNANCE_DENIED_POSTS = new Set(["/consent", "/consent/revoke"]);

/** status-page-svc subscriber management (lists e-mail addresses). */
const STATUS_DENIED_PREFIX = "/api/statuspage/subscribers";

/**
 * identity-svc district learner "instant login" (D20 N1, finding IN-1). It
 * minted a learner session from a tenant id plus an email or external id in
 * the body, with no provider assertion, and this proxy forwarded it without a
 * session. identity-svc now refuses it; the proxy never forwards it either. A
 * provider sign-in that verifies the provider's token gets its own route.
 */
const IDENTITY_DENIED_PREFIX = "/api/sso/instant";

export type BffDenialReason = "excluded_service" | "unsafe_segment" | "hard_denied" | "not_allowlisted";

export type BffRouteDecision = { allowed: true } | { allowed: false; reason: BffDenialReason };

function decodeOnce(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function hardDenied(svc: string, method: string, segments: string[]): boolean {
  const lowered = segments.map((s) => decodeOnce(s).toLowerCase());
  if (lowered.some((s) => DENIED_SEGMENTS.has(s))) return true;
  const path = `/${lowered.join("/")}`;
  if (svc === "comms" && (lowered.includes("admin") || COMMS_DENIED_PATHS.has(path))) return true;
  if (svc === "governance" && method === "POST" && GOVERNANCE_DENIED_POSTS.has(path)) return true;
  if (svc === "status" && (path === STATUS_DENIED_PREFIX || path.startsWith(`${STATUS_DENIED_PREFIX}/`))) return true;
  if (svc === "identity" && (path === IDENTITY_DENIED_PREFIX || path.startsWith(`${IDENTITY_DENIED_PREFIX}/`))) return true;
  return false;
}

type Compiled = { parts: string[]; rest: boolean };
let compiled: Map<string, Compiled[]> | null = null;

function compile(): Map<string, Compiled[]> {
  const out = new Map<string, Compiled[]>();
  for (const [svc, routes] of [...Object.entries(BFF_ALLOWLIST), ...Object.entries(HARNESS_ROUTES)]) {
    for (const route of routes) {
      const parts = route.pattern.split("/").filter(Boolean);
      const rest = parts[parts.length - 1] === "*";
      const key = `${svc} ${route.method}`;
      if (!out.has(key)) out.set(key, []);
      out.get(key)!.push({ parts: rest ? parts.slice(0, -1) : parts, rest });
    }
  }
  return out;
}

function matches(route: Compiled, segments: string[]): boolean {
  if (route.rest ? segments.length < route.parts.length : segments.length !== route.parts.length) return false;
  return route.parts.every((part, i) => part.startsWith(":") || part === segments[i]);
}

/** The proxy's decision for one request. `segments` are the decoded path segments after `<svc>/`. */
export function bffRouteDecision(svc: string, method: string, segments: readonly string[]): BffRouteDecision {
  if (GENERIC_PROXY_EXCLUDED.has(svc)) return { allowed: false, reason: "excluded_service" };
  const clean = segments.filter((s) => s !== "");
  if (clean.some((s) => s === "." || s === ".." || decodeOnce(s) === "." || decodeOnce(s) === "..")) {
    return { allowed: false, reason: "unsafe_segment" };
  }
  const verb = method.toUpperCase();
  if (hardDenied(svc, verb, clean)) return { allowed: false, reason: "hard_denied" };
  compiled ??= compile();
  const routes = compiled.get(`${svc} ${verb}`) ?? [];
  return routes.some((r) => matches(r, clean)) ? { allowed: true } : { allowed: false, reason: "not_allowlisted" };
}

export function isAllowed(svc: string, method: string, segments: readonly string[]): boolean {
  return bffRouteDecision(svc, method, segments).allowed;
}

/**
 * True for a staging fixture-control request shape (`<svc>/api/__test__/...`
 * on a fixture service, no traversal). The caller must still apply the
 * fixture triple gate before forwarding it.
 */
export function isFixtureRoute(svc: string, segments: readonly string[]): boolean {
  const clean = segments.filter((s) => s !== "");
  return (
    FIXTURE_ROUTE_SERVICES.has(svc) &&
    clean[0] === "api" &&
    clean[1] === "__test__" &&
    !clean.some((s) => s === "." || s === ".." || decodeOnce(s) === "." || decodeOnce(s) === "..")
  );
}

/** The request path for a denial log line, with id-like segments masked. */
export function normalizedPathForLog(segments: readonly string[]): string {
  return `/${segments
    .filter((s) => s !== "")
    .map((s) => (s.length > 40 || s.includes("@") || (/\d/.test(s) && s.length >= 6) ? ":param" : s))
    .join("/")}`;
}
