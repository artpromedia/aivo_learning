"use client";

/**
 * Workspace scope switcher (Round 2). Backed by the REAL membership model:
 * GET /api/auth/memberships (home tenant + active tenant_memberships rows)
 * and POST /api/auth/switch-workspace, which re-authorizes SERVER-SIDE and
 * re-mints the session against the target tenant — the browser never holds
 * a token. Renders NOTHING unless the account really has ≥2 workspaces
 * (no vaporware dropdown for single-workspace admins). After a switch the
 * whole app reloads through the role-dispatching /admin entry so every
 * server component re-reads the NEW verified session.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Building2, Check, ChevronDown } from "lucide-react";
import * as api from "@/lib/api";
import type { Workspace } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";

export function AdminScopeSwitcher({ compactBelowMd = false }: { compactBelowMd?: boolean }) {
  const t = useTranslations("admin.scopeSwitcher");
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);

  const res = useResult<Workspace[]>(() => api.getMyWorkspaces(), []);
  const workspaces = res.status === "success" ? res.data ?? [] : [];
  const current = workspaces.find((w) => w.current) ?? null;

  React.useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // A single-workspace account has no scope to switch — render nothing.
  if (workspaces.length < 2) return null;

  const select = async (workspace: Workspace) => {
    if (workspace.current || busy) return;
    setBusy(true);
    const result = await api.switchWorkspace(workspace.tenantId);
    if (result.status === "success") {
      // Full reload through /admin: the server session now carries the new
      // tenant + role, and the role dispatcher lands the right console.
      window.location.assign("/admin");
      return;
    }
    setBusy(false);
    toast(t("switchFailed"), { tone: "error" });
  };

  return (
    // On phones the sticky header anchors the list. Aligning its end to
    // the icon near the start of the row would put options off screen.
    <div ref={rootRef} data-topbar-scope={compactBelowMd || undefined}
      className={compactBelowMd ? "max-md:shrink-0 md:relative" : "relative"}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={busy}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("label")}
        className={cn(
          "inline-flex max-w-[14rem] items-center gap-1.5 rounded-pill border border-default bg-card px-3 py-2 text-xs font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60",
          compactBelowMd && "max-md:size-12 max-md:justify-center max-md:p-0",
        )}
      >
        <Building2 className="size-4 shrink-0" aria-hidden />
        <span className={cn("truncate", compactBelowMd && "max-md:hidden")}>{current?.tenantName ?? t("label")}</span>
        <ChevronDown className={cn("size-3.5 shrink-0", compactBelowMd && "max-md:hidden")} aria-hidden />
      </button>
      {open ? (
        <ul
          role="listbox"
          aria-label={t("label")}
          className={cn(
            "absolute end-0 top-11 z-[100] w-[min(92vw,18rem)] rounded-card border border-default bg-card p-1.5 shadow-card",
            compactBelowMd && "max-md:top-full max-md:end-3 max-md:max-h-[calc(100dvh-4rem)] max-md:overflow-y-auto",
          )}
        >
          {workspaces.map((workspace) => (
            <li key={workspace.tenantId} role="option" aria-selected={workspace.current}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void select(workspace)}
                className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-sm hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60 ${
                  workspace.current ? "font-extrabold text-primary" : "font-semibold text-ink"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{workspace.tenantName}</span>
                  <span className="block text-xs font-medium text-muted">{workspace.role}</span>
                </span>
                {workspace.current ? <Check className="size-4 shrink-0" aria-hidden /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
