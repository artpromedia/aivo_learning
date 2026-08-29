"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Menu, ShieldCheck, LogOut, Settings } from "lucide-react";
import type { User } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Avatar } from "@/components/primitives/Avatar";
import { Popover } from "@/components/primitives/Popover";
import { LearnerNav } from "@/components/learner/LearnerNav";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { stripLocalePrefix } from "@/i18n/config";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { usePathname } from "next/navigation";
import {
  ageBandFromGradeBand,
  learnerHomePresentation,
  SUPPORT_PROFILE_BY_LEVEL,
  type LearnerSupportLevel,
} from "@/components/home/contract";

/**
 * Full-screen kid-app shell — Aivo redesign W1: warm canvas, registry-driven
 * side/bottom navigation with the pinned Calm control, no nav at all for the
 * Pre-Symbolic and Non-Verbal profiles (shared presentation contract). The
 * slim header stays: the adult-release exit path (contract H3) and the Safe
 * Space marker are production invariants the prototype's device frame
 * abstracts away — recorded as an intentional composition addition.
 */
export function LearnerAppShell({ user, children }: { user: User; children: React.ReactNode }) {
  const t = useTranslations("learner");
  const tShell = useTranslations("auth.shell");
  const learner = useResult(() => api.getLearner(user.id), [user.id]);
  // Side nav lives on web widths + tablet landscape (W1 §3).
  const sideCapable = useMediaFlag("(min-width: 1100px)", true);
  // W2: the lesson shell owns the whole frame — app navigation hides during
  // a session (Save & exit is the way out; focus protection stays intact).
  const pathname = usePathname();
  // Tested on the LOGICAL path: a locale-prefixed URL ("/es/learner/stage/…") must hide
  // navigation and the language picker mid-session exactly like the unprefixed one.
  const { path: logicalPath } = stripLocalePrefix(pathname || "/");
  const inSession = /^\/learner\/(stage|homework)\//.test(logicalPath);

  const level: LearnerSupportLevel =
    learner.status === "success" && learner.data ? learner.data.functioningLevel : 1;
  const presentation = learnerHomePresentation(
    SUPPORT_PROFILE_BY_LEVEL[level],
    ageBandFromGradeBand(learner.status === "success" ? learner.data?.gradeBand : undefined),
    { sideNavCapable: sideCapable, narrow: !sideCapable },
  );

  return (
    <div className="theme-cool font-rounded min-h-screen bg-[radial-gradient(ellipse_90%_50%_at_80%_-5%,#EEE9FB_0%,transparent_55%),#F8F7FD] text-ink">
      <header className="mx-auto flex max-w-[1200px] items-center justify-between px-6 py-4 sm:px-8">
        <div className="flex items-center gap-3.5">
          <Link
            href="/learner"
            aria-label={t("stages.back")}
            className="grid size-[42px] place-items-center rounded-[13px] border border-subtle bg-white text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Menu className="size-5" aria-hidden />
          </Link>
          <Link href="/learner">
            <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[30px] w-auto" />
          </Link>
        </div>
        <div className="flex items-center gap-3.5">
          <span className="hidden items-center gap-2 rounded-pill bg-teal-50 px-4 py-2 text-[13.5px] font-bold text-teal-700 sm:inline-flex">
            <ShieldCheck className="size-4" aria-hidden /> {t("safeSpace")}
          </span>
          {/* Icon-only so the header holds at 320px; the accessible name carries the current
              language. Hidden during a lesson/homework session: a locale change re-renders
              the route, and mid-assessment answers must never ride on that — the same
              contract that hides app navigation in-session. Settings keeps the full picker. */}
          {!inSession ? <LanguageSwitcher variant="light" compact /> : null}
          <Popover
            buttonClassName="flex items-center gap-2 rounded-pill border border-subtle bg-white py-1 pl-1 pr-3 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            buttonAriaLabel={user.name}
            button={
              <>
                <Avatar src={user.avatarUrl} initials={user.initials} alt="" size="xs" />
                <span className="text-sm font-extrabold text-ink">{user.name}</span>
              </>
            }
            className="w-[180px]"
          >
            <Link
              href="/learner/settings"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-bold text-primary hover:bg-surface"
            >
              <Settings className="size-4" aria-hidden /> {t("settings.title")}
            </Link>
            {/* Contract H3: leaving learner mode goes through the adult
                release screen (/learner/exit) — never a one-tap bypass. */}
            <Link
              href="/learner/exit"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-bold text-orange-700 hover:bg-surface"
            >
              <LogOut className="size-4" aria-hidden /> {tShell("signOut")}
            </Link>
          </Popover>
        </div>
      </header>
      <div className="flex items-stretch">
        {presentation.nav === "side" && !inSession && (
          <LearnerNav placement="side" showMascot={presentation.showMascot} />
        )}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {presentation.nav === "bottom" && !inSession && (
        <LearnerNav placement="bottom" showMascot={false} />
      )}
    </div>
  );
}
