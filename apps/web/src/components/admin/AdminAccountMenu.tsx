"use client";

import * as React from "react";
import Link from "next/link";
import { UserCircle2, Building2, Check, ArrowLeftRight, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type { Workspace } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Popover } from "@/components/primitives/Popover";
import { useToast } from "@/components/primitives/Toast";

/**
 * Admin account / workspace control used in the district + school overview
 * headers.
 *
 * Scope: this is a CUSTOMER (org-admin) surface. The workspace list is the
 * caller's OWN memberships — their home tenant plus any tenant where they hold
 * an active membership (`GET /api/auth/memberships`, scoped to the user). It is
 * NOT the platform-wide tenant directory (a platform-only endpoint that 403s
 * customer admins and historically leaked the seeded "Oakland Unified" tenant).
 *
 * Most admins operate exactly one organization, so the list has one entry and no
 * switcher renders. An admin with multiple memberships gets a real switcher;
 * selecting a workspace re-scopes the session server-side (the Next route mints
 * a token for the target tenant + the role held there) and re-enters `/admin`,
 * which dispatches by the new role.
 */
export function AdminAccountMenu({ workspaceName }: { workspaceName?: string }) {
  const t = useTranslations("admin.accountMenu");
  const errorText = useErrorText();
  const { toast } = useToast();
  const workspaces = useResult<Workspace[]>(() => api.getMyWorkspaces(), []);
  const list: Workspace[] = workspaces.status === "success" && workspaces.data ? workspaces.data : [];
  const [switching, setSwitching] = React.useState<string | null>(null);

  const current = list.find((w) => w.current);
  // Trigger label: the current membership's real name, else the server-provided
  // workspace name, else a generic fallback. Never a seeded demo org name.
  const name = current?.tenantName?.trim() || workspaceName?.trim() || t("workspaceFallback");
  const canSwitch = list.length > 1;

  const roleLabel = (role: string) => role.toLowerCase().replace(/_/g, " ");

  const select = async (w: Workspace) => {
    if (w.current || switching) return;
    setSwitching(w.tenantId);
    const r = await api.switchWorkspace(w.tenantId);
    if (r.status === "success") {
      // Re-enter through the role-aware admin entry so the new tenant + role
      // render from a clean server pass (role can differ per workspace).
      window.location.assign("/admin");
    } else {
      setSwitching(null);
      toast(errorText(r.error, t("switchFailed")), { tone: "error" });
    }
  };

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
      className="w-[256px]"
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

          <div className="px-2.5 pb-1 pt-0.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            {canSwitch ? (
              <span className="inline-flex items-center gap-1.5">
                <ArrowLeftRight className="size-3.5" aria-hidden /> {t("switchLabel")}
              </span>
            ) : (
              t("workspaceLabel")
            )}
          </div>

          {canSwitch ? (
            <div className="max-h-[240px] overflow-y-auto">
              {list.map((w) => {
                const active = w.current;
                const busy = switching === w.tenantId;
                return (
                  <button
                    key={w.tenantId}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    disabled={switching !== null}
                    onClick={() => select(w)}
                    className="flex w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-bold text-ink">{w.tenantName}</span>
                      <span className="block truncate text-[11px] capitalize text-muted-faint">{roleLabel(w.role)}</span>
                    </span>
                    {busy ? (
                      <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
                    ) : active ? (
                      <Check className="size-4 shrink-0 text-primary" aria-hidden />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            // Single workspace — informational, read-only (no cross-tenant switcher).
            <div className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2">
              <Building2 className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 truncate text-[13px] font-bold text-ink">{name}</span>
            </div>
          )}
        </div>
      )}
    </Popover>
  );
}
