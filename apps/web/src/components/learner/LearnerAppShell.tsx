"use client";

import * as React from "react";
import { StageLayoutContext } from "./stage/StageLayoutContext";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Menu, ShieldCheck, LogOut, Settings, UserRound } from "lucide-react";
import type { User } from "@/lib/contracts/types";
import { Avatar } from "@/components/primitives/Avatar";
import { initialsFrom } from "@aivo/identity-display";
import { Popover } from "@/components/primitives/Popover";
import { LearnerNav } from "@/components/learner/LearnerNav";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { stripLocalePrefix } from "@/i18n/config";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { usePathname } from "next/navigation";
import {
  LearnerPresentationContext,
  useLearnerPresentation,
} from "@/hooks/useLearnerPresentation";
import {
  _resetLearnerAnalytics,
  configureLearnerAnalytics,
  flushLearnerAnalytics,
} from "@/lib/learner-analytics";
import { activateLessonShellAccount } from "@/lib/lesson-shell/clientStoreScope";
import { purgeBrowserTodayHints } from "@/lib/today-cache";
import {
  cacheReserveEnvelopesInWorker,
  flushWebReserveResponses,
  getCachedReserveEnvelopeFromWorker,
  purgeLearnerReserveInWorker,
  registerLessonReserveServiceWorker,
  RESERVE_STUDIO_OCCURRENCE,
  warmLearnerReserveShell,
  type WebReserveEnvelope,
} from "@/lib/offline/reserveServiceWorker";
import type { WorkspaceTheme } from "@/lib/theme/workspace-theme";
import { getLearnerShellThemeClasses } from "@/lib/theme/learner-shell-theme";
import {
  deriveWebSensoryCssVars,
  useCalmDimEverything,
  useLearnerRenderSettings,
} from "@/lib/a11y/low-stimulation";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { LearnerAccessInputProvider } from "@/components/learner/access/LearnerAccessInputProvider";

/**
 * Full-screen learner shell: warm canvas, registry-driven side or bottom
 * navigation with the pinned Calm control, and no navigation at all for the
 * Pre-Symbolic and Non-Verbal profiles (shared presentation contract). The
 * slim header stays: the adult-release exit path (contract H3) and the Safe
 * Space marker are production invariants the prototype's device frame
 * abstracts away, recorded as an intentional composition addition.
 *
 * This component is the learner CLIENT BOUNDARY, so it owns two things for
 * the whole learner tree:
 *
 *  · THE PROFILE READ. It resolves the presentation once through
 *    useLearnerPresentation and publishes the handle on
 *    LearnerPresentationContext. Nested surfaces inherit it instead of firing
 *    their own getLearner, which is what stops the chrome and the page from
 *    disagreeing about who this learner is. A read that has not landed
 *    resolves to cached_safe or safe_unknown, never to the least supported
 *    rendering.
 *  · THE LEARNER ANALYTICS TRANSPORT. configureLearnerAnalytics runs once on
 *    mount and _resetLearnerAnalytics on unmount, which is exactly the exit
 *    and sign-out path: /learner/exit lives outside this route group, so
 *    leaving learner mode tears the transport down. The queue is flushed
 *    first, so nothing already recorded is thrown away.
 */
export function LearnerAppShell({
  user,
  children,
  workspaceTheme,
  learnerSubjectsV1 = false,
}: {
  user: User;
  children: React.ReactNode;
  workspaceTheme: WorkspaceTheme;
  learnerSubjectsV1?: boolean;
}) {
  const t = useTranslations("learner");
  const tCalm = useTranslations("learner.calm");
  const tToday = useTranslations("todayTasks");
  const tShell = useTranslations("auth.shell");
  const presentation = useLearnerPresentation(user.id);
  const { dimmed: calmDimmed, setDimmed: setCalmDimmed } = useCalmDimEverything(user.id);
  const { profile: a11yProfile, renderSettings, accessSupport } = useLearnerRenderSettings(user.id);
  const photosensitive = accessSupport.photosensitive;
  const lowStimulation = calmDimmed || renderSettings.lowStimulation || photosensitive;
  const reducedMotion = Boolean(a11yProfile?.reducedMotion || lowStimulation || photosensitive);
  const sensoryVars = React.useMemo(
    () =>
      deriveWebSensoryCssVars({
        functioningLevel: presentation?.resolution?.mode,
        lowStimulation,
        reducedMotion,
        photosensitive,
      }),
    [presentation?.resolution?.mode, lowStimulation, reducedMotion, photosensitive],
  );
  const profileName =
    presentation?.learner?.status === "success"
      ? [presentation.learner.data?.firstName, presentation.learner.data?.lastName].filter(Boolean).join(" ")
      : "";
  const displayName = user.name || profileName || tShell("displayNameFallback");
  const accountInitials = initialsFrom(displayName);
  // Side nav lives on web widths and tablet landscape.
  const sideCapable = useMediaFlag("(min-width: 1100px)", true);
  // The lesson shell owns the whole frame: app navigation hides during a
  // session (Save and exit is the way out; focus protection stays intact).
  const pathname = usePathname();
  const [stageOnly, setStageOnly] = React.useState(false);
  const [reserveLink, setReserveLink] = React.useState<{ learnerId: string; href: string } | null>(null);
  // Tested on the LOGICAL path: a locale-prefixed URL ("/es/learner/stage/…") must hide
  // navigation and the language picker mid-session exactly like the unprefixed one.
  const { path: logicalPath, locale: routeLocale } = stripLocalePrefix(pathname || "/");
  const inSession = /^\/learner\/(stage|homework|studio)\//.test(logicalPath);

  React.useEffect(() => {
    configureLearnerAnalytics({ surface: "web" });
    return () => {
      // Start the flush, then tear down synchronously: the reset has to land
      // before any re-configure (React runs effect, cleanup, effect in
      // development), and nothing is lost either way because the queue is
      // persisted and restored on the next configure.
      void flushLearnerAnalytics();
      _resetLearnerAnalytics();
    };
  }, []);

  React.useEffect(() => {
    activateLessonShellAccount(user.id);
  }, [user.id]);

  React.useEffect(() => {
    if (!user.tenantId) return;
    let cancelled = false;
    const scope = { learnerId: user.id, tenantId: user.tenantId };
    const prefix = stripLocalePrefix(window.location.pathname).locale;
    const basePath = (prefix ? `/${prefix}` : "") + "/learner";
    const studioHref = `${basePath}/studio/${RESERVE_STUDIO_OCCURRENCE}`;
    const updateReadiness = async () => {
      const ready = await getCachedReserveEnvelopeFromWorker(scope);
      if (!cancelled) setReserveLink(ready ? { learnerId: scope.learnerId, href: studioHref } : null);
    };
    const refresh = async () => {
      try {
        if (!navigator.onLine) return;
        void flushWebReserveResponses(user.id).catch(() => undefined);
        const registered = await registerLessonReserveServiceWorker();
        if (!registered || cancelled) return;
        const res = await fetch(
          `/api/bff/learning/api/learning/lesson-reserve/envelopes?learnerId=${encodeURIComponent(user.id)}`,
          { credentials: "same-origin" },
        );
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          await purgeLearnerReserveInWorker(user.id);
          return;
        }
        if (!res.ok) return;
        const payload = (await res.json()) as { envelopes?: WebReserveEnvelope[] };
        if (Array.isArray(payload?.envelopes) && payload.envelopes.length > 0 && !cancelled &&
            await warmLearnerReserveShell({ ...scope, basePath }) && !cancelled) {
          await cacheReserveEnvelopesInWorker({ ...scope, envelopes: payload.envelopes });
        }
      } finally {
        if (!cancelled) await updateReadiness();
      }
    };
    const onOnline = () => {
      void refresh().catch(() => undefined);
    };
    const onOffline = () => {
      void updateReadiness().catch(() => undefined);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    onOnline();
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [routeLocale, user.id, user.tenantId]);

  const p = presentation.homePresentation({
    sideNavCapable: sideCapable,
    narrow: !sideCapable,
  });

  // BOTTOM-BAR CONTAINMENT. A sticky bottom bar floats OVER whatever content
  // happens to be in its band at the current scroll position, and no amount
  // of end-of-page padding changes that (axe target-size partiallyObscured on
  // the session chips during the 72px pre-resolution window proved it in the
  // browser). So whenever the bottom bar renders, the shell becomes a
  // fixed-height column and the content scrolls in ITS OWN box above the bar:
  // the bar owns its space and no interactive target can ever sit underneath
  // it, at any density and at any scroll position. When the side rail renders
  // instead (settled wide viewports), the page keeps normal window scrolling.
  const bottomNavVisible = p.nav === "bottom" && !inSession;

  return (
    <LearnerPresentationContext.Provider value={presentation}>
      <StageLayoutContext.Provider value={setStageOnly}>
      <div
        data-learner-shell=""
        data-low-stimulation={lowStimulation ? "true" : "false"}
        data-lowstim={lowStimulation ? "on" : "off"}
        data-photosensitive={photosensitive ? "true" : "false"}
        data-offline-learner-scope={user.tenantId ? `${user.tenantId}:${user.id}` : undefined}
        className={`${getLearnerShellThemeClasses(workspaceTheme)} font-rounded text-ink ${
          reducedMotion ? "shell-reduced-motion " : ""
        }${
          bottomNavVisible ? "flex flex-col overflow-hidden" : "min-h-screen"
        }`}
        style={{
          ...sensoryVars,
          ...(lowStimulation ? { background: "var(--lowstim-page, #F4F5F6)" } : {}),
          ...(bottomNavVisible ? { height: "100dvh" } : {}),
        } as React.CSSProperties}
      >
        <header style={stageOnly && inSession ? { display: "none" } : undefined} className="mx-auto flex w-full max-w-[1200px] flex-none items-center justify-between px-3 py-4 sm:px-8">
          <div className="flex items-center gap-3.5">
            {!bottomNavVisible && (
              <Link
                href="/learner"
                aria-label={t("stages.back")}
                className="grid size-[42px] place-items-center rounded-lg border border-subtle bg-white text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Menu className="size-5" aria-hidden />
              </Link>
            )}
            <Link href="/learner">
              <AivoLogo className="h-[30px] w-auto" />
            </Link>
          </div>
          <div className="flex items-center gap-3.5">
            {calmDimmed && !inSession ? (
              <button
                type="button"
                data-testid="shell-lowstim-undim"
                onClick={() => setCalmDimmed(false)}
                aria-pressed="true"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-subtle bg-white px-3.5 py-1.5 text-xs font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {tCalm("hub.lowStimOn")}
              </button>
            ) : null}
            <span className="hidden items-center gap-2 rounded-pill bg-teal-50 px-4 py-2 text-sm font-bold text-teal-700 sm:inline-flex">
              <ShieldCheck className="size-4" aria-hidden /> {t("safeSpace")}
            </span>
            {/* Icon-only so the header holds at 320px; the accessible name carries the current
                language. Hidden during a lesson/homework session: a locale change re-renders
                the route, and mid-assessment answers must never ride on that, the same
                contract that hides app navigation in-session. Setup keeps the full picker.

                It does NOT depend on the nav placement. The bottom bar is not a width signal:
                safe_unknown (every learner before the profile read lands) gets the bottom bar
                at EVERY width, so gating the trigger on it left desktop learners with no
                picker at all, and phones with one only behind the avatar menu. One picker,
                in the header, at every width, like every other role shell. */}
            {!inSession ? <LanguageSwitcher variant="light" compact /> : null}
            <Popover
              buttonClassName="flex items-center gap-2 rounded-pill border border-subtle bg-white py-1 pl-1 pr-3 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-[479px]:pr-1"
              buttonAriaLabel={displayName}
              button={
                <>
                  {accountInitials ? (
                    <Avatar src={user.avatarUrl} initials={accountInitials} alt="" size="xs" />
                  ) : (
                    <span className="grid size-8 place-items-center rounded-full border border-subtle bg-white text-ink">
                      <UserRound className="size-4" aria-hidden />
                    </span>
                  )}
                  <span className="hidden text-sm font-extrabold text-ink min-[480px]:inline">{displayName}</span>
                </>
              }
              className="w-[180px]"
            >
              <Link
                href="/learner/settings"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-bold text-primary hover:bg-surface"
              >
                <Settings className="size-4" aria-hidden /> {t("settings.title")}
              </Link>
              {/* Contract H3: leaving learner mode goes through the adult
                  release screen (/learner/exit), never a one-tap bypass. */}
              <Link
                href="/learner/exit"
                onClick={() => {
                  purgeBrowserTodayHints();
                  void purgeLearnerReserveInWorker(user.id).catch(() => undefined);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-bold text-orange-700 hover:bg-surface"
              >
                <LogOut className="size-4" aria-hidden /> {tShell("signOut")}
              </Link>
            </Popover>
          </div>
        </header>
        <LearnerAccessInputProvider learnerId={user.id} enabledOverride={inSession ? false : undefined}>
          <div
            className={`flex items-stretch ${
              bottomNavVisible ? "min-h-0 flex-1 overflow-y-auto" : ""
            }`}
          >
            {p.nav === "side" && !inSession && (
              <LearnerNav
                placement="side"
                showMascot={p.showMascot}
                hitTarget={presentation.density.hitTarget}
                learnerSubjectsV1={learnerSubjectsV1}
              />
            )}
            <div className="min-w-0 flex-1">
              {logicalPath === "/learner" && reserveLink?.learnerId === user.id && (
                <a
                  href={reserveLink.href}
                  data-testid="studio-offline-reserve-start"
                  className="mx-4 mb-3 inline-flex min-h-11 items-center rounded-xl border border-default bg-card px-4 text-sm font-semibold text-ink"
                >
                  {tToday("start")} · {t("home.mission.readyOffline")}
                </a>
              )}
              {children}
            </div>
          </div>
          {bottomNavVisible && (
            <LearnerNav
              placement="bottom"
              showMascot={false}
              hitTarget={presentation.density.hitTarget}
              learnerSubjectsV1={learnerSubjectsV1}
            />
          )}
        </LearnerAccessInputProvider>
      </div>
      </StageLayoutContext.Provider>
    </LearnerPresentationContext.Provider>
  );
}
