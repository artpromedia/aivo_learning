"use client";

import * as React from "react";
import Link from "next/link";
import { UserCircle2, ArrowLeftRight, Check, Building2 } from "lucide-react";
import type { AdminTenant } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Popover } from "@/components/primitives/Popover";
import { useToast } from "@/components/primitives/Toast";

/**
 * Admin account / workspace control used in the overview headers.
 * - "Your profile" navigates to the admin settings/account page.
 * - "Switch workspace" lists the available tenant workspaces; selecting one
 *   sets the current-workspace state shown in the trigger + a success toast.
 */
export function AdminAccountMenu({ defaultWorkspace }: { defaultWorkspace?: string }) {
  const { toast } = useToast();
  const tenants = useResult(() => api.listTenants(), []);
  const list: AdminTenant[] = tenants.data ?? [];
  const [current, setCurrent] = React.useState<string | undefined>(defaultWorkspace);

  // Resolve the workspace shown in the trigger: explicit selection → default → first tenant.
  const currentName = current ?? defaultWorkspace ?? list[0]?.name ?? "Workspace";

  const select = (ws: AdminTenant) => {
    if (ws.name === currentName) return;
    setCurrent(ws.name);
    toast(`Switched to ${ws.name}`, { tone: "success" });
  };

  return (
    <Popover
      align="end"
      buttonAriaLabel="Account and workspace menu"
      buttonClassName="flex items-center gap-2 rounded-[11px] border border-default bg-card px-3 py-2.5 text-[13px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      button={
        <>
          <Building2 className="size-4 text-primary" aria-hidden />
          <span className="max-w-[140px] truncate">{currentName}</span>
        </>
      }
      className="w-[244px]"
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
            Your profile
          </Link>

          <div className="my-1.5 h-px bg-subtle" />

          <div className="px-2.5 pb-1 pt-0.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            <span className="inline-flex items-center gap-1.5"><ArrowLeftRight className="size-3.5" aria-hidden /> Switch workspace</span>
          </div>
          <div className="max-h-[220px] overflow-y-auto">
            {list.map((ws) => {
              const active = ws.name === currentName;
              return (
                <button
                  key={ws.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => { select(ws); close(); }}
                  className="flex w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left hover:bg-surface"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-bold text-ink">{ws.name}</span>
                    <span className="block truncate text-[11px] text-muted-faint">{ws.type} · {ws.learners}</span>
                  </span>
                  {active && <Check className={cn("size-4 shrink-0 text-primary")} aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Popover>
  );
}
