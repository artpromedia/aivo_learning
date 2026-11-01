"use client";

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  User as UserIcon,
  Users,
  MessageSquare,
  Download,
  Trash2,
  Pencil,
  ArrowRight,
  ChevronLeft,
  Bell,
  ShieldCheck,
  CreditCard,
  Lock,
  Monitor,
  Check,
  type LucideIcon,
} from "lucide-react";
import { PASSWORD_MIN_LENGTH, precheckPassword } from "@aivo/security/password-policy-shared";
import type { User, BillingState, BillingPlan } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { downloadPdf, downloadCsv, downloadJson } from "@/lib/download";
import { useToast } from "@/components/primitives/Toast";
import { ConnectedAccountsPanel } from "@/components/account/ConnectedAccountsPanel";
import { AccountDeletionSection } from "@/components/account/AccountDeletionSection";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PaymentFailed } from "@/components/states/Banners";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { LanguagePreferencesPanel } from "@/components/i18n/LanguagePreferencesPanel";
import { useParentLearners } from "../ParentLearnerContext";
import { PadDepositsPanel } from "../PadDepositsPanel";
import { FocusAddonCard } from "../FocusAddonCard";
import { formatQuietHoursPreview, localTimeZone } from "@/lib/notification-preferences-display";

type Tab = "account" | "notifications" | "privacy" | "billing" | "team" | "security";
const TABS: Tab[] = ["account", "notifications", "privacy", "billing", "team", "security"];

export function SettingsView({ user, tenantId, initialTab }: { user: User; tenantId: string; initialTab?: string }) {
  const t = useTranslations("parent.settings");
  const tc = useTranslations("common");
  const { activeLearner } = useParentLearners();
  const initial = (initialTab as Tab) || "account";
  const [tab, setTab] = React.useState<Tab>(TABS.includes(initial) ? initial : "account");
  const name = activeLearner?.firstName ?? tc("aLearner");

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: name })}</p>

      <div className="mt-4 flex gap-6 overflow-x-auto border-b border-default">
        {TABS.map((tb) => (
          <button
            key={tb}
            type="button"
            onClick={() => setTab(tb)}
            aria-current={tab === tb ? "true" : undefined}
            className={cn(
              "-mb-px whitespace-nowrap border-b-[2.5px] px-0.5 pb-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              tab === tb ? "border-primary text-primary" : "border-transparent text-muted-faint hover:text-muted",
            )}
          >
            {t(`tabs.${tb}`)}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === "account" && <AccountTab user={user} name={name} goTab={setTab} />}
        {tab === "notifications" && <NotificationsTab user={user} />}
        {tab === "privacy" && <PrivacyTab />}
        {tab === "billing" && <BillingTab key={JSON.stringify([user.id, tenantId])} actorId={user.id} tenantId={tenantId} name={name} learnerId={activeLearner?.id} />}
        {tab === "team" && <TeamTab learnerId={activeLearner?.id ?? ""} name={name} />}
        {tab === "security" && <SecurityTab />}
      </div>
    </div>
  );
}

/* =============================== ACCOUNT =============================== */
type Sub = "profile" | "family" | "export" | "delete";
const SUB_ICON: Record<Sub, LucideIcon> = {
  profile: UserIcon,
  family: Users,
  export: Download,
  delete: Trash2,
};

function AccountTab({ user, name, goTab }: { user: User; name: string; goTab: (t: Tab) => void }) {
  const t = useTranslations("parent.settings.account");
  const [sub, setSub] = React.useState<Sub>("profile");
  const subs: Sub[] = ["profile", "family", "export", "delete"];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[210px_minmax(0,1fr)_290px]">
      {/* sub-nav */}
      <div className="flex flex-col gap-0.5 rounded-[16px] border border-default bg-card p-2.5">
        {subs.map((s) => {
          const Icon = SUB_ICON[s];
          const on = sub === s;
          return (
            <button
              key={s}
              type="button"
              onClick={() => setSub(s)}
              aria-current={on ? "true" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                on ? "bg-primary/10 text-primary" : "text-muted-strong hover:bg-surface",
                s === "delete" && !on && "text-error",
              )}
            >
              <Icon className="size-[17px] shrink-0" aria-hidden />
              {t(`nav.${s}`)}
            </button>
          );
        })}
      </div>

      {/* content */}
      <div className="flex flex-col gap-[18px]">
        {sub === "profile" && <ProfilePanel user={user} goTab={goTab} />}
        {sub === "family" && <FamilyPanel user={user} />}
        {sub === "export" && <ExportPanel />}
        {sub === "delete" && <DeletePanel goTab={goTab} />}
      </div>

      {/* right rail */}
      <AccountRail name={name} goTab={goTab} />
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">{children}</div>;
}

function ProfilePanel({ user, goTab }: { user: User; goTab: (t: Tab) => void }) {
  const t = useTranslations("parent.settings.account.profile");
  const tp = useTranslations("parent.settings.account.privacyCard");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [profile, setProfile] = React.useState({ name: user.name, email: user.email });
  const [editOpen, setEditOpen] = React.useState(false);
  const [draft, setDraft] = React.useState(profile);
  const [saving, setSaving] = React.useState(false);

  const openEdit = () => { setDraft(profile); setEditOpen(true); };
  const save = async () => {
    setSaving(true);
    const r = await api.updateProfile({ name: draft.name, email: draft.email });
    setSaving(false);
    if (r.status === "success") {
      setProfile(draft);
      setEditOpen(false);
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  const fields = [
    { label: t("fullName"), value: profile.name },
    { label: t("email"), value: profile.email },
    { label: t("role"), value: user.role },
  ];
  return (
    <>
      <Panel>
        <div className="mb-[18px] flex items-start justify-between gap-3">
          <div>
            <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
            <div className="mt-0.5 text-[13px] text-muted">{t("desc")}</div>
          </div>
          <button type="button" onClick={openEdit} className="inline-flex items-center gap-1.5 rounded-[11px] border border-subtle bg-card px-3.5 py-2.5 text-[13px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <Pencil className="size-[15px]" aria-hidden /> {t("edit")}
          </button>
        </div>
        <div className="flex items-start gap-5">
          <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-emerald-500 font-heading text-[21px] font-bold text-white">
            {user.initials}
          </span>
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.label}>
                <div className="mb-0.5 text-xs font-bold text-muted-faint">{f.label}</div>
                <div className="text-[14.5px] font-bold text-ink">{f.value}</div>
              </div>
            ))}
          </div>
        </div>

        <Modal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          title={t("edit")}
          description={t("desc")}
          size="md"
          footer={
            <>
              <button type="button" onClick={save} disabled={saving} className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{tc("actions.save")}</button>
              <button type="button" onClick={() => setEditOpen(false)} className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{tc("actions.cancel")}</button>
            </>
          }
        >
          <div className="flex flex-col gap-3.5">
            <div>
              <Label htmlFor="profile-name">{t("fullName")}</Label>
              <Input id="profile-name" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="profile-email">{t("email")}</Label>
              <Input id="profile-email" type="email" value={draft.email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} />
            </div>
          </div>
        </Modal>
        <div className="my-5 h-px bg-subtle" />
        {/* The full three-scope panel (interface / notification / content), each row saving
            on select — and the family-language card, which renders itself only when the
            preferences payload carries the server-computed guardianship capability. */}
        <LanguagePreferencesPanel />
      </Panel>

      <FamilyOverviewCard />

      <div className="flex flex-wrap items-center gap-3.5 rounded-[16px] border border-[#E6DFF6] bg-[#F4F1FB] px-[18px] py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-white">
          <ShieldCheck className="size-5 text-primary" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold text-ink">{tp("title")}</div>
          <div className="text-[12.5px] text-muted">{tp("body")}</div>
        </div>
        <button type="button" onClick={() => goTab("privacy")} className="rounded-[11px] border border-primary-light/60 bg-card px-3.5 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {tp("review")} →
        </button>
      </div>
    </>
  );
}

function FamilyOverviewCard() {
  const t = useTranslations("parent.settings.account.familyOverview");
  const tl = useTranslations("parent.learners");
  const { learners } = useParentLearners();
  const AV: Record<string, string> = { liam: "/assets/avatar-noah.png", maya: "/assets/avatar-maya.png" };
  return (
    <Panel>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
          <div className="mt-0.5 text-[13px] text-muted">{t("desc", { count: learners.length })}</div>
        </div>
        <Link href="/parent/learners" className="rounded-[11px] border border-subtle bg-card px-3.5 py-2.5 text-[13px] font-extrabold text-muted-strong hover:bg-surface">
          {t("manage")}
        </Link>
      </div>
      <div className="flex flex-col gap-2.5">
        {learners.map((l) => {
          const active = l.status === "active";
          return (
            <div key={l.id} className="flex items-center gap-3.5 rounded-[14px] border border-subtle px-3.5 py-3">
              <img src={l.avatarUrl ?? AV[l.id] ?? "/assets/cloud-coach.png"} alt="" className="size-10 rounded-full object-cover" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold text-ink">{l.firstName} {l.lastName}</div>
                <div className="text-[12.5px] text-muted-faint">{tl("ageGrade", { age: l.age, grade: l.gradeBand })}</div>
              </div>
              <span className={cn("rounded-pill px-2.5 py-1 text-[11px] font-extrabold", active ? "bg-emerald-50 text-emerald-600" : "bg-surface text-muted-strong")}>
                {active ? t("active") : t("inactive")}
              </span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

type Guardian = { initials: string; name: string; meta: string; badge: string; badgeClass: string; bg: string };

function FamilyPanel({ user }: { user: User }) {
  const t = useTranslations("parent.settings.account.family");
  const tc = useTranslations("common");
  const { toast } = useToast();
  // Seeded with the signed-in guardian only; rows are appended after a real,
  // confirmed inviteGuardian success (family-svc has no guardians-list read yet).
  const [guardians, setGuardians] = React.useState<Guardian[]>([
    { initials: user.initials, name: user.name, meta: `${t("primaryParent")} · ${user.email}`, badge: t("you"), badgeClass: "bg-primary/10 text-primary-dark", bg: "bg-emerald-500" },
  ]);
  const [open, setOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState("parent");
  const [sending, setSending] = React.useState(false);

  const invite = async () => {
    const value = email.trim();
    if (!value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast(tc("validation.email"), { tone: "error" });
      return;
    }
    setSending(true);
    const r = await api.inviteGuardian(value, role);
    setSending(false);
    if (r.status === "success") {
      const roleLabel = role === "caregiver" ? t("caregiverRole") : t("parent");
      setGuardians((g) => [
        ...g,
        {
          initials: value.slice(0, 2).toUpperCase(),
          name: value,
          meta: `${roleLabel} · ${value}`,
          badge: t("invited"),
          badgeClass: "bg-surface text-amber-700",
          bg: "bg-violet-500",
        },
      ]);
      setOpen(false);
      setEmail("");
      setRole("parent");
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  return (
    <Panel>
      <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
      <p className="mb-4 mt-0.5 text-[13px] text-muted">{t("desc")}</p>
      <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("guardians")}</div>
      <div className="flex flex-col gap-2.5">
        {guardians.map((g) => (
          <div key={g.name} className="flex items-center gap-3.5 rounded-[13px] border border-subtle px-3.5 py-3">
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white", g.bg)}>{g.initials}</span>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-extrabold text-ink">{g.name}</div>
              <div className="text-xs text-muted-faint">{g.meta}</div>
            </div>
            <span className={cn("rounded-pill px-2.5 py-1 text-[11px] font-extrabold", g.badgeClass)}>{g.badge}</span>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 w-full rounded-xl border-[1.5px] border-dashed border-default bg-surface py-3 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        {t("addGuardian")}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("addGuardian")}
        description={t("desc")}
        size="md"
        footer={
          <>
            <button type="button" onClick={invite} disabled={sending} className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{tc("actions.send")}</button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{tc("actions.cancel")}</button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <div>
            <Label htmlFor="guardian-email">Email</Label>
            <Input id="guardian-email" type="email" placeholder="name@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="guardian-role">Role</Label>
            <select
              id="guardian-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3.5 text-[15px] font-semibold text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
            >
              <option value="parent">{t("parent")}</option>
              <option value="caregiver">{t("caregiverRole")}</option>
            </select>
          </div>
        </div>
      </Modal>
    </Panel>
  );
}

// Per-learner FERPA export — same real flow as /parent/privacy/export
// (api.exportLearnerData → /api/learners/:id/data-rights). The download only
// happens after a confirmed success; failures surface an error toast.
function ExportPanel() {
  const t = useTranslations("parent.settings.account.export");
  const tp = useTranslations("parent.privacy");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const { learners, activeLearner } = useParentLearners();
  const [busy, setBusy] = React.useState<string | null>(null);
  const list = learners.length > 0 ? learners : activeLearner ? [activeLearner] : [];

  const onExport = async (learnerId: string, name: string) => {
    if (busy) return;
    setBusy(learnerId);
    const r = await api.exportLearnerData(learnerId);
    setBusy(null);
    if (r.status === "success") {
      downloadJson(`${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-data-export.json`, r.data);
      toast(tp("exportReady"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  return (
    <Panel>
      <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
      <p className="mb-4 mt-0.5 text-[13px] text-muted">{t("desc")}</p>
      <div className="flex flex-col gap-2.5">
        {list.map((l) => (
          <div key={l.id} className="flex items-center gap-3.5 rounded-[13px] border border-subtle px-3.5 py-3">
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-extrabold text-ink">{l.firstName}{l.lastName ? ` ${l.lastName}` : ""}</div>
              <div className="text-xs text-muted-faint">{l.gradeBand}</div>
            </div>
            <button
              type="button"
              disabled={busy === l.id}
              onClick={() => void onExport(l.id, l.firstName)}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-primary px-3.5 py-2 text-[12.5px] font-extrabold text-white hover:brightness-105 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <Download className="size-3.5" aria-hidden /> {busy === l.id ? tp("exporting") : tp("exportNow")}
            </button>
          </div>
        ))}
        {list.length === 0 && <p className="text-[13px] text-muted-faint">{tp("noLearners")}</p>}
      </div>
    </Panel>
  );
}

function DeletePanel({ goTab }: { goTab: (t: Tab) => void }) {
  // Real self-serve deletion REQUEST flow (Apple 5.1.1(v) + Play policy):
  // type-to-confirm → POST /api/account/deletion-request → pending state
  // re-read from GET. Shared with /parent/privacy/delete.
  return <AccountDeletionSection onCancelSubscription={() => goTab("billing")} />;
}

function AccountRail({ name, goTab }: { name: string; goTab: (t: Tab) => void }) {
  const t = useTranslations("parent.settings.account.rail");
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[18px] border border-emerald-200 bg-emerald-50 p-[18px]">
        <div className="mb-1.5 flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
          <Bell className="size-[18px] text-emerald-600" aria-hidden /> {t("notifTitle")}
        </div>
        <p className="mb-3.5 text-[12.5px] leading-relaxed text-teal-800">{t("notifBody", { learner: name })}</p>
        <button type="button" onClick={() => goTab("notifications")} className="w-full rounded-[11px] border border-emerald-300 bg-card py-2.5 text-[13px] font-extrabold text-emerald-700 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">{t("notifBtn")} →</button>
      </div>
      <div className="rounded-[18px] border border-primary-light/40 bg-primary/5 p-[18px]">
        <div className="mb-1.5 flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
          <MessageSquare className="size-[18px] text-primary" aria-hidden /> {t("helpTitle")}
        </div>
        <p className="mb-3.5 text-[12.5px] leading-relaxed text-primary-dark">{t("helpBody")}</p>
        <a href="https://help.aivolearning.com" target="_blank" rel="noopener noreferrer" className="block w-full rounded-[11px] border border-primary-light/60 bg-card py-2.5 text-center text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("helpBtn")} →</a>
      </div>
    </div>
  );
}

/* =========================== NOTIFICATIONS ============================ */
// Wired to the real comms-svc preferences store (parent_notification_preferences):
// api.getNotificationPreferences / api.updateNotificationPreferences. Only the
// channels/toggles the service actually persists are rendered.
function NotificationsTab({ user }: { user: User }) {
  const t = useTranslations("parent.settings.notifPrefs");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const rows = t.raw("rows") as { label: string; desc: string }[];
  const prefs = useResult(() => api.getNotificationPreferences(user.id), [user.id]);
  const [saving, setSaving] = React.useState(false);
  const [savingLimitId, setSavingLimitId] = React.useState<string | null>(null);

  const persist = async (
    patch: Partial<api.NotificationPreferences>,
    activeLimitId?: string,
  ): Promise<boolean> => {
    setSaving(true);
    setSavingLimitId(activeLimitId ?? null);
    const r = await api.updateNotificationPreferences(user.id, { ...(prefs.data ?? {}), ...patch });
    setSaving(false);
    setSavingLimitId(null);
    if (r.status === "success") {
      prefs.reload();
      toast(tc("states.savedToast"), { tone: "success" });
      return true;
    } else {
      toast(tc("states.saveFailedToast"), { tone: "error" });
      return false;
    }
  };

  const email = prefs.data?.email ?? {};
  const push = prefs.data?.push ?? {};
  const sms = prefs.data?.sms ?? {};
  const quietHours = prefs.data?.quietHours ?? { enabled: false };
  const timeZone = quietHours.timezone ?? localTimeZone();
  const busy = saving || prefs.status !== "success";
  const preview = quietHours.enabled
    ? formatQuietHoursPreview(quietHours.start ?? "21:00", quietHours.end ?? "07:00", timeZone, locale)
    : null;
  const persistChannel = (
    channel: "email" | "push" | "sms",
    patch: Partial<api.NotificationChannelPreferences>,
    activeLimitId?: string,
  ) => persist({ [channel]: { ...prefs.data?.[channel], ...patch } }, activeLimitId);
  const persistQuietHours = (patch: Partial<NonNullable<api.NotificationPreferences["quietHours"]>>) =>
    void persist({
      quietHours: {
        ...quietHours,
        ...patch,
        timezone: patch.timezone ?? timeZone,
      },
    });

  return (
    <div className="max-w-[780px]">
      <Panel>
        <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
        <p className="mb-[18px] mt-0.5 text-[13px] text-muted">{t("desc")}</p>
        {prefs.status === "loading" && <Loading label={tc("states.loading")} />}
        {prefs.status === "error" && <ErrorState onRetry={prefs.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />}
        {prefs.status === "success" && (
          <div className="flex flex-col gap-4">
            <PrefRow title={t("email")} on={email.enabled !== false} disabled={busy} onChange={(v) => void persist({ email: { ...email, enabled: v } })} />
            <PrefRow title={t("marketing")} desc={t("marketingDesc")} on={email.marketing === true} disabled={busy || email.enabled === false} onChange={(v) => persistChannel("email", { marketing: v })} />
            <Divider />
            <PrefRow title={t("push")} on={push.enabled !== false} disabled={busy} onChange={(v) => void persist({ push: { ...push, enabled: v } })} />
            <PrefRow title={rows[0].label} desc={rows[0].desc} on={push.progressUpdates !== false} disabled={busy || push.enabled === false} indent onChange={(v) => void persist({ push: { ...push, progressUpdates: v } })} />
            <PrefRow title={rows[2].label} desc={rows[2].desc} on={push.sessionReminders !== false} disabled={busy || push.enabled === false} indent onChange={(v) => void persist({ push: { ...push, sessionReminders: v } })} />
            <Divider />
            <PrefRow title={t("sms")} on={sms.enabled === true} disabled={busy || sms.available === false} onChange={(v) => void persist({ sms: { ...sms, enabled: v } })} />
            <Divider />
            <h3 className="font-heading text-sm font-bold text-ink">{t("quietHoursTitle")}</h3>
            <p className="text-xs text-muted">{t("quietHoursDesc")}</p>
            <PrefRow
              title={t("quietHoursEnabled")}
              on={quietHours.enabled === true}
              disabled={busy}
              onChange={(enabled) => persistQuietHours({
                enabled,
                start: quietHours.start ?? "21:00",
                end: quietHours.end ?? "07:00",
              })}
            />
            <p className="text-xs font-semibold text-muted">{t("recipientTimeZone", { timezone: timeZone })}</p>
            {quietHours.enabled ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="quiet-hours-start">{t("quietHoursStart")}</Label>
                  <Input id="quiet-hours-start" type="time" value={quietHours.start ?? "21:00"} disabled={busy} onChange={(event) => persistQuietHours({ start: event.target.value })} />
                </div>
                <div>
                  <Label htmlFor="quiet-hours-end">{t("quietHoursEnd")}</Label>
                  <Input id="quiet-hours-end" type="time" value={quietHours.end ?? "07:00"} disabled={busy} onChange={(event) => persistQuietHours({ end: event.target.value })} />
                </div>
              </div>
            ) : null}
            {quietHours.enabled && preview ? (
              <p role="status" className="rounded-xl bg-surface px-3 py-2 text-xs font-semibold text-muted">
                {preview.allDay
                  ? t("quietHoursAllDay", { start: preview.start })
                  : preview.crossesMidnight
                    ? t("quietHoursOvernightPreview", { start: preview.start, end: preview.end })
                    : t("quietHoursPreview", { start: preview.start, end: preview.end })}
              </p>
            ) : null}
            <Divider />
            <h3 className="font-heading text-sm font-bold text-ink">{t("frequencyTitle")}</h3>
            <div>
              <Label htmlFor="email-frequency">{t("emailFrequency")}</Label>
              <select
                id="email-frequency"
                className="mt-1 min-h-11 rounded-xl border border-default bg-card px-3 text-sm"
                value={email.digest === undefined || email.digest === "daily" ? "daily" : "custom"}
                disabled={busy || email.enabled === false}
                onChange={(event) => persistChannel("email", event.target.value === "daily"
                  ? { digest: "daily", maxPerDay: 1, minIntervalMinutes: 1440 }
                  : { digest: "custom", maxPerDay: email.maxPerDay ?? 5, minIntervalMinutes: email.minIntervalMinutes ?? 60 })}
              >
                <option value="daily">{t("atMostOnePerDay")}</option>
                <option value="custom">{t("customFrequency")}</option>
              </select>
              {email.digest !== undefined && email.digest !== "daily" ? (
                <p className="mt-1 text-xs text-muted">{t("digestNotAssembled")}</p>
              ) : (
                <p className="mt-1 text-xs text-muted">{t("digestNotAssembled")}</p>
              )}
            </div>
            {([
              { key: "email", values: email, channelDisabled: email.enabled === false },
              { key: "push", values: push, channelDisabled: push.enabled === false },
              { key: "sms", values: sms, channelDisabled: sms.enabled !== true || sms.available === false },
            ] as const).map(({ key, values, channelDisabled }) => {
              const maxId = `${key}-max-per-day`;
              const intervalId = `${key}-min-interval`;
              const emailDaily = key === "email" && (email.digest === undefined || email.digest === "daily");
              return (
                <div key={key} className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor={maxId}>{t("maxPerDay", { channel: t(key) })}</Label>
                    <FrequencyLimitInput
                      id={maxId}
                      value={values.maxPerDay ?? (key === "push" ? 12 : 5)}
                      disabled={channelDisabled || emailDaily || (busy && savingLimitId !== maxId)}
                      onCommit={(value) => persistChannel(key, { maxPerDay: value }, maxId)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={intervalId}>{t("minInterval", { channel: t(key) })}</Label>
                    <FrequencyLimitInput
                      id={intervalId}
                      value={values.minIntervalMinutes ?? (key === "push" ? 15 : 60)}
                      disabled={channelDisabled || emailDaily || (busy && savingLimitId !== intervalId)}
                      onCommit={(value) => persistChannel(key, { minIntervalMinutes: value }, intervalId)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

function FrequencyLimitInput({
  id,
  value,
  disabled,
  onCommit,
}: {
  id: string;
  value: number;
  disabled: boolean;
  onCommit: (value: number) => Promise<boolean>;
}) {
  const [draft, setDraft] = React.useState(String(value));
  const focusedRef = React.useRef(false);
  const committedDraftRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!focusedRef.current) {
      setDraft(String(value));
      committedDraftRef.current = null;
    }
  }, [value]);

  const commitDraft = async () => {
    const raw = draft.trim();
    const parsed = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 1440) {
      setDraft(String(value));
      committedDraftRef.current = null;
      return;
    }

    const normalized = String(parsed);
    if (normalized === String(value)) {
      setDraft(normalized);
      committedDraftRef.current = null;
      return;
    }
    if (committedDraftRef.current === normalized) return;

    committedDraftRef.current = normalized;
    setDraft(normalized);
    if (!(await onCommit(parsed))) {
      committedDraftRef.current = null;
      setDraft(String(value));
    }
  };

  return (
    <Input
      id={id}
      type="text"
      inputMode="numeric"
      value={draft}
      disabled={disabled}
      onFocus={() => { focusedRef.current = true; }}
      onChange={(event) => {
        committedDraftRef.current = null;
        setDraft(event.target.value);
      }}
      onBlur={() => {
        focusedRef.current = false;
        void commitDraft();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function PrefRow({ title, desc, on, disabled, indent, onChange }: { title: string; desc?: string; on: boolean; disabled?: boolean; indent?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={cn("flex items-center gap-3.5", indent && "ps-5")}>
      <div className="flex-1">
        <div className="text-[13.5px] font-extrabold text-ink">{title}</div>
        {desc && <div className="text-xs text-muted-faint">{desc}</div>}
      </div>
      <Toggle on={on} disabled={disabled} onClick={() => onChange(!on)} label={title} />
    </div>
  );
}

/* ============================== PRIVACY =============================== */
function PrivacyTab() {
  const t = useTranslations("parent.settings.privacyTab");
  const cards = [
    { key: "consent", icon: ShieldCheck, tint: "bg-primary/10 text-primary" },
    { key: "export", icon: Download, tint: "bg-sky-50 text-sky-600" },
    { key: "delete", icon: Trash2, tint: "bg-red-50 text-error" },
  ] as const;
  return (
    <div className="max-w-[780px]">
      <div className="grid gap-3.5 md:grid-cols-3">
        {cards.map(({ key, icon: Icon, tint }) => (
          <div key={key} className="rounded-[16px] border border-default bg-card p-[18px]">
            <div className="mb-2.5 flex items-center gap-2.5">
              <span className={cn("grid size-9 place-items-center rounded-[10px]", tint)}><Icon className="size-[18px]" aria-hidden /></span>
              <div className="text-sm font-extrabold text-ink">{t(`${key}Title`)}</div>
            </div>
            <p className="text-[12.5px] leading-relaxed text-muted">{t(`${key}Body`)}</p>
          </div>
        ))}
      </div>
      <Link href="/parent/privacy" className="mt-4 inline-flex items-center gap-2 rounded-xl border border-primary-light/60 bg-card px-[18px] py-3 text-[13.5px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        {t("openCenter")} <ArrowRight className="size-[15px]" aria-hidden />
      </Link>
    </div>
  );
}

/* ============================== BILLING =============================== */
type BillingView = "overview" | "manage" | "invoices" | "cancel";

function BillingTab({ actorId, tenantId, name, learnerId }: { actorId: string; tenantId: string; name: string; learnerId?: string }) {
  const tc = useTranslations("common");
  const billing = useResult(() => api.getBilling(tenantId), [tenantId]);
  // Resolve the subscription's plan id against the real plan catalog for the
  // display name/price — never a hardcoded plan. The subscription's plan is
  // passed through so the catalog marks the CURRENT plan.
  const currentPlanId = billing.data?.plan;
  const plans = useResult(() => api.listPlans(currentPlanId), [currentPlanId]);
  const [view, setView] = React.useState<BillingView>("overview");

  if (billing.status === "loading") return <div className="max-w-[780px]"><Loading label={tc("states.loading")} /></div>;
  if (billing.status === "error" || !billing.data) {
    return <div className="max-w-[780px]"><ErrorState onRetry={billing.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></div>;
  }
  const b = billing.data;
  const planInfo = (plans.data ?? []).find((p) => p.id === b.plan);
  const planLabel = planInfo?.name ?? b.plan;

  return (
    <div className="flex max-w-[780px] flex-col gap-4">
      {/* The view is derived from SERVER state on every (re)load — a pending
          cancellation or an ended subscription renders its card straight from
          b.status, never from in-session-only state. */}
      {view === "overview" && (
        <>
          <BillingOverview b={b} planInfo={planInfo} planLabel={planLabel} name={name} go={setView} tenantId={tenantId} reloadBilling={billing.reload} />
          {/* Household billing center — the per-learner subscription table
              (one row per learner, positions + the additional learner
              discount). Lives on its own page; this card is the way in. */}
          <Link
            href="/parent/billing"
            className="flex items-center justify-between rounded-card border border-subtle bg-card p-[22px] shadow-card transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
          >
            <span>
              <span className="block font-heading text-base font-bold text-ink">Household billing center</span>
              <span className="mt-0.5 block text-[13px] text-muted">
                One row per learner subscription — each learner keeps their own plan, and additional
                learners earn an automatic discount.
              </span>
            </span>
            <ArrowRight className="size-[18px] shrink-0 text-primary" aria-hidden />
          </Link>
          {/* AIVO Focus add-on — per-learner, separate from the plan card
              above; purchase/cancel never touches the base plan. */}
          {learnerId && <FocusAddonCard learnerId={learnerId} tenantId={tenantId} />}
          <PadDepositsPanel actorId={actorId} tenantId={tenantId} />
        </>
      )}
      {view === "manage" && (
        <ManagePlan
          b={b}
          tenantId={tenantId}
          learnerId={learnerId}
          back={() => setView("overview")}
          goCancel={() => setView("cancel")}
          onPlanChanged={() => { billing.reload(); setView("overview"); }}
        />
      )}
      {view === "invoices" && <InvoicesView tenantId={tenantId} planLabel={planLabel} back={() => setView("overview")} />}
      {view === "cancel" && (
        <CancelFlow
          name={name}
          tenantId={tenantId}
          b={b}
          back={() => setView("overview")}
          onCancelled={() => { billing.reload(); setView("overview"); }}
        />
      )}
    </div>
  );
}

/** Open a REAL hosted invoice/receipt PDF when the gateway provided one; the
 * client-side PDF generation stays only as an explicit fallback when absent. */
function openInvoiceDocument(inv: { pdfUrl?: string; date: string; amount: string }, planLabel: string, kind: "receipt" | "invoice") {
  if (inv.pdfUrl) {
    window.open(inv.pdfUrl, "_blank", "noopener,noreferrer");
    return;
  }
  const d = formatDate(inv.date);
  downloadPdf(`${kind}-${d}.pdf`, kind === "receipt" ? "AIVO Receipt" : "AIVO Invoice", [d, planLabel, inv.amount]);
}

function BillingOverview({ b, planInfo, planLabel, name, go, tenantId, reloadBilling }: { b: BillingState; planInfo?: BillingPlan; planLabel: string; name: string; go: (v: BillingView) => void; tenantId: string; reloadBilling: () => void }) {
  const t = useTranslations("parent.settings.billing");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();
  const pm = b.paymentMethod;
  const paymentFailed = b.status === "past_due" || b.paymentStatus === "failed";
  const trialing = b.status === "trialing";
  const trialEndDate = b.trialEndsAt ? formatDate(b.trialEndsAt) : "";
  const hasPaidPlan = b.plan !== "free";
  const subscriptionLive = hasPaidPlan && b.status !== "cancelled" && b.status !== "cancel_at_period_end";
  const recent = useResult(() => api.listInvoices(tenantId), [tenantId]);
  const [updatingPayment, setUpdatingPayment] = React.useState(false);

  // The REAL payment-method path: open the Stripe Billing Portal (billing-svc, or
  // the BFF portal fallback in the self-contained topology). We never claim
  // "payment method updated" here — the update happens inside the portal.
  const updatePayment = async () => {
    setUpdatingPayment(true);
    const r = await api.openBillingPortal(tenantId);
    if (r.status === "success" && r.data?.portalUrl) {
      window.location.assign(r.data.portalUrl);
      return; // navigating away — keep the button in its busy state
    }
    setUpdatingPayment(false);
    // Fail LOUD with the server's actionable message (e.g. "subscribe first").
    toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
  };

  return (
    <>
      {paymentFailed && (
        <PaymentFailed
          title="Payment failed — update your card"
          cardLabel={pm ? `${pm.brand} •••• ${pm.last4}` : undefined}
          body={
            pm
              ? t("paymentFailedBody", { card: `${pm.brand} •••• ${pm.last4}`, learner: name })
              : `We couldn't process your last payment. Update your card to keep ${name}'s learning uninterrupted.`
          }
          actionLabel={t("updatePayment")}
          onAction={updatePayment}
        />
      )}

      {/* Pending cancellation — rendered straight from server state on reload. */}
      {b.status === "cancel_at_period_end" && (
        <CancelledCard b={b} name={name} tenantId={tenantId} onReactivate={reloadBilling} />
      )}

      {/* Fully ended subscription — resubscribe goes through the real plan picker. */}
      {b.status === "cancelled" && hasPaidPlan && (
        <div className="flex items-start gap-4 rounded-[18px] border-[1.5px] border-amber-200 bg-amber-50/60 p-[22px]">
          <span className="grid size-[42px] shrink-0 place-items-center rounded-xl bg-white">
            <CreditCard className="size-[22px] text-amber-700" aria-hidden />
          </span>
          <div className="flex-1">
            <div className="font-heading text-base font-bold text-ink">Your subscription has ended</div>
            <p className="mb-3.5 mt-1 text-[13px] leading-relaxed text-muted">
              {name}&apos;s {planLabel} subscription is no longer active. Resubscribe any time to bring back full access.
            </p>
            <button type="button" onClick={() => go("manage")} className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-5 py-2.5 font-heading text-sm font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              Resubscribe
            </button>
          </div>
        </div>
      )}

      {/* plan card */}
      {b.status !== "cancel_at_period_end" && !(b.status === "cancelled" && hasPaidPlan) && (
        <div className="parent-hero rounded-[18px] border border-[var(--parent-hero-border)] p-[22px]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="font-heading text-[19px] font-bold text-ink">{planLabel}</span>
                <span className={cn(
                  "rounded-pill px-2.5 py-1 text-[11px] font-extrabold",
                  paymentFailed ? "bg-red-50 text-error" : trialing ? "bg-sky-50 text-sky-700" : "bg-emerald-50 text-emerald-600",
                )}>
                  {paymentFailed ? t("pastDue") : trialing ? "Trialing" : t("active")}
                </span>
              </div>
              {trialing && trialEndDate && (
                <p className="mt-1.5 text-[13px] font-bold text-ink">Free until {trialEndDate} — you won&apos;t be charged before then.</p>
              )}
              {planInfo && planInfo.features.length > 0 && <p className="mt-1.5 text-[13px] text-muted">{planInfo.features.join(" · ")}</p>}
            </div>
            <div className="text-right">
              {planInfo && <div className="font-heading text-2xl font-bold text-ink">${planInfo.pricePerMonth}<span className="text-sm text-muted">{t("perMo")}</span></div>}
              {trialing && trialEndDate ? (
                <div className="text-xs text-muted">First charge {trialEndDate}</div>
              ) : (
                b.renewsAt && <div className="text-xs text-muted">{t("nextBilling", { date: formatDate(b.renewsAt) })}</div>
              )}
            </div>
          </div>
          {trialing && trialEndDate && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3">
              <span className="text-[13px] font-bold text-sky-900">Cancel before {trialEndDate} and you won&apos;t be charged.</span>
              <button type="button" onClick={() => go("cancel")} className="rounded-[10px] border border-sky-300 bg-white px-3.5 py-2 text-[12.5px] font-extrabold text-sky-700 hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                {t("cancel")}
              </button>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button type="button" onClick={() => go("manage")} className="rounded-[11px] bg-primary px-[18px] py-2.5 text-[13px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("managePlan")}</button>
            <button type="button" onClick={() => go("invoices")} className="rounded-[11px] border border-primary-light/60 bg-card px-[18px] py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("viewInvoices")}</button>
          </div>
        </div>
      )}

      {/* payment method — the card on file as reported by the billing provider */}
      <Panel>
        <div className="mb-3.5 font-heading text-[15px] font-bold text-ink">{t("paymentMethodTitle")}</div>
        {pm ? (
          <div className="flex items-center gap-3.5">
            <span className="grid h-8 w-[46px] shrink-0 place-items-center rounded-[7px] bg-[#1A1F71] text-[11px] font-extrabold uppercase text-white">{pm.brand}</span>
            <div className="flex-1">
              <div className="text-[13.5px] font-extrabold text-ink">•••• •••• •••• {pm.last4}</div>
              {trialing && trialEndDate && (
                <div className="text-xs text-muted-faint">Card on file — you won&apos;t be charged until {trialEndDate}.</div>
              )}
            </div>
            <button type="button" onClick={updatePayment} disabled={updatingPayment} className="rounded-[10px] border border-subtle bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("update")}</button>
          </div>
        ) : (
          <div className="flex items-center gap-3.5">
            <span className="grid h-8 w-[46px] shrink-0 place-items-center rounded-[7px] bg-surface text-[11px] font-extrabold uppercase text-muted-faint">—</span>
            <div className="flex-1 text-[13px] text-muted-faint">No card on file.</div>
            {hasPaidPlan && (
              <button type="button" onClick={updatePayment} disabled={updatingPayment} className="rounded-[10px] border border-subtle bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("update")}</button>
            )}
          </div>
        )}
      </Panel>

      {/* billing history */}
      <Panel>
        <div className="mb-1 font-heading text-[15px] font-bold text-ink">{t("historyTitle")}</div>
        {recent.status === "loading" && <div className="py-3"><Loading label={tc("states.loading")} card={false} /></div>}
        {recent.status === "error" && <div className="py-3"><ErrorState onRetry={recent.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></div>}
        {recent.status === "success" && recent.data!.length === 0 && <p className="py-3 text-[13px] text-muted-faint">{t("noInvoices")}</p>}
        {recent.status === "success" && recent.data!.slice(0, 3).map((inv, i, arr) => {
          const d = formatDate(inv.date);
          return (
            <div key={inv.id} className={cn("flex items-center justify-between py-2.5", i < arr.length - 1 && "border-b border-subtle")}>
              <div className="text-[13px] font-bold text-ink">{d} · {planLabel}</div>
              <div className="flex items-center gap-3">
                <span className="text-[13px] font-extrabold text-ink">{inv.amount}</span>
                <button type="button" onClick={() => openInvoiceDocument(inv, planLabel, "receipt")} className="text-[12.5px] font-extrabold text-primary hover:underline">{t("receipt")}</button>
              </div>
            </div>
          );
        })}
      </Panel>

      {/* cancel — only when there is a live subscription to cancel */}
      {subscriptionLive && (
        <Panel>
          <div className="flex flex-wrap items-center gap-4">
            <div className="min-w-[220px] flex-1">
              <div className="text-sm font-extrabold text-ink">{t("cancelTitle")}</div>
              <div className="mt-0.5 text-[12.5px] text-muted-faint">
                {trialing && trialEndDate
                  ? `Cancel before ${trialEndDate} and you won't be charged.`
                  : t("cancelBody", { learner: name })}
              </div>
            </div>
            <button type="button" onClick={() => go("cancel")} className="rounded-[11px] border border-orange-200 bg-card px-[18px] py-2.5 text-[13px] font-extrabold text-orange-600 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("cancel")}</button>
          </div>
        </Panel>
      )}
    </>
  );
}

function ManagePlan({ b, tenantId, back, learnerId, goCancel, onPlanChanged }: {
  b: BillingState;
  tenantId: string;
  back: () => void;
  learnerId?: string;
  goCancel: () => void;
  onPlanChanged: () => void;
}) {
  const t = useTranslations("parent.settings.billing");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const plans = useResult(() => api.listPlans(b.plan), [b.plan]);
  // Pro ⇄ Premium switch consent state (an existing subscriber changes plan in
  // place — no second checkout, and the trial clock is preserved).
  const [switchTarget, setSwitchTarget] = React.useState<"pro" | "premium" | null>(null);
  const [switchConsent, setSwitchConsent] = React.useState(false);
  const [switching, setSwitching] = React.useState(false);
  const [switchError, setSwitchError] = React.useState<string | null>(null);

  // Honest plan actions only:
  //   - a tenant with a LIVE, STRIPE-MANAGED subscription switches Pro⇄Premium
  //     via the real plan-change endpoint (with explicit price consent);
  //   - a tenant with NO live subscription — or a legacy/manual grant with no
  //     Stripe subscription behind it (plan-change 404s for those by design) —
  //     purchases through the REAL per-learner Stripe checkout;
  //   - moving to Free means cancelling — route to the real cancel flow;
  //   - Enterprise is a contract sale — contact us.
  const hasLiveSubscription = b.plan !== "free" && b.status !== "cancelled";
  const canSwitchInPlace = hasLiveSubscription && b.stripeManaged === true;
  const upgradeHref = (planId: string) =>
    `/parent/billing/upgrade?${learnerId ? `learnerId=${encodeURIComponent(learnerId)}&` : ""}plan=${encodeURIComponent(planId)}`;

  const startSwitch = (planId: "pro" | "premium") => {
    setSwitchTarget(planId);
    setSwitchConsent(false);
    setSwitchError(null);
  };

  const confirmSwitch = async () => {
    if (!switchTarget || !switchConsent || switching) return;
    setSwitching(true);
    setSwitchError(null);
    const r = await api.changePlan(tenantId, switchTarget, switchConsent);
    setSwitching(false);
    if (r.status === "success") {
      toast("Your plan has been updated.", { tone: "success" });
      setSwitchTarget(null);
      onPlanChanged();
      return;
    }
    setSwitchError(r.error?.message ?? "The plan change didn't go through. Please try again.");
  };

  const targetInfo = switchTarget ? (plans.data ?? []).find((p) => p.id === switchTarget) : undefined;
  const targetPrice = targetInfo?.amountCents != null ? `$${(targetInfo.amountCents / 100).toFixed(2)}` : null;

  return (
    <>
      <BackBtn label={t("backToBilling")} onClick={back} />
      <div>
        <div className="font-heading text-[18px] font-bold text-ink">{t("choosePlan")}</div>
        <p className="mt-0.5 text-[13px] text-muted">{t("choosePlanSub")}</p>
      </div>

      {plans.status === "loading" && <Loading label={tc("states.loading")} />}
      {plans.status === "error" && <ErrorState onRetry={plans.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />}
      {plans.status === "success" && (
        <div className="grid gap-3 md:grid-cols-3">
          {plans.data!.map((p) => (
            <div key={p.id} className={cn("relative rounded-[16px] border bg-card p-5", p.current ? "border-primary shadow-card" : "border-default")}>
              {p.current && <span className="absolute right-3.5 top-3.5 rounded-pill bg-primary/10 px-2.5 py-0.5 text-[10px] font-extrabold text-primary-dark">{t("current")}</span>}
              <div className="font-heading text-base font-bold text-ink">{p.name}</div>
              <div className="mt-1.5 font-heading text-[26px] font-bold text-ink">${p.pricePerMonth}<span className="text-[13px] font-semibold text-muted">{t("perMo")}</span></div>
              {p.trialDays > 0 && !hasLiveSubscription && (
                <div className="mt-1 text-[11.5px] font-bold text-sky-700">
                  {p.requiresPaymentMethodForTrial
                    ? `${p.trialDays}-day free trial — card required, not charged until the trial ends`
                    : `${p.trialDays}-day free trial — no card required`}
                </div>
              )}
              <ul className="mb-4 mt-3 flex flex-col gap-1.5">
                {p.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-[12.5px] text-muted-strong">
                    <Check className="size-3.5 shrink-0 text-emerald-500" strokeWidth={2.6} aria-hidden /> {f}
                  </li>
                ))}
              </ul>
              <PlanAction
                plan={p}
                hasLiveSubscription={canSwitchInPlace}
                onSwitch={startSwitch}
                upgradeHref={upgradeHref}
                goCancel={goCancel}
                currentLabel={t("currentPlanBtn")}
                upgradeLabel={t("upgradeBtn")}
                cancelLabel={t("cancel")}
                contactLabel={t("contactSales")}
              />
            </div>
          ))}
        </div>
      )}

      {/* Pro ⇄ Premium switch confirmation — explicit price consent, then the
          real plan-change endpoint (trial clock preserved, no second checkout). */}
      {switchTarget && targetInfo && (
        <div className="rounded-[16px] border border-primary-light/60 bg-primary/5 p-5">
          <div className="font-heading text-[15px] font-bold text-ink">Switch to {targetInfo.name}</div>
          <p className="mt-1 text-[13px] text-muted">
            Your subscription changes right away{b.status === "trialing" ? " and your free trial keeps its current end date" : ""}. Billing moves to the new price.
          </p>
          <label className="mt-3 flex items-start gap-2.5 text-[13px] font-semibold text-ink">
            <input
              type="checkbox"
              checked={switchConsent}
              onChange={(e) => setSwitchConsent(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-[#7C5CD6]"
            />
            <span>I agree to the new price of {targetPrice ?? targetInfo.priceLabel}/learner/month.</span>
          </label>
          {switchError && (
            <p role="alert" className="mt-3 text-[12.5px] font-bold text-error">{switchError}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={confirmSwitch}
              disabled={!switchConsent || switching}
              className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {switching ? "Switching…" : `Switch to ${targetInfo.name}`}
            </button>
            <button
              type="button"
              onClick={() => setSwitchTarget(null)}
              disabled={switching}
              className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {tc("actions.cancel")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * The per-plan CTA — only actions the backend actually supports:
 * Pro/Premium → the plan-change endpoint for existing subscribers, or the real
 * per-learner Stripe checkout for tenants without a live subscription;
 * Free → the real cancel flow; Enterprise → contact sales. The CURRENT plan
 * renders a status badge, never a clickable action.
 */
function PlanAction({
  plan,
  hasLiveSubscription,
  onSwitch,
  upgradeHref,
  goCancel,
  currentLabel,
  upgradeLabel,
  cancelLabel,
  contactLabel,
}: {
  plan: BillingPlan;
  hasLiveSubscription: boolean;
  onSwitch: (planId: "pro" | "premium") => void;
  upgradeHref: (planId: string) => string;
  goCancel: () => void;
  currentLabel: string;
  upgradeLabel: string;
  cancelLabel: string;
  contactLabel: string;
}) {
  const buttonClass = (active: boolean) =>
    cn(
      "block w-full rounded-[11px] px-4 py-2.5 text-center text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60",
      active ? "bg-gradient-primary text-white shadow-purple" : "cursor-default bg-surface text-muted-faint",
    );
  if (plan.current) {
    // Status badge, not an action — the current plan has nothing to click.
    return <span aria-current="true" className={buttonClass(false)}>{currentLabel}</span>;
  }
  const target = plan.id;
  if (target === "pro" || target === "premium") {
    if (hasLiveSubscription) {
      // Existing subscriber: switch in place via the plan-change endpoint —
      // never a second checkout on top of a live subscription.
      return <button type="button" onClick={() => onSwitch(target)} className={buttonClass(true)}>Switch to {plan.name}</button>;
    }
    return <Link href={upgradeHref(target)} className={buttonClass(true)}>{upgradeLabel}</Link>;
  }
  if (plan.id === "free") {
    // Moving to Free = cancelling the paid subscription (the real, supported path).
    return <button type="button" onClick={goCancel} className={buttonClass(true)}>{cancelLabel}</button>;
  }
  // Enterprise — contract sale, never self-serve.
  return <Link href="/contact" className={buttonClass(true)}>{contactLabel}</Link>;
}

function InvoicesView({ tenantId, planLabel, back }: { tenantId: string; planLabel: string; back: () => void }) {
  const t = useTranslations("parent.settings.billing");
  const tc = useTranslations("common");
  const invoices = useResult(() => api.listInvoices(tenantId), [tenantId]);
  const statusLabel = { paid: t("paid"), open: t("open"), failed: t("failed") } as const;
  const statusClass = { paid: "bg-emerald-50 text-emerald-600", open: "bg-surface text-amber-700", failed: "bg-red-50 text-error" } as const;
  const downloadAll = () => {
    const rows = (invoices.data ?? []).map((inv) => [formatDate(inv.date), planLabel, inv.amount, statusLabel[inv.status]]);
    downloadCsv("invoices.csv", [t("colDate"), t("colDesc"), t("colAmount"), t("colStatus")], rows);
  };
  return (
    <>
      <BackBtn label={t("backToBilling")} onClick={back} />
      <Panel>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <div className="font-heading text-[17px] font-bold text-ink">{t("invoicesTitle")}</div>
          <button type="button" onClick={downloadAll} disabled={invoices.status !== "success"} className="inline-flex items-center gap-1.5 rounded-[10px] border border-subtle bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <Download className="size-3.5" aria-hidden /> {t("downloadAll")}
          </button>
        </div>
        <div className="grid grid-cols-[1.4fr_1.6fr_1fr_0.9fr_0.6fr] gap-2.5 border-b border-default py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
          <span>{t("colDate")}</span><span>{t("colDesc")}</span><span>{t("colAmount")}</span><span>{t("colStatus")}</span><span />
        </div>
        {invoices.status === "loading" && <div className="py-3"><Loading label={tc("states.loading")} card={false} /></div>}
        {invoices.status === "error" && <div className="py-3"><ErrorState onRetry={invoices.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></div>}
        {invoices.status === "success" && invoices.data!.length === 0 && <p className="py-3 text-[13px] text-muted-faint">{t("noInvoices")}</p>}
        {invoices.status === "success" && invoices.data!.map((inv) => (
          <div key={inv.id} className="grid grid-cols-[1.4fr_1.6fr_1fr_0.9fr_0.6fr] items-center gap-2.5 border-b border-subtle py-3 text-[13px] last:border-0">
            <span className="font-bold text-ink">{formatDate(inv.date)}</span>
            <span className="text-muted">{planLabel}</span>
            <span className="font-extrabold text-ink">{inv.amount}</span>
            <span><span className={cn("rounded-pill px-2.5 py-1 text-[11px] font-extrabold", statusClass[inv.status])}>{statusLabel[inv.status]}</span></span>
            <button type="button" onClick={() => openInvoiceDocument(inv, planLabel, "invoice")} className="text-left text-[12.5px] font-extrabold text-primary hover:underline">{t("pdf")}</button>
          </div>
        ))}
      </Panel>
    </>
  );
}

function CancelFlow({ name, tenantId, b, back, onCancelled }: { name: string; tenantId: string; b: BillingState; back: () => void; onCancelled: () => void }) {
  const t = useTranslations("parent.settings.billing");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();
  const reasons = t.raw("reasons") as string[];
  const [reason, setReason] = React.useState(0);
  const [cancelling, setCancelling] = React.useState(false);
  const trialing = b.status === "trialing";
  const trialEndDate = b.trialEndsAt ? formatDate(b.trialEndsAt) : "";

  const confirmCancel = async () => {
    setCancelling(true);
    const r = await api.cancelSubscription(tenantId, reasons[reason]);
    setCancelling(false);
    if (r.status === "success") {
      toast(t("cancelledToast"));
      onCancelled();
    } else {
      // Fail LOUD with the server's actionable message — the cancel did NOT happen.
      toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    }
  };
  return (
    <div className="rounded-[18px] border-[1.5px] border-orange-200 bg-card p-[22px] shadow-card">
      <div className="font-heading text-[17px] font-bold text-ink">{t("cancelHeading")}</div>
      <p className="mb-4 mt-1 text-[13px] text-muted">{t("cancelSub")}</p>
      {trialing && (
        <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3.5 text-[12.5px] leading-relaxed text-sky-900">
          You&apos;re still in your free trial{trialEndDate ? ` (ends ${trialEndDate})` : ""} — cancel now and you won&apos;t be charged anything, ever.
        </div>
      )}
      <div role="radiogroup" className="mb-4 flex flex-col gap-2.5">
        {reasons.map((r, i) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={reason === i}
            onClick={() => setReason(i)}
            className={cn(
              "flex items-center gap-2.5 rounded-[11px] border px-3.5 py-3 text-left text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              reason === i ? "border-primary bg-primary/5 text-ink" : "border-subtle text-muted-strong hover:bg-surface",
            )}
          >
            <span className={cn("grid size-[18px] shrink-0 place-items-center rounded-full border-2", reason === i ? "border-primary" : "border-default")}>
              {reason === i && <span className="size-2 rounded-full bg-primary" />}
            </span>
            {r}
          </button>
        ))}
      </div>
      <div className="mb-[18px] rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-[12.5px] leading-relaxed text-amber-900/90">
        <b>{t("whatYouLose")}</b> {t("whatYouLoseBody", { learner: name })}
      </div>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={back} disabled={cancelling} className="rounded-xl bg-gradient-primary px-[22px] py-3 font-heading text-[14.5px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("keepPlan")}</button>
        <button type="button" onClick={confirmCancel} disabled={cancelling} className="rounded-xl border border-orange-200 bg-card px-5 py-3 text-[13.5px] font-extrabold text-orange-600 hover:bg-orange-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("confirmCancel")}</button>
      </div>
    </div>
  );
}

/** Pending cancellation (cancel_at_period_end) — the plan won't renew; offer reactivation. */
function CancelledCard({ b, name, tenantId, onReactivate }: { b: BillingState; name: string; tenantId: string; onReactivate: () => void }) {
  const t = useTranslations("parent.settings.billing");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  // During a trial the period ends when the trial does — cancelling then means
  // no charge ever happens.
  const endsAt = b.renewsAt || b.trialEndsAt || "";
  const endsDate = endsAt ? formatDate(endsAt) : "";
  async function reactivate() {
    setBusy(true);
    const res = await api.reactivateSubscription(tenantId);
    setBusy(false);
    if (res.status === "success") {
      toast(t("reactivatedToast"), { tone: "success" });
      onReactivate();
    } else {
      toast(errorText(res.error, tc("states.errorTitle")), { tone: "error" });
    }
  }
  return (
    <div className="flex items-start gap-4 rounded-[18px] border-[1.5px] border-amber-200 bg-amber-50/60 p-[22px]">
      <span className="grid size-[42px] shrink-0 place-items-center rounded-xl bg-white">
        <CreditCard className="size-[22px] text-amber-700" aria-hidden />
      </span>
      <div className="flex-1">
        <div className="font-heading text-base font-bold text-ink">{t("cancelledTitle")}</div>
        <p className="mb-1 mt-1 text-[13px] leading-relaxed text-muted">{t("cancelledBody", { learner: name, date: endsDate })}</p>
        <p className="mb-3.5 text-[12.5px] font-bold text-amber-800">
          {endsDate ? `Won't renew after ${endsDate}.` : "Won't renew after the current period."}
          {b.trialEndsAt && !b.renewsAt ? " You won't be charged." : ""}
        </p>
        <button type="button" onClick={reactivate} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-5 py-2.5 font-heading text-sm font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("reactivate")}</button>
      </div>
    </div>
  );
}

/* =============================== TEAM ================================ */
function TeamTab({ learnerId, name }: { learnerId: string; name: string }) {
  const t = useTranslations("parent.settings.team");
  const tc = useTranslations("common");
  // Stay in "loading" until the parent's active learner resolves — otherwise the URL collapses
  // to `/api/family/collaboration//members` and family-svc 404s.
  const team = useResult(
    () => api.listTeamMembers(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );
  const STATUS: Record<string, string> = {
    contributed: "bg-emerald-50 text-emerald-600",
    accepted: "bg-primary/10 text-primary-dark",
    invited: "bg-surface text-amber-700",
  };
  const GRAD = ["from-teal-300 to-teal-600", "from-fuchsia-300 to-fuchsia-600", "from-amber-300 to-amber-500"];
  return (
    <div className="max-w-[780px]">
      <Panel>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
            <p className="mt-0.5 text-[13px] text-muted">{t("desc", { learner: name })}</p>
          </div>
          <Link href={`/parent/learners/${learnerId}/team`} className="rounded-[11px] bg-primary px-4 py-2.5 text-[13px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            {t("manageTeam")}
          </Link>
        </div>
        {team.status === "loading" && <Loading label={tc("states.loading")} />}
        {team.status === "error" && <ErrorState onRetry={team.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />}
        {team.status === "success" && (
          <div className="flex flex-col gap-2.5">
            {team.data!.map((m, i) => {
              const initials = m.name.split(/[\s,]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
              return (
                <div key={m.id} className="flex items-center gap-3.5 rounded-[13px] border border-subtle px-3.5 py-3">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br text-[13px] font-extrabold text-white", GRAD[i % GRAD.length])}>{initials}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-extrabold text-ink">{m.name}</div>
                    <div className="text-xs text-muted-faint">{t(`role.${m.teamRole}`)} · {m.email}</div>
                  </div>
                  <span className={cn("rounded-pill px-2.5 py-1 text-[11px] font-extrabold", STATUS[m.status])}>{t(`status.${m.status}`)}</span>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

/* ============================= SECURITY ============================== */
function SecurityTab() {
  const t = useTranslations("parent.settings.security");
  const tc = useTranslations("common");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const { toast } = useToast();

  const sessionsResult = useResult(() => api.listAccountSessions(), []);
  // Connected accounts now render through the shared ConnectedAccountsPanel
  // (also mounted on caregiver/learner/teacher/therapist settings).
  const [hiddenSessionIds, setHiddenSessionIds] = React.useState<Set<string>>(() => new Set());
  const sessions = React.useMemo(
    () =>
      sessionsResult.status === "success"
        ? (sessionsResult.data ?? []).filter((s) => !hiddenSessionIds.has(s.id)).map((s, index) => ({ ...s, current: index === 0 }))
        : [],
    [hiddenSessionIds, sessionsResult.data, sessionsResult.status],
  );
  const [signOutId, setSignOutId] = React.useState<string | null>(null);
  const [signOutAllOpen, setSignOutAllOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // change password
  const [pwOpen, setPwOpen] = React.useState(false);
  const [pw, setPw] = React.useState({ current: "", next: "", confirm: "" });
  const [pwError, setPwError] = React.useState("");
  const [pwSaving, setPwSaving] = React.useState(false);

  // two-factor: identity-svc exposes no MFA-status read to the web session, so
  // the "On" badge only appears after a confirmed TOTP enrollment in this session.
  const [twoFactorOn, setTwoFactorOn] = React.useState(false);
  const [tfOpen, setTfOpen] = React.useState(false);
  const [tfSecret, setTfSecret] = React.useState("");
  const [tfToken, setTfToken] = React.useState("");
  const [tfCode, setTfCode] = React.useState("");
  const [tfSaving, setTfSaving] = React.useState(false);

  const openPw = () => { setPw({ current: "", next: "", confirm: "" }); setPwError(""); setPwOpen(true); };
  const submitPw = async () => {
    if (!pw.current || !pw.next) { setPwError(tc("validation.required")); return; }
    // Mirrors the server's password policy (identity-svc evaluatePassword) so
    // rejections are explained up front instead of failing with a vague toast.
    const pre = precheckPassword(pw.next, {});
    if (!pre.ok) { setPwError(passwordPolicyMessage(tPolicy, pre.reasons, PASSWORD_MIN_LENGTH) ?? tc("states.errorToast")); return; }
    if (pw.next !== pw.confirm) { setPwError("Passwords don’t match."); return; }
    setPwError("");
    setPwSaving(true);
    const r = await api.changePassword(pw.current, pw.next);
    setPwSaving(false);
    if (r.status === "success") {
      setPwOpen(false);
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      // identity-svc explains policy rejections (breach/reuse/strength) via
      // reasons[]; surface those in the modal rather than a generic toast.
      const details = r.error?.details as { reasons?: string[]; minLength?: number } | undefined;
      const reasonText = passwordPolicyMessage(tPolicy, details?.reasons, details?.minLength ?? PASSWORD_MIN_LENGTH);
      if (reasonText) setPwError(reasonText);
      else toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  const openTwoFactor = async () => {
    setTfOpen(true);
    setTfSecret(""); setTfToken(""); setTfCode("");
    const r = await api.setupTwoFactor();
    if (r.status === "success" && r.data) { setTfSecret(r.data.secret); setTfToken(r.data.enrollToken); }
  };
  const confirmTwoFactor = async () => {
    setTfSaving(true);
    const r = await api.confirmTwoFactor(tfToken, tfCode);
    setTfSaving(false);
    if (r.status === "success") {
      setTwoFactorOn(true);
      setTfOpen(false);
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      toast(tc("states.invalidCodeToast"), { tone: "error" });
    }
  };

  const doSignOut = async (id: string) => {
    setBusy(true);
    const r = await api.signOutSession(id);
    setBusy(false);
    setSignOutId(null);
    if (r.status === "success") {
      setHiddenSessionIds((prev) => new Set(prev).add(id));
      sessionsResult.reload();
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };
  const doSignOutAll = async () => {
    setBusy(true);
    const r = await api.signOutAllSessions();
    setBusy(false);
    setSignOutAllOpen(false);
    if (r.status === "success") {
      setHiddenSessionIds((prev) => {
        const next = new Set(prev);
        sessions.filter((s) => !s.current).forEach((s) => next.add(s.id));
        return next;
      });
      sessionsResult.reload();
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  return (
    <div className="flex max-w-[780px] flex-col gap-4">
      <Panel>
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-primary/10"><Lock className="size-5 text-primary" aria-hidden /></span>
            <div className="flex-1">
              <div className="text-sm font-extrabold text-ink">{t("passwordTitle")}</div>
            </div>
            <button type="button" onClick={openPw} className="rounded-[10px] border border-subtle bg-card px-4 py-2.5 text-[13px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("change")}</button>
          </div>
          <Divider />
          <div className="flex items-center gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-emerald-50"><ShieldCheck className="size-5 text-emerald-500" aria-hidden /></span>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-ink">{t("twoFactorTitle")}</span>
                {twoFactorOn && <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-600">{t("twoFactorOn")}</span>}
              </div>
              <div className="text-[12.5px] text-muted-faint">{t("twoFactorDesc")}</div>
            </div>
            <button type="button" onClick={openTwoFactor} className="rounded-[10px] border border-subtle bg-card px-4 py-2.5 text-[13px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("manage")}</button>
          </div>
        </div>
      </Panel>
      <ConnectedAccountsPanel />
      <Panel>
        <div className="mb-3.5 font-heading text-[15px] font-bold text-ink">{t("sessionsTitle")}</div>
        {sessionsResult.status === "loading" && <Loading label={tc("states.loading")} />}
        {sessionsResult.status === "error" && (
          <ErrorState onRetry={sessionsResult.reload} retryLabel={tc("actions.tryAgain")} />
        )}
        {sessionsResult.status === "success" && sessions.length === 0 && (
          <p className="text-[13px] text-muted-faint">{t("noSessions")}</p>
        )}
        {sessionsResult.status === "success" && sessions.map((s, i) => {
          const meta = [
            s.createdAt ? `Created ${formatDate(s.createdAt)}` : null,
            s.expiresAt ? `Expires ${formatDate(s.expiresAt)}` : null,
          ].filter(Boolean).join(" - ") || "Session metadata unavailable";
          return (
            <div key={s.id} className={cn("flex items-center gap-3.5 py-2.5", i < sessions.length - 1 && "border-b border-subtle")}>
              <Monitor className="size-5 text-primary" aria-hidden />
              <div className="flex-1">
                <div className="flex items-center gap-2 text-[13px] font-extrabold text-ink">
                  {t("sessionLabel")}
                  {s.current && <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-600">{t("thisDevice")}</span>}
                </div>
                <div className="text-xs text-muted-faint">{meta}</div>
              </div>
              {!s.current && (
                <button type="button" onClick={() => setSignOutId(s.id)} className="text-[12.5px] font-extrabold text-orange-600 hover:underline">{t("signOutDevice")}</button>
              )}
            </div>
          );
        })}
      </Panel>
      <button type="button" onClick={() => setSignOutAllOpen(true)} className="self-start rounded-[11px] border border-orange-200 bg-card px-[18px] py-3 text-[13px] font-extrabold text-orange-600 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("signOutAll")}</button>

      {/* Change password */}
      <Modal
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        title={t("passwordTitle")}
        description="Enter your current password and choose a new one."
        size="md"
        footer={
          <>
            <button type="button" onClick={submitPw} disabled={pwSaving} className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("change")}</button>
            <button type="button" onClick={() => setPwOpen(false)} className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{tc("actions.cancel")}</button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <div>
            <Label htmlFor="pw-current">Current password</Label>
            <Input id="pw-current" type="password" value={pw.current} onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))} />
          </div>
          <div>
            <Label htmlFor="pw-next">New password</Label>
            <Input id="pw-next" type="password" value={pw.next} onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))} />
            <p className="mt-1.5 text-[12.5px] text-muted-faint">{tPolicy("hint", { min: PASSWORD_MIN_LENGTH })}</p>
          </div>
          <div>
            <Label htmlFor="pw-confirm">Confirm new password</Label>
            <Input id="pw-confirm" type="password" state={pwError ? "error" : "default"} value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} />
          </div>
          {pwError && <p className="text-[12.5px] font-bold text-error">{pwError}</p>}
        </div>
      </Modal>

      {/* Manage 2FA */}
      <Modal
        open={tfOpen}
        onClose={() => setTfOpen(false)}
        title={t("twoFactorTitle")}
        description={t("twoFactorDesc")}
        size="md"
        footer={
          <>
            <button type="button" onClick={confirmTwoFactor} disabled={tfSaving || tfCode.length < 6} className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{tc("actions.continue")}</button>
            <button type="button" onClick={() => setTfOpen(false)} className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{tc("actions.cancel")}</button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-[13px] text-muted">Scan this secret in your authenticator app, then confirm to keep two-factor enabled.</p>
          <div className="rounded-xl border border-subtle bg-surface px-4 py-3 text-center font-mono text-[15px] font-extrabold tracking-[0.2em] text-ink">
            {tfSecret || "…"}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tf-code">Enter the 6-digit code from your authenticator</Label>
            <Input id="tf-code" inputMode="numeric" maxLength={6} placeholder="123456" value={tfCode} onChange={(e) => setTfCode(e.target.value.replace(/\D/g, ""))} />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={signOutId !== null}
        onClose={() => setSignOutId(null)}
        onConfirm={() => signOutId && doSignOut(signOutId)}
        title={t("signOutDevice")}
        confirmLabel={t("signOutDevice")}
        cancelLabel={tc("actions.cancel")}
        tone="danger"
        loading={busy}
      />
      <ConfirmDialog
        open={signOutAllOpen}
        onClose={() => setSignOutAllOpen(false)}
        onConfirm={doSignOutAll}
        title={t("signOutAll")}
        confirmLabel={t("signOutAll")}
        cancelLabel={tc("actions.cancel")}
        tone="danger"
        loading={busy}
      />
    </div>
  );
}

/* ============================== shared bits ============================== */
function Divider() {
  return <div className="h-px bg-subtle" />;
}

function Toggle({ on, onClick, label, disabled }: { on: boolean; onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-6 w-[42px] shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50",
        on ? "justify-end bg-primary" : "justify-start bg-[#D6CFC2]",
      )}
    >
      <span className="size-5 rounded-full bg-white shadow-sm" />
    </button>
  );
}

function BackBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 self-start text-[13px] font-extrabold text-muted-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <ChevronLeft className="size-4" aria-hidden /> {label}
    </button>
  );
}
