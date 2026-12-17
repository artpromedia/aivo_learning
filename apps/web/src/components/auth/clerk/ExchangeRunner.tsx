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
import { documentNavigation } from "@/lib/auth/document-navigation";
import { useClerk } from "@clerk/nextjs";
import { useAccessCard } from "../AccessCard";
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
  ShieldCheck,
} from "lucide-react";
import {
  runContextExchange,
  destinationClass,
  type ExchangeFailure,
  type ExchangeResult,
  type ExchangeSessionPayload,
} from "@/lib/auth/clerk-exchange-client";
import { roleHome } from "@/lib/auth/roles";
import { roleFromExchange } from "@/lib/auth/clerk-session";
import { readContextMemory, writeRestoredNote } from "@/lib/auth/context-memory";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { StatusCard } from "./StatusCard";
import { FocusHeading } from "./FocusHeading";
import { PrivilegedVerification } from "./PrivilegedVerification";
import { IdentityReview } from "./IdentityReview";
import { clearSessionPendingLearnerCreate } from "@/lib/api/pending-learner-create";

type Phase =
  | { name: "loading" }
  | { name: "rate_wait"; seconds: number }
  | { name: "failed"; failure: ExchangeFailure };

/** Contract §8: after this many automatic attempts the manual card shows. */
const MAX_AUTO_RETRIES = 3;

const STATUS_PAGE_URL =
  process.env.NEXT_PUBLIC_STATUS_PAGE_URL || "https://status.aivolearning.com";

/**
 * The control-plane door rendered on the platform_surface_required card. The
 * app's OWN configuration, deliberately not the `next` field identity-svc
 * returns in that envelope — the browser never navigates to a server-supplied
 * external URL (same posture as safeSameSitePath for success routing).
 */
const PLATFORM_LOGIN_URL =
  process.env.NEXT_PUBLIC_PLATFORM_ADMIN_LOGIN_URL || "https://admin.aivolearning.com/login";

/**
 * Last-learner device memory (contract 05): when the ONLY ambiguity is
 * several learners under a single role/workspace/school AND this device
 * remembers a learner the FRESH exchange still authorizes, skip the chooser
 * and continue to the single role's home. Multi-ROLE is never auto-restored
 * (roles change capability), and revocation wins instantly — a remembered
 * learner missing from the fresh authorized set falls through to the chooser.
 */
function restoredDestination(
  session: ExchangeSessionPayload,
): { next: string; learner: { id: string; name: string } } | null {
  const roles = session.availableRoles ?? [];
  const workspaces = session.contexts?.workspaces ?? [];
  const learners = session.contexts?.learners ?? [];
  const schools = session.contexts?.schools ?? [];
  const onlyMultiLearner =
    roles.length === 1 && workspaces.length <= 1 && schools.length <= 1 && learners.length > 1;
  if (!onlyMultiLearner) return null;
  const memory = readContextMemory(session.user.id);
  if (!memory) return null;
  const learner = learners.find((l) => l.id === memory.learnerId);
  if (!learner) return null;
  return { next: roleHome(roleFromExchange(roles[0] ?? session.user.role)), learner };
}

export function ExchangeRunner({ plan, familySignup = false, invitationDestination }: { plan?: string | null; familySignup?: boolean; invitationDestination?: string | null }) {
  const t = useTranslations("auth.exchange");
  const inAccessCard = useAccessCard();
  // These labels contain only static product prose, never account data.
  function productText(key: "deactivatedBody" | "suspendedBody" | "unavailableBody" | "platformTitle" | "platformBody" | "platformCta") {
    const label = t(key);
    return inAccessCard ? label.replace(/\bAivo\b(?! Learning)/g, "Aivo Learning") : label;
  }
  const tFault = useTranslations("auth.fault");
  const tLifecycle = useTranslations("auth.lifecycle");
  const tLearner = useTranslations("auth.learner");
  const tReview = useTranslations("auth.review");
  const router = useRouter();
  const clerk = useClerk();
  const [phase, setPhase] = React.useState<Phase>({ name: "loading" });
  const [refCopied, setRefCopied] = React.useState(false);
  // C14: the 409 review renders an ENTRY card first; the full review screen
  // mounts only after the explicit "Start the review" step.
  const [reviewEntered, setReviewEntered] = React.useState(false);
  // Guard against silent step-up loops: if the exchange returns mfa_required
  // again after PrivilegedVerification reported onVerified, surface the error
  // banner with a retry instead of remounting a pristine first step.
  const [mfaRejectedAfterStepUp, setMfaRejectedAfterStepUp] = React.useState(false);
  const mfaSubmittedRef = React.useRef(false);
  const runningRef = React.useRef(false);
  const countdownRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  // Retry-focus rule (C12): a manual retry suppresses the loading h1's focus
  // grab and, if the retry fails again, focus lands back on the retry button.
  const manualRetryRef = React.useRef(false);
  const retryButtonRef = React.useRef<HTMLButtonElement | null>(null);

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
    setReviewEntered(false);
    setPhase({ name: "loading" });
    let result: ExchangeResult;
    try {
      result = await runContextExchange(
        { plan, familySignup },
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
      let next = result.next;
      if (next === "/context") {
        const restored = restoredDestination(result.session);
        if (restored) {
          // Memory is convenience, not authorization: this path only runs
          // because the FRESH exchange still authorizes the remembered
          // learner (05). Memory stays intact; the arrival note offers the
          // way out.
          writeRestoredNote({ learnerId: restored.learner.id, learnerName: restored.learner.name });
          trackAuthEvent("auth_context_selected", { kind: "learner", method: "restored" });
          next = restored.next;
        }
      }
      // Explicit invite acceptance supplies a verified learner receipt. The destination
      // checks the exact learner membership again before rendering any work.
      if (
        (invitationDestination?.startsWith("/adult-workspace?") || invitationDestination?.startsWith("/onboarding/assessment?")) &&
        !next.startsWith("/account/security") && !next.startsWith("/welcome") && !next.startsWith("/platform")
      ) {
        next = invitationDestination;
      }
      // Workstream 7: the exchange response (HTTP 200 from the bridge) is the
      // proof aivo_session was sealed — the bridge answers session_write_failed
      // otherwise. Navigate with a FULL DOCUMENT replacement (red-team §D):
      // window.location.replace gives three guarantees router.replace +
      // router.refresh could not — the destination replaces the auth DOCUMENT
      // in history, the fresh aivo_session is evaluated by a fresh server
      // request, and no stale auth React tree can survive through the client
      // router cache to be restored by Back.
      trackAuthEvent("auth_history_scrubbed", { destination_class: destinationClass(next) });
      mfaSubmittedRef.current = false;
      setMfaRejectedAfterStepUp(false);
      documentNavigation.replace(next);
      return;
    }
    if (result.kind === "fault") {
      // Client mirror of the server-side operator alert (contract 08).
      trackAuthEvent("auth_exchange_fault_alerted", { reason: result.reason });
    }
    const repeatedMfa = result.kind === "mfa_required" && mfaSubmittedRef.current;
    mfaSubmittedRef.current = false;
    setMfaRejectedAfterStepUp(repeatedMfa);
    setPhase({ name: "failed", failure: result });
  }, [clerk, plan, familySignup, invitationDestination, router, stopCountdown]);

  React.useEffect(() => {
    void run();
    return stopCountdown;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Manual retry from the failed/fault cards — tracked for the C12 focus rule. */
  const manualRetry = React.useCallback(() => {
    manualRetryRef.current = true;
    void run();
  }, [run]);

  const retryAfterMfa = React.useCallback(() => {
    mfaSubmittedRef.current = true;
    void run();
  }, [run]);

  // C12: when a manual retry lands on another failed/fault card, focus goes
  // back to the same retry button (its FocusHeading fired first; this parent
  // effect runs after the card's mount effects, so the button wins).
  React.useEffect(() => {
    if (phase.name !== "failed" || !manualRetryRef.current) return;
    manualRetryRef.current = false;
    retryButtonRef.current?.focus();
  }, [phase]);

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
        {/* focus stays with the retry button through a manual-retry re-entry (C12). */}
        <FocusHeading focus={!manualRetryRef.current} className="font-heading text-2xl font-bold text-ink">
          {t("loadingTitle")}
        </FocusHeading>
        <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-muted">{t("loading")}</p>
      </div>
    );
  }

  if (phase.name === "rate_wait") {
    return (
      <div className="text-center" aria-live="polite" data-testid="auth-exchange-rate-limited">
        <Clock3 className="mx-auto mb-5 size-10 text-primary motion-reduce:hidden" aria-hidden />
        <FocusHeading className="font-heading  font-bold text-ink">
          {t("rateTitle")}
        </FocusHeading>
        <p className="mx-auto mt-3 max-w-sm  leading-relaxed text-muted">
          {t("rateBody", { seconds: phase.seconds })}
        </p>
      </div>
    );
  }

  const failure = phase.failure;

  const signOutToStart = () => {
    // The account in this tab is being left: forget its unsaved child.
    clearSessionPendingLearnerCreate();
    void clerk.signOut().finally(() => {
      // Replacement, not assign: the abandoned exchange card must not remain
      // a Back target once the user restarts sign-in.
      documentNavigation.replace("/signin");
    });
  };

  /** Teal reassurance panel: the learner's PIN world is untouched (spec/08). */
  const learnerUnaffected = (
    <div className="mx-auto mt-5 max-w-sm rounded-input border border-teal-100 bg-teal-50 px-4 py-3.5 text-left">
      <p className="flex items-start gap-2 text-sm font-bold leading-snug text-teal-800">
        <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
        {tLearner("unaffected")}
      </p>
    </div>
  );

  /** "Nothing has been deleted" — mandatory on every lifecycle interstitial. */
  const retainedNote = (
    <p className="mx-auto mt-4 max-w-sm rounded-input border border-teal-100 bg-teal-50 px-4 py-3 text-left text-sm font-bold leading-snug text-teal-800">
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
      // session is kept; nothing was created. C14: an entry card fronts the
      // review — the assertive announcement lands on a single clear step
      // before the full review screen takes over.
      if (reviewEntered) return <IdentityReview variant="adopt" />;
      return (
        <div data-testid="auth-review-entry">
          <StatusCard
            tone="info"
            announce="assertive"
            icon={<ShieldCheck className="size-8" aria-hidden />}
            title={tReview("title")}
            body={tReview("body")}
            primary={{ label: tReview("cta"), onPress: () => setReviewEntered(true) }}
            secondary={{ label: t("signOut"), onPress: signOutToStart }}
          />
        </div>
      );
    case "mfa_required":
      return (
        <PrivilegedVerification
          onVerified={retryAfterMfa}
          verificationRejected={mfaRejectedAfterStepUp}
        />
      );
    case "deactivated":
      return lifecycle(
        <StatusCard
          tone="error"
          announce="assertive"
          icon={<UserRoundX className="size-8" aria-hidden />}
          title={t("deactivatedTitle")}
          body={productText("deactivatedBody")}
          primary={{ label: tReview("support"), onPress: () => router.push("/contact?topic=account-access") }}
        >
          <span data-testid="auth-lifecycle-deactivated" hidden />
          {retainedNote}
          {learnerUnaffected}
          {failure.supportRef && (
            <p className="mt-3 text-sm text-muted" data-testid="auth-exchange-fault-ref">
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
          announce="assertive"
          icon={<School className="size-8" aria-hidden />}
          title={t("suspendedTitle")}
          body={productText("suspendedBody")}
          primary={{
            label: tLifecycle("notifyAdmin"),
            onPress: () => window.location.assign("/contact?topic=workspace_paused"),
          }}
          secondary={{ label: t("signOut"), onPress: signOutToStart }}
        >
          <span data-testid="auth-lifecycle-suspended" hidden />
          <span data-testid="auth-lifecycle-notify-admin" hidden />
          {retainedNote}
          {learnerUnaffected}
          {failure.supportRef && (
            <p className="mt-3 text-sm text-muted" data-testid="auth-exchange-fault-ref">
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
          announce="polite"
          icon={<School className="size-8" aria-hidden />}
          title={t("legacyOnlyTitle")}
          body={t("legacyOnlyBody")}
          primary={{ label: t("legacyOnlyCta"), onPress: () => router.replace("/signin/legacy") }}
        >
          <span data-testid="auth-legacy-door" hidden />
        </StatusCard>,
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
    case "platform_surface":
      // Platform-plane identity, verified by identity-svc, on the customer
      // surface: a controlled handoff to the control plane instead of any
      // customer session (red-team WS-R1). The Clerk session is kept — the
      // control plane runs its own sign-in either way.
      return (
        <div data-testid="auth-platform-handoff">
          <StatusCard
            tone="info"
            announce="polite"
            icon={<ShieldCheck className="size-8" aria-hidden />}
            title={productText("platformTitle")}
            body={productText("platformBody")}
            primary={{
              label: productText("platformCta"),
              onPress: () => window.location.assign(PLATFORM_LOGIN_URL),
            }}
            secondary={{ label: t("signOut"), onPress: signOutToStart }}
          />
        </div>
      );
    case "role_not_enabled":
      // Provisionable role with no workspace yet (D15 S1 / Finding 18):
      // the server already wrote the signed notice cookie; navigate directly
      // to the translated /signin/workspace-not-set-up page.
      router.replace("/signin/workspace-not-set-up");
      return (
        <div data-testid="auth-role-not-enabled" className="text-center">
          <p className="text-sm font-semibold text-muted-strong">{t("loadingTitle")}</p>
        </div>
      );
    case "account_unavailable":
      return lifecycle(
        <StatusCard
          tone="warn"
          icon={<UserRoundX className="size-8" aria-hidden />}
          title={t("unavailableTitle")}
          body={productText("unavailableBody")}
          primary={{ label: tReview("support"), onPress: () => router.push("/contact?topic=account-access") }}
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
            announce="assertive"
            primaryRef={retryButtonRef}
            icon={<Wrench className="size-8" aria-hidden />}
            title={tFault("title")}
            body={tFault("body")}
            primary={{ label: tFault("primary"), onPress: manualRetry }}
            secondary={{
              label: tFault("status"),
              onPress: () => window.open(STATUS_PAGE_URL, "_blank", "noopener"),
            }}
          >
            <span data-testid="auth-exchange-fault-status" hidden />
            {failure.supportRef && (
              <div
                className="mx-auto mt-4 flex max-w-sm items-center justify-center gap-2 text-sm"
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
              className="mt-4 text-sm font-bold text-muted underline-offset-2 hover:underline"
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
            announce="polite"
            icon={<WifiOff className="size-8" aria-hidden />}
            title={t("offlineTitle")}
            body={t("offlineBody")}
            primary={{ label: t("tryNow"), onPress: () => void run() }}
          >
            <p className="mx-auto mt-4 max-w-sm text-sm font-bold text-teal-800">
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
            body={productText("unavailableBody")}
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
            announce="assertive"
            primaryRef={retryButtonRef}
            icon={<AlertTriangle className="size-8" aria-hidden />}
            title={t("almostThere")}
            body={t("failed")}
            primary={{ label: t("retry"), onPress: manualRetry }}
            secondary={{ label: t("signOut"), onPress: signOutToStart }}
          >
            <div className="mx-auto mt-4 max-w-sm space-y-2 text-left">
              <p className="flex items-center gap-2 text-sm font-bold text-teal-800">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                {t("statusIdentity")}
              </p>
              <p className="flex items-center gap-2 text-sm font-bold text-amber-800">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                {t("statusAccess")}
              </p>
            </div>
            <p className="mt-3 text-sm text-muted" data-testid="auth-exchange-attempts">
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
