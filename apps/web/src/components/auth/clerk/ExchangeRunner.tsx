"use client";

/**
 * Context-exchange interstitial (design contract screen X + lifecycle K).
 *
 * Mounted the moment Clerk verification succeeds (setActive done). Runs the
 * client exchange state machine against /api/auth/clerk/session and renders:
 *   - X.loading  — spinner + "Signing you in…" (never claims success early);
 *   - X.failed   — retry card; the Clerk session is KEPT, only the exchange
 *     retries (§8);
 *   - K.*        — terminal lifecycle interstitials (deactivated, suspended,
 *     collision, session-expired, offline, maintenance).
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
import { Loader2, AlertTriangle, ShieldAlert, WifiOff, UserRoundX, School } from "lucide-react";
import {
  runContextExchange,
  type ExchangeFailureKind,
  type ExchangeResult,
} from "@/lib/auth/clerk-exchange-client";
import { StatusCard } from "./StatusCard";
import { FocusHeading } from "./FocusHeading";

type Phase =
  | { name: "loading" }
  | { name: "failed"; kind: ExchangeFailureKind; retryCount: number };

export function ExchangeRunner({ plan }: { plan?: string | null }) {
  const t = useTranslations("auth.exchange");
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
      <div className="text-center" aria-live="polite">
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

  switch (phase.kind) {
    case "unauthorized":
      return (
        <StatusCard
          tone="warn"
          icon={<ShieldAlert className="size-8" aria-hidden />}
          title={t("expiredTitle")}
          body={t("expiredBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        />
      );
    case "collision":
      return (
        <StatusCard
          tone="warn"
          icon={<UserRoundX className="size-8" aria-hidden />}
          title={t("collisionTitle")}
          body={t("collisionBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        />
      );
    case "deactivated":
      return (
        <StatusCard
          tone="error"
          icon={<UserRoundX className="size-8" aria-hidden />}
          title={t("deactivatedTitle")}
          body={t("deactivatedBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        />
      );
    case "suspended":
      return (
        <StatusCard
          tone="warn"
          icon={<School className="size-8" aria-hidden />}
          title={t("suspendedTitle")}
          body={t("suspendedBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        />
      );
    case "legacy_only":
      return (
        <StatusCard
          tone="info"
          icon={<School className="size-8" aria-hidden />}
          title={t("legacyOnlyTitle")}
          body={t("legacyOnlyBody")}
          primary={{ label: t("legacyOnlyCta"), onPress: () => router.push("/signin/legacy") }}
        />
      );
    case "signup_disabled":
      return (
        <StatusCard
          tone="info"
          icon={<ShieldAlert className="size-8" aria-hidden />}
          title={t("signupDisabledTitle")}
          body={t("signupDisabledBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        />
      );
    case "account_unavailable":
      return (
        <StatusCard
          tone="warn"
          icon={<UserRoundX className="size-8" aria-hidden />}
          title={t("unavailableTitle")}
          body={t("unavailableBody")}
          primary={{ label: t("backToSignin"), onPress: signOutToStart }}
        />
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
      return (
        <StatusCard
          tone="warn"
          icon={<AlertTriangle className="size-8" aria-hidden />}
          title={t("failedTitle")}
          body={t("failed")}
          primary={{ label: t("retry"), onPress: () => void run() }}
          secondary={{ label: t("signOut"), onPress: signOutToStart }}
        />
      );
  }
}
