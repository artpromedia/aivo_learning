"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LogIn } from "lucide-react";
import type { AdminTeamMember, AdminRoleCard } from "@/lib/api/fixtures";
import type { AdminUser } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { impersonateAction } from "@/lib/auth/actions";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const ROLE_TONE: Record<string, string> = {
  superAdmin: "bg-primary/10 text-primary-dark", sales: "bg-teal-50 text-teal-700",
  support: "bg-sky-50 text-sky-700", finance: "bg-amber-50 text-amber-700", devops: "bg-indigo-50 text-indigo-600",
  parent: "bg-emerald-50 text-emerald-700", teacher: "bg-teal-50 text-teal-700", therapist: "bg-pink-50 text-pink-700",
  caregiver: "bg-amber-50 text-amber-700", district_admin: "bg-primary/10 text-primary-dark", school_admin: "bg-indigo-50 text-indigo-600",
};
const STATUS_TONE: Record<string, string> = { active: "bg-emerald-50 text-emerald-600", invited: "bg-amber-50 text-amber-700", suspended: "bg-red-50 text-error" };

/**
 * Map a platform-team member to a real mock-session user id so "Log in as" actually swaps the
 * session cookie (impersonateAction no-ops on unknown ids). Platform staff become the platform
 * admin session; any future role rows fall back to their natural mock identity.
 */
const TEAM_IMPERSONATE_ID: Record<string, string> = {
  superAdmin: "admin-root", sales: "admin-root", support: "admin-root", finance: "admin-root", devops: "admin-root",
  district_admin: "dist-okafor", school_admin: "school-lee", teacher: "ms-johnson", therapist: "david-reyes",
  parent: "sarah", caregiver: "grandma-lee",
};

export function PlatformUsers() {
  const t = useTranslations("admin.users");
  const trole = useTranslations("admin.roles");
  const tstatus = useTranslations("admin.status");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");

  const roleCards = useResult(() => api.listRoleCards(), []);
  const team = useResult(() => api.listAdminTeam(), []);
  const users = useResult(() => api.listAdminUsers(), []);

  // null = closed; "" = generic "Invite admin"; otherwise the pre-selected role id from a role card.
  const [inviteRole, setInviteRole] = React.useState<string | null>(null);

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("sub")}</p>

      {/* RBAC role cards */}
      <div className="font-heading text-[17px] font-bold text-ink">{t("rbacTitle")}</div>
      <p className="mb-3.5 text-[13px] text-muted-faint">{t("rbacSub")}</p>
      {roleCards.status === "success" && (
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {roleCards.data!.map((r: AdminRoleCard) => (
            <button key={r.id} type="button" onClick={() => setInviteRole(r.id)} className="rounded-[16px] border border-default bg-card p-[18px] text-left shadow-card hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <div className="mb-2 flex items-center gap-2.5">
                <span className="size-2.5 rounded-sm" style={{ background: r.color }} />
                <span className="font-heading text-[15.5px] font-bold text-ink">{r.name}</span>
                <span className="ml-auto text-[11.5px] font-bold text-muted-faint">{r.count}</span>
              </div>
              <div className="text-[12.5px] leading-relaxed text-muted-strong">{r.perms}</div>
            </button>
          ))}
        </div>
      )}
      <div className="mb-6 mt-3.5 flex justify-end">
        <button type="button" onClick={() => setInviteRole("")} className="rounded-[11px] bg-primary px-4 py-2.5 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("inviteAdmin")}</button>
      </div>

      {/* platform team */}
      <div className="mb-3 font-heading text-[17px] font-bold text-ink">{t("teamTitle")}</div>
      <div className="mb-6 overflow-hidden rounded-[18px] border border-default bg-card">
        <div className="grid grid-cols-[2fr_1.3fr_1fr_1fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
          <span>{tcol("admin")}</span><span>{tcol("role")}</span><span>{tcol("status")}</span><span />
        </div>
        {team.status === "loading" && <div className="p-4"><Loading label={tc("states.loading")} card={false} /></div>}
        {team.status === "error" && <div className="p-4"><ErrorState title={t("errorTitle")} onRetry={team.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} /></div>}
        {team.status === "success" && team.data!.map((u: AdminTeamMember) => (
          <div key={u.id} className="grid grid-cols-[2fr_1.3fr_1fr_1fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white" style={{ background: u.avatarColor }}>{u.initials}</span>
              <div className="min-w-0"><div className="truncate text-[13.5px] font-extrabold text-ink">{u.name}</div><div className="truncate text-xs text-muted-faint">{u.email}</div></div>
            </div>
            <span><span className={cn("rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", ROLE_TONE[u.role])}>{trole(u.role)}</span></span>
            <span><span className={cn("rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", STATUS_TONE[u.status])}>{tstatus(u.status)}</span></span>
            <form action={impersonateAction} className="justify-self-end">
              <input type="hidden" name="userId" value={TEAM_IMPERSONATE_ID[u.role] ?? "admin-root"} />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[9px] border border-default bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <LogIn className="size-3.5" aria-hidden /> {t("loginAs")}
              </button>
            </form>
          </div>
        ))}
      </div>

      {/* all users */}
      <div className="mb-3 font-heading text-[17px] font-bold text-ink">{t("allUsers")}</div>
      <div className="overflow-hidden rounded-[18px] border border-default bg-card">
        <div className="grid grid-cols-[2fr_1.2fr_1.5fr_1fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
          <span>{tcol("user")}</span><span>{tcol("role")}</span><span>{tcol("tenant")}</span><span>{tcol("status")}</span>
        </div>
        {users.status === "loading" && <div className="p-4"><Loading label={tc("states.loading")} card={false} /></div>}
        {users.status === "error" && <div className="p-4"><ErrorState title={t("errorTitle")} onRetry={users.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} /></div>}
        {users.status === "success" && users.data!.length === 0 && <div className="p-6 text-center text-[13px] text-muted">{tc("empty.noLearnersTitle")}</div>}
        {users.status === "success" && users.data!.map((u: AdminUser) => (
          <div key={u.id} className="grid grid-cols-[2fr_1.2fr_1.5fr_1fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-400 text-[12px] font-extrabold text-white">{u.name.slice(0, 1)}</span>
              <div className="min-w-0"><div className="truncate text-[13.5px] font-extrabold text-ink">{u.name}</div><div className="truncate text-xs text-muted-faint">{u.email}</div></div>
            </div>
            <span><span className={cn("rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", ROLE_TONE[u.role] ?? "bg-surface text-muted-strong")}>{trole(u.role)}</span></span>
            <span className="text-[13px] text-muted-strong">{u.tenant}</span>
            <span><span className={cn("rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", STATUS_TONE[u.status])}>{tstatus(u.status)}</span></span>
          </div>
        ))}
      </div>

      {inviteRole !== null && (
        <InviteAdminModal
          roleId={inviteRole || undefined}
          roleCards={roleCards.status === "success" ? roleCards.data! : []}
          onClose={() => setInviteRole(null)}
        />
      )}
    </div>
  );
}

function InviteAdminModal({ roleId, roleCards, onClose }: { roleId?: string; roleCards: AdminRoleCard[]; onClose: () => void }) {
  const t = useTranslations("admin.users");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const options = roleCards.length ? roleCards : [{ id: "superAdmin", name: "Platform Super Admin" } as AdminRoleCard];
  const [role, setRole] = React.useState(roleId ?? options[0]?.id ?? "superAdmin");
  const [email, setEmail] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const submit = async () => {
    setSending(true);
    const r = await api.inviteRole(role, email.trim() || undefined);
    setSending(false);
    if (r.status === "success") {
      toast(t("invitedToast"), { tone: "success" });
      onClose();
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("inviteAdmin").replace(/^\+\s*/, "")}
      description={t("rbacSub")}
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={submit} disabled={sending}>{tc("actions.send")}</Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>{tc("actions.cancel")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5 text-left">
        <div>
          <Label htmlFor="invite-email">Email</Label>
          <Input id="invite-email" type="email" placeholder="teammate@aivolearning.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="invite-role">{tcol("role")}</Label>
          <div className="flex flex-wrap gap-2">
            {options.map((o) => (
              <button key={o.id} type="button" onClick={() => setRole(o.id)} className={cn("rounded-pill px-3.5 py-2 text-[12.5px] font-extrabold", role === o.id ? "bg-primary text-white" : "border border-default bg-card text-muted-strong hover:bg-surface")}>
                {o.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
