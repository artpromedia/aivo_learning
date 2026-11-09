"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Bell, ChevronDown, Check, Sun, User as UserIcon, Settings, Accessibility, LogOut, UserPlus, Users } from "lucide-react";
import { initialsFrom } from "@aivo/identity-display";
import type { User } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { Popover } from "@/components/primitives/Popover";
import { Avatar } from "@/components/primitives/Avatar";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { applySensory, readSensory, SENSORY_MODES, type SensoryMode } from "@/lib/sensory";
import { cn } from "@/lib/cn";
import { useParentLearners } from "./ParentLearnerContext";
import { AivoLogo } from "@/components/brand/AivoLogo";

const menuItem =
  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const menuHeader =
  "px-2.5 pb-2 pt-1.5 text-xs font-extrabold uppercase tracking-[0.06em] text-muted-faint";
const iconBtn =
  "grid size-10 place-items-center rounded-full border border-default bg-card text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function learnerDisplayName(learner: { firstName: string; lastName?: string | null }) {
  return [learner.firstName, learner.lastName]
    .filter((part) => part && part.trim() !== "—")
    .join(" ")
    .trim();
}

export function ParentTopbar({ user }: { user: User }) {
  const t = useTranslations("parent.shell");
  const auth = useTranslations();
  const displayName = user.name || auth("auth.shell.displayNameFallback");
  const accountInitials = initialsFrom(displayName);
  const { learners, activeLearner, setActiveLearnerId } = useParentLearners();
  const activeLearnerName = activeLearner ? learnerDisplayName(activeLearner) : "";
  const activeLearnerInitials = initialsFrom(activeLearnerName);
  const [sensory, setSensory] = React.useState<SensoryMode>("calm");

  // Reflect the mode the FOUC guard already applied to <html>, then keep it in sync.
  React.useEffect(() => setSensory(readSensory()), []);
  const chooseSensory = (m: SensoryMode) => { applySensory(m); setSensory(m); };

  const sensoryOptions = SENSORY_MODES.map((id) => ({ id, label: t(`sensoryOptions.${id}`) }));

  // Real unread-notification count for the bell badge (hidden when zero).
  const notifications = useResult(() => api.listNotifications(), []);
  const unreadNotifications = (notifications.data ?? []).filter((n) => !n.read).length;

  return (
    <header className="sticky top-0 z-40 border-b border-default bg-card">
      {/* Same container as <main> (left-anchored, max-w-[1200px], same gutters)
          so the right-side controls align with the content/rail edge below
          instead of floating to the viewport edge. */}
      <div className="flex h-16 w-full max-w-[1200px] items-center gap-2 px-3 sm:gap-4 sm:px-6">
        <AivoLogo className="h-7 w-auto shrink-0 sm:h-[34px] min-[834px]:hidden" />
        <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-3">
          {/* Learner switcher */}
          <Popover
            align="start"
            buttonClassName="flex items-center gap-2 rounded-pill border border-default bg-card py-1 pl-1 pr-2.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            buttonAriaLabel={t("switchLearner")}
            button={
              <>
                {activeLearner && (activeLearnerInitials || activeLearner.avatarUrl) ? (
                  <Avatar
                    src={activeLearner.avatarUrl}
                    initials={activeLearnerInitials}
                    alt=""
                    size="xs"
                  />
                ) : (
                  <span className="grid size-8 place-items-center rounded-full bg-surface text-muted-strong">
                    <UserIcon className="size-4" aria-hidden />
                  </span>
                )}
                <span className="hidden max-w-[7rem] truncate text-sm font-extrabold text-ink min-[400px]:inline">
                  {activeLearnerName || t("switchLearner")}
                </span>
                <ChevronDown className="size-3.5 text-muted-faint" aria-hidden />
              </>
            }
            className="w-[236px]"
          >
            {({ close }) => (
              <>
                <div className={menuHeader}>{t("switchLearner")}</div>
                {learners.map((l) => (
                  <button
                    key={l.id}
                    role="menuitem"
                    className={menuItem}
                    onClick={() => {
                      setActiveLearnerId(l.id);
                      close();
                    }}
                  >
                    {initialsFrom(learnerDisplayName(l)) || l.avatarUrl ? (
                      <Avatar
                        src={l.avatarUrl}
                        initials={initialsFrom(learnerDisplayName(l))}
                        alt=""
                        size="xs"
                      />
                    ) : (
                      <span className="grid size-8 place-items-center rounded-full bg-surface text-muted-strong">
                        <UserIcon className="size-4" aria-hidden />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      {learnerDisplayName(l) || t("switchLearner")}
                    </span>
                    {activeLearner?.id === l.id && <Check className="size-4 text-primary" aria-hidden />}
                  </button>
                ))}
                <div className="my-1.5 border-t border-subtle" />
                <Link href="/parent/learners" className={menuItem} onClick={close}>
                  <Users className="size-4 text-primary" aria-hidden />
                  {t("manageLearners")}
                </Link>
                <Link href="/onboarding/learner/new" className={cn(menuItem, "text-primary")} onClick={close}>
                  <UserPlus className="size-4" aria-hidden />
                  {t("addLearner")}
                </Link>
              </>
            )}
          </Popover>

          {/* Notifications */}
          <Link href="/parent/notifications" aria-label={t("notifications")} className={cn(iconBtn, "relative")}>
            <Bell className="size-[18px]" aria-hidden />
            {unreadNotifications > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid size-[17px] place-items-center rounded-full border-2 border-canvas bg-pink-500 text-xs font-extrabold text-white">
                {unreadNotifications}
              </span>
            )}
          </Link>

          {/* The direct sensory control moves into the profile menu below 360px. */}
          <div className="hidden min-[360px]:block">
            <Popover
              buttonClassName={iconBtn}
              buttonAriaLabel={t("sensoryMode")}
              button={<Sun className="size-[18px]" aria-hidden />}
              className="w-[200px]"
            >
              {({ close }) => (
                <>
                  <div className={menuHeader}>{t("sensoryMode")}</div>
                  {sensoryOptions.map((o) => (
                    <button
                      key={o.id}
                      role="menuitemradio"
                      aria-checked={sensory === o.id}
                      className={menuItem}
                      onClick={() => {
                        chooseSensory(o.id);
                        close();
                      }}
                    >
                      <span className="flex-1">{o.label}</span>
                      {sensory === o.id && <Check className="size-4 text-primary" aria-hidden />}
                    </button>
                  ))}
                </>
              )}
            </Popover>
          </div>

          {/* Language */}
          <LanguageSwitcher variant="light" compact="belowSm" />

          {/* User menu */}
          <Popover
            buttonClassName="flex items-center gap-2.5 rounded-pill p-0.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            buttonAriaLabel={displayName}
            button={
              <>
                <div className="mr-0.5 hidden text-right leading-tight sm:block">
                  <div className="text-sm font-extrabold text-ink">{displayName}</div>
                </div>
                {accountInitials ? (
                  <Avatar initials={accountInitials} alt="" size="sm" background="var(--aivo-success)" />
                ) : (
                  <span className="grid size-10 place-items-center rounded-full bg-surface text-muted-strong">
                    <UserIcon className="size-5" aria-hidden />
                  </span>
                )}
              </>
            }
            className="w-[230px]"
          >
            {({ close }) => (
              <>
                <div className="mb-1.5 flex items-center gap-2.5 border-b border-subtle px-2 pb-2.5 pt-1">
                  {accountInitials ? (
                    <Avatar initials={accountInitials} alt="" size="sm" background="var(--aivo-success)" />
                  ) : (
                    <span className="grid size-10 place-items-center rounded-full bg-surface text-muted-strong">
                      <UserIcon className="size-5" aria-hidden />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-ink">{displayName}</div>
                    <div className="truncate text-xs text-muted">{user.email}</div>
                    <div className="text-xs text-muted">{t("roleLabel")}</div>
                  </div>
                </div>
                <Link href="/parent/settings" className={menuItem} onClick={close}>
                  <UserIcon className="size-4 text-primary" aria-hidden />
                  {t("profile")}
                </Link>
                <Link href="/parent/settings" className={menuItem} onClick={close}>
                  <Settings className="size-4 text-primary" aria-hidden />
                  {t("settings")}
                </Link>
                <Link href="/parent/settings?tab=accessibility" className={menuItem} onClick={close}>
                  <Accessibility className="size-4 text-primary" aria-hidden />
                  {t("accessibility")}
                </Link>
                <div className="min-[360px]:hidden">
                  <div className="my-1.5 border-t border-subtle" />
                  <div className={menuHeader}>{t("sensoryMode")}</div>
                  {sensoryOptions.map((o) => (
                    <button
                      key={o.id}
                      role="menuitemradio"
                      aria-checked={sensory === o.id}
                      className={menuItem}
                      onClick={() => {
                        chooseSensory(o.id);
                        close();
                      }}
                    >
                      <span className="flex-1">{o.label}</span>
                      {sensory === o.id && <Check className="size-4 text-primary" aria-hidden />}
                    </button>
                  ))}
                </div>
                <div className="my-1.5 border-t border-subtle" />
                <SignOutForm>
                  <button type="submit" className={cn(menuItem, "text-orange-700")}>
                    <LogOut className="size-4" aria-hidden />
                    {t("signOut")}
                  </button>
                </SignOutForm>
              </>
            )}
          </Popover>
        </div>
      </div>
    </header>
  );
}
