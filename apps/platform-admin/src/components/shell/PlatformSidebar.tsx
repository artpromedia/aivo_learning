"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import type { PlatformNavItem } from "@/components/nav/platform-admin-nav";

/** Client sidebar: active-link highlight only. Items are already permission-filtered server-side. */
export function PlatformSidebar({ items }: { items: { key: string; label: string; href: string }[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((item) => {
        const active = pathname === item.href || (item.href !== "/platform" && pathname.startsWith(item.href + "/"));
        return (
          <Link
            key={item.key}
            href={item.href}
            className={cn(
              "rounded-lg px-3 py-2 text-sm transition",
              active ? "bg-plane-600 text-white" : "text-plane-100 hover:bg-plane-700/60",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

// Re-export the type so the server shell can pass a serialisable subset (no icons).
export type SidebarItem = Pick<PlatformNavItem, "key" | "label" | "href">;
