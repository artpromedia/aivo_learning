"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Building2, Lock, ShieldCheck, Activity } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import type { User, AdminService, AdminSettings, Result } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";

type AdminUserProfile = Pick<User, "name" | "email" | "role" | "initials" | "tenantId">;

function displayRole(role: User["role"]): string {
  return role
    .split("_")
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}

function initialsFor(name: string, fallback: string): string {
  const next = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return next || fallback || "?";
}

/** The backend refused this caller (admin-svc platform namespace → 403). */
function isForbidden(res: { status: string; error?: { code: string } }): boolean {
  return res.status === "error" && res.error?.code === "SVC_403";
}

/** Muted informational panel for "the platform team owns this control" (403). */
function PlatformManagedNotice({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-[11px] border border-subtle bg-surface p-3.5 text-[12.5px] text-muted-strong">
      <Lock className="mt-0.5 size-4 shrink-0 text-muted-faint" aria-hidden />
      <span>{text}</span>
    </div>
  );
}

/** Controlled switch — reflects only the server-confirmed value passed in. */
function PolicyToggle({
  on,
  disabled,
  label,
  onChange,
}: {
  on: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!on);
      }}
      className={cn(
        "flex h-6 w-[42px] shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
        on ? "justify-end bg-teal-600" : "justify-start bg-[#D6CFC2]",
      )}
    >
      <span className="size-5 rounded-full bg-white shadow-sm" />
    </button>
  );
}

function CardShell({
  icon,
  title,
  sub,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-surface">{icon}</span>
        <div className="min-w-0">
          <div className="font-heading text-[17px] font-bold text-ink">{title}</div>
          <p className="mt-0.5 text-[13px] text-muted">{sub}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

/**
 * Admin account + platform settings page (`/admin/settings`).
 *
 * Every card on this surface is backed end-to-end by a REAL backend read —
 * nothing renders local/fabricated state (check-admin-e2e-wiring gate):
 *
 *   - profile          → the signed-in session, edited via identity-backed
 *                        `api.updateProfile`;
 *   - organization     → the caller's own tenant record from the admin-svc
 *                        tenant route (`/api/admin-svc/tenants/:id`);
 *   - security policy  → `api.getAdminSettings` (admin-svc durable settings
 *                        store), with the admin-MFA policy persisted through
 *                        `api.setAdminMfaRequired` and reflected only once the
 *                        server confirms the write;
 *   - platform health  → `api.getAdminSystemHealth`
 *                        (`/api/admin-svc/platform/system-health`, live
 *                        tenant/user/learner/lesson/AI aggregates).
 *
 * Authorization stays with the backend: admin-svc's platform namespace admits
 * platform operators (and identity-granted `platform:read` / `tenant:read`
 * holders) and 403s org-scoped admins. A 403 here renders as an explicit
 * "managed by platform operators" notice — never a fake toggle, never a
 * swallowed error. District-scoped settings remain at /admin/district/settings.
 */
export function AdminSettingsClient({ user }: { user: AdminUserProfile }) {
  const t = useTranslations("admin.settings");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  // Shared admin column labels (Type / Status / Learners) — reused for the
  // tenant-record rows so the org card stays consistent with the consoles.
  const tcols = useTranslations("admin.cols");
  const { toast } = useToast();
  const [profile, setProfile] = React.useState({ name: user.name, email: user.email });
  const [editing, setEditing] = React.useState(false);

  // Mock/dev sessions may carry no tenant UUID; the card then keeps its static
  // copy instead of firing a request that could only 404. (The `tenantId &&`
  // render guards below skip the loading/error/success branches in that case.)
  const tenantId = user.tenantId ?? "";
  const org = useResult<api.AdminTenantRecord>(
    () =>
      tenantId
        ? api.getAdminTenant(tenantId)
        : Promise.resolve<Result<api.AdminTenantRecord>>({ status: "loading" }),
    [tenantId],
  );
  const settings = useResult<AdminSettings>(() => api.getAdminSettings(), []);
  const health = useResult<AdminService[]>(() => api.getAdminSystemHealth(), []);
  const policy = settings.status === "success" ? settings.data : undefined;

  // The switch shows the LOADED policy until a write round-trips; a confirmed
  // write pins the server-returned value, a failed write falls back untouched.
  const [mfaConfirmed, setMfaConfirmed] = React.useState<boolean | null>(null);
  const [mfaBusy, setMfaBusy] = React.useState(false);
  const mfaOn = mfaConfirmed ?? policy?.adminMfaRequired ?? false;

  const saveMfa = async (next: boolean) => {
    setMfaBusy(true);
    const r = await api.setAdminMfaRequired(next);
    setMfaBusy(false);
    if (r.status === "success" && r.data) {
      setMfaConfirmed(r.data.enabled);
      toast(t("mfaSavedToast"), { tone: "success" });
    } else {
      toast(errorText(r.error, tc("states.saveFailedToast")), { tone: "error" });
    }
  };

  const fields = [
    { label: t("name"), value: profile.name },
    { label: t("email"), value: profile.email || "—" },
    { label: t("role"), value: displayRole(user.role) },
  ];

  const isDistrictAdmin = user.role === "district_admin";

  const districtSettingsLink = isDistrictAdmin && (
    <Link
      href="/admin/district/settings"
      className="mt-4 inline-flex items-center gap-1.5 rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-[13px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {t("orgLinkDistrict")}
      <ArrowRight className="size-4" aria-hidden />
    </Link>
  );

  const policyRows: Array<{ key: keyof AdminSettings; label: string }> = [
    { key: "auditLogging", label: t("auditLoggingLabel") },
    { key: "scheduledExports", label: t("scheduledExportsLabel") },
  ];

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("sub")}</p>

      <div className="grid max-w-[860px] gap-4 lg:grid-cols-2">
        {/* ── Profile ─────────────────────────────────────────────────────── */}
        <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">
          <div className="mb-[18px] flex items-start justify-between gap-3">
            <div>
              <div className="font-heading text-[17px] font-bold text-ink">{t("profileTitle")}</div>
              <div className="mt-0.5 text-[13px] text-muted">{t("profileSub")}</div>
            </div>
            <button type="button" onClick={() => setEditing(true)} className="rounded-[11px] border border-subtle bg-card px-3.5 py-2 text-[13px] font-extrabold text-muted-strong hover:bg-surface">{t("edit")}</button>
          </div>
          <div className="flex items-start gap-5">
            <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-primary font-heading text-[21px] font-bold text-white">
              {initialsFor(profile.name, user.initials)}
            </span>
            <div className="flex-1 space-y-3.5">
              {fields.map((f) => (
                <div key={f.label}>
                  <div className="text-xs font-bold text-muted-faint">{f.label}</div>
                  <div className="text-[14.5px] font-bold text-ink">{f.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Organization — the caller's tenant record from admin-svc ────── */}
        <CardShell
          icon={<Building2 className="size-5 text-primary" aria-hidden />}
          title={t("orgTitle")}
          sub={isDistrictAdmin ? t("orgSubDistrict") : t("orgManagedBySchool")}
        >
          {tenantId && org.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
          {tenantId && org.status === "error" && (
            isForbidden(org) ? (
              <PlatformManagedNotice text={t("platformManaged")} />
            ) : (
              <ErrorState className="px-4 py-5" onRetry={org.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
            )
          )}
          {tenantId && org.status === "success" && org.data && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <div className="col-span-2">
                <dt className="text-xs font-bold text-muted-faint">{t("orgTitle")}</dt>
                <dd className="text-[14.5px] font-bold text-ink">{org.data.name}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-muted-faint">{tcols("type")}</dt>
                <dd className="text-[13.5px] font-bold text-ink">{org.data.type}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-muted-faint">{tcols("status")}</dt>
                <dd className="text-[13.5px] font-bold text-ink">{org.data.status}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-muted-faint">{t("orgRecordUsers")}</dt>
                <dd className="text-[13.5px] font-bold tabular-nums text-ink">{org.data.userCount}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-muted-faint">{tcols("learners")}</dt>
                <dd className="text-[13.5px] font-bold tabular-nums text-ink">{org.data.learnerCount}</dd>
              </div>
            </dl>
          )}
          {districtSettingsLink}
        </CardShell>

        {/* ── Security policy — loaded from + persisted to admin-svc ──────── */}
        <CardShell
          icon={<ShieldCheck className="size-5 text-primary" aria-hidden />}
          title={t("securityTitle")}
          sub={t("securitySub")}
        >
          {settings.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
          {settings.status === "error" && (
            isForbidden(settings) ? (
              <PlatformManagedNotice text={t("platformManaged")} />
            ) : (
              <ErrorState className="px-4 py-5" onRetry={settings.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
            )
          )}
          {policy && (
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[13.5px] font-extrabold text-ink">{t("mfaLabel")}</div>
                  <div className="text-[12.5px] text-muted">{t("mfaDesc")}</div>
                </div>
                <PolicyToggle on={mfaOn} disabled={mfaBusy} label={t("mfaLabel")} onChange={saveMfa} />
              </div>
              {policyRows.map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-3 border-t border-subtle pt-3">
                  <div className="text-[13.5px] font-extrabold text-ink">{row.label}</div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide",
                      policy[row.key] ? "bg-teal-50 text-teal-700" : "bg-surface text-muted-faint",
                    )}
                  >
                    {policy[row.key] ? t("statusOn") : t("statusOff")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardShell>

        {/* ── Platform health — live admin-svc system-health aggregates ───── */}
        <CardShell
          icon={<Activity className="size-5 text-primary" aria-hidden />}
          title={t("healthTitle")}
          sub={t("healthSub")}
        >
          {health.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
          {health.status === "error" && (
            isForbidden(health) ? (
              <PlatformManagedNotice text={t("platformManaged")} />
            ) : (
              <ErrorState className="px-4 py-5" onRetry={health.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
            )
          )}
          {health.status === "success" && health.data && (
            <div>
              {health.data.map((svc) => (
                <div key={svc.name} className="flex items-center gap-3 border-b border-subtle py-2.5 last:border-0">
                  <span
                    aria-hidden
                    className={cn(
                      "size-2.5 shrink-0 rounded-full",
                      svc.tone === "ok" ? "bg-teal-500" : svc.tone === "warn" ? "bg-amber-500" : "bg-red-500",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-extrabold text-ink">{svc.name}</div>
                    <div className="truncate text-[12px] text-muted-faint">{svc.detail}</div>
                  </div>
                  <span className="text-[12px] font-bold text-muted-strong">{svc.status}</span>
                </div>
              ))}
            </div>
          )}
        </CardShell>
      </div>

      {editing && (
        <EditProfileModal
          initial={profile}
          onClose={() => setEditing(false)}
          onSaved={(next) => { setProfile(next); setEditing(false); }}
        />
      )}
    </div>
  );
}

function EditProfileModal({ initial, onClose, onSaved }: { initial: { name: string; email: string }; onClose: () => void; onSaved: (next: { name: string; email: string }) => void }) {
  const t = useTranslations("admin.settings");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [name, setName] = React.useState(initial.name);
  const [email, setEmail] = React.useState(initial.email);
  const [saving, setSaving] = React.useState(false);

  const submit = async () => {
    setSaving(true);
    const r = await api.updateProfile({ name: name.trim(), email: email.trim() });
    setSaving(false);
    if (r.status === "success") {
      toast(tc("states.savedToast"), { tone: "success" });
      onSaved({ name: name.trim(), email: email.trim() });
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("profileTitle")}
      description={t("editToast")}
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={submit} disabled={saving}>{tc("actions.save")}</Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>{tc("actions.cancel")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5 text-left">
        <div>
          <Label htmlFor="profile-name">{t("name")}</Label>
          <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="profile-email">{t("email")}</Label>
          <Input id="profile-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
