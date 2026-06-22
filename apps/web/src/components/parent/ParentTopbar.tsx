"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname } from "next/navigation";
import { Bell, ChevronDown, Check, Sun, Globe, User as UserIcon, Settings, Accessibility, LogOut, UserPlus, Users } from "lucide-react";
import type { User } from "@/lib/contracts/types";
import { signOutAction } from "@/lib/auth/actions";
import { Popover } from "@/components/primitives/Popover";
import { Avatar } from "@/components/primitives/Avatar";
import { cn } from "@/lib/cn";
import { locales, localeNames, localePath, stripLocalePrefix, LOCALE_COOKIE, type Locale } from "@/i18n/config";
import { useParentLearners } from "./ParentLearnerContext";

const menuItem =
  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const menuHeader =
  "px-2.5 pb-2 pt-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-muted-faint";
const iconBtn =
  "grid size-10 place-items-center rounded-full border border-default bg-card text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

export function ParentTopbar({ user }: { user: User }) {
  const t = useTranslations("parent.shell");
  const { learners, activeLearner, setActiveLearnerId } = useParentLearners();
  const [sensory, setSensory] = React.useState("calm");
  const activeLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const sensoryOptions = [
    { id: "calm", label: t("sensoryOptions.calm") },
    { id: "standard", label: t("sensoryOptions.standard") },
    { id: "focus", label: t("sensoryOptions.focus") },
  ];
  // Switch the whole app to the chosen locale: pin the cookie, then navigate to the
  // "/<locale>" URL (middleware rewrites it back to the unprefixed route in-language).
  function chooseLocale(l: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    if (l === activeLocale) return;
    const { path: logical } = stripLocalePrefix(pathname || "/");
    router.push(localePath(l, logical));
  }

  return (
    <header className="sticky top-0 z-40 border-b border-default bg-canvas/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-4 px-5 sm:px-6">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[34px] w-auto" />
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {/* Learner switcher */}
          <Popover
            align="start"
            buttonClassName="flex items-center gap-2 rounded-pill border border-default bg-card py-1 pl-1 pr-2.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            buttonAriaLabel={t("switchLearner")}
            button={
              <>
                <Avatar
                  src={activeLearner?.avatarUrl}
                  initials={activeLearner?.firstName?.slice(0, 1)}
                  alt=""
                  size="xs"
                />
                <span className="text-[13.5px] font-extrabold text-ink">
                  {activeLearner?.firstName ?? "—"}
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
                    <Avatar src={l.avatarUrl} initials={l.firstName.slice(0, 1)} alt="" size="xs" />
                    <span className="flex-1">{l.firstName} {l.lastName}</span>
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
            <span className="absolute -right-0.5 -top-0.5 grid size-[17px] place-items-center rounded-full border-2 border-canvas bg-pink-500 text-[10px] font-extrabold text-white">
              2
            </span>
          </Link>

          {/* Sensory mode */}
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
                      setSensory(o.id);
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

          {/* Language */}
          <Popover
            buttonClassName="flex h-10 items-center gap-1.5 rounded-pill border border-default bg-card px-3 text-[13px] font-bold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            buttonAriaLabel={t("language")}
            button={
              <>
                <Globe className="size-4" aria-hidden />
                {activeLocale.toUpperCase()}
              </>
            }
            className="max-h-[60vh] w-[200px] overflow-auto"
          >
            {({ close }) => (
              <>
                <div className={menuHeader}>{t("language")}</div>
                {locales.map((l) => (
                  <button
                    key={l}
                    role="menuitemradio"
                    aria-checked={l === activeLocale}
                    className={menuItem}
                    onClick={() => {
                      chooseLocale(l);
                      close();
                    }}
                  >
                    <span className="w-6 text-[11px] font-extrabold uppercase text-muted-faint">{l}</span>
                    <span className="flex-1">{localeNames[l]}</span>
                    {l === activeLocale && <Check className="size-4 text-primary" aria-hidden />}
                  </button>
                ))}
              </>
            )}
          </Popover>

          {/* User menu */}
          <Popover
            buttonClassName="flex items-center gap-2.5 rounded-pill p-0.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            buttonAriaLabel={user.name}
            button={
              <>
                <div className="mr-0.5 hidden text-right leading-tight sm:block">
                  <div className="text-[13.5px] font-extrabold text-ink">{user.name}</div>
                  <div className="text-[11px] text-muted">{t("roleLabel")}</div>
                </div>
                <Avatar initials={user.initials} alt="" size="sm" background="var(--aivo-success)" />
              </>
            }
            className="w-[230px]"
          >
            {({ close }) => (
              <>
                <div className="mb-1.5 flex items-center gap-2.5 border-b border-subtle px-2 pb-2.5 pt-1">
                  <Avatar initials={user.initials} alt="" size="sm" background="var(--aivo-success)" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-extrabold text-ink">{user.name}</div>
                    <div className="truncate text-[11.5px] text-muted">{user.email}</div>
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
                <Link href="/parent/settings" className={menuItem} onClick={close}>
                  <Accessibility className="size-4 text-primary" aria-hidden />
                  {t("accessibility")}
                </Link>
                <div className="my-1.5 border-t border-subtle" />
                <form action={signOutAction}>
                  <button type="submit" className={cn(menuItem, "text-orange-700")}>
                    <LogOut className="size-4" aria-hidden />
                    {t("signOut")}
                  </button>
                </form>
              </>
            )}
          </Popover>
        </div>
      </div>
    </header>
  );
}
