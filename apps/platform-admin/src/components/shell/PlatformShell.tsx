import type { ReactNode } from "react";
import Link from "next/link";
import { InternalUseBanner } from "./InternalUseBanner";
import { PlatformSidebar } from "./PlatformSidebar";
import { PLATFORM_NAV, navForPermissions } from "@/components/nav/platform-admin-nav";
import { can, type PlatformActor } from "@/lib/auth/rbac";
import type { PlatformUser } from "@/lib/auth/session";

/**
 * Server shell. Nav items are filtered to the actor's permissions BEFORE render
 * and stripped to a serialisable subset (no React/Lucide icons cross the
 * server\u2192client boundary), so the browser never receives entries the operator
 * cannot use.
 *
 * Visual treatment follows the AIVO Learning Design System: white app shell on
 * a slate-50 background, generously rounded surfaces, AIVO purple primary,
 * Fredoka for the brand wordmark / headings. The red InternalUseBanner is kept
 * (and pinned to the very top) so the control-plane warning remains
 * unmistakable.
 */
export function PlatformShell({
  user,
  actor,
  children,
}: {
  user: PlatformUser;
  actor: PlatformActor;
  children: ReactNode;
}) {
  const items = navForPermissions(PLATFORM_NAV, (p) => can(actor, p)).map((i) => ({
    key: i.key,
    label: i.label,
    href: i.href,
  }));

  const initials = (user.name || user.email || "?")
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen bg-aivo-surface text-ink">
      <InternalUseBanner />
      <div className="flex">
        <aside className="sticky top-0 flex h-screen w-72 shrink-0 flex-col border-r border-plane-200 bg-white">
          {/* Brand block \u2014 subtle AIVO purple wash + Fredoka wordmark. */}
          <div className="border-b border-plane-200 bg-gradient-to-br from-aivo-primary/8 via-white to-white px-5 py-5">
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-aivo-primary text-sm font-bold text-white shadow-purple"
              >
                A
              </span>
              <div>
                <div className="font-heading text-base font-semibold leading-tight text-ink">
                  AIVO Platform
                </div>
                <div className="text-[11px] uppercase tracking-wider text-slate-500">
                  Internal control plane
                </div>
              </div>
            </div>
          </div>

          <PlatformSidebar items={items} />

          {/* Operator card \u2014 avatar + name + role + sign out. */}
          <div className="mt-auto border-t border-plane-200 p-4">
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-aivo-primary/10 text-xs font-semibold text-aivo-primary-dark"
              >
                {initials || "?"}
              </span>
              <div className="min-w-0 text-xs">
                <div className="truncate font-semibold text-ink">{user.name}</div>
                <div className="truncate text-slate-500">{user.email}</div>
                <div className="mt-0.5 inline-flex items-center rounded-full bg-plane-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-plane-700">
                  {user.role}
                </div>
              </div>
            </div>
            <Link
              href="/api/auth/logout"
              prefetch={false}
              className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-plane-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-aivo-primary/40 hover:bg-aivo-primary/5 hover:text-aivo-primary-dark"
            >
              Sign out
            </Link>
          </div>
        </aside>

        <main className="min-h-screen flex-1 px-10 py-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
