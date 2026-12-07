import { createLogger } from "@aivo/observability";
import {
  emailShell, brandHeader, heroBand, bodyCard, infoCard, pillButton, trustStrip, brandFooter, esc, escUrl,
  simpleArchetype, statTiles, codeBlock, noticeCard, HELP_URL, PREFERENCES_URL,
} from "./email-layout.js";

const logger = createLogger("comms-svc:templates");

// Brand name used in subject lines + plain-text parts (kept verbatim across the rebrand). All HTML
// now composes the branded, email-safe archetypes in ./email-layout.
const BRAND_NAME = "AIVO Learning";

export interface TemplateData {
  [key: string]: unknown;
}

type Rendered = { subject: string; html: string; text: string };

// ─── Delivery policy ───────────────────────────────────────────────────────
// Provider open/click tracking and the List-Unsubscribe category are decided
// per template here, and applied by the Postmark and SendGrid senders from the
// row's tag / template alias. A template not listed is transactional with
// tracking off. Tracking rewrites links through the provider's domain and
// records opens, so it stays off for anything carrying a code, a token link,
// IEP or billing content.

export type TemplateTracking = "off" | "on";

interface TemplateDeliveryPolicy {
  tracking: TemplateTracking;
  /** Set for non-transactional mail: the recipient can opt out of this category. */
  unsubscribeCategory?: string;
}

const TEMPLATE_DELIVERY_POLICY: Record<string, TemplateDeliveryPolicy> = {
  newsletter_confirmation: { tracking: "on", unsubscribeCategory: "marketing" },
  progress_report: { tracking: "off", unsubscribeCategory: "progress_digest" },
  milestone_achieved: { tracking: "off", unsubscribeCategory: "celebrations" },
  session_reminder: { tracking: "off", unsubscribeCategory: "session_reminders" },
  contribution_nudge: { tracking: "off", unsubscribeCategory: "team_reminders" },
  brain_profile_ready: { tracking: "off", unsubscribeCategory: "profile_updates" },
  brain_profile_changed: { tracking: "off", unsubscribeCategory: "profile_updates" },
  brain_changes_reminder: { tracking: "off", unsubscribeCategory: "profile_updates" },
  contribution_acknowledged_teacher: { tracking: "off", unsubscribeCategory: "contribution_updates" },
  contribution_acknowledged_caregiver: { tracking: "off", unsubscribeCategory: "contribution_updates" },
  contribution_acknowledged_therapist: { tracking: "off", unsubscribeCategory: "contribution_updates" },
};

/** Never tracked, whatever the table says: codes, token links, IEP and billing mail. */
const NEVER_TRACKED = new Set([
  "mfa_code", "mfa_recovery_used", "password_reset", "verify_email", "staff_credentials",
  "collaboration_invite", "district_admin_invite", "parent_invite", "school_admin_invite",
  "teacher_invite", "teacher_invite_parent", "invite_expiry_warning", "invite_request_new",
  "trial_ending", "trial_started", "trial_converted", "payment_failed", "cancel_scheduled",
  "subscription_ended", "plan_changed", "payment_method_added", "free_activated", "quota_reached",
  "renewal_reminder", "focus_addon_purchased", "focus_addon_cancel_scheduled",
  "focus_addon_payment_issue", "subscription_confirmation", "help_center_support_ack",
]);

export function templateTracking(templateId: string | null | undefined): TemplateTracking {
  if (!templateId || NEVER_TRACKED.has(templateId) || templateId.startsWith("iep_")) return "off";
  return TEMPLATE_DELIVERY_POLICY[templateId]?.tracking ?? "off";
}

/** The opt-out category of a non-transactional template, or null for transactional mail. */
export function templateUnsubscribeCategory(templateId: string | null | undefined): string | null {
  if (!templateId) return null;
  return TEMPLATE_DELIVERY_POLICY[templateId]?.unsubscribeCategory ?? null;
}

export const UNSUBSCRIBE_CATEGORIES: readonly string[] = [
  ...new Set(
    Object.values(TEMPLATE_DELIVERY_POLICY)
      .map((p) => p.unsubscribeCategory)
      .filter((c): c is string => !!c),
  ),
];

/**
 * A caller-supplied CTA URL, or null when it is absent or the "#" placeholder.
 * Templates omit the CTA instead of rendering a dead link.
 */
function ctaUrl(templateId: string, value: unknown): string | null {
  if (typeof value === "string") {
    const url = value.trim();
    if (url && url !== "#") return url;
  }
  logger.warn({ template: templateId }, "template_missing_cta_url");
  return null;
}

/** Optional link URL (unsubscribe, invoice): absent means "leave the sentence out", no warning. */
function optionalUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const url = value.trim();
  return url === "#" ? "" : url;
}

function footerLinksWithUnsubscribe(
  links: { label: string; href: string }[],
  unsubscribeUrl: string,
): { label: string; href: string }[] {
  return unsubscribeUrl ? [...links, { label: "Unsubscribe", href: escUrl(unsubscribeUrl) }] : links;
}

// A switch (not a map) so scripts/check-comms-audit.mjs, which reads the
// `case "<id>":` labels, keeps recognising every template id.
function rendererFor(templateId: string): ((data: TemplateData) => Rendered) | null {
  switch (templateId) {
    case "welcome":
      return renderWelcome;
    case "collaboration_invite":
      return renderCollaborationInvite;
    case "curriculum_update":
      return renderCurriculumUpdate;
    case "password_reset":
      return renderPasswordReset;
    case "verify_email":
      return renderVerifyEmail;
    case "progress_report":
      return renderProgressReport;
    case "milestone_achieved":
      return renderMilestone;
    case "session_reminder":
      return renderSessionReminder;
    case "iep_update":
      return renderIEPUpdate;
    case "recommendation_pending":
      return (data) => typeof data.levelChange === "string"
        ? renderRecommendationNotice("Review a learning change", { body: data.levelChange })
        : renderRecommendationPending(data);
    case "recommendation_applied":
      return (data) => renderRecommendationNotice("Learning change applied", data);
    case "recommendation_declined":
      return (data) => renderRecommendationNotice("Learning change declined", data);
    case "recommendation_failed":
      return (data) => renderRecommendationNotice("Learning change could not be applied", data);
    case "recommendation_expired":
      return (data) => renderRecommendationNotice("Learning suggestion expired", data);
    case "recommendation_reminder":
      return (data) => renderRecommendationNotice("Reminder: review a learning change", data);
    case "mfa_code":
      return renderMfaCode;
    case "mfa_recovery_used":
      return renderMfaRecoveryUsed;
    case "district_admin_invite":
      return renderDistrictAdminInvite;
    case "parent_invite":
      return renderParentInvite;
    case "trial_ending":
      return renderTrialEnding;
    case "trial_started":
      return renderTrialStarted;
    case "trial_converted":
      return renderTrialConverted;
    case "payment_failed":
      return renderPaymentFailed;
    case "cancel_scheduled":
      return renderCancelScheduled;
    case "subscription_ended":
      return renderSubscriptionEnded;
    case "plan_changed":
      return renderPlanChanged;
    case "payment_method_added":
      return renderPaymentMethodAdded;
    case "free_activated":
      return renderFreeActivated;
    case "quota_reached":
      return renderQuotaReached;
    case "renewal_reminder":
      return renderRenewalReminder;
    // AIVO Focus add-on lifecycle (independent per-learner add-on — never a
    // plan; supportive tone, price always from the passed amount variable).
    case "focus_addon_purchased":
      return renderFocusAddonPurchased;
    case "focus_addon_cancel_scheduled":
      return renderFocusAddonCancelScheduled;
    case "focus_addon_payment_issue":
      return renderFocusAddonPaymentIssue;
    case "school_admin_invite":
      return renderSchoolAdminInvite;
    case "teacher_invite":
      return renderTeacherInvite;
    case "staff_credentials":
      return renderStaffCredentials;
    case "teacher_invite_parent":
      return renderTeacherInviteParent;
    case "contribution_nudge":
      return renderContributionNudge;
    case "invite_expiry_warning":
      return renderInviteExpiryWarning;
    case "invite_request_new":
      return renderInviteRequestNew;
    case "brain_profile_ready":
      return renderBrainProfileReady;
    case "brain_profile_changed":
      return renderBrainProfileChanged;
    case "brain_changes_reminder":
      return renderBrainChangesReminder;
    // Sprint C-16 — contributor "your input shaped X" acknowledgement. One
    // template family, role-aware wording (teacher / caregiver / therapist).
    case "contribution_acknowledged_teacher":
      return (d) => renderContributionAcknowledged(d, "teacher");
    case "contribution_acknowledged_caregiver":
      return (d) => renderContributionAcknowledged(d, "caregiver");
    case "contribution_acknowledged_therapist":
      return (d) => renderContributionAcknowledged(d, "therapist");
    case "iep_in_review_parent":
      return renderIepInReviewParent;
    case "iep_finalised_parent":
      return renderIepFinalisedParent;
    case "iep_comment_mention":
      return renderIepCommentMention;
    case "iep_progress_note":
      return renderIepProgressNote;
    case "iep_progress_report_sent":
      return renderIepProgressReportSent;
    case "parent_iep_progress_report_ready":
      return renderParentIepProgressReportReady;
    case "iep_amendment_proposed":
      return renderIepAmendmentProposed;
    case "iep_amendment_acknowledged":
      return renderIepAmendmentAcknowledged;
    case "iep_review_reminder":
      return renderIepReviewReminder;
    case "evaluation_submitted":
      return renderEvaluationSubmittedParent;
    case "evaluation_submitted_admin":
      return renderEvaluationSubmittedAdmin;
    case "evaluation_decided":
      return renderEvaluationDecidedParent;
    case "newsletter_confirmation":
      return renderNewsletterConfirmation;
    case "help_center_support_ack":
      return renderHelpCenterSupportAck;
    default:
      return null;
  }
}

/** True when this repo renders `templateId` itself. */
export function isKnownTemplate(templateId: unknown): templateId is string {
  return typeof templateId === "string" && rendererFor(templateId) !== null;
}

/**
 * Render a template THIS repo defines, or null for aliases it doesn't know.
 * The outbox drain worker uses the null signal to decide between local
 * rendering and Postmark's server-side template API — never assume an alias
 * queued by another service (e.g. identity-svc's verify_email fallback rows)
 * exists as a Postmark server template.
 */
export function renderKnownTemplate(
  templateId: string,
  data: TemplateData,
): Rendered | null {
  const render = rendererFor(templateId);
  return render ? render(data) : null;
}

export function renderTemplate(
  templateId: string,
  data: TemplateData,
): { subject: string; html: string; text: string } {
  return renderKnownTemplate(templateId, data) ?? renderGeneric(data);
}

// Archetype 01 (Welcome & verify) — branded hero + onboarding steps. Subject/text unchanged.
function renderWelcome(data: TemplateData) {
  const name = (data.name as string) || "there";
  const dashboardUrl = ctaUrl("welcome", data.dashboardUrl);
  const steps = [
    "Add your child's profile",
    "Complete the parent assessment",
    "Watch as AIVO builds a personalized Virtual Brain",
    "Start learning with your AIVO tutors",
  ]
    .map(
      (label, i) =>
        `<tr><td style="padding:6px 0;font-family:'Nunito',Arial,sans-serif;font-size:15px;color:#334155;"><span style="display:inline-block;width:24px;height:24px;border-radius:12px;background:#F3EEFE;color:#7C3AED;font-weight:800;font-size:13px;text-align:center;line-height:24px;margin-right:10px;">${i + 1}</span>${label}</td></tr>`,
    )
    .join("");
  const body = `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#1E293B;">Hi ${esc(name)}, we're thrilled to have you join the ${BRAND_NAME} family. You've taken the first step toward personalized, adaptive learning for your child.</p>
    <p style="margin:0 0 8px;font-size:15px;font-weight:800;color:#0F172A;">Here's what to do next:</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">${steps}</table>
    ${dashboardUrl ? `<div style="text-align:center;">${pillButton(esc(dashboardUrl), "Go to Dashboard")}</div>` : ""}
    <p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#94A3B8;text-align:center;">If you have any questions, we're here to help.</p>`;
  const rows = [
    brandHeader({ width: 118 }),
    heroBand({ mascot: true, title: `Welcome to AIVO, ${esc(name)}!`, subtitle: "Let's build a learning adventure made just for your child." }),
    bodyCard(body),
    trustStrip(),
    brandFooter({
      lines: [`${BRAND_NAME} · Washington, DC`],
      links: [
        { label: "Help center", href: HELP_URL },
        { label: "Email preferences", href: PREFERENCES_URL },
      ],
    }),
  ].join("\n");
  const html = emailShell({
    title: `Welcome to ${BRAND_NAME}`,
    preheader: `Welcome to ${BRAND_NAME}, ${name}! Here's how to get started.`,
    pageBg: "#F1F5F9",
    cardBg: "#F1F5F9",
    rows,
  });
  return {
    subject: `Welcome to ${BRAND_NAME}, ${name}!`,
    html,
    text: `Welcome to ${BRAND_NAME}!\n\nHi ${name}, we're thrilled to have you join. Add your child's profile and complete the parent assessment to get started.`,
  };
}

// Archetype 02 (Care-team invitation) — role-aware badge + "what you'll see" card. Subject/text unchanged.
function renderCollaborationInvite(data: TemplateData) {
  const inviterName = (data.inviterName as string) || "A parent";
  const learnerName = (data.learnerName as string) || "their child";
  const role = (data.role as string) || "team member";
  const acceptUrl = ctaUrl("collaboration_invite", data.acceptUrl);
  const subject = `${inviterName} invited you to ${learnerName}'s learning team`;
  const iName = esc(inviterName);
  const lName = esc(learnerName);
  const roleUpper = esc(role.toUpperCase());
  const seeList = [`${lName}'s learning progress`, "IEP goals and reviews", "Messages with the family"]
    .map((t) => `<tr><td style="padding:4px 0;font-size:14px;color:#1E293B;">✓&nbsp;&nbsp;${t}</td></tr>`)
    .join("");
  const intro = `      <tr><td style="padding:34px 40px 0;text-align:center;">
        <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto;"><tr>
          <td style="background:#F3EEFE;border-radius:9999px;padding:7px 16px;font-family:'Nunito',Arial,sans-serif;font-weight:800;font-size:12px;color:#6D28D9;letter-spacing:0.02em;">YOU'RE INVITED AS ${roleUpper}</td>
        </tr></table>
        <div class="em-h1" style="font-family:'Fredoka',Arial,sans-serif;font-weight:700;font-size:24px;color:#0F172A;line-height:1.25;margin-top:16px;">${iName} invited you to support ${lName}</div>
        <p style="font-family:'Nunito',Arial,sans-serif;font-size:15px;color:#64748B;line-height:1.6;margin:10px 0 0;">Join ${lName}'s care team on ${BRAND_NAME} as a <strong>${esc(role)}</strong> to follow progress and collaborate — you'll only ever see what ${iName} shares with you.</p>
      </td></tr>`;
  const cardRow = `      <tr><td style="padding:22px 40px 0;">${infoCard(
    `<div style="font-size:11px;font-weight:800;color:#94A3B8;letter-spacing:0.06em;margin-bottom:10px;">WHAT YOU'LL BE ABLE TO SEE</div><table role="presentation" cellpadding="0" cellspacing="0" width="100%">${seeList}</table>`,
  )}</td></tr>`;
  const ctaRow = `      <tr><td style="padding:24px 40px 6px;text-align:center;">${acceptUrl ? pillButton(esc(acceptUrl), "Accept &amp; join the team") : ""}<p style="margin:14px 0 0;font-family:'Nunito',Arial,sans-serif;font-size:12px;color:#94A3B8;">If you weren't expecting this invitation, you can safely ignore this email.</p></td></tr>`;
  const rows = [
    brandHeader({ width: 118, bordered: true }),
    intro,
    cardRow,
    ctaRow,
    brandFooter({
      topBorder: true,
      lines: [`${iName} controls your access and can change it anytime.`, BRAND_NAME],
      links: [{ label: "Help center", href: HELP_URL }],
    }),
  ].join("\n");
  const html = emailShell({ title: subject, preheader: subject, cardBg: "#ffffff", rows });
  return {
    subject,
    html,
    text: `${inviterName} invited you to join ${learnerName}'s learning team as a ${role}. Accept the invitation to get started.`,
  };
}

/**
 * GEN-ED Curriculum Alignment (ADR 0013): curriculum notices, one template id
 * (`curriculum_update`) with one copy block per kind.
 *
 * Parent kinds (a parent's curriculum request changed state): published,
 * declined, expired. Lesson-journey kinds (U5, DV2/DV9):
 *   - needs_review: to the teacher whose parsed draft waits for review
 *     (`reminderNumber` 1 is the first reminder, later ones say "still");
 *   - parse_failed: to the person who uploaded the file (`audience:
 *     "uploader"`, teacher or parent) or to the parent whose request is
 *     linked to it (`audience: "requester"`);
 *   - pacing_failed: to the teacher whose published units got no week dates
 *     (`datedUnits` of `totalUnits` when known).
 * The copy sends as written, with no hold for human copy review (owner
 * decision D9).
 *
 * Minimal PII by design: the learner's first name (requester and parent kinds
 * only), the subject name and the kind; never curriculum content, file names,
 * or anyone's email address. An unknown kind gets a neutral notice, never
 * another kind's copy: the internal route rejects unknown kinds, so only an
 * outbox row written by an older sender reaches it.
 */
export const CURRICULUM_UPDATE_KINDS = [
  "published",
  "declined",
  "expired",
  "needs_review",
  "parse_failed",
  "pacing_failed",
] as const;
export type CurriculumUpdateKind = (typeof CURRICULUM_UPDATE_KINDS)[number];
export const CURRICULUM_UPDATE_AUDIENCES = ["uploader", "requester"] as const;

function plainField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function countField(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

/** Why a curriculum-update request cannot be sent, or null when it can. */
export function curriculumUpdateRequestError(body: Record<string, unknown>): string | null {
  if (!plainField(body.to)) return "to required";
  const kind = body.kind === undefined || body.kind === null || body.kind === "" ? "published" : body.kind;
  if (!(CURRICULUM_UPDATE_KINDS as readonly unknown[]).includes(kind)) return "unsupported_kind";
  if (kind === "parse_failed") {
    if (!(CURRICULUM_UPDATE_AUDIENCES as readonly unknown[]).includes(body.audience)) return "audience required for parse_failed";
    // An uploaded file carries no subject; the uploader copy reads without one.
    if (body.audience === "uploader") return null;
  }
  if (!plainField(body.subject)) return "subject required";
  return null;
}

/** The template model of a curriculum-update request: only the fields the copy reads. */
export function curriculumUpdateModel(body: Record<string, unknown>): TemplateData {
  return {
    kind: plainField(body.kind) || "published",
    subject: plainField(body.subject),
    learnerName: plainField(body.learnerName),
    audience: plainField(body.audience),
    reminderNumber: countField(body.reminderNumber),
    datedUnits: countField(body.datedUnits),
    totalUnits: countField(body.totalUnits),
    actionUrl: plainField(body.actionUrl),
  };
}

interface CurriculumUpdateCopy {
  subject: string;
  heading: string;
  /** Plain-text paragraphs; escaped for the HTML part. */
  body: string[];
  emoji: string;
  ctaLabel: string;
}

function curriculumUpdateCopy(data: TemplateData): CurriculumUpdateCopy {
  const kind = plainField(data.kind) || "published";
  const learner = plainField(data.learnerName) || "Your learner";
  const subjectName = plainField(data.subject);
  const sName = subjectName || "a subject";
  switch (kind) {
    case "published":
      return {
        subject: `${learner}'s ${sName} plan is ready`,
        heading: `${sName} now follows the teacher's plan`,
        body: [`The curriculum you requested has been reviewed and published. ${learner}'s ${sName} lessons now follow what their class is working on.`],
        emoji: "📚",
        ctaLabel: "See the details",
      };
    case "declined":
      return {
        subject: `Update on ${learner}'s ${sName} curriculum request`,
        heading: `The ${sName} request was declined`,
        body: [`The teacher declined this curriculum request. ${learner} keeps learning with the current source, and you can send a new request any time.`],
        emoji: "📫",
        ctaLabel: "See the details",
      };
    case "expired":
      return {
        subject: `Your ${sName} curriculum request expired`,
        heading: `The ${sName} request expired`,
        body: [`The request wasn't answered in time. You can resend it from ${learner}'s Curriculum tab.`],
        emoji: "⏳",
        ctaLabel: "See the details",
      };
    case "needs_review": {
      const again = (countField(data.reminderNumber) ?? 1) > 1;
      return {
        subject: again
          ? `Reminder: your ${sName} curriculum draft still needs review`
          : `Your ${sName} curriculum draft is ready for review`,
        heading: again ? `Your ${sName} draft still needs review` : `Your ${sName} draft is ready for review`,
        body: [
          `We read your ${sName} curriculum and drafted its units and objectives. Check that we read them correctly, fix anything that's off, then publish.`,
          `Lessons don't follow a draft. Your students keep their current ${sName} lessons until you publish.`,
        ],
        emoji: "📝",
        ctaLabel: "Review the draft",
      };
    }
    case "parse_failed":
      if (plainField(data.audience) === "requester") {
        return {
          subject: `A delay with ${learner}'s ${sName} curriculum request`,
          heading: `The ${sName} curriculum file couldn't be read`,
          body: [
            `The file linked to your ${sName} curriculum request couldn't be read, so it isn't ready to publish yet.`,
            `${learner} keeps learning with the current source in the meantime. You don't need to do anything. We'll email you again when the request is published, declined or expires.`,
          ],
          emoji: "📄",
          ctaLabel: "See the details",
        };
      }
      return {
        subject: subjectName ? `We couldn't read your ${subjectName} curriculum file` : "We couldn't read your curriculum file",
        heading: "We couldn't read your curriculum file",
        body: [
          "We tried to pull units and objectives from the file you uploaded and couldn't. Nothing from this file is used in lessons.",
          "You can retry from your curriculum page, or upload a clearer copy.",
        ],
        emoji: "📄",
        ctaLabel: "Go to the file",
      };
    case "pacing_failed": {
      const dated = countField(data.datedUnits);
      const total = countField(data.totalUnits);
      const known = dated !== null && total !== null && total > 0 && dated < total;
      const none = known && dated === 0;
      const first = !known
        ? `Your ${sName} curriculum is published, but we couldn't set week dates for its units.`
        : none
          ? `Your ${sName} curriculum is published, but we couldn't set week dates for any of its ${total} units.`
          : `Your ${sName} curriculum is published, but we could set week dates for only ${dated} of its ${total} units.`;
      return {
        subject: `${sName} curriculum: some units have no dates`,
        heading: none ? `Your ${sName} units have no dates` : `Some ${sName} units have no dates`,
        body: [
          `${first} We tried several times.`,
          "Without dates, lessons can't tell which unit your class is on in a given week. Open the curriculum to check its units. A weekly plan also tells lessons what your class is working on.",
        ],
        emoji: "🗓️",
        ctaLabel: "Open the curriculum",
      };
    }
    default:
      return {
        subject: subjectName ? `Update on your ${subjectName} curriculum` : "Update on your curriculum",
        heading: subjectName ? `Update on your ${subjectName} curriculum` : "Update on your curriculum",
        body: ["There's an update on your curriculum. Open AIVO to see the details."],
        emoji: "📫",
        ctaLabel: "See the details",
      };
  }
}

function renderCurriculumUpdate(data: TemplateData) {
  const c = curriculumUpdateCopy(data);
  const actionUrl = ctaUrl("curriculum_update", data.actionUrl);
  const html = simpleArchetype({
    subject: c.subject,
    emoji: c.emoji,
    heading: esc(c.heading),
    bodyHtml: c.body
      .map((para, i) => `<p style="font-family:'Nunito',Arial,sans-serif;font-size:15px;color:#64748B;line-height:1.6;margin:${i === 0 ? "0" : "12px 0 0"};">${esc(para)}</p>`)
      .join(""),
    cta: actionUrl ? { href: escUrl(actionUrl), label: c.ctaLabel } : undefined,
    footerLines: [BRAND_NAME],
    footerLinks: [{ label: "Help center", href: HELP_URL }],
  });
  const text = [`${c.heading}.`, ...c.body, ...(actionUrl ? [`${c.ctaLabel}: ${actionUrl}`] : [])].join("\n\n");
  return { subject: c.subject, html, text };
}

// Archetype 04 (Password reset).
function renderPasswordReset(data: TemplateData) {
  const resetUrl = ctaUrl("password_reset", data.resetUrl);
  const html = simpleArchetype({
    subject: "Reset your AIVO password",
    emoji: "🔒",
    heading: "Reset your password",
    subheading: "We received a request to reset your password. Choose a new one with the button below.",
    cta: resetUrl ? { href: esc(resetUrl), label: "Reset password" } : undefined,
    notice: { tone: "warn", html: "This link expires in 1 hour. If you didn't request this, you can safely ignore this email — your password won't change." },
    noticeAfterCta: true,
    footerLinks: [{ label: "Contact support", href: HELP_URL }],
  });
  return {
    subject: "Reset your AIVO password",
    html,
    text: resetUrl
      ? `Reset your password by visiting: ${resetUrl}. This link expires in 1 hour.`
      : "We received a request to reset your password. Request a new reset link from the sign-in page.",
  };
}

// Archetype 01 (Welcome & verify) — verify variant.
function renderVerifyEmail(data: TemplateData) {
  const name = (data.name as string) || "there";
  const verifyUrl = ctaUrl("verify_email", data.verifyUrl);
  const html = simpleArchetype({
    subject: `Confirm your ${BRAND_NAME} email`,
    emoji: "✉️",
    heading: "Confirm your email",
    subheading: `Hi ${esc(name)}, thanks for joining ${BRAND_NAME}. Confirm this is your email so we can keep your account secure and send important updates about your child's learning.`,
    cta: verifyUrl ? { href: esc(verifyUrl), label: "Confirm email" } : undefined,
    notice: { tone: "warn", html: `This link expires in 24 hours. If you didn't create an ${BRAND_NAME} account, you can safely ignore this email.` },
    noticeAfterCta: true,
  });
  return {
    subject: `Confirm your ${BRAND_NAME} email`,
    html,
    text: verifyUrl
      ? `Confirm your email for ${BRAND_NAME} by visiting: ${verifyUrl}. This link expires in 24 hours.`
      : `Confirm your email for ${BRAND_NAME} by requesting a new verification link after you sign in.`,
  };
}

// Archetype 03 (Weekly progress digest).
function renderProgressReport(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "Your child";
  const period = (data.period as string) || "this week";
  const dashboardUrl = ctaUrl("progress_report", data.dashboardUrl);
  const unsubscribeUrl = optionalUrl(data.unsubscribeUrl);
  const lName = esc(learnerName);
  const badges = Number(data.badges || 0);
  const tiles = statTiles([
    { value: String(data.sessions || 0), label: "sessions", fg: "#7C3AED", bg: "#F3EEFE" },
    { value: String(data.xp || 0), label: "XP earned", fg: "#0D9488", bg: "#ECFDF5" },
    { value: `${data.streak || 0}`, label: "day streak", fg: "#D97706", bg: "#FFFBEB" },
  ]);
  const rows = [
    brandHeader({ width: 106 }),
    `      <tr><td style="padding:22px 40px 0;">
        <div style="font-family:'Fredoka',Arial,sans-serif;font-weight:700;font-size:23px;color:#0F172A;">${lName}'s ${esc(period)} in learning 🎉</div>
        <p style="font-family:'Nunito',Arial,sans-serif;font-size:15px;color:#64748B;line-height:1.6;margin:6px 0 0;">A warm snapshot of how ${lName} is growing.</p>
      </td></tr>`,
    `      <tr><td style="padding:20px 40px 0;">${tiles}</td></tr>`,
    `      <tr><td style="padding:18px 40px 0;">${noticeCard(`<b style="color:#0D7E72;">${badges}</b> new badge${badges === 1 ? "" : "s"} earned ${esc(period)}.`)}</td></tr>`,
    dashboardUrl ? `      <tr><td style="padding:24px 40px 6px;text-align:center;">${pillButton(esc(dashboardUrl), "View full report")}</td></tr>` : "",
    brandFooter({ lines: ["You're receiving the weekly digest."], links: footerLinksWithUnsubscribe([{ label: "Change frequency", href: PREFERENCES_URL }], unsubscribeUrl) }),
  ]
    .filter(Boolean)
    .join("\n");
  const html = emailShell({ title: `${learnerName}'s weekly progress report`, preheader: `${learnerName}'s progress ${period}`, cardBg: "#ffffff", rows });
  return {
    subject: `${learnerName}'s weekly progress report`,
    html,
    text: `${learnerName}'s progress ${period}: ${data.sessions || 0} sessions, ${data.xp || 0} XP, ${data.streak || 0} day streak.`,
  };
}

// Archetype 09 (Milestone / celebration).
function renderMilestone(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "Your child";
  const milestone = (data.milestone as string) || "a new milestone";
  const dashboardUrl = ctaUrl("milestone_achieved", data.dashboardUrl);
  const unsubscribeUrl = optionalUrl(data.unsubscribeUrl);
  const description = (data.description as string) || "Keep up the amazing work!";
  const html = simpleArchetype({
    subject: `${learnerName} achieved: ${milestone}`,
    emoji: "🏆",
    emojiBg: "#FFFBEB",
    heading: `${esc(learnerName)} earned a new milestone! 🎉`,
    subheading: `${esc(learnerName)} just achieved <b style="color:#7C3AED;">${esc(milestone)}</b>. A moment worth celebrating together.`,
    notice: { tone: "quote", html: esc(description) },
    cta: dashboardUrl ? { href: esc(dashboardUrl), label: "View achievement" } : undefined,
    footerLines: ["Celebration emails"],
    footerLinks: footerLinksWithUnsubscribe([{ label: "Manage notifications", href: PREFERENCES_URL }], unsubscribeUrl),
  });
  return {
    subject: `${learnerName} achieved: ${milestone}`,
    html,
    text: `${learnerName} just reached ${milestone}! ${(data.description as string) || ""}`,
  };
}

// Archetype 10 (Session reminder).
function renderSessionReminder(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "Your child";
  const tutorName = (data.tutorName as string) || "their tutor";
  const sessionUrl = ctaUrl("session_reminder", data.sessionUrl);
  const unsubscribeUrl = optionalUrl(data.unsubscribeUrl);
  const lName = esc(learnerName);
  const tName = esc(tutorName);
  const rows = [
    brandHeader({ width: 106 }),
    `      <tr><td style="padding:22px 40px 0;">
        <div style="font-family:'Fredoka',Arial,sans-serif;font-weight:700;font-size:22px;color:#0F172A;">Coming up for ${lName}</div>
        <p style="font-family:'Nunito',Arial,sans-serif;font-size:15px;color:#64748B;line-height:1.6;margin:6px 0 0;">A learning session with ${tName} is starting soon.</p>
      </td></tr>`,
    `      <tr><td style="padding:20px 40px 0;">${infoCard(
      `<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td style="width:46px;vertical-align:top;font-size:28px;">🎓</td><td><div style="font-family:'Fredoka',Arial,sans-serif;font-weight:700;font-size:16px;color:#0F172A;">Session with ${tName}</div><div style="font-size:13px;color:#64748B;margin-top:2px;">Regular practice helps build strong learning habits.</div></td></tr></table>`,
      { bg: "#EFF6FF", border: "#DBEAFE" },
    )}</td></tr>`,
    sessionUrl ? `      <tr><td style="padding:24px 40px 6px;text-align:center;">${pillButton(esc(sessionUrl), "Start session")}</td></tr>` : "",
    brandFooter({ lines: ["Reminders"], links: footerLinksWithUnsubscribe([{ label: "Change schedule", href: PREFERENCES_URL }], unsubscribeUrl) }),
  ]
    .filter(Boolean)
    .join("\n");
  const html = emailShell({ title: `Reminder: ${learnerName}'s session with ${tutorName}`, preheader: `${learnerName} has a session with ${tutorName} coming up`, cardBg: "#ffffff", rows });
  return {
    subject: `Reminder: ${learnerName}'s session with ${tutorName}`,
    html,
    text: `Reminder: ${learnerName} has a session with ${tutorName} coming up.`,
  };
}

// Archetype 07 (Action-needed · IEP & clinical) — informational goal update.
function renderIEPUpdate(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "Your child";
  const goalName = (data.goalName as string) || "an IEP goal";
  const iepUrl = ctaUrl("iep_update", data.iepUrl);
  const html = simpleArchetype({
    subject: `IEP update for ${learnerName}: ${goalName}`,
    heading: `Update on ${esc(learnerName)}'s IEP goal`,
    subheading: `<b style="color:#0F172A;">${esc(goalName)}</b>`,
    bodyHtml: `<div style="text-align:center;">${esc((data.update as string) || "Progress has been recorded.")}</div>`,
    cta: iepUrl ? { href: esc(iepUrl), label: "View IEP goals" } : undefined,
  });
  return {
    subject: `IEP update for ${learnerName}: ${goalName}`,
    html,
    text: `IEP update for ${learnerName}: ${goalName}. ${(data.update as string) || ""}`,
  };
}

function renderRecommendationNotice(subject: string, data: TemplateData): Rendered {
  const body = String(data.body ?? "");
  return {
    subject,
    text: body,
    html: simpleArchetype({ subject, heading: esc(subject), bodyHtml: esc(body) }),
  };
}

function renderRecommendationPending(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "Your child";
  const count = Number(data.count ?? 1);
  const topTitle = (data.topTitle as string) || "a learning plan update";
  const plural = count > 1;
  const reviewUrl = ctaUrl("recommendation_pending", data.reviewUrl);
  // E2E-11: the 24 h and 72 h reminder for a placement card the parent has
  // not answered. Same archetype; it says which level lessons use meanwhile.
  if (data.reminder === true) {
    const inUse = (data.inUse as string) || "Lessons keep using the current level until you decide.";
    const subject = plural
      ? `Reminder: ${count} placement decisions still need your answer for ${learnerName}`
      : `Reminder: a placement decision still needs your answer for ${learnerName}`;
    return {
      subject,
      html: simpleArchetype({
        subject,
        banner: "⏳ REMINDER",
        heading: `Still waiting for your answer: placement${plural ? "s" : ""}`,
        subheading: `AIVO is waiting for your decision for <b style="color:#0F172A;">${esc(learnerName)}</b>, starting with <b style="color:#7C3AED;">${esc(topTitle)}</b>.`,
        bodyHtml: `<div style="text-align:center;">${esc(inUse)} Nothing changes until you approve it. You can approve, adjust or decline.</div>`,
        cta: reviewUrl ? { href: esc(reviewUrl), label: `Review placement${plural ? "s" : ""}` } : undefined,
      }),
      text: `Reminder: AIVO is waiting for your placement decision for ${learnerName}: ${topTitle}. ${inUse} Nothing changes until you approve it. Review at ${data.reviewUrl || "your parent dashboard"}.`,
    };
  }
  const html = simpleArchetype({
    subject: plural ? `${count} learning recommendations await your approval for ${learnerName}` : `A learning recommendation awaits your approval for ${learnerName}`,
    banner: "⏳ APPROVAL NEEDED",
    heading: `Approval needed: learning plan update${plural ? "s" : ""}`,
    subheading: `AIVO has ${plural ? `${count} recommendations` : "a recommendation"} ready for <b style="color:#0F172A;">${esc(learnerName)}</b> — starting with <b style="color:#7C3AED;">${esc(topTitle)}</b>.`,
    bodyHtml: `<div style="text-align:center;">Nothing changes until you approve it. Review the evidence and approve, adjust, or decline.</div>`,
    cta: reviewUrl ? { href: esc(reviewUrl), label: `Review recommendation${plural ? "s" : ""}` } : undefined,
  });
  return {
    subject: plural
      ? `${count} learning recommendations await your approval for ${learnerName}`
      : `A learning recommendation awaits your approval for ${learnerName}`,
    html,
    text: `AIVO has ${plural ? `${count} recommendations` : "a recommendation"} awaiting your approval for ${learnerName}: ${topTitle}. Review at ${data.reviewUrl || "your parent dashboard"}.`,
  };
}

// Archetype 06 (MFA / verification code).
function renderMfaCode(data: TemplateData) {
  const code = (data.code as string) || "000000";
  const name = (data.name as string) || "there";
  const rows = [
    brandHeader({ bordered: true }),
    `      <tr><td style="padding:34px 40px 0;text-align:center;">
        <div class="em-h1" style="font-family:'Fredoka',Arial,sans-serif;font-weight:700;font-size:22px;color:#0F172A;">Your verification code</div>
        <p style="font-family:'Nunito',Arial,sans-serif;font-size:15px;color:#64748B;line-height:1.6;margin:8px 0 0;">Hi ${esc(name)}, use this code to complete your sign-in. It expires in 10 minutes.</p>
      </td></tr>`,
    codeBlock(esc(code)),
    `      <tr><td style="padding:24px 40px 0;">${noticeCard("AIVO will never ask you for this code. If you didn't request it, you can ignore this email — or contact support if you believe your account has been compromised.", "warn")}</td></tr>`,
    brandFooter({ topBorder: true, links: [{ label: "Contact support", href: HELP_URL }] }),
  ].join("\n");
  const html = emailShell({ title: `${code} is your ${BRAND_NAME} verification code`, preheader: "Your verification code", cardBg: "#ffffff", rows });
  return {
    subject: `${code} is your ${BRAND_NAME} verification code`,
    html,
    text: `Your ${BRAND_NAME} verification code is: ${code}. This code expires in 10 minutes. If you didn't request this, please ignore this email.`,
  };
}

// Security notice: a backup (recovery) code completed a sign-in. Carries no
// code, link or token; only the count of codes left.
function renderMfaRecoveryUsed(data: TemplateData) {
  const name = String((data.name as string) || "there").slice(0, 120);
  const remainingRaw = Number(data.remaining);
  const remaining = Number.isInteger(remainingRaw) && remainingRaw >= 0 ? remainingRaw : null;
  const remainingLine =
    remaining === null
      ? ""
      : remaining === 0
        ? "You have no backup codes left. Generate a new set in your security settings so you are not locked out."
        : `You have ${remaining} backup code${remaining === 1 ? "" : "s"} left.`;
  const subject = `A backup code was used to sign in to ${BRAND_NAME}`;
  const html = simpleArchetype({
    subject,
    emoji: "🔐",
    heading: "A backup code was used to sign in",
    subheading: `Hi ${esc(name)}, someone just signed in to your ${BRAND_NAME} account with one of your backup codes instead of a verification code.`,
    bodyHtml: `<div style="text-align:center;">If this was you, there is nothing else to do.${remainingLine ? ` ${esc(remainingLine)}` : ""}</div>`,
    notice: {
      tone: "warn",
      html: "If this wasn't you, change your password now, generate a new set of backup codes in your account security settings, and contact support so we can help secure your account.",
    },
    footerLinks: [{ label: "Contact support", href: HELP_URL }],
  });
  return {
    subject,
    html,
    text: `Hi ${name},\n\nSomeone just signed in to your ${BRAND_NAME} account with one of your backup codes.${
      remainingLine ? ` ${remainingLine}` : ""
    }\n\nIf this wasn't you, change your password now, generate a new set of backup codes in your account security settings, and contact support: ${HELP_URL}`,
  };
}

// Archetype 12 (Generic notification · base shell).
function renderGeneric(data: TemplateData) {
  const title = esc((data.title as string) || "Notification");
  const message = esc((data.message as string) || "");
  const actionUrl = esc(optionalUrl(data.actionUrl));
  const actionText = esc((data.actionText as string) || "View");
  const rows = [
    brandHeader({ width: 106, bordered: true }),
    `      <tr><td style="padding:30px 40px 0;">
        <div style="font-family:'Fredoka',Arial,sans-serif;font-weight:700;font-size:21px;color:#0F172A;line-height:1.3;">${title}</div>
        ${message ? `<p style="font-family:'Nunito',Arial,sans-serif;font-size:15px;color:#475569;line-height:1.65;margin:12px 0 0;">${message}</p>` : ""}
      </td></tr>`,
    actionUrl ? `      <tr><td style="padding:22px 40px 6px;text-align:center;">${pillButton(actionUrl, actionText)}</td></tr>` : "",
    brandFooter({ topBorder: true, lines: [`${BRAND_NAME} · Washington, DC`], links: [{ label: "Email preferences", href: PREFERENCES_URL }] }),
  ]
    .filter(Boolean)
    .join("\n");
  const html = emailShell({ title: (data.subject as string) || (data.title as string) || "AIVO Notification", cardBg: "#ffffff", rows });
  return {
    subject: (data.subject as string) || (data.title as string) || "AIVO Notification",
    html,
    text: (data.message as string) || "",
  };
}

function renderDistrictAdminInvite(data: TemplateData) {
  const name = (data.name as string) || "there";
  const districtName = (data.districtName as string) || "your district";
  const inviteUrl = ctaUrl("district_admin_invite", data.inviteUrl);
  const html = simpleArchetype({
    subject: `You're invited to administer ${districtName} on AIVO Learning`,
    heading: "You've been invited as a district administrator",
    subheading: `Hi ${esc(name)} — you've been invited to join <b style="color:#0F172A;">${esc(districtName)}</b> on ${BRAND_NAME} as a district administrator.`,
    bodyHtml: `<div style="text-align:center;">This role lets you manage schools, classrooms, staff, and learner rosters across the district.</div>`,
    cta: inviteUrl ? { href: esc(inviteUrl), label: "Accept invitation" } : undefined,
    notice: { html: "This invitation expires in 72 hours. After accepting, you'll set a password and enroll in multi-factor authentication. If you weren't expecting this, you can safely ignore this email." },
    noticeAfterCta: true,
  });
  return {
    subject: `You're invited to administer ${districtName} on AIVO Learning`,
    html,
    text: `You've been invited as a district administrator for ${districtName} on AIVO Learning.${inviteUrl ? ` Accept your invitation here: ${inviteUrl}` : ""}\n\nThis link expires in 72 hours.`,
  };
}

function renderParentInvite(data: TemplateData) {
  const name = (data.name as string) || "there";
  const districtName = (data.districtName as string) || "your school district";
  const schoolName = (data.schoolName as string) || "";
  const inviteUrl = ctaUrl("parent_invite", data.inviteUrl);
  const where = schoolName ? `${schoolName} (${districtName})` : districtName;
  const html = simpleArchetype({
    subject: `You're invited to join ${where} on ${BRAND_NAME}`,
    heading: `You've been invited to ${BRAND_NAME}`,
    subheading: `Hi ${esc(name)} — <b style="color:#0F172A;">${esc(where)}</b> has invited you to join ${BRAND_NAME} as a parent.`,
    bodyHtml: `<div style="text-align:center;">Once you accept, you can add your learner and get them started with personalized, adaptive learning.</div>`,
    cta: inviteUrl ? { href: esc(inviteUrl), label: "Accept invitation" } : undefined,
    notice: { html: "This invitation expires in 72 hours. After accepting, you'll set your own password — no temporary password is ever emailed. If you weren't expecting this, you can safely ignore this email." },
    noticeAfterCta: true,
  });
  return {
    subject: `You're invited to join ${where} on ${BRAND_NAME}`,
    html,
    text: `${where} has invited you to join ${BRAND_NAME} as a parent.${inviteUrl ? ` Accept your invitation here: ${inviteUrl}` : ""}\n\nThis link expires in 72 hours. You'll set your own password — no temporary password is emailed.`,
  };
}

function renderTrialEnding(data: TemplateData) {
  const name = (data.name as string) || "there";
  const trialEndDate = (data.trialEndDate as string) || "soon";
  const daysLeft = data.daysLeft != null ? Number(data.daysLeft) : null;
  const renewalUrl = ctaUrl("trial_ending", data.renewalUrl);
  const whenText =
    daysLeft != null && daysLeft >= 0
      ? daysLeft === 0
        ? "today"
        : daysLeft === 1
          ? "tomorrow"
          : `in ${daysLeft} days`
      : `on ${trialEndDate}`;
  const html = simpleArchetype({
    subject: `Your AIVO free trial ends ${whenText}`,
    heading: `Your free trial ends ${esc(whenText)}`,
    subheading: `Hi ${esc(name)} — your ${BRAND_NAME} free trial ends <b style="color:#0F172A;">${esc(whenText)}</b> (${esc(trialEndDate)}). Your learner’s saved progress stays with your account. To keep using paid features, review your plan options.`,
    notice: { tone: "neutral", html: `Your trial ending does not delete your learner’s progress.` },
    cta: renewalUrl ? { href: esc(renewalUrl), label: "Choose a plan" } : undefined,
    footerLines: ["If you have already chosen a paid plan, you can review its terms in your billing settings."],
  });
  return {
    subject: `Your AIVO free trial ends ${whenText}`,
    html,
    text: `Your AIVO Learning free trial ends ${whenText} (${trialEndDate}). Your learner’s saved progress stays with your account. Review your plan options${renewalUrl ? `: ${renewalUrl}` : "."}`,
  };
}

// ─── Billing lifecycle (parent-facing subscription notices) ─────────────────
// Delivered through billing-svc's durable outbox → the internal
// billing-notification route. Same branded archetypes as the rest of the
// file; dates are human-formatted and money is rendered from integer cents so
// the copy never shows a float artifact.

/** ISO timestamp/date → "July 15, 2026". Falls back to the raw value (or the
 *  caller's fallback for null/empty) rather than throwing on odd input. */
export function formatDateLong(value: unknown, fallback = "soon"): string {
  if (value == null || value === "") return fallback;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Integer cents + ISO currency → "$19.99". Unknown currency codes fall back
 *  to "19.99 XYZ" instead of throwing inside a notification handler. */
function formatMoney(amountCents: unknown, currency: unknown): string {
  const amount = (Number(amountCents) || 0) / 100;
  const code = String(currency || "usd").toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${code}`;
  }
}

/** Free-plan tutor keys → parent-facing display names. */
const FREE_TUTOR_DISPLAY_NAMES: Record<string, string> = {
  sage: "Sage — Reading & Writing",
  nova: "Nova — Mathematics",
};

// Trial variant of the subscription confirmation: honors the no-card trial
// offer by default (no automatic billing when hasCardOnFile is false), and
// states the deferred charge date only when a card-on-file trial is explicit.
function renderTrialStarted(data: TemplateData) {
  const name = (data.name as string) || "there";
  const planLabel = (data.planLabel as string) || "AIVO";
  const trialEndsDate = formatDateLong(data.trialEndsAt, "the end of your trial");
  const hasCardOnFile = data.hasCardOnFile === true;
  const manageBillingLink = ctaUrl("trial_started", data.manageBillingLink);
  const subject = `Your 30-day AIVO ${planLabel} trial has started`;
  const noticeHtml = hasCardOnFile
    ? `Your card on file will <b>not be charged until ${esc(trialEndsDate)}</b>. At the end of the trial your plan converts to a paid ${esc(planLabel)} subscription unless you cancel first.`
    : `No credit card is required and your trial will <b>not auto-renew or charge you automatically</b> on ${esc(trialEndsDate)}. Choose a paid plan anytime if you decide to continue.`;
  const noticeText = hasCardOnFile
    ? `Your trial lasts 30 days and your card on file will not be charged until ${trialEndsDate}. At the end of the trial your plan converts to a paid ${planLabel} subscription unless you cancel first.`
    : `Your trial lasts 30 days with no credit card required and no automatic charge on ${trialEndsDate}. Choose a paid plan anytime if you decide to continue.`;
  const footerLine = hasCardOnFile
    ? manageBillingLink
      ? `To cancel anytime before ${esc(trialEndsDate)}, open <a href="${escUrl(manageBillingLink)}" style="color:#94A3B8;text-decoration:underline;">Manage billing</a> and choose Cancel — you won't be charged.`
      : `To cancel anytime before ${esc(trialEndsDate)}, open Manage billing in your account settings and choose Cancel — you won't be charged.`
    : `Your trial ends automatically on ${esc(trialEndsDate)} with no charge unless you choose a paid plan.`;
  const html = simpleArchetype({
    subject,
    emoji: "🎉",
    heading: `Your 30-day ${esc(planLabel)} trial has started`,
    subheading: `Hi ${esc(name)} — your ${BRAND_NAME} <b style="color:#0F172A;">${esc(planLabel)}</b> free trial is live. Your trial lasts <b style="color:#0F172A;">30 days</b>: set up your learners and explore everything ${esc(planLabel)} offers.`,
    notice: {
      tone: "info",
      html: noticeHtml,
    },
    cta: manageBillingLink ? { href: escUrl(manageBillingLink), label: "Manage your subscription" } : undefined,
    footerLines: [footerLine],
  });
  return {
    subject,
    html,
    text: `Your 30-day AIVO ${planLabel} trial has started.\n\n${noticeText}\n\n${
      hasCardOnFile
        ? `To cancel anytime before ${trialEndsDate}, open Manage billing${manageBillingLink ? `: ${manageBillingLink}` : " in your account settings."}`
        : `Manage your plan anytime${manageBillingLink ? `: ${manageBillingLink}` : " in your account settings."}`
    }`,
  };
}

function renderTrialConverted(data: TemplateData) {
  const name = (data.name as string) || "there";
  const planLabel = (data.planLabel as string) || "AIVO";
  const renewalDate = formatDateLong(data.currentPeriodEnd, "your next billing date");
  const manageBillingLink = ctaUrl("trial_converted", data.manageBillingLink);
  const subject = `Your AIVO ${planLabel} subscription is now active`;
  const html = simpleArchetype({
    subject,
    emoji: "✅",
    emojiBg: "#ECFDF5",
    heading: `Your ${esc(planLabel)} subscription is now active`,
    subheading: `Hi ${esc(name)} — your ${BRAND_NAME} <b style="color:#0F172A;">${esc(planLabel)}</b> paid subscription is now active after upgrading from your free trial.`,
    bodyHtml: `<div style="text-align:center;">Next renewal: <b style="color:#0F172A;">${esc(renewalDate)}</b>.</div>`,
    cta: manageBillingLink ? { href: escUrl(manageBillingLink), label: "Manage billing" } : undefined,
  });
  return {
    subject,
    html,
    text: `Your AIVO ${planLabel} paid subscription is now active after upgrading from your free trial. Next renewal ${renewalDate}.${manageBillingLink ? `\n\nManage billing: ${manageBillingLink}` : ""}`,
  };
}

// Dunning notice — what happened, how much, and one CTA to fix the card.
function renderPaymentFailed(data: TemplateData) {
  const name = (data.name as string) || "there";
  const planLabel = (data.planLabel as string) || "AIVO";
  const amount = formatMoney(data.amountDueCents, data.currency);
  const manageBillingLink = ctaUrl("payment_failed", data.manageBillingLink);
  const hostedInvoiceUrl = optionalUrl(data.hostedInvoiceUrl);
  const subject = `Action needed: your AIVO ${planLabel} payment failed`;
  const html = simpleArchetype({
    subject,
    banner: "⚠️ PAYMENT FAILED",
    heading: "We couldn't process your payment",
    subheading: `Hi ${esc(name)} — the <b style="color:#0F172A;">${esc(amount)}</b> charge for your ${BRAND_NAME} <b style="color:#0F172A;">${esc(planLabel)}</b> plan didn't go through. This usually means the card on file expired, was declined, or has insufficient funds.`,
    bodyHtml: `<div style="text-align:center;">We'll retry automatically, but to keep your learners' tutors uninterrupted, please update your payment method now.${
      hostedInvoiceUrl
        ? ` You can also <a href="${escUrl(hostedInvoiceUrl)}" style="color:#7C3AED;">view and pay the invoice directly</a>.`
        : ""
    }</div>`,
    cta: manageBillingLink ? { href: escUrl(manageBillingLink), label: "Update payment method" } : undefined,
    footerLines: [
      "If you've already updated your card or paid the invoice, you can ignore this email.",
    ],
  });
  return {
    subject,
    html,
    text: `We couldn't process the ${amount} payment for your AIVO ${planLabel} plan. This usually means the card on file expired, was declined, or has insufficient funds. We'll retry automatically.${manageBillingLink ? `\n\nUpdate your payment method: ${manageBillingLink}` : ""}${
      hostedInvoiceUrl ? `\nView and pay the invoice: ${hostedInvoiceUrl}` : ""
    }`,
  };
}

function renderCancelScheduled(data: TemplateData) {
  const name = (data.name as string) || "there";
  const planLabel = (data.planLabel as string) || "AIVO";
  const effective = formatDateLong(data.effectiveAt, "the end of your billing period");
  const wasTrialing = data.wasTrialing === true;
  const manageBillingLink = ctaUrl("cancel_scheduled", data.manageBillingLink);
  const subject = `Your AIVO ${planLabel} cancellation is confirmed`;
  const html = simpleArchetype({
    subject,
    heading: "Your cancellation is confirmed",
    subheading: `Hi ${esc(name)} — we've scheduled your ${BRAND_NAME} <b style="color:#0F172A;">${esc(planLabel)}</b> subscription to cancel. You keep full access until <b style="color:#0F172A;">${esc(effective)}</b>.`,
    notice: wasTrialing
      ? {
          tone: "info",
          html: `You cancelled during your free trial, so <b>you will not be charged</b>.`,
        }
      : undefined,
    bodyHtml: `<div style="text-align:center;">Changed your mind? You can resume your subscription anytime before ${esc(effective)} and nothing will be interrupted.</div>`,
    cta: manageBillingLink ? { href: escUrl(manageBillingLink), label: "Resume subscription" } : undefined,
  });
  return {
    subject,
    html,
    text: `Your AIVO ${planLabel} cancellation is confirmed. You keep full access until ${effective}.${
      wasTrialing ? " You cancelled during your free trial, so you will not be charged." : ""
    } You can resume your subscription anytime before that date${manageBillingLink ? `: ${manageBillingLink}` : "."}`,
  };
}

function renderSubscriptionEnded(data: TemplateData) {
  const name = (data.name as string) || "there";
  const planLabel = (data.planLabel as string) || "AIVO";
  const wasTrialing = data.wasTrialing === true;
  const upgradeLink = ctaUrl("subscription_ended", data.upgradeLink);
  const subject = `Your AIVO ${planLabel} subscription has ended`;
  const html = simpleArchetype({
    subject,
    heading: `Your ${esc(planLabel)} subscription has ended`,
    subheading: `Hi ${esc(name)} — your ${BRAND_NAME} <b style="color:#0F172A;">${esc(planLabel)}</b> ${
      wasTrialing ? "trial" : "subscription"
    } has ended. All of your learners' data and progress are safely preserved.`,
    notice: {
      tone: "neutral",
      html: `Your account continues on the <b>AIVO Free</b> plan: <b>Sage — Reading & Writing</b> and <b>Nova — Mathematics</b>, with 60 minutes of tutor time per week.`,
    },
    cta: upgradeLink ? { href: escUrl(upgradeLink), label: "Upgrade anytime" } : undefined,
    footerLines: ["Come back whenever you're ready — everything will be right where you left it."],
  });
  return {
    subject,
    html,
    text: `Your AIVO ${planLabel} ${wasTrialing ? "trial" : "subscription"} has ended. All of your learners' data and progress are safely preserved, and your account continues on the AIVO Free plan (Sage — Reading & Writing and Nova — Mathematics, 60 minutes of tutor time per week).${upgradeLink ? `\n\nUpgrade anytime: ${upgradeLink}` : ""}`,
  };
}

function renderPlanChanged(data: TemplateData) {
  const name = (data.name as string) || "there";
  const fromPlanLabel = (data.fromPlanLabel as string) || "your previous plan";
  const toPlanLabel = (data.toPlanLabel as string) || "your new plan";
  const manageBillingLink = ctaUrl("plan_changed", data.manageBillingLink);
  const subject = `Your AIVO plan is now ${toPlanLabel}`;
  const html = simpleArchetype({
    subject,
    emoji: "🔄",
    heading: `Your plan is now ${esc(toPlanLabel)}`,
    subheading: `Hi ${esc(name)} — we've updated your ${BRAND_NAME} subscription from <b style="color:#0F172A;">${esc(fromPlanLabel)}</b> to <b style="color:#0F172A;">${esc(toPlanLabel)}</b>. The change is confirmed and your billing reflects it.`,
    cta: manageBillingLink ? { href: escUrl(manageBillingLink), label: "View your plan" } : undefined,
    footerLines: ["If you didn't make this change, please contact support right away."],
  });
  return {
    subject,
    html,
    text: `Your AIVO plan changed from ${fromPlanLabel} to ${toPlanLabel}. The change is confirmed and your billing reflects it.${manageBillingLink ? `\n\nView your plan: ${manageBillingLink}` : ""}`,
  };
}

function renderPaymentMethodAdded(data: TemplateData) {
  const name = (data.name as string) || "there";
  const brand = (data.brand as string) || "card";
  const brandLabel = brand.charAt(0).toUpperCase() + brand.slice(1);
  const last4 = (data.last4 as string) || "";
  const isTrialing = data.isTrialing === true;
  const noChargeUntil = formatDateLong(data.trialEndsAt, "your trial ends");
  const manageBillingLink = ctaUrl("payment_method_added", data.manageBillingLink);
  const cardWords = last4 ? `${brandLabel} ending in ${last4}` : brandLabel;
  const subject = last4
    ? `Your card ending in ${last4} was saved`
    : "Your payment method was saved";
  const html = simpleArchetype({
    subject,
    emoji: "💳",
    heading: "Your card is on file",
    subheading: `Hi ${esc(name)} — your <b style="color:#0F172A;">${esc(cardWords)}</b> is now the payment method on file for your ${BRAND_NAME} subscription.`,
    notice: isTrialing
      ? {
          tone: "info",
          html: `You're still in your free trial — <b>you will not be charged until ${esc(noChargeUntil)}</b>.`,
        }
      : undefined,
    cta: manageBillingLink ? { href: escUrl(manageBillingLink), label: "Manage billing" } : undefined,
    footerLines: ["If you didn't add this card, please contact support right away."],
  });
  return {
    subject,
    html,
    text: `Your ${cardWords} was saved as the payment method on file for your AIVO subscription.${
      isTrialing ? ` You're still in your free trial — you will not be charged until ${noChargeUntil}.` : ""
    }${manageBillingLink ? `\n\nManage billing: ${manageBillingLink}` : ""}`,
  };
}

// Welcome to Free — must state exactly what the plan grants (which two
// tutors, the weekly minutes, and the reset day) so parents are never
// surprised by the cap.
function renderFreeActivated(data: TemplateData) {
  const name = (data.name as string) || "there";
  const keys = Array.isArray(data.includedTutors) ? (data.includedTutors as unknown[]) : ["sage", "nova"];
  const tutors = keys.map((k) => FREE_TUTOR_DISPLAY_NAMES[String(k).toLowerCase()] ?? String(k));
  const weeklyMinutes = Number(data.weeklyMinutes ?? 60);
  const resetDay = (data.weekResetDay as string) || "Monday";
  const upgradeLink = ctaUrl("free_activated", data.upgradeLink);
  const subject = "Welcome to AIVO Free — your two tutors are ready";
  const tutorRows = tutors
    .map(
      (t) =>
        `<tr><td style="padding:4px 0;text-align:center;font-size:14px;color:#1E293B;">✓&nbsp;&nbsp;<b>${esc(t)}</b></td></tr>`,
    )
    .join("");
  const html = simpleArchetype({
    subject,
    emoji: "🎒",
    heading: "Welcome to AIVO Free",
    subheading: `Hi ${esc(name)} — your free plan is active. Here's exactly what's included:`,
    bodyHtml: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${tutorRows}</table>
      <div style="text-align:center;margin-top:10px;">You get <b style="color:#0F172A;">${weeklyMinutes} minutes</b> of tutor time each week, and your minutes reset every <b style="color:#0F172A;">${esc(resetDay)}</b>.</div>`,
    cta: upgradeLink ? { href: escUrl(upgradeLink), label: "Upgrade for unlimited tutor time" } : undefined,
    footerLines: ["Upgrade anytime to unlock every AIVO tutor with no weekly cap."],
  });
  return {
    subject,
    html,
    text: `Welcome to AIVO Free! Your plan includes ${tutors.join(" and ")}, with ${weeklyMinutes} minutes of tutor time per week (your minutes reset every ${resetDay}).${upgradeLink ? `\n\nUpgrade for unlimited tutor time: ${upgradeLink}` : ""}`,
  };
}

function renderQuotaReached(data: TemplateData) {
  const name = (data.name as string) || "there";
  const minutes = Number(data.weeklyLimitMinutes ?? 60);
  const resumes = formatDateLong(data.resetsAt, "next Monday");
  const upgradeLink = ctaUrl("quota_reached", data.upgradeLink);
  const subject = `This week's ${minutes} free tutor minutes are used up`;
  const html = simpleArchetype({
    subject,
    emoji: "⏱️",
    emojiBg: "#FFFBEB",
    heading: "This week's free minutes are used up",
    subheading: `Hi ${esc(name)} — your learner has used this week's <b style="color:#0F172A;">${minutes} minutes</b> of free tutor time. Nice work! Tutor access resumes on <b style="color:#0F172A;">${esc(resumes)}</b>.`,
    bodyHtml: `<div style="text-align:center;">Want to keep the momentum going right now? Upgrade for unlimited tutor time and every AIVO tutor.</div>`,
    cta: upgradeLink ? { href: escUrl(upgradeLink), label: "Upgrade for unlimited minutes" } : undefined,
  });
  return {
    subject,
    html,
    text: `Your learner has used this week's ${minutes} minutes of free tutor time. Tutor access resumes on ${resumes}.${upgradeLink ? `\n\nUpgrade for unlimited tutor time: ${upgradeLink}` : ""}`,
  };
}

// Renewal reminder (paid plans approaching current_period_end) — the renewal
// twin of renderTrialEnding, fed by billing-svc's daily expiry batch through
// the /internal/renewal-reminder route.
function renderRenewalReminder(data: TemplateData) {
  const name = (data.name as string) || "there";
  const renewalDate = (data.renewalDate as string) || "soon";
  const renewalUrl = ctaUrl("renewal_reminder", data.renewalUrl);
  const subject = `Your AIVO subscription renews on ${renewalDate}`;
  const html = simpleArchetype({
    subject,
    heading: `Your subscription renews on ${esc(renewalDate)}`,
    subheading: `Hi ${esc(name)} — your ${BRAND_NAME} subscription renews on <b style="color:#0F172A;">${esc(renewalDate)}</b>. No action is needed if your plan and payment details are up to date.`,
    notice: {
      tone: "neutral",
      html: `Your trial ending does not delete your learner’s progress.`,
    },
    cta: renewalUrl ? { href: escUrl(renewalUrl), label: "Review your plan" } : undefined,
    footerLines: [
      "If you'd rather not renew, you can cancel anytime before the renewal date from your billing settings.",
    ],
  });
  return {
    subject,
    html,
    text: `Your AIVO Learning subscription renews on ${renewalDate}.${renewalUrl ? ` Review your plan or payment details: ${renewalUrl}` : " You can review your plan or payment details in your billing settings."}`,
  };
}

// ─── AIVO Focus add-on lifecycle (independent per-learner add-on) ───────────
// Focus is an independent per-learner add-on: purchasing or cancelling it
// never touches the base plan, and it never changes learning content. Copy
// stays supportive (design invariant: grace/retry never punish the learner —
// "Focus stays on while you fix it"). The price is ALWAYS rendered from the
// amount variables the caller passes (integer cents + currency, same as the
// dunning emails) — never a hardcoded $ literal (@aivo/billing-entitlements
// addons.ts header forbids independent price literals).

function renderFocusAddonPurchased(data: TemplateData) {
  // Only a learner who actually has an AIVO Pad hears about Focus on the Pad.
  const hasPad = data.learnerHasAivoPad === true;
  const name = (data.name as string) || "there";
  const learnerName = (data.learnerName as string) || "your learner";
  const renewalDate = formatDateLong(data.currentPeriodEnd, "your next billing date");
  const manageBillingLink = ctaUrl("focus_addon_purchased", data.manageBillingLink);
  // Price from the passed amount only (e.g. amountCents: 999 → "$9.99").
  const amountCents = Number(data.amountCents);
  const priceLine =
    Number.isFinite(amountCents) && amountCents > 0
      ? `${formatMoney(amountCents, data.currency)} per learner per month`
      : "";
  const subject = `AIVO Focus is active for ${learnerName}`;
  const html = simpleArchetype({
    subject,
    emoji: "🎯",
    emojiBg: "#ECFDF5",
    heading: `AIVO Focus is active for ${esc(learnerName)}`,
    subheading: `Hi ${esc(name)} — your <b style="color:#0F172A;">AIVO Focus</b> add-on for <b style="color:#0F172A;">${esc(learnerName)}</b> is now active${priceLine ? ` at <b style="color:#0F172A;">${esc(priceLine)}</b>` : ""}. One subscription covers ${esc(learnerName)}'s linked personal devices${hasPad ? ", and Focus is included on their AIVO Pad" : ""}.`,
    notice: {
      tone: "neutral",
      html: `Focus changes no learning content — ${esc(learnerName)}'s tutors, subjects, and minutes stay exactly the same. It renews on <b>${esc(renewalDate)}</b>, and you can cancel anytime, independently of your base plan.`,
    },
    cta: manageBillingLink ? { href: escUrl(manageBillingLink), label: "Manage Focus" } : undefined,
  });
  return {
    subject,
    html,
    text: `Your AIVO Focus add-on for ${learnerName} is now active${priceLine ? ` at ${priceLine}` : ""}. One subscription covers ${learnerName}'s linked personal devices${hasPad ? ", and Focus is included on their AIVO Pad" : ""}.\n\nFocus changes no learning content — ${learnerName}'s tutors, subjects, and minutes stay exactly the same. It renews on ${renewalDate}, and you can cancel anytime, independently of your base plan.${manageBillingLink ? `\n\nManage Focus: ${manageBillingLink}` : ""}`,
  };
}

function renderFocusAddonCancelScheduled(data: TemplateData) {
  // Only a learner who actually has an AIVO Pad hears about Focus on the Pad.
  const hasPad = data.learnerHasAivoPad === true;
  const name = (data.name as string) || "there";
  const learnerName = (data.learnerName as string) || "your learner";
  const effective = formatDateLong(data.effectiveAt, "the end of your billing period");
  const manageBillingLink = ctaUrl("focus_addon_cancel_scheduled", data.manageBillingLink);
  const subject = `Your AIVO Focus cancellation for ${learnerName} is confirmed`;
  const html = simpleArchetype({
    subject,
    heading: "Your Focus cancellation is confirmed",
    subheading: `Hi ${esc(name)} — we've scheduled the <b style="color:#0F172A;">AIVO Focus</b> add-on for <b style="color:#0F172A;">${esc(learnerName)}</b> to cancel. Focus stays on until <b style="color:#0F172A;">${esc(effective)}</b>.`,
    notice: {
      tone: "info",
      html: `${esc(learnerName)}'s learning plan is unchanged — cancelling Focus never touches the base plan, tutors, subjects, or minutes.${hasPad ? ` Focus stays included on ${esc(learnerName)}'s AIVO Pad.` : ""}`,
    },
    bodyHtml: `<div style="text-align:center;">Changed your mind? You can resume Focus anytime before ${esc(effective)} and nothing will be interrupted.</div>`,
    cta: manageBillingLink ? { href: escUrl(manageBillingLink), label: "Resume Focus" } : undefined,
  });
  return {
    subject,
    html,
    text: `Your AIVO Focus cancellation for ${learnerName} is confirmed. Focus stays on until ${effective}.\n\n${learnerName}'s learning plan is unchanged — cancelling Focus never touches the base plan, tutors, subjects, or minutes.${hasPad ? ` Focus stays included on ${learnerName}'s AIVO Pad.` : ""}\n\nYou can resume Focus anytime before that date${manageBillingLink ? `: ${manageBillingLink}` : "."}`,
  };
}

// Grace/retry notice — supportive by design: Focus STAYS ON while we retry;
// the learner is never punished for a billing hiccup.
function renderFocusAddonPaymentIssue(data: TemplateData) {
  const name = (data.name as string) || "there";
  const learnerName = (data.learnerName as string) || "your learner";
  const amount = formatMoney(data.amountDueCents, data.currency);
  const manageBillingLink = ctaUrl("focus_addon_payment_issue", data.manageBillingLink);
  const hostedInvoiceUrl = optionalUrl(data.hostedInvoiceUrl);
  const subject = `Your payment needs attention — Focus stays on for ${learnerName}`;
  const html = simpleArchetype({
    subject,
    emoji: "💛",
    emojiBg: "#FFFBEB",
    heading: "Your payment needs attention",
    subheading: `Hi ${esc(name)} — the <b style="color:#0F172A;">${esc(amount)}</b> charge for ${esc(learnerName)}'s <b style="color:#0F172A;">AIVO Focus</b> add-on didn't go through. This usually means the card on file expired, was declined, or has insufficient funds.`,
    notice: {
      tone: "info",
      html: `<b>Focus stays on for ${esc(learnerName)} while you fix it</b> — we'll retry automatically, and sessions are not interrupted.`,
    },
    bodyHtml: `<div style="text-align:center;">To keep things tidy, please update your payment method when you get a moment.${
      hostedInvoiceUrl
        ? ` You can also <a href="${escUrl(hostedInvoiceUrl)}" style="color:#7C3AED;">view and pay the invoice directly</a>.`
        : ""
    }</div>`,
    cta: manageBillingLink ? { href: escUrl(manageBillingLink), label: "Update payment method" } : undefined,
    footerLines: [
      "If you've already updated your card or paid the invoice, you can ignore this email.",
    ],
  });
  return {
    subject,
    html,
    text: `The ${amount} charge for ${learnerName}'s AIVO Focus add-on didn't go through. Focus stays on for ${learnerName} while you fix it — we'll retry automatically, and sessions are not interrupted.${manageBillingLink ? `\n\nUpdate your payment method: ${manageBillingLink}` : ""}${
      hostedInvoiceUrl ? `\nView and pay the invoice: ${hostedInvoiceUrl}` : ""
    }`,
  };
}

function renderSchoolAdminInvite(data: TemplateData) {
  const name = (data.name as string) || "there";
  const schoolName = (data.schoolName as string) || "your school";
  const inviteUrl = ctaUrl("school_admin_invite", data.inviteUrl);
  const html = simpleArchetype({
    subject: `You're invited to administer ${schoolName} on AIVO Learning`,
    heading: "You've been invited as a school administrator",
    subheading: `Hi ${esc(name)} — you've been invited to administer <b style="color:#0F172A;">${esc(schoolName)}</b> on ${BRAND_NAME}.`,
    bodyHtml: `<div style="text-align:center;">School admins manage teachers, classrooms, and staff within a single school.</div>`,
    cta: inviteUrl ? { href: esc(inviteUrl), label: "Accept invitation" } : undefined,
    notice: { html: "This invitation expires in 72 hours. After accepting, you'll set a password and enroll in multi-factor authentication. If you weren't expecting this, you can safely ignore this email." },
    noticeAfterCta: true,
  });
  return {
    subject: `You're invited to administer ${schoolName} on AIVO Learning`,
    html,
    text: `You've been invited as a school administrator for ${schoolName} on AIVO Learning.${inviteUrl ? ` Accept your invitation here: ${inviteUrl}` : ""}\n\nThis link expires in 72 hours.`,
  };
}

function renderTeacherInvite(data: TemplateData) {
  const name = (data.name as string) || "there";
  const schoolName = (data.schoolName as string) || "your school";
  const inviteUrl = ctaUrl("teacher_invite", data.inviteUrl);
  const staffRole = data.role === "INTERVENER" ? "an intervener" : data.role === "SCHOOL_NURSE" ? "a school nurse" : null;
  const subject = staffRole ? `You're invited to join ${schoolName} on AIVO Learning` : `You're invited to teach at ${schoolName} on AIVO Learning`;
  const html = simpleArchetype({
    subject,
    heading: staffRole ? "You've been invited to join AIVO Learning" : "You've been invited to teach on AIVO Learning",
    subheading: `Hi ${esc(name)} — you've been invited to join <b style="color:#0F172A;">${esc(schoolName)}</b> on ${BRAND_NAME} as ${staffRole ?? "a teacher"}.`,
    bodyHtml: staffRole ? "" : `<div style="text-align:center;">You'll be able to manage your classes, lesson plans, and learners.</div>`,
    cta: inviteUrl ? { href: esc(inviteUrl), label: "Accept invitation" } : undefined,
    notice: { html: "This invitation expires in 72 hours. After accepting, you'll set a password. If you weren't expecting this, you can safely ignore this email." },
    noticeAfterCta: true,
  });
  return {
    subject,
    html,
    text: `You've been invited to join ${schoolName} on AIVO Learning as ${staffRole ?? "a teacher"}.${inviteUrl ? ` Accept your invitation here: ${inviteUrl}` : ""}\n\nThis link expires in 72 hours.`,
  };
}

function renderTeacherInviteParent(data: TemplateData) {
  const teacherName = (data.teacherName as string) || "Your child's teacher";
  const schoolName = (data.schoolName as string) || "the school";
  const childName = (data.childName as string) || "your child";
  const acceptUrl = ctaUrl("teacher_invite_parent", data.acceptUrl);
  const notes = (data.notes as string) || "";
  const html = simpleArchetype({
    subject: `${teacherName} at ${schoolName} invited you to connect about ${childName}`,
    heading: `${esc(teacherName)} would like to connect with you about ${esc(childName)}`,
    subheading: `<b style="color:#0F172A;">${esc(teacherName)}</b> at <b style="color:#0F172A;">${esc(schoolName)}</b> has invited you to connect on ${BRAND_NAME} so they can share progress, observations, and goals for ${esc(childName)} with you.`,
    notice: notes ? { tone: "quote", html: `“${esc(notes)}”` } : undefined,
    cta: acceptUrl ? { href: esc(acceptUrl), label: "Accept invitation" } : undefined,
    footerLines: ["This invitation expires in 72 hours. Sign in with the email this message was sent to. If you weren't expecting this, you can safely ignore it."],
  });
  return {
    subject: `${teacherName} at ${schoolName} invited you to connect about ${childName}`,
    html,
    text: `${teacherName} at ${schoolName} has invited you to connect about ${childName} on AIVO Learning.${notes ? `\n\nNote: ${notes}` : ""}${acceptUrl ? `\nAccept: ${acceptUrl}` : ""}\n\nThis link expires in 72 hours.`,
  };
}

// Sprint C-08 — warm nudge to a teammate who accepted a learning-team invite
// but hasn't added their perspective yet. ONE call to action, opt-out honored
// via the preferences link, never a nagging tone. Sent at most once per
// member per 7 days (comms-svc invite-reminder batch enforces the cap).
function renderContributionNudge(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "a learner";
  const inviterName = (data.inviterName as string) || "Their family";
  const kind = (data.kind as string) || "teammate";
  const contributeUrl = ctaUrl("contribution_nudge", data.contributeUrl);
  const unsubscribeUrl = optionalUrl(data.unsubscribeUrl);
  const roleWord =
    kind === "teacher"
      ? "classroom view"
      : kind === "therapist"
        ? "clinical view"
        : "everyday view";
  const html = simpleArchetype({
    subject: `${learnerName}'s family invited you — 10 minutes of your perspective shapes their learning plan`,
    heading: `${esc(learnerName)}'s plan is waiting on your perspective`,
    subheading: `${esc(inviterName)} invited you to ${esc(learnerName)}'s learning team, and you're in — thank you.`,
    bodyHtml: `<div style="text-align:center;">When you're ready, about <b>10 minutes</b> of your ${roleWord} helps shape ${esc(learnerName)}'s learning plan. There are no wrong answers — just what you see.</div>`,
    cta: contributeUrl ? { href: escUrl(contributeUrl), label: "Add my perspective" } : undefined,
    footerLines: [
      `No rush, and no pressure — you can do this whenever it suits you.${
        unsubscribeUrl ? ` If you'd rather not get these reminders, <a href="${escUrl(unsubscribeUrl)}" style="color:#94A3B8;text-decoration:underline;">turn them off</a>.` : ""
      }`,
    ],
    footerLinks: [],
  });
  return {
    subject: `${learnerName}'s family invited you — 10 minutes of your perspective shapes their learning plan`,
    html,
    text: `${inviterName} invited you to ${learnerName}'s learning team. About 10 minutes of your perspective helps shape ${learnerName}'s learning plan — there are no wrong answers.${contributeUrl ? ` Add yours: ${contributeUrl}` : ""}${
      unsubscribeUrl ? `\n\nTo stop these reminders: ${unsubscribeUrl}` : ""
    }`,
  };
}

// Sprint C-08 — pre-expiry warning for a teacher→parent token invite that is
// still pending and about to lapse. Warm, single CTA, honest about the clock.
function renderInviteExpiryWarning(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const teacherName = (data.teacherName as string) || "Your child's teacher";
  const acceptUrl = ctaUrl("invite_expiry_warning", data.acceptUrl);
  const hoursLeft = data.hoursLeft != null ? Number(data.hoursLeft) : null;
  const whenText =
    hoursLeft != null && hoursLeft >= 0
      ? hoursLeft <= 1
        ? "within the hour"
        : `in about ${hoursLeft} hours`
      : "soon";
  const html = simpleArchetype({
    subject: `Reminder: ${teacherName}'s invitation about ${learnerName} expires ${whenText}`,
    banner: "⏳ EXPIRING SOON",
    heading: `${esc(teacherName)}'s invitation expires ${esc(whenText)}`,
    subheading: `<b>${esc(teacherName)}</b> invited you to connect on ${BRAND_NAME} about <b>${esc(learnerName)}</b>. That invitation link expires <b style="color:#B45309;">${esc(whenText)}</b>.`,
    bodyHtml: `<div style="text-align:center;">Accepting takes a minute and lets the two of you share progress, observations, and goals for ${esc(learnerName)}.</div>`,
    cta: acceptUrl ? { href: escUrl(acceptUrl), label: "Accept before it expires" } : undefined,
    footerLines: [`If the link has already expired, ask ${esc(teacherName)} to send a fresh one. If you weren't expecting this, you can safely ignore this email.`],
  });
  return {
    subject: `Reminder: ${teacherName}'s invitation about ${learnerName} expires ${whenText}`,
    html,
    text: `${teacherName} invited you to connect about ${learnerName} on AIVO Learning, and the link expires ${whenText}.${acceptUrl ? ` Accept: ${acceptUrl}` : ""}\n\nIf it has already expired, ask ${teacherName} for a fresh invitation.`,
  };
}

// DDR-0001 (invite gate) — the holder of a stale/expired invite link asked
// identity-svc's public request-new endpoint for a fresh one. The token was
// ALREADY rotated server-side; this tells the INVITER so they can resend the
// invitation from their console. Deliberately carries NO invite link or token
// — the fresh link travels only through the inviter's own resend flow.
function renderInviteRequestNew(data: TemplateData) {
  const inviterName = (data.inviterName as string) || "there";
  const inviteeEmail = (data.inviteeEmail as string) || "someone you invited";
  const kind = (data.inviteKind as string) || "staff";
  const inviteNoun = kind === "teacher_parent" ? "parent invitation" : "staff invitation";
  const consoleUrl = (data.consoleUrl as string) || "";
  const subject = `${inviteeEmail} asked for a new invitation link`;
  const html = simpleArchetype({
    subject,
    heading: "A new invitation link was requested",
    subheading: `Hi ${esc(inviterName)} — <b>${esc(inviteeEmail)}</b> tried to use the ${inviteNoun} you sent, but the link was no longer usable, so they asked for a fresh one.`,
    bodyHtml: `<div style="text-align:center;">For security, the old link has been retired. Resend the invitation from your console and they'll receive a fresh link right away.</div>`,
    ...(consoleUrl ? { cta: { href: escUrl(consoleUrl), label: "Open your console" } } : {}),
    footerLines: [
      "If you weren't expecting this, you can revoke the invitation from your console — no new link reaches them until you resend it.",
    ],
  });
  return {
    subject,
    html,
    text: `${inviteeEmail} tried to use the ${inviteNoun} you sent, but the link was no longer usable, so they asked for a fresh one. For security, the old link has been retired — resend the invitation from your console to issue a new link.${
      consoleUrl ? ` Open your console: ${consoleUrl}` : ""
    }\n\nIf you weren't expecting this, you can revoke the invitation instead — no new link reaches them until you resend it.`,
  };
}

// Sprint C-13 — SCREEN 0: the drafted learning profile is ready for first
// review. Warm, single CTA, no jargon. Copy intent per report §4.2:
// "Maya finished her Discovery Adventure. AIVO has drafted her learning
// profile — it's waiting for you to review it." CTA "See what we learned."
function renderBrainProfileReady(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your learner";
  const reviewUrl = ctaUrl("brain_profile_ready", data.reviewUrl);
  const unsubscribeUrl = optionalUrl(data.unsubscribeUrl);
  const lName = esc(learnerName);
  const body = `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#1E293B;text-align:center;"><b>${lName}</b> finished their Discovery Adventure. We've drafted ${lName}'s learning profile — it's waiting for you to review it.</p>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#475569;text-align:center;">You'll see what we learned about how ${lName} likes to learn, the supports we suggest, and where they're already strong. Nothing starts until you've had a look and approved it.</p>
    ${reviewUrl ? `<div style="text-align:center;">${pillButton(escUrl(reviewUrl), "See what we learned")}</div>` : ""}`;
  const rows = [
    brandHeader({ width: 118 }),
    heroBand({ emoji: "🧠", title: `${lName}'s learning profile is ready`, subtitle: "A Virtual Brain profile of how they learn best — built from your input and their first activities." }),
    bodyCard(body),
    brandFooter({ lines: [`Take your time — there's no deadline.${unsubscribeUrl ? ` If you'd rather not get these emails, <a href="${escUrl(unsubscribeUrl)}" style="color:#94A3B8;text-decoration:underline;">turn them off</a>.` : ""}`], links: [] }),
  ].join("\n");
  const html = emailShell({ title: `${learnerName}'s learning profile is ready for you to review`, preheader: `${learnerName}'s profile is ready to review`, pageBg: "#F1F5F9", cardBg: "#F1F5F9", rows });
  return {
    subject: `${learnerName}'s learning profile is ready for you to review`,
    html,
    text: `${learnerName} finished their Discovery Adventure. We've drafted ${learnerName}'s learning profile — it's waiting for you to review it.${reviewUrl ? ` See what we learned: ${reviewUrl}` : ""}${
      unsubscribeUrl ? `\n\nTo stop these emails: ${unsubscribeUrl}` : ""
    }`,
  };
}

// Sprint C-13 — a structural change landed after approval (supports/level/team
// shift). Honest about what changed and why, strengths-respecting, one CTA to
// the change timeline where the parent can review + acknowledge or adjust.
function renderBrainProfileChanged(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your learner";
  const summary = (data.summary as string) || `We adjusted ${learnerName}'s supports.`;
  const reviewUrl = ctaUrl("brain_profile_changed", data.reviewUrl);
  const unsubscribeUrl = optionalUrl(data.unsubscribeUrl);
  const lName = esc(learnerName);
  const body = `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1E293B;text-align:center;">${esc(summary)}</p>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#475569;text-align:center;">${lName}'s lessons are carrying on as usual. When you have a moment, have a look at what changed and let us know it looks right — or adjust it.</p>
    ${reviewUrl ? `<div style="text-align:center;">${pillButton(escUrl(reviewUrl), "See what changed")}</div>` : ""}`;
  const rows = [
    brandHeader({ width: 118 }),
    heroBand({ emoji: "🧠", title: `We adjusted ${lName}'s supports`, subtitle: "Take a look — nothing is paused." }),
    bodyCard(body),
    brandFooter({ lines: [`There's no rush, and nothing is paused.${unsubscribeUrl ? ` If you'd rather not get these emails, <a href="${escUrl(unsubscribeUrl)}" style="color:#94A3B8;text-decoration:underline;">turn them off</a>.` : ""}`], links: [] }),
  ].join("\n");
  const html = emailShell({ title: `A quick update to ${learnerName}'s learning profile`, preheader: `A quick update to ${learnerName}'s profile`, pageBg: "#F1F5F9", cardBg: "#F1F5F9", rows });
  return {
    subject: `A quick update to ${learnerName}'s learning profile`,
    html,
    text: `${summary}\n\n${learnerName}'s lessons are carrying on as usual.${reviewUrl ? ` See what changed and confirm it looks right (or adjust it): ${reviewUrl}` : ""}${
      unsubscribeUrl ? `\n\nTo stop these emails: ${unsubscribeUrl}` : ""
    }`,
  };
}

// Sprint C-13 — the gentle digest reminder for structural changes that have sat
// un-acknowledged for a week. One reminder per change (ledger-capped). Never
// nagging: the window is non-blocking and lessons keep running.
function renderBrainChangesReminder(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your learner";
  const count = data.count != null ? Number(data.count) : 1;
  const reviewUrl = ctaUrl("brain_changes_reminder", data.reviewUrl);
  const unsubscribeUrl = optionalUrl(data.unsubscribeUrl);
  const changeWord = count === 1 ? "an update" : `${count} updates`;
  const itWord = count === 1 ? "it" : "them";
  const lName = esc(learnerName);
  const titleText = `${changeWord.charAt(0).toUpperCase() + changeWord.slice(1)} to ${lName}'s profile is waiting for you`;
  const body = `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1E293B;text-align:center;">A little while ago we adjusted ${lName}'s learning profile, and ${itWord} ${count === 1 ? "is" : "are"} still waiting for your review.</p>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#475569;text-align:center;">Nothing is paused — ${lName}'s lessons are running as usual. Reviewing takes a moment and helps us keep the profile matched to ${lName}.</p>
    ${reviewUrl ? `<div style="text-align:center;">${pillButton(escUrl(reviewUrl), "Review what changed")}</div>` : ""}`;
  const rows = [
    brandHeader({ width: 118 }),
    heroBand({ emoji: "🧠", title: titleText }),
    bodyCard(body),
    brandFooter({ lines: [`This is the only reminder we'll send about ${itWord}.${unsubscribeUrl ? ` If you'd rather not get these emails, <a href="${escUrl(unsubscribeUrl)}" style="color:#94A3B8;text-decoration:underline;">turn them off</a>.` : ""}`], links: [] }),
  ].join("\n");
  const html = emailShell({ title: `${changeWord.charAt(0).toUpperCase() + changeWord.slice(1)} to ${learnerName}'s profile is waiting for your review`, preheader: titleText, pageBg: "#F1F5F9", cardBg: "#F1F5F9", rows });
  return {
    subject: `${changeWord.charAt(0).toUpperCase() + changeWord.slice(1)} to ${learnerName}'s profile is waiting for your review`,
    html,
    text: `A little while ago we adjusted ${learnerName}'s learning profile, and ${itWord} ${count === 1 ? "is" : "are"} still waiting for your review. Nothing is paused.${reviewUrl ? ` Review: ${reviewUrl}` : ""}${
      unsubscribeUrl ? `\n\nTo stop these emails: ${unsubscribeUrl}` : ""
    }`,
  };
}

function renderStaffCredentials(data: TemplateData) {
  const name = (data.name as string) || "there";
  const roleLabel = (data.roleLabel as string) || "staff member";
  const schoolName = (data.schoolName as string) || "your school";
  const tempPassword = (data.tempPassword as string) || "";
  const loginUrl = ctaUrl("staff_credentials", data.loginUrl);
  const html = simpleArchetype({
    subject: `Your AIVO Learning account is ready`,
    heading: "Your AIVO Learning account is ready",
    subheading: `Hi ${esc(name)} — an administrator has created an account for you as a ${esc(roleLabel)} at <b style="color:#0F172A;">${esc(schoolName)}</b>.`,
    bodyHtml: `<div style="text-align:center;font-size:13px;color:#64748B;margin-bottom:8px;">Temporary password</div><div style="text-align:center;"><span style="display:inline-block;font-family:'JetBrains Mono','Courier New',monospace;font-size:18px;letter-spacing:2px;background:#F3EEFE;border:1px solid #E4D9FA;border-radius:10px;padding:12px 20px;color:#5B21B6;">${esc(tempPassword)}</span></div>`,
    cta: loginUrl ? { href: escUrl(loginUrl), label: "Sign in" } : undefined,
    notice: { tone: "warn", html: "You'll be required to change this password the first time you sign in. If you weren't expecting this email, please contact your school administrator." },
    noticeAfterCta: true,
  });
  return {
    subject: `Your AIVO Learning account is ready`,
    html,
    text: `Your AIVO Learning account is ready. Temporary password: ${tempPassword}\n${loginUrl ? `Sign in here: ${loginUrl}\n` : ""}You'll be required to change this password on first sign-in.`,
  };
}

function renderIepInReviewParent(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const iepUrl = ctaUrl("iep_in_review_parent", data.iepUrl);
  const html = simpleArchetype({
    subject: `Action needed: review and sign ${learnerName}'s IEP`,
    banner: "⏳ ACTION NEEDED",
    heading: `Review and sign ${esc(learnerName)}'s IEP`,
    subheading: `${esc(learnerName)}'s case manager has prepared a draft IEP and is ready for your review.`,
    bodyHtml: `<div style="text-align:center;">Please read each section carefully, leave any comments or questions for the team, and add your signature when you're ready.</div>`,
    cta: iepUrl ? { href: escUrl(iepUrl), label: "Review and sign" } : undefined,
    footerLines: ["The IEP becomes active only once all required team members have signed."],
  });
  return {
    subject: `Action needed: review and sign ${learnerName}'s IEP`,
    html,
    text: `${learnerName}'s draft IEP is ready for your review and signature.${iepUrl ? ` Open: ${iepUrl}` : ""}`,
  };
}

function renderIepFinalisedParent(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const iepUrl = ctaUrl("iep_finalised_parent", data.iepUrl);
  const html = simpleArchetype({
    subject: `${learnerName}'s IEP is now active`,
    emoji: "✅",
    emojiBg: "#ECFDF5",
    heading: `${esc(learnerName)}'s IEP is now active`,
    subheading: `All required signatures are in. ${esc(learnerName)}'s IEP is finalised and active.`,
    bodyHtml: `<div style="text-align:center;">You can revisit the document any time to track progress on goals.</div>`,
    cta: iepUrl ? { href: escUrl(iepUrl), label: "View active IEP" } : undefined,
  });
  return {
    subject: `${learnerName}'s IEP is now active`,
    html,
    text: `${learnerName}'s IEP has been signed by all required team members and is now active.${iepUrl ? ` View: ${iepUrl}` : ""}`,
  };
}

function renderIepCommentMention(data: TemplateData) {
  const name = (data.name as string) || "there";
  const section = (data.section as string) || "the IEP";
  const snippet = (data.snippet as string) || "";
  const iepUrl = ctaUrl("iep_comment_mention", data.iepUrl);
  const html = simpleArchetype({
    subject: `You were mentioned in the ${section} section of an IEP`,
    heading: "You were mentioned in an IEP comment",
    subheading: `Hi ${esc(name)} — a teammate mentioned you in a comment on the <b style="color:#0F172A;">${esc(section)}</b> section.`,
    notice: { tone: "quote", html: `“${esc(snippet)}”` },
    cta: iepUrl ? { href: escUrl(iepUrl), label: "Open the IEP" } : undefined,
  });
  return {
    subject: `You were mentioned in the ${section} section of an IEP`,
    html,
    text: `${name}, you were mentioned in a comment on the ${section} section: "${snippet}".${iepUrl ? ` Open: ${iepUrl}` : ""}`,
  };
}

function renderIepProgressNote(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const snippet = (data.snippet as string) || "";
  const iepUrl = ctaUrl("iep_progress_note", data.iepUrl);
  const html = simpleArchetype({
    subject: `New IEP update for ${learnerName}`,
    heading: `New progress note for ${esc(learnerName)}`,
    subheading: `A teacher or therapist shared an update on ${esc(learnerName)}'s IEP.`,
    notice: { tone: "quote", html: `“${esc(snippet)}”` },
    cta: iepUrl ? { href: escUrl(iepUrl), label: "View update" } : undefined,
  });
  return {
    subject: `New IEP update for ${learnerName}`,
    html,
    text: `${learnerName}'s team shared a new progress note: "${snippet}".${iepUrl ? ` View: ${iepUrl}` : ""}`,
  };
}

function renderIepProgressReportSent(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const period = (data.period as string) || "this period";
  const iepUrl = ctaUrl("iep_progress_report_sent", data.iepUrl);
  const html = simpleArchetype({
    subject: `${learnerName}'s ${period} IEP progress report`,
    heading: `${esc(learnerName)}'s ${esc(period)} progress report is ready`,
    subheading: `The case manager has shared the latest IEP progress report covering ${esc(period)}.`,
    cta: iepUrl ? { href: escUrl(iepUrl), label: "Read the report" } : undefined,
  });
  return {
    subject: `${learnerName}'s ${period} IEP progress report`,
    html,
    text: `The ${period} IEP progress report for ${learnerName} is ready.${iepUrl ? ` Read it here: ${iepUrl}` : ""}`,
  };
}

/**
 * The parent progress report Aivo prepares on the family plan's cadence
 * (family-svc parent-iep-reports). It is a report from the child's practice
 * for the parent to discuss with the child's team, NOT a school-issued IEP
 * document, and the copy says so. A period with too little to report is
 * still sent, and says that it is incomplete.
 */
function renderParentIepProgressReportReady(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const period = (data.period as string) || "this period";
  const incomplete = typeof data.evidenceState === "string" && data.evidenceState !== "sufficient";
  const reportUrl = ctaUrl("parent_iep_progress_report_ready", data.reportUrl);
  const subject = `${learnerName}'s progress report for ${period} is ready`;
  const subheading = incomplete
    ? `There was not enough to report on every goal for ${esc(period)}. The report says what is missing.`
    : `See what ${esc(learnerName)} practiced in ${esc(period)}, how each goal is going, and what Aivo recommends next.`;
  const html = simpleArchetype({
    subject,
    heading: `${esc(learnerName)}'s progress report is ready`,
    subheading: `${subheading} This is a report from Aivo practice to discuss with your child's team. It is not a school-issued IEP document.`,
    cta: reportUrl ? { href: escUrl(reportUrl), label: "Read the report" } : undefined,
  });
  return {
    subject,
    html,
    text:
      `${learnerName}'s progress report for ${period} is ready.` +
      (incomplete ? " There was not enough to report on every goal; the report says what is missing." : "") +
      " This is a report from Aivo practice, not a school-issued IEP document." +
      (reportUrl ? ` Read it here: ${reportUrl}` : ""),
  };
}

function renderIepAmendmentProposed(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const summary = (data.summary as string) || "an amendment to the IEP";
  const iepUrl = ctaUrl("iep_amendment_proposed", data.iepUrl);
  const html = simpleArchetype({
    subject: `Action needed: amendment to ${learnerName}'s IEP`,
    banner: "⏳ ACTION NEEDED",
    heading: "Amendment proposed",
    subheading: `The case manager has proposed an amendment to ${esc(learnerName)}'s IEP.`,
    notice: { tone: "quote", html: esc(summary) },
    cta: iepUrl ? { href: escUrl(iepUrl), label: "Review amendment" } : undefined,
    footerLines: ["Please review and acknowledge or raise any objections."],
  });
  return {
    subject: `Action needed: amendment to ${learnerName}'s IEP`,
    html,
    text: `An amendment to ${learnerName}'s IEP needs your review: "${summary}".${iepUrl ? ` Review: ${iepUrl}` : ""}`,
  };
}

function renderIepAmendmentAcknowledged(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "the learner";
  const response = (data.response as string) || "responded to";
  const summary = (data.summary as string) || "the amendment";
  const iepUrl = ctaUrl("iep_amendment_acknowledged", data.iepUrl);
  const html = simpleArchetype({
    subject: `Family ${response} an amendment to ${learnerName}'s IEP`,
    heading: `The family ${esc(response)} an amendment`,
    subheading: `${esc(learnerName)}'s family has <b style="color:#0F172A;">${esc(response)}</b> the amendment:`,
    notice: { tone: "quote", html: esc(summary) },
    cta: iepUrl ? { href: escUrl(iepUrl), label: "Open the IEP" } : undefined,
  });
  return {
    subject: `Family ${response} an amendment to ${learnerName}'s IEP`,
    html,
    text: `${learnerName}'s family has ${response} the amendment "${summary}".${iepUrl ? ` Open: ${iepUrl}` : ""}`,
  };
}

function renderIepReviewReminder(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const threshold = (data.threshold as number) || 30;
  const reviewDate = (data.reviewDate as string) || "soon";
  const recipientRole = (data.recipientRole as string) || "parent";
  const iepUrl = ctaUrl("iep_review_reminder", data.iepUrl);
  const isCM = recipientRole === "case_manager";
  const headline = isCM
    ? `Annual review for ${learnerName} is due in ${threshold} days`
    : `${learnerName}'s annual IEP review is in ${threshold} days`;
  const body = isCM
    ? `Please confirm meeting logistics, prepare goals progress, and notify the team. Annual review date: <strong>${reviewDate}</strong>.`
    : `${learnerName}'s annual IEP review is scheduled for <strong>${reviewDate}</strong>. Your case manager will reach out to schedule the meeting.`;
  const html = simpleArchetype({
    subject: headline,
    banner: isCM ? "🗓️ ANNUAL REVIEW" : undefined,
    heading: esc(headline),
    subheading: body,
    cta: iepUrl ? { href: escUrl(iepUrl), label: "Open the IEP" } : undefined,
  });
  return {
    subject: headline,
    html,
    text: `${headline}.${iepUrl ? ` Open: ${iepUrl}` : ""}`,
  };
}

// Evaluation lifecycle notifications (sprint task #10). Sent when an
// eligibility evaluation moves draft → submitted (parent + tenant
// district admins) and submitted → eligibility_determined (parent only).
function renderEvaluationSubmittedParent(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const url = ctaUrl("evaluation_submitted", data.url);
  const html = simpleArchetype({
    subject: `${learnerName}'s evaluation has been submitted`,
    heading: `${esc(learnerName)}'s evaluation has been submitted`,
    subheading: `The evaluation team has submitted ${esc(learnerName)}'s eligibility evaluation for review. You'll receive another notification once a decision has been recorded.`,
    cta: url ? { href: escUrl(url), label: "Open dashboard" } : undefined,
  });
  return {
    subject: `${learnerName}'s evaluation has been submitted`,
    html,
    text: `${learnerName}'s eligibility evaluation has been submitted by the team.${url ? ` View: ${url}` : ""}`,
  };
}

function renderEvaluationSubmittedAdmin(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "a learner";
  const url = ctaUrl("evaluation_submitted_admin", data.url);
  const html = simpleArchetype({
    subject: `New eligibility evaluation submitted — ${learnerName}`,
    banner: "⏳ AWAITING DECISION",
    heading: "New eligibility evaluation submitted",
    subheading: `An eligibility evaluation for <b style="color:#0F172A;">${esc(learnerName)}</b> has been submitted in your district and is awaiting team decision.`,
    cta: url ? { href: escUrl(url), label: "Open district dashboard" } : undefined,
  });
  return {
    subject: `New eligibility evaluation submitted — ${learnerName}`,
    html,
    text: `An eligibility evaluation for ${learnerName} has been submitted.${url ? ` View: ${url}` : ""}`,
  };
}

function renderEvaluationDecidedParent(data: TemplateData) {
  const learnerName = (data.learnerName as string) || "your child";
  const url = ctaUrl("evaluation_decided", data.url);
  const decision = String(data.decision || "needs_more_data").replace(/_/g, " ");
  const html = simpleArchetype({
    subject: `Eligibility decision for ${learnerName}: ${decision}`,
    heading: `Eligibility decision recorded for ${esc(learnerName)}`,
    subheading: `The IEP team has recorded an eligibility decision: <b style="color:#0F172A;">${esc(decision)}</b>.`,
    bodyHtml: `<div style="text-align:center;">Open the dashboard to view the team rationale and next steps.</div>`,
    cta: url ? { href: escUrl(url), label: "View decision" } : undefined,
  });
  return {
    subject: `Eligibility decision for ${learnerName}: ${decision}`,
    html,
    text: `The IEP team has recorded an eligibility decision for ${learnerName}: ${decision}.${url ? ` View: ${url}` : ""}`,
  };
}

// Archetype 12 (Generic notification) — newsletter confirmation.
function renderNewsletterConfirmation(data: TemplateData) {
  const unsubscribeUrl = optionalUrl(data.unsubscribeUrl);
  const expect = ["Platform updates and new AI tutor releases", "Learning tips for parents and educators", "Special offers and early access invites"]
    .map((t) => `<tr><td style="padding:4px 0;text-align:center;font-size:14px;color:#1E293B;">✓&nbsp;&nbsp;${t}</td></tr>`)
    .join("");
  const html = simpleArchetype({
    subject: "You're subscribed to AIVO Learning news",
    emoji: "📬",
    heading: "You're subscribed!",
    subheading: `Thanks for signing up — you're now on the ${BRAND_NAME} newsletter list.`,
    bodyHtml: `<div style="text-align:center;margin-bottom:6px;">Here's what you can expect:</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${expect}</table>`,
    cta: { href: "https://aivolearning.com", label: "Explore AIVO Learning" },
    footerLines: [
      unsubscribeUrl
        ? `You can <a href="${escUrl(unsubscribeUrl)}" style="color:#94A3B8;text-decoration:underline;">unsubscribe</a> at any time.`
        : "You can unsubscribe at any time with the unsubscribe link in any of our newsletter emails.",
    ],
  });
  return {
    subject: "You're subscribed to AIVO Learning news",
    html,
    text: `Thanks for signing up! You'll receive AIVO Learning updates, tips, and special offers.${
      unsubscribeUrl ? `\n\nTo unsubscribe: ${unsubscribeUrl}` : " You can unsubscribe at any time with the unsubscribe link in any of our newsletter emails."
    }`,
  };
}

// Help-center "we received your request" acknowledgement. Deliberately plain:
// no CTA and no footer links, so there is nothing for link tracking to rewrite.
// name and subject are the requester's own form input and are escaped.
function renderHelpCenterSupportAck(data: TemplateData) {
  const name = String((data.name as string) || "there").slice(0, 120);
  const requestId = String((data.requestId as string) || "").slice(0, 64);
  const requestSubject = String((data.subject as string) || "").slice(0, 160);
  const subject = `We received your request (${requestId})`;
  const html = simpleArchetype({
    subject,
    heading: "We received your request",
    subheading: `Hi ${esc(name)}, thanks for contacting ${BRAND_NAME} support.`,
    bodyHtml: `<div style="text-align:center;">Your request ID is <b style="color:#0F172A;">${esc(requestId)}</b>. We usually reply within a few hours.</div>${
      requestSubject ? `<div style="text-align:center;margin-top:10px;color:#64748B;">Subject: ${esc(requestSubject)}</div>` : ""
    }`,
    footerLines: [`${BRAND_NAME} Support`],
    footerLinks: [],
  });
  return {
    subject,
    html,
    text: `Hi ${name},\n\nThanks for contacting ${BRAND_NAME} support. Your request ID is ${requestId}. We usually reply within a few hours.${
      requestSubject ? `\n\nSubject: ${requestSubject}` : ""
    }\n\n- ${BRAND_NAME} Support`,
  };
}

/** HTML-escape an interpolated value. The contributor acknowledgement folds a
 *  user-authored reasoning snippet into the email body, so it must be escaped
 *  (defence against HTML/script injection — the snippet is the contributor's
 *  own words, never trusted markup). */
function escapeHtml(s: string): string {
  return s.replace(
    /[<>&"']/g,
    (c) =>
      (({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }) as Record<
        string,
        string
      >)[c] ?? c,
  );
}

/**
 * Sprint C-16 — the contributor "your input shaped X" acknowledgement. One
 * template family, role-aware wording. Sent when a parent APPROVES a brain
 * profile that folded THIS contributor's input.
 *
 * THE PRIVACY RULE (content-safety tested). This template names ONLY:
 *   - the learner's FIRST name (`learnerFirstName`),
 *   - the contributor's OWN folded item labels + their own reasoning snippets
 *     (`items` — each { label, reasoning }).
 * It MUST NOT surface another contributor's content, the child's functioning
 * level / diagnoses / mastery, or any parent-private data. The web stack passes
 * only label + reasoning for the contributor's own role; this renderer never
 * receives anything else. The reasoning snippet is escaped (user-authored).
 *
 * Tone: gratitude without flattery, specificity without disclosure, ONE optional
 * CTA ("see your contributions"). A therapist is addressed as a clinical
 * professional; a caregiver may be ESL — plain, warm language.
 */
function renderContributionAcknowledged(
  data: TemplateData,
  role: "teacher" | "caregiver" | "therapist",
) {
  const learnerFirstName = escapeHtml((data.learnerFirstName as string) || "your learner");
  const contributionsUrl = ctaUrl(`contribution_acknowledged_${role}`, data.contributionsUrl);
  const unsubscribeUrl = optionalUrl(data.unsubscribeUrl);
  const rawItems = Array.isArray(data.items) ? (data.items as Array<Record<string, unknown>>) : [];
  // Normalise + escape. Only label + reasoning are ever present (privacy).
  const items = rawItems
    .map((i) => ({
      label: escapeHtml(String(i.label ?? "").trim()),
      reasoning: escapeHtml(String(i.reasoning ?? "").trim()),
    }))
    .filter((i) => i.label.length > 0);

  const inputWord =
    role === "therapist"
      ? "clinical note"
      : role === "teacher"
        ? "classroom note"
        : "observation";
  const youWord = role === "therapist" ? "your clinical input" : "what you shared";

  // The headline support — the most tangible "this is what your note did".
  const lead = items[0];
  // leadLine + items are already escapeHtml-sanitised above (privacy: only the contributor's own
  // first-name + label/reasoning ever reach this markup).
  const leadLine = lead
    ? `your ${inputWord} helped keep <b style="color:#7C3AED;">${lead.label}</b> active for ${learnerFirstName}`
    : `your ${inputWord} is now part of ${learnerFirstName}'s plan`;
  const itemsHtml =
    items.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 0;">${items
          .map(
            (i) =>
              `<tr><td style="padding:5px 0;font-size:14px;color:#1E293B;">•&nbsp;&nbsp;<b>${i.label}</b>${i.reasoning ? ` — <span style="color:#64748B;">${i.reasoning}</span>` : ""}</td></tr>`,
          )
          .join("")}</table>`
      : "";
  const body = `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#1E293B;text-align:center;">Thank you — ${leadLine}. It's now part of ${learnerFirstName}'s approved learning plan.</p>
    ${items.length > 0 ? `<p style="margin:0 0 4px;font-size:14px;font-weight:700;color:#0F172A;">Here's what ${youWord} helped put in place:</p>${itemsHtml}` : ""}
    ${contributionsUrl ? `<div style="text-align:center;margin-top:18px;">${pillButton(escUrl(contributionsUrl), "See your contributions")}</div>` : ""}`;
  const rows = [
    brandHeader({ width: 118 }),
    heroBand({ emoji: "🧠", title: `Your input shaped ${learnerFirstName}'s learning plan` }),
    bodyCard(body),
    brandFooter({ lines: [`Have something new to add? You can share another ${inputWord} any time.${unsubscribeUrl ? ` If you'd rather not get these emails, <a href="${escUrl(unsubscribeUrl)}" style="color:#94A3B8;text-decoration:underline;">turn them off</a>.` : ""}`], links: [] }),
  ].join("\n");
  const html = emailShell({ title: `Your input shaped ${learnerFirstName}'s learning plan`, preheader: `Your input shaped ${learnerFirstName}'s learning plan`, pageBg: "#F1F5F9", cardBg: "#F1F5F9", rows });

  const textItems =
    items.length > 0
      ? `\n\n${items.map((i) => `- ${i.label}${i.reasoning ? `: ${i.reasoning}` : ""}`).join("\n")}`
      : "";
  return {
    subject: `Your input shaped ${learnerFirstName}'s learning plan`,
    html,
    text: `Thank you — ${lead ? `your ${inputWord} helped keep ${lead.label} active for ${learnerFirstName}` : `your ${inputWord} is now part of ${learnerFirstName}'s plan`}. It's now part of ${learnerFirstName}'s approved learning plan.${textItems}${contributionsUrl ? `\n\nSee your contributions: ${contributionsUrl}` : ""}${
      unsubscribeUrl ? `\n\nTo stop these emails: ${unsubscribeUrl}` : ""
    }`,
  };
}

export const AVAILABLE_TEMPLATES = [
  { id: "welcome", name: "Welcome Email", channels: ["email"] },
  { id: "collaboration_invite", name: "Collaboration Invite", channels: ["email"] },
  { id: "password_reset", name: "Password Reset", channels: ["email"] },
  { id: "verify_email", name: "Email Verification", channels: ["email"] },
  { id: "progress_report", name: "Weekly Progress Report", channels: ["email"] },
  { id: "milestone_achieved", name: "Milestone Achievement", channels: ["email", "push"] },
  { id: "session_reminder", name: "Session Reminder", channels: ["push", "email"] },
  { id: "iep_update", name: "IEP Goal Update", channels: ["email", "push"] },
  {
    id: "recommendation_pending",
    name: "Recommendation Awaiting Approval",
    channels: ["email", "push"],
  },
  { id: "recommendation_applied", name: "Recommendation Applied", channels: ["email", "in_app"] },
  { id: "recommendation_declined", name: "Recommendation Declined", channels: ["email", "in_app"] },
  { id: "recommendation_failed", name: "Recommendation Failed", channels: ["email", "in_app"] },
  { id: "recommendation_expired", name: "Recommendation Expired", channels: ["email", "in_app"] },
  { id: "recommendation_reminder", name: "Recommendation Reminder", channels: ["email", "in_app"] },
  { id: "mfa_code", name: "MFA Verification Code", channels: ["email"] },
  { id: "mfa_recovery_used", name: "MFA Backup Code Used (Security Notice)", channels: ["email"] },
  { id: "district_admin_invite", name: "District Admin Invite", channels: ["email"] },
  { id: "parent_invite", name: "Parent Invite (into district tenant)", channels: ["email"] },
  { id: "trial_ending", name: "Trial Ending Reminder", channels: ["email", "in_app"] },
  { id: "trial_started", name: "Trial Started (Confirmation Variant)", channels: ["email", "in_app"] },
  { id: "trial_converted", name: "Trial Converted to Paid", channels: ["email", "in_app"] },
  { id: "payment_failed", name: "Payment Failed (Dunning)", channels: ["email", "in_app"] },
  { id: "cancel_scheduled", name: "Cancellation Scheduled", channels: ["email", "in_app"] },
  { id: "subscription_ended", name: "Subscription Ended", channels: ["email", "in_app"] },
  { id: "plan_changed", name: "Plan Changed", channels: ["email", "in_app"] },
  { id: "payment_method_added", name: "Payment Method Added", channels: ["email", "in_app"] },
  { id: "free_activated", name: "Free Plan Activated", channels: ["email", "in_app"] },
  { id: "quota_reached", name: "Free Weekly Quota Reached", channels: ["email", "in_app"] },
  { id: "renewal_reminder", name: "Renewal Reminder", channels: ["email", "in_app"] },
  { id: "focus_addon_purchased", name: "AIVO Focus Add-on Purchased", channels: ["email", "in_app"] },
  {
    id: "focus_addon_cancel_scheduled",
    name: "AIVO Focus Add-on Cancellation Scheduled",
    channels: ["email", "in_app"],
  },
  {
    id: "focus_addon_payment_issue",
    name: "AIVO Focus Add-on Payment Issue (Grace)",
    channels: ["email", "in_app"],
  },
  { id: "school_admin_invite", name: "School Admin Invite", channels: ["email"] },
  { id: "teacher_invite", name: "Teacher Invite", channels: ["email"] },
  { id: "staff_credentials", name: "Staff Credentials (Temp Password)", channels: ["email"] },
  { id: "teacher_invite_parent", name: "Teacher → Parent Invite", channels: ["email"] },
  { id: "contribution_nudge", name: "Team Contribution Nudge", channels: ["email"] },
  { id: "invite_expiry_warning", name: "Invite Expiry Warning", channels: ["email"] },
  { id: "invite_request_new", name: "Invite Link Requested (Inviter)", channels: ["email"] },
  { id: "brain_profile_ready", name: "Learning Profile Ready (Screen 0)", channels: ["email", "in_app"] },
  { id: "brain_profile_changed", name: "Learning Profile Changed", channels: ["email", "in_app"] },
  { id: "brain_changes_reminder", name: "Profile Change Review Reminder", channels: ["email"] },
  {
    id: "contribution_acknowledged_teacher",
    name: "Contribution Acknowledged (Teacher)",
    channels: ["email", "in_app"],
  },
  {
    id: "contribution_acknowledged_caregiver",
    name: "Contribution Acknowledged (Caregiver)",
    channels: ["email", "in_app"],
  },
  {
    id: "contribution_acknowledged_therapist",
    name: "Contribution Acknowledged (Therapist)",
    channels: ["email", "in_app"],
  },
  { id: "iep_in_review_parent", name: "IEP — In Review (Parent)", channels: ["email"] },
  { id: "iep_finalised_parent", name: "IEP — Finalised (Parent)", channels: ["email"] },
  { id: "iep_comment_mention", name: "IEP — Comment Mention", channels: ["email"] },
  { id: "iep_progress_note", name: "IEP — Progress Note (Parent)", channels: ["email"] },
  {
    id: "iep_progress_report_sent",
    name: "IEP — Progress Report Sent (Parent)",
    channels: ["email"],
  },
  {
    id: "parent_iep_progress_report_ready",
    name: "Parent Progress Report Ready (Family Plan)",
    channels: ["email", "in_app"],
  },
  { id: "iep_amendment_proposed", name: "IEP — Amendment Proposed (Parent)", channels: ["email"] },
  {
    id: "iep_amendment_acknowledged",
    name: "IEP — Amendment Response (Team)",
    channels: ["email"],
  },
  { id: "iep_review_reminder", name: "IEP — Annual Review Reminder", channels: ["email"] },
  { id: "evaluation_submitted", name: "Evaluation — Submitted (Parent)", channels: ["email"] },
  {
    id: "evaluation_submitted_admin",
    name: "Evaluation — Submitted (District Admin)",
    channels: ["email"],
  },
  {
    id: "evaluation_decided",
    name: "Evaluation — Decision Recorded (Parent)",
    channels: ["email"],
  },
  {
    id: "newsletter_confirmation",
    name: "Newsletter Subscription Confirmation",
    channels: ["email"],
  },
  {
    id: "help_center_support_ack",
    name: "Help Center Support Request Acknowledgement",
    channels: ["email"],
  },
];
