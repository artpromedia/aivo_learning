"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import type { PlatformNavItem } from "@/components/nav/platform-admin-nav";

/**
 * Client sidebar: active-link highlight only. Items are already permission-filtered server-side.
 * Active state uses the AIVO purple primary; hover is a subtle violet wash so the sidebar reads
 * as a calm white panel that emphasises the user's current location.
 */
export function PlatformSidebar({ items }: { items: { key: string; label: string; href: string }[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex-1 overflow-y-auto px-3 py-4">
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/platform" && pathname.startsWith(item.href + "/"));
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition",
                  active
                    ? "bg-aivo-primary text-white shadow-sm"
                    : "text-slate-700 hover:bg-aivo-primary/5 hover:text-aivo-primary-dark",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "h-1.5 w-1.5 rounded-full transition",
                    active ? "bg-white" : "bg-transparent group-hover:bg-aivo-primary/60",
                  )}
                />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Re-export the type so the server shell can pass a serialisable subset (no icons).
export type SidebarItem = Pick<PlatformNavItem, "key" | "label" | "href">;
