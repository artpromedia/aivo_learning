"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { Role } from "@/lib/contracts/types";
import { navItemsForRole, type NavGroup } from "./nav-config";

/**
 * Flat desktop sidebar for the ADMIN consoles.
 *
 * The four product roles (parent/caregiver/teacher/therapist) navigate through
 * `ResponsiveNavigation`, which is registry-driven and works at every
 * breakpoint. Admin keeps this list: its items are split by role rather than by
 * section, and the consoles have no phone or tablet counterpart to collapse to.
 */
export function Sidebar({ navGroup, role }: { navGroup: NavGroup; role: Role }) {
  const t = useTranslations();
  const pathname = usePathname();
  const items = navItemsForRole(navGroup, role);

  return (
    <aside className="hidden w-[256px] shrink-0 flex-col border-r border-default bg-card lg:flex">
      <div className="flex h-16 items-center px-6">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-7 w-auto" />
      </div>
      <nav className="flex-1 space-y-1 px-3 py-2" aria-label="Primary">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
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
              {t(item.key)}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
