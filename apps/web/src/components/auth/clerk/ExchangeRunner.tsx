"use client";

/**
 * Context-exchange interstitial (design contract screen X + lifecycle K).
 *
 * Mounted the moment Clerk verification succeeds (setActive done). Runs the
 * client exchange state machine against /api/auth/clerk/session and renders:
 *   - X.loading  — spinner + "Signing you in…" (never claims success early);
 *   - X.failed   — retry card with the attempt count; the Clerk session is
 *     KEPT, only the exchange retries (§8);
 *   - N1         — 409 identity_review renders the safe-adoption review
 *     screen inline (first-time sign-in context), Clerk session kept;
 *   - K.*        — terminal lifecycle interstitials (deactivated, suspended,
 *     legacy-only, session-expired, offline, unavailable), each naming the
 *     human who can act and stating that nothing was deleted.
 * On success it routes per the journey map (welcome/context/invite/returnTo/
 * role home).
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
} from "lucide-react";
import {
  runContextExchange,
  type ExchangeFailureKind,
  type ExchangeResult,
} from "@/lib/auth/clerk-exchange-client";
import { StatusCard } from "./StatusCard";
import { FocusHeading } from "./FocusHeading";
import { IdentityReview } from "./IdentityReview";

type Phase =
  | { name: "loading" }
  | { name: "failed"; kind: ExchangeFailureKind; retryCount: number };

/** Contract §8: after this many automatic attempts the manual card shows. */
const MAX_AUTO_RETRIES = 3;

export function ExchangeRunner({ plan }: { plan?: string | null }) {
  const t = useTranslations("auth.exchange");
  const tLifecycle = useTranslations("auth.lifecycle");
  const tLearner = useTranslations("auth.learner");
  const router = useRouter();
  const clerk = useClerk();
  const [phase, setPhase] = React.useState<Phase>({ name: "loading" });
  const runningRef = React.useRef(false);

  const run = React.useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setPhase({ name: "loading" });
    let result: ExchangeResult;
    try {
      result = await runContextExchange(
        { plan },
        {
          refreshClerkToken: async () => {
            await clerk.session?.getToken({ skipCache: true });
          },
        },
      );
    } finally {
      runningRef.current = false;
    }
    if (result.ok) {
      router.push(result.next);
      return;
    }
    setPhase({ name: "failed", kind: result.kind, retryCount: result.retryCount });
  }, [clerk, plan, router]);

  React.useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  switch (phase.kind) {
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
    case "offline":
      return (
        <StatusCard
          tone="warn"
          icon={<WifiOff className="size-8" aria-hidden />}
          title={t("offlineTitle")}
          body={t("offlineBody")}
          primary={{ label: t("retry"), onPress: () => void run() }}
        />
      );
    case "rate_limited":
    case "unavailable":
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
            <p className="mt-3 text-[13px] text-muted">
              {t("attemptCaption", {
                attempt: Math.min(phase.retryCount + 1, MAX_AUTO_RETRIES),
                max: MAX_AUTO_RETRIES,
                prior: Math.min(phase.retryCount, MAX_AUTO_RETRIES - 1),
              })}
            </p>
            <span data-testid="auth-exchange-retry" hidden />
          </StatusCard>
        </div>
      );
  }
}
