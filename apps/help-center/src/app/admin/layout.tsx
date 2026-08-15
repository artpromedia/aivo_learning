import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert, FileText, LayoutDashboard, BarChart3, Plus, Inbox } from "lucide-react";
import { getSession, canManageHelp } from "@/lib/auth";
import { helpPermissionsFor } from "@/lib/admin/permissions";
import { SIGNIN_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Help Center Admin",
  robots: { index: false, follow: false },
};

/** Admin area: gated to content-management roles. Public/unauthorized users see
 *  an access-required state, never the content tools. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  if (!canManageHelp(session)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FBFAFE] p-6">
        <div className="max-w-md rounded-[18px] border border-[#EFEAF8] bg-white p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-[#FEF2F2]"><ShieldAlert className="size-7 text-error" aria-hidden /></div>
          <h1 className="font-heading text-xl font-bold text-[#1C1733]">Authorization required</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[#5B5470]">
            The help-center admin is limited to platform administrators, support content editors, and marketing content editors.
          </p>
          {session ? (
            <p className="mt-3 text-[13px] text-[#6B6485]">Signed in as <strong>{session.role}</strong> — this role doesn't have content-management access.</p>
          ) : (
            <a href={SIGNIN_URL} className="mt-5 inline-block rounded-pill bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-white shadow-purple">Sign in</a>
          )}
        </div>
      </div>
    );
  }

  const perms = helpPermissionsFor(session!.role);
  const nav = [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
    { href: "/admin/articles", label: "Articles", icon: FileText },
    { href: "/admin/reports", label: "Reports", icon: BarChart3 },
    // Requester data is triage-only: hidden from content editors without the permission.
    ...(perms.includes("help.support.read") ? [{ href: "/admin/requests", label: "Requests", icon: Inbox }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#FBFAFE] text-[#1C1733]">
      <header className="border-b border-[#ECE7F6] bg-white">
        <div className="mx-auto flex h-[60px] max-w-[1200px] items-center gap-4 px-6">
          <Link href="/admin" className="flex items-center gap-2">
            <img src="/assets/aivo-logo-purple.png" alt="AIVO" className="h-7 w-auto" />
            <span className="text-[15px] font-bold text-[#5B5470]">Help Admin</span>
          </Link>
          <nav aria-label="Admin" className="ms-4 flex items-center gap-1">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-sm font-bold text-[#5B5470] hover:bg-[#F3EEFE] hover:text-primary">
                <n.icon className="size-4" aria-hidden /> {n.label}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-3">
            {perms.includes("help.article.create") ? (
              <Link href="/admin/articles/new" className="inline-flex items-center gap-1.5 rounded-pill bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-purple">
                <Plus className="size-4" aria-hidden /> New draft
              </Link>
            ) : null}
            <span className="hidden text-[13px] font-semibold text-[#6B6485] sm:inline">{session!.role}</span>
            <Link href="/" className="text-[13px] font-bold text-[#5B5470] hover:text-primary">View site</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1200px] px-6 py-8">{children}</main>
    </div>
  );
}
