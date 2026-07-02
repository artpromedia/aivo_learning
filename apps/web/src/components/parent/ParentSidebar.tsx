"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { User } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { signOutAction } from "@/lib/auth/actions";
import { Avatar } from "@/components/primitives/Avatar";
import { cn } from "@/lib/cn";
import { NAV } from "@/components/shell/nav-config";
import { useParentLearners } from "./ParentLearnerContext";

export function ParentSidebar({ user }: { user: User }) {
  const t = useTranslations();
  const ts = useTranslations("parent.shell");
  const pathname = usePathname();
  const { activeLearner } = useParentLearners();
  // Real unread-message count (sum across the parent's threads) — the badge
  // renders only when something is actually unread.
  const convos = useResult(() => api.listConversations(), []);
  const unread = (convos.data ?? []).reduce((n, c) => n + (c.unread ?? 0), 0);

  return (
    <aside className="sticky top-[88px] hidden h-fit rounded-[18px] border border-default bg-card p-4 shadow-card lg:block">
      <div className="px-2.5 pb-2.5 pt-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-faint">
        {ts("familyWorkspace")}
      </div>
      <nav className="flex flex-col gap-0.5" aria-label="Family workspace">
        {NAV.parent.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          const isMessages = item.href === "/parent/messages";
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                active
                  ? "bg-primary/10 font-extrabold text-primary"
                  : "font-bold text-muted-strong hover:bg-surface hover:text-ink",
              )}
            >
              <Icon className="size-[18px] shrink-0" aria-hidden />
              <span className="flex-1">{t(item.key)}</span>
              {isMessages && unread > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-pink-500 px-1.5 text-[11px] font-extrabold text-white">
                  {unread}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 border-t border-subtle pt-3.5">
        <div className="flex items-center gap-2.5 px-1.5">
          <Avatar initials={user.initials} alt="" size="sm" background="var(--aivo-success)" />
          <div className="min-w-0">
            <div className="truncate text-[13.5px] font-extrabold text-ink">{user.name}</div>
            <div className="truncate text-[11.5px] text-muted">{user.email}</div>
          </div>
        </div>
        <div className="mt-2 flex flex-col">
          <a
            href="https://help.aivolearning.com"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg px-2 py-1.5 text-left text-[12.5px] font-bold text-muted-strong hover:bg-surface"
          >
            {ts("getSupport")}
          </a>
          <Link
            href="/parent/settings?tab=accessibility"
            className="rounded-lg px-2 py-1.5 text-left text-[12.5px] font-bold text-muted-strong hover:bg-surface"
          >
            {ts("accessibilitySettings")}
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full rounded-lg px-2 py-1.5 text-left text-[12.5px] font-bold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {ts("signOut")}
            </button>
          </form>
        </div>
      </div>

      <div className="mt-3.5 overflow-hidden rounded-2xl bg-gradient-to-b from-[#F4F0FE] to-[#EDE7FB] px-3.5 pt-3.5 text-center">
        <div className="font-heading text-sm font-bold text-slate-900">{ts("encourageTitle")}</div>
        <p className="mt-1 text-xs leading-snug text-slate-500">
          {ts("encourageBody", { learner: activeLearner?.firstName ?? "your learner" })}
        </p>
        <img src="/assets/mascot-sit.png" alt="" className="mx-auto -mb-1 mt-1 h-auto w-[110px]" aria-hidden />
      </div>
    </aside>
  );
}
