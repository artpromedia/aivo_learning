import * as React from "react";
import { getTranslations } from "next-intl/server";
import { LogOut, UserRound } from "lucide-react";
import { initialsFrom } from "@aivo/identity-display";
import type { User } from "@/lib/contracts/types";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { Avatar } from "@/components/primitives/Avatar";
import { ResponsiveNavigation, CONTENT_BOTTOM_PADDING } from "./ResponsiveNavigation";
import { SkipLink } from "./Topbar";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * Cool-canvas shell for the learner.
 *
 * The learner keeps its own visual system, but it gets the same navigation
 * contract as every other role: four labeled tabs (Home · Tutors · Homework ·
 * Calm — regulation is always one tap away) plus More, a rail on tablets and a
 * sidebar on desktop. Before this the learner web app had no navigation chrome
 * at all.
 */
export async function LearnerShell({ user, children }: { user: User; children: React.ReactNode }) {
  const t = await getTranslations();
  const displayName = user.name || t("auth.shell.displayNameFallback");
  return (
    <div data-aivo-workspace="learner" className="theme-cool flex min-h-screen bg-canvas-cool">
      <SkipLink />
      <ResponsiveNavigation
        role="learner"
        user={{ name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl }}
      />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center px-5 sm:px-8">
          <AivoLogo className="h-7 w-auto min-[834px]:hidden" />
          <div className="ms-auto flex items-center gap-3">
            {initialsFrom(displayName) || user.avatarUrl ? (
              <Avatar src={user.avatarUrl} initials={initialsFrom(displayName)} alt={displayName} size="sm" />
            ) : (
              <span className="grid size-10 place-items-center rounded-full bg-surface text-muted-strong">
                <UserRound className="size-5" aria-hidden />
              </span>
            )}
            <span className="hidden text-sm font-extrabold text-ink sm:inline">{displayName}</span>
            <SignOutForm>
              <button
                type="submit"
                aria-label={t("auth.shell.signOut")}
                className="inline-flex items-center gap-1.5 rounded-pill border border-default bg-card px-3 py-2 text-xs font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">{t("auth.shell.signOut")}</span>
              </button>
            </SignOutForm>
          </div>
        </header>
        <main id="main" className={`px-5 py-8 sm:px-8 ${CONTENT_BOTTOM_PADDING}`}>{children}</main>
      </div>
    </div>
  );
}
