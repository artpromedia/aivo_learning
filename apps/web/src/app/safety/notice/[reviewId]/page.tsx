import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { DEFAULT_TENANT_ID } from "@/server/core/rbac";
import { getDb } from "@/server/db/client";
import { admitNoticeRosterRead } from "@/server/services/safety/notice-budget";
import { getCrisisResources } from "@/server/brain/crisisResources";
import { AlertTriangle, Ban, Check, Circle, CircleDashed, CircleDot } from "lucide-react";
import { AcknowledgeNotice } from "./AcknowledgeNotice";
import { SentenceWithTime } from "./LocalTime";
import { loadSafetyNoticeView, type NoticeDelivery, type SafetyNoticeView } from "./load";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The destination the safety notifier's link points at
 * (services/safety/notify.ts detailLinkFor). A guardian or an assigned
 * counselor lands here from the notification and sees what THEY need: whose
 * safety review this is, when it opened, what to do now, the lifelines, how
 * the system reached them, and an acknowledge action. Nothing here is the
 * crisis text or the review's reason, and nothing here is another
 * recipient's state.
 *
 * Gate: the generic session (parents and staff both qualify — there is no
 * role gate; the caller's own safety_notifications rows, re-authorized on
 * every load against the caller's CURRENT relationship to the learner, are
 * the authorization — load.ts). Signed out → the app's sign-in with a return
 * URL. Signed in without rows for this review, or with rows but no current
 * relationship → a neutral state that does not say whether the review
 * exists. Signed in with rows while the guardian authority cannot be read
 * (P08) → a distinct "can't be opened right now" state with a retry, the
 * generic lifelines and nothing about the child or the review.
 *
 * Every guardian decision asks the canonical guardian authority afresh (no
 * roster is cached on any replica — services/safety/authority.ts), so that
 * READ is rate limited per user and per tenant through the shared limiter;
 * a guardian load over budget gets the same "right now" state and costs the
 * authority nothing. Only the roster read spends budget (h4): a counselor
 * (decided from the web store) and a caller with no rows never depend on
 * the limiter, and a limiter outage (Redis down, REDIS_URL missing) degrades
 * to a per-replica window instead of turning this urgent page into
 * "can't be opened" — or a server error — for recipients whose authority is
 * decidable (services/safety/notice-budget.ts).
 */
type Params = { params: Promise<{ reviewId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("safety.notice");
  // Neutral title on purpose: the learner's name must not land in browser history.
  return { title: t("pageTitle"), robots: { index: false, follow: false } };
}

function noticePath(reviewId: string): string {
  return `/safety/notice/${encodeURIComponent(reviewId)}`;
}

export default async function SafetyNoticePage({ params }: Params) {
  const { reviewId } = await params;
  // h4: a revocation-store outage (Redis down, REDIS_URL missing) must not
  // turn this urgent page into a sign-in wall. Only this page accepts an
  // unexpired session whose revocation cannot be checked right now; the
  // recipient's authority below is still decided on every read, and a
  // session the store says is revoked is refused.
  const session = await getSession({ revocationOutage: "allow_unverified" });
  if (!session) redirect(`/signin?returnTo=${encodeURIComponent(noticePath(reviewId))}`);
  // Same tenant rule as the route handlers (core/http.ts resolveTenant, F-13):
  // a production session without a tenant cannot be scoped, so it sees the
  // neutral state rather than the demo tenant's rows.
  const tenantId = session.tenantId ?? (process.env.NODE_ENV === "production" ? null : DEFAULT_TENANT_ID);
  const t = await getTranslations("safety.notice");
  const locale = await getLocale();
  const homeHref = roleHome(session.role);

  const resources = getCrisisResources(locale);

  let view: SafetyNoticeView = { state: "none" };
  if (tenantId) {
    // The budget is spent on the canonical roster read ONLY (h4): a
    // counselor, a caller with no rows and the self-contained topology never
    // consult the limiter, and a limiter outage degrades to a per-replica
    // window rather than denying the notice (services/safety/notice-budget.ts).
    const userId = session.userId;
    view = await loadSafetyNoticeView(
      await getDb(),
      { tenantId, recipientId: userId, reviewId },
      { rosterGate: { admit: async () => (await admitNoticeRosterRead({ userId, tenantId })).admitted } },
    );
  }

  if (view.state === "unavailable") {
    // Nothing about the child, the review or its deliveries is known here —
    // only that this account's access could not be confirmed just now. The
    // lifelines are the same public list every learner and adult sees.
    return (
      <main className="min-h-screen bg-canvas px-4 py-10 sm:py-16 [--focus-ring-color:var(--action-bg)]">
        <div role="status" className="mx-auto w-full max-w-xl rounded-md border border-subtle bg-card px-6 py-8 text-center sm:px-8 sm:py-10" data-testid="safety-notice-unavailable">
          <h1 className="font-heading text-xl font-bold text-ink">{t("unavailableTitle")}</h1>
          <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted-strong">{t("unavailable")}</p>
          <a
            href={noticePath(reviewId)}
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            data-testid="safety-notice-retry"
          >
            {t("unavailableRetry")}
          </a>
          <section aria-labelledby="safety-notice-unavailable-resources" className="mt-6 rounded-md border border-subtle bg-surface p-4 text-start">
            <h2 id="safety-notice-unavailable-resources" className="text-sm font-extrabold uppercase tracking-wide text-muted">
              {t("resourcesTitle")}
            </h2>
            <p className="mt-2  leading-relaxed text-muted-strong">{t("unavailableEmergency")}</p>
            <ul className="mt-2 space-y-1  font-bold text-ink">
              {resources.hotlines.map((h) => (
                <li key={h.name}>
                  {h.name}: <span className="font-extrabold">{h.contact}</span>
                </li>
              ))}
            </ul>
          </section>
          <a href={homeHref} className="mt-5 inline-block min-h-[44px] py-2 font-semibold text-ink underline-offset-2 hover:text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-action">
            {t("backHome")}
          </a>
        </div>
      </main>
    );
  }

  if (view.state === "none") {
    return (
      <main className="min-h-screen bg-canvas px-4 py-10 sm:py-16 [--focus-ring-color:var(--action-bg)]">
        <div role="status" className="mx-auto w-full max-w-xl rounded-md border border-subtle bg-card px-6 py-8 text-center sm:px-8 sm:py-10" data-testid="safety-notice-empty">
          <h1 className="font-heading  font-bold text-ink">{t("nothingHereTitle")}</h1>
          <p className="mx-auto mt-2 max-w-sm  leading-relaxed text-muted-strong">{t("nothingHere")}</p>
          <a href={homeHref} className="mt-5 inline-block min-h-[44px] py-2 font-semibold text-ink underline-offset-2 hover:text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-action">
            {t("backHome")}
          </a>
        </div>
      </main>
    );
  }

  const { notice } = view;
  const learner = notice.learnerName ?? t("learnerFallback");
  // "This safety review opened {when}." — the `{when}` slot is left for
  // LocalTime, which renders the instant in UTC (zone named) on the server and
  // in the guardian's own zone once hydrated. Formatting it here would print
  // the SERVER's wall clock to a guardian in another zone (verify-2 F-4) — the
  // same rule as the acknowledge island's "Recorded {when}." (F-1).
  const openedTemplate = notice.openedAt ? t("opened", { when: "{when}" }) : null;
  const channelLabel = (channel: string) =>
    channel === "email" ? t("channel.email") : channel === "push" ? t("channel.push") : channel === "sms" ? t("channel.sms") : channel;
  // Each line is the caller's own safety_notifications.status, nothing more
  // (services/safety/status.ts vocabulary): queued/claimed → still on its
  // way; accepted → the provider took it (not proof it arrived); delivered →
  // the provider confirmed it; failed → it did not arrive; suppressed →
  // cancelled before it was sent (never attempted — distinct from failed).
  // Every line pairs a glyph with the sentence, so the state is never
  // carried by styling alone.
  //
  // An `acknowledged` row is the recipient's own action, not a delivery
  // fact: acknowledging rewrites `status` on every acknowledgeable row
  // (services/safety/delivery.ts), so the line keeps stating how the
  // channel actually did from the facts the acknowledgement does not erase
  // (delivered_at → reached; sent_at → handed to the provider; a recorded
  // failed ATTEMPT → could not reach; otherwise never sent — a row the drainer
  // only ever held, attempt budget uncharged, is "never sent" too (verify-4
  // F-3) — and it never will be now, the drainer claims only queued rows). The
  // acknowledgement itself is
  // shown once, in the done box below (D01 verify-3 F-2: delivered ≠
  // acknowledged, per line too).
  const stateLine = (d: NoticeDelivery): { glyph: string; text: string; state: string } => {
    const channel = channelLabel(d.channel);
    switch (d.status) {
      case "delivered":
        return { glyph: "✓", text: t("deliveredVia", { channel }), state: "delivered" };
      case "accepted":
      case "sent":
        return { glyph: "◐", text: t("stateAccepted", { channel }), state: "accepted" };
      case "failed":
        return { glyph: "⚠", text: t("stateFailed", { channel }), state: "failed" };
      case "suppressed":
        return { glyph: "⊘", text: t("stateSuppressed", { channel }), state: "suppressed" };
      case "acknowledged":
        if (d.deliveredAt !== null) return { glyph: "✓", text: t("deliveredVia", { channel }), state: "delivered" };
        if (d.sentAt !== null) return { glyph: "◐", text: t("stateAccepted", { channel }), state: "accepted" };
        if (d.hadFailure) return { glyph: "⚠", text: t("stateFailed", { channel }), state: "failed" };
        return { glyph: "○", text: t("stateUnsent", { channel }), state: "unsent" };
      case "claimed":
      default:
        return { glyph: "◔", text: t("stateQueued", { channel }), state: "queued" };
    }
  };

  return (
    <main className="min-h-screen bg-canvas px-4 py-10 sm:py-16 [--focus-ring-color:var(--action-bg)]">
      <article className="mx-auto w-full max-w-2xl rounded-md border border-subtle bg-card p-5 sm:p-8" data-testid="safety-notice">
        <p className="text-xs font-semibold uppercase !tracking-[0.06em] text-muted">{t("eyebrow")}</p>
        <h1 className="mt-1 font-heading text-2xl font-bold leading-tight text-ink sm:text-3xl">{t("title", { learner })}</h1>
        {openedTemplate && notice.openedAt && (
          <p className="mt-2 text-sm text-muted-strong" data-testid="safety-notice-opened">
            <SentenceWithTime template={openedTemplate} iso={notice.openedAt} locale={locale} testId="safety-notice-opened-time" />
          </p>
        )}

        <section aria-labelledby="safety-notice-steps" className="mt-6">
          <h2 id="safety-notice-steps" className="text-sm font-extrabold uppercase tracking-wide text-muted">
            {t("nextStepsTitle")}
          </h2>
          <ol className="mt-2 list-decimal space-y-2 ps-5 text-base leading-relaxed text-ink">
            <li>{t("nextSteps.checkIn")}</li>
            <li>{t("nextSteps.stay")}</li>
            <li>{t("nextSteps.emergency")}</li>
            {/* recipient_role on the caller's own row decides which adult line they get. */}
            {notice.recipientRole === "guardian" ? <li>{t("counselorLine")}</li> : <li>{t("counselorSelfLine")}</li>}
          </ol>
        </section>

        <section aria-labelledby="safety-notice-resources" className="mt-6 rounded-md border border-subtle bg-surface p-4">
          <h2 id="safety-notice-resources" className="text-sm font-extrabold uppercase tracking-wide text-muted">
            {t("resourcesTitle")}
          </h2>
          {/* The same 988 / Crisis Text Line copy the learner sees (brain/crisisResources.ts). */}
          <p className="mt-2 text-sm leading-relaxed text-muted-strong">{resources.message}</p>
          <ul className="mt-2 space-y-1 text-base font-bold text-ink">
            {resources.hotlines.map((h) => (
              <li key={h.name}>
                {h.name}: <span className="font-extrabold">{h.contact}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-muted">{t("resourcesHint")}</p>
        </section>

        <section aria-labelledby="safety-notice-delivery" className="mt-6">
          <h2 id="safety-notice-delivery" className="text-sm font-extrabold uppercase tracking-wide text-muted">
            {t("deliveryTitle")}
          </h2>
          <ul className="mt-2 space-y-1  text-muted-strong" data-testid="safety-notice-deliveries">
            {notice.deliveries.map((d, i) => {
              const line = stateLine(d);
              return (
                <li key={`${d.channel}-${i}`} className="flex gap-2 break-words" data-status={line.state}>
                  <span aria-hidden="true" className="shrink-0 text-ink">
                    {line.glyph === "✓" ? <Check className="size-4" aria-hidden /> : line.glyph === "◐" ? <CircleDot className="size-4" aria-hidden /> : line.glyph === "⚠" ? <AlertTriangle className="size-4" aria-hidden /> : line.glyph === "⊘" ? <Ban className="size-4" aria-hidden /> : line.glyph === "◔" ? <CircleDashed className="size-4" aria-hidden /> : <Circle className="size-4" aria-hidden />}
                  </span>
                  <span>{line.text}</span>
                </li>
              );
            })}
          </ul>
          {notice.contact && <p className="mt-1  text-muted">{t("contactLine", { contact: notice.contact })}</p>}
        </section>

        {/* The control is offered only when the route can honour it: a row of
            the caller's is acknowledgeable or already acknowledged (load.ts).
            A recipient whose only intent was cancelled before send has
            nothing to acknowledge — no dead-end button. */}
        {notice.acknowledgeable && (
          <div className="mt-7">
            <AcknowledgeNotice
              reviewId={notice.reviewId}
              acknowledgedAt={notice.acknowledgedAt}
              locale={locale}
              homeHref={homeHref}
              // The same return-to sign-in a signed-out load gets, for a
              // session that ends while the notice is open (ack route 401).
              signInHref={`/signin?returnTo=${encodeURIComponent(noticePath(reviewId))}`}
              labels={{
                prompt: t("ackPrompt"),
                button: t("ackButton"),
                working: t("ackWorking"),
                done: t("ackDone"),
                // `{when}` is left for the island: the time is the server's
                // acknowledged_at, known only once the route has answered.
                doneAt: t("ackDoneAt", { when: "{when}" }),
                failed: t("ackFailed"),
                gone: t("ackGone"),
                nothing: t("ackNothing"),
                signedOut: t("ackSignedOut"),
                signIn: t("ackSignIn"),
                backHome: t("backHome"),
              }}
            />
          </div>
        )}

        <a href={homeHref} className="mt-6 inline-flex min-h-[44px] items-center text-sm font-semibold text-ink underline-offset-2 hover:text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-action">
          {t("backHome")}
        </a>
      </article>
    </main>
  );
}
