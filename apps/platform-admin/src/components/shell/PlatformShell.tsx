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
 * server→client boundary), so the browser never receives entries the operator
 * cannot use.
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

  return (
    <div className="min-h-screen bg-plane-50 text-ink">
      <InternalUseBanner />
      <div className="flex">
        <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col bg-plane-900 text-white">
          <div className="px-4 py-4">
            <div className="text-sm font-semibold">AIVO Platform Admin</div>
            <div className="text-xs text-plane-100/70">Internal control plane</div>
          </div>
          <PlatformSidebar items={items} />
          <div className="mt-auto border-t border-plane-700/60 p-4 text-xs text-plane-100/80">
            <div className="font-medium text-white">{user.name}</div>
            <div className="truncate">{user.email}</div>
            <div className="mt-1 uppercase tracking-wide text-plane-100/60">{user.role}</div>
            <Link
              href="/api/auth/logout"
              prefetch={false}
              className="mt-3 inline-block text-plane-100 underline"
            >
              Sign out
            </Link>
          </div>
        </aside>
        <main className="min-h-screen flex-1 px-8 py-6">{children}</main>
      </div>
    </div>
  );
}
