"use client";

import * as React from "react";
import Link from "next/link";
import { UserCircle2, Building2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Popover } from "@/components/primitives/Popover";

/**
 * Admin account / workspace control used in the district + school overview
 * headers.
 *
 * Scope: this is a CUSTOMER (org-admin) surface. A district admin or school
 * admin is bound to exactly ONE workspace — their own tenant — so there is no
 * cross-tenant workspace switcher here. The trigger and the menu show the
 * caller's REAL workspace name (resolved from the tenant-scoped overview
 * payload), never a platform-wide tenant list.
 *
 * Historically this menu fetched `/api/admin/overview/tenants` (a platform
 * control-plane endpoint) to populate a "switch workspace" list. For a customer
 * admin that call 403s (the platform namespace rejects non-platform roles) and,
 * worse, when it didn't, it leaked every tenant's name into the menu — which is
 * how the seeded "Oakland Unified" demo tenant surfaced for unrelated districts.
 * The customer console never calls platform endpoints; the workspace name comes
 * from the caller's own scoped data.
 */
export function AdminAccountMenu({ workspaceName }: { workspaceName?: string }) {
  const t = useTranslations("admin.accountMenu");
  const name = workspaceName?.trim() || t("workspaceFallback");

  return (
    <Popover
      align="end"
      buttonAriaLabel={t("aria")}
      buttonClassName="flex items-center gap-2 rounded-[11px] border border-default bg-card px-3 py-2.5 text-[13px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      button={
        <>
          <Building2 className="size-4 text-primary" aria-hidden />
          <span className="max-w-[160px] truncate">{name}</span>
        </>
      }
      className="w-[248px]"
    >
      {({ close }) => (
        <div className="flex flex-col">
          <Link
            href="/admin/settings"
            onClick={close}
            role="menuitem"
            className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2.5 text-[13px] font-bold text-muted-strong hover:bg-surface"
          >
            <UserCircle2 className="size-4 text-primary" aria-hidden />
            {t("profile")}
          </Link>

          <div className="my-1.5 h-px bg-subtle" />

          {/* Current workspace — informational, read-only. A customer admin has
              exactly one workspace, so this shows the bound tenant rather than a
              (cross-tenant) switcher. */}
          <div className="px-2.5 pb-1 pt-0.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            {t("workspaceLabel")}
          </div>
          <div className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2">
            <Building2 className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 truncate text-[13px] font-bold text-ink">{name}</span>
          </div>
        </div>
      )}
    </Popover>
  );
}
