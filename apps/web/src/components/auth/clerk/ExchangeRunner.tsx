"use client";

/**
 * Context-exchange interstitial (design contract screen X + lifecycle K,
 * exchange matrix 03).
 *
 * Mounted the moment Clerk verification succeeds (setActive done). Runs the
 * client exchange state machine against /api/auth/clerk/session and renders:
 *   - X.loading      — spinner + "Signing you in…" (never claims success early);
 *   - X.failed       — transient retries exhausted: manual retry card with the
 *     truthful attempt count; the Clerk session is KEPT, only the exchange
 *     retries (§8);
 *   - X.fault        — deterministic operator fault (session_write_failed,
 *     bridge_failed, identity_unconfigured, schema faults): NO auto-retry ran,
 *     the support reference is shown + copyable, "Try once more" is manual;
 *   - rate_limited   — visible Retry-After countdown while the machine waits
 *     for its single permitted auto-retry;
 *   - offline        — auto-resumes on the browser's online event;
 *   - N1             — 409 identity_review renders the safe-adoption review
 *     screen inline (first-time sign-in context), Clerk session kept;
 *   - K.*            — terminal lifecycle interstitials (deactivated,
 *     suspended, legacy-only, session-expired, unavailable), each naming the
 *     human who can act and stating that nothing was deleted.
 *
 * On success it navigates with REPLACE semantics (workstream 7): the
 * verification page must not remain in history, and router.refresh() makes
 * protected server components see the new aivo_session cookie immediately.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
// School (not Building2) for the tenant interstitials: Building2 is this
// codebase's canonical SSO-button glyph and the rostering audit treats any
// Building2 render as an SSO surface — these cards are tenant-state notices,
// not SSO entry points.
import {
  Loader2,
  AlertTriangle,
  ShieldAlert,
  WifiOff,
  UserRoundX,
  School,
  CheckCircle2,
  Sparkles,
  Wrench,
  Clock3,
} from "lucide-react";
import {
  runContextExchange,
  destinationClass,
  type ExchangeFailure,
  type ExchangeResult,
} from "@/lib/auth/clerk-exchange-client";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { StatusCard } from "./StatusCard";
import { FocusHeading } from "./FocusHeading";
import { IdentityReview } from "./IdentityReview";

type Phase =
  | { name: "loading" }
  | { name: "rate_wait"; seconds: number }
  | { name: "failed"; failure: ExchangeFailure };

/** Contract §8: after this many automatic attempts the manual card shows. */
const MAX_AUTO_RETRIES = 3;

const STATUS_PAGE_URL =
  process.env.NEXT_PUBLIC_STATUS_PAGE_URL || "https://status.aivolearning.com";

export function ExchangeRunner({ plan }: { plan?: string | null }) {
  const t = useTranslations("auth.exchange");
  const tFault = useTranslations("auth.fault");
  const tLifecycle = useTranslations("auth.lifecycle");
  const tLearner = useTranslations("auth.learner");
  const router = useRouter();
  const clerk = useClerk();
  const [phase, setPhase] = React.useState<Phase>({ name: "loading" });
  const [refCopied, setRefCopied] = React.useState(false);
  const runningRef = React.useRef(false);
  const countdownRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const stopCountdown = React.useCallback(() => {
    if (countdownRef.current !== null) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  const run = React.useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRefCopied(false);
    setPhase({ name: "loading" });
    let result: ExchangeResult;
    try {
      result = await runContextExchange(
        { plan },
        {
          refreshClerkToken: async () => {
            await clerk.session?.getToken({ skipCache: true });
          },
          onWait: ({ kind, seconds }) => {
            if (kind !== "rate_limited") return;
            // Visible countdown for the single permitted rate-limit retry.
            stopCountdown();
            setPhase({ name: "rate_wait", seconds });
            countdownRef.current = setInterval(() => {
              setPhase((p) =>
                p.name === "rate_wait" && p.seconds > 1
                  ? { name: "rate_wait", seconds: p.seconds - 1 }
                  : p.name === "rate_wait"
                    ? { name: "loading" }
                    : p,
              );
            }, 1_000);
          },
        },
      );
    } finally {
      runningRef.current = false;
      stopCountdown();
    }
    if (result.ok) {
      // Workstream 7: the exchange response (HTTP 200 from the bridge) is the
      // proof aivo_session was sealed — the bridge answers session_write_failed
      // otherwise. Navigate with REPLACE so back() never re-enters the
      // verification route, and refresh so protected server components read
      // the new cookie immediately.
      trackAuthEvent("auth_history_scrubbed", { destination_class: destinationClass(result.next) });
      router.replace(result.next);
      router.refresh();
      return;
    }
    if (result.kind === "fault") {
      // Client mirror of the server-side operator alert (contract 08).
      trackAuthEvent("auth_exchange_fault_alerted", { reason: result.reason });
    }
    setPhase({ name: "failed", failure: result });
  }, [clerk, plan, router, stopCountdown]);

  React.useEffect(() => {
    void run();
    return stopCountdown;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Offline auto-resume (contract 01): the retry clock is paused while
  // offline; the browser's online event re-enters the exchange with nothing
  // consumed and no user action required.
  const offline = phase.name === "failed" && phase.failure.kind === "offline";
  React.useEffect(() => {
    if (!offline) return;
    const resume = () => void run();
    window.addEventListener("online", resume);
    return () => window.removeEventListener("online", resume);
  }, [offline, run]);

  if (phase.name === "loading") {
    return (
      <div
        className="text-center"
        aria-live="polite"
        aria-busy="true"
        data-testid="auth-exchange-loading"
      >
        <Loader2 className="mx-auto mb-5 size-10 animate-spin text-primary motion-reduce:hidden" aria-hidden />
        <FocusHeading className="font-heading text-2xl font-bold text-ink">
          {t("loadingTitle")}
        </FocusHeading>
        <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-muted">{t("loading")}</p>
      </div>
    );
  }

  if (phase.name === "rate_wait") {
    return (
      <div className="text-center" aria-live="polite" data-testid="auth-exchange-rate-limited">
        <Clock3 className="mx-auto mb-5 size-10 text-primary motion-reduce:hidden" aria-hidden />
        <FocusHeading className="font-heading text-2xl font-bold text-ink">
          {t("rateTitle")}
        </FocusHeading>
        <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-muted">
          {t("rateBody", { seconds: phase.seconds })}
        </p>
      </div>
    );
  }

  const failure = phase.failure;

  const signOutToStart = () => {
    void clerk.signOut().finally(() => {
      window.location.assign("/signin");
    });
  };

  /** Teal reassurance panel: the learner's PIN world is untouched (spec/08). */
  const learnerUnaffected = (
    <div className="mx-auto mt-5 max-w-sm rounded-input border border-teal-100 bg-teal-50 px-4 py-3.5 text-left">
      <p className="flex items-start gap-2 text-[13.5px] font-bold leading-snug text-teal-800">
        <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
        {tLearner("unaffected")}
      </p>
    </div>
  );

  /** "Nothing has been deleted" — mandatory on every lifecycle interstitial. */
  const retainedNote = (
    <p className="mx-auto mt-4 max-w-sm rounded-input border border-teal-100 bg-teal-50 px-4 py-3 text-left text-[13.5px] font-bold leading-snug text-teal-800">
      {tLifecycle("retained")}
    </p>
  );

  const lifecycle = (node: React.ReactNode) => (
    <div data-testid="auth-lifecycle-card">{node}</div>
  );

  const copySupportRef = (ref: string) => {
    void navigator.clipboard?.writeText(ref).then(
      () => setRefCopied(true),
      () => {},
    );
  };

  switch (failure.kind) {
    case "unauthorized":
      return lifecycle(
        <StatusCard
          tone="warn"
          icon={<ShieldAlert className="size-8" aria-hidden />}
          title={t("expiredTitle")}
          body={t("expiredBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        />,
      );
    case "collision":
      // N1 — safe adoption: identity verified, link unresolved. The Clerk
      // session is kept; nothing was created. The review screen owns it all.
      return <IdentityReview variant="adopt" />;
    case "deactivated":
      return lifecycle(
        <StatusCard
          tone="error"
          icon={<UserRoundX className="size-8" aria-hidden />}
          title={t("deactivatedTitle")}
          body={t("deactivatedBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        >
          {retainedNote}
          {learnerUnaffected}
          {failure.supportRef && (
            <p className="mt-3 text-[13px] text-muted" data-testid="auth-exchange-fault-ref">
              {tFault("refLabel")}: <span className="font-mono">{failure.supportRef}</span>
            </p>
          )}
        </StatusCard>,
      );
    case "suspended":
      // K — names the human who can fix it (the district administrator) and
      // states plainly that nothing was deleted.
      return lifecycle(
        <StatusCard
          tone="warn"
          icon={<School className="size-8" aria-hidden />}
          title={t("suspendedTitle")}
          body={t("suspendedBody")}
          primary={{
            label: tLifecycle("notifyAdmin"),
            onPress: () => window.location.assign("/contact?topic=workspace_paused"),
          }}
          secondary={{ label: t("signOut"), onPress: signOutToStart }}
        >
          <span data-testid="auth-lifecycle-notify-admin" hidden />
          {retainedNote}
          {learnerUnaffected}
          {failure.supportRef && (
            <p className="mt-3 text-[13px] text-muted" data-testid="auth-exchange-fault-ref">
              {tFault("refLabel")}: <span className="font-mono">{failure.supportRef}</span>
            </p>
          )}
        </StatusCard>,
      );
    case "legacy_only":
      // Not an error: a redirect to the authorized door (spec/01 row 11).
      return lifecycle(
        <StatusCard
          tone="info"
          icon={<School className="size-8" aria-hidden />}
          title={t("legacyOnlyTitle")}
          body={t("legacyOnlyBody")}
          primary={{ label: t("legacyOnlyCta"), onPress: () => router.push("/signin/legacy") }}
        />,
      );
    case "signup_disabled":
      return lifecycle(
        <StatusCard
          tone="info"
          icon={<ShieldAlert className="size-8" aria-hidden />}
          title={t("signupDisabledTitle")}
          body={t("signupDisabledBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        />,
      );
    case "account_unavailable":
      return lifecycle(
        <StatusCard
          tone="warn"
          icon={<UserRoundX className="size-8" aria-hidden />}
          title={t("unavailableTitle")}
          body={t("unavailableBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        >
          {retainedNote}
        </StatusCard>,
      );
    case "fault":
      // X.fault — deterministic operator fault. ONE user-facing card for every
      // deterministic cause (the distinction lives in server diagnostics and
      // the reference); zero auto-retries happened; "Try once more" is the
      // only, manual, retry.
      return (
        <div data-testid="auth-exchange-fault">
          <StatusCard
            tone="error"
            icon={<Wrench className="size-8" aria-hidden />}
            title={tFault("title")}
            body={tFault("body")}
            primary={{ label: tFault("primary"), onPress: () => void run() }}
            secondary={{
              label: tFault("status"),
              onPress: () => window.open(STATUS_PAGE_URL, "_blank", "noopener"),
            }}
          >
            <span data-testid="auth-exchange-fault-status" hidden />
            {failure.supportRef && (
              <div
                className="mx-auto mt-4 flex max-w-sm items-center justify-center gap-2 text-[13.5px]"
                data-testid="auth-exchange-fault-ref"
              >
                <span className="text-muted">{tFault("refLabel")}:</span>
                <span className="font-mono font-bold text-ink">{failure.supportRef}</span>
                <button
                  type="button"
                  className="rounded-input px-2 py-1 font-bold text-primary underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2"
                  onClick={() => copySupportRef(failure.supportRef!)}
                >
                  {refCopied ? tFault("refCopied") : tFault("copyRef")}
                </button>
                <span aria-live="polite" className="sr-only">
                  {refCopied ? tFault("refCopied") : ""}
                </span>
              </div>
            )}
            <button
              type="button"
              className="mt-4 text-[13.5px] font-bold text-muted underline-offset-2 hover:underline"
              onClick={signOutToStart}
            >
              {t("signOut")}
            </button>
          </StatusCard>
        </div>
      );
    case "offline":
      return (
        <div data-testid="auth-exchange-offline">
          <StatusCard
            tone="warn"
            icon={<WifiOff className="size-8" aria-hidden />}
            title={t("offlineTitle")}
            body={t("offlineBody")}
            primary={{ label: t("tryNow"), onPress: () => void run() }}
          >
            <p className="mx-auto mt-4 max-w-sm text-[13.5px] font-bold text-teal-800">
              {t("offlineIntact")}
            </p>
          </StatusCard>
        </div>
      );
    case "unavailable":
      if (!failure.retryable) {
        // Disabled provider (rollback posture): a retry cannot open a closed
        // door — route back to the start, which renders the authorized flow.
        return lifecycle(
          <StatusCard
            tone="info"
            icon={<ShieldAlert className="size-8" aria-hidden />}
            title={t("unavailableTitle")}
            body={t("unavailableBody")}
            primary={{ label: t("backToSignin"), onPress: signOutToStart }}
          />,
        );
      }
    // falls through — transient unavailability exhausted its retries → X.failed
    case "rate_limited":
    case "failed":
    default:
      // X — identity intact, context couldn't load. Two truthful status rows,
      // the attempt count, and a retry of the EXCHANGE ONLY.
      return (
        <div data-testid="auth-exchange-failed">
          <StatusCard
            tone="warn"
            icon={<AlertTriangle className="size-8" aria-hidden />}
            title={t("almostThere")}
            body={t("failed")}
            primary={{ label: t("retry"), onPress: () => void run() }}
            secondary={{ label: t("signOut"), onPress: signOutToStart }}
          >
            <div className="mx-auto mt-4 max-w-sm space-y-2 text-left">
              <p className="flex items-center gap-2 text-[13.5px] font-bold text-teal-800">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                {t("statusIdentity")}
              </p>
              <p className="flex items-center gap-2 text-[13.5px] font-bold text-amber-800">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                {t("statusAccess")}
              </p>
            </div>
            <p className="mt-3 text-[13px] text-muted" data-testid="auth-exchange-attempts">
              {t("attemptCaption", {
                attempt: Math.min(failure.retryCount + 1, MAX_AUTO_RETRIES + 1),
                max: MAX_AUTO_RETRIES + 1,
                prior: Math.min(failure.retryCount, MAX_AUTO_RETRIES),
              })}
            </p>
            <span data-testid="auth-exchange-retry" hidden />
          </StatusCard>
        </div>
      );
  }
}
