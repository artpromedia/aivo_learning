"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  User as UserIcon,
  Users,
  MessageSquare,
  Plug,
  Download,
  Trash2,
  Pencil,
  ChevronDown,
  ArrowRight,
  ChevronLeft,
  Bell,
  ShieldCheck,
  CreditCard,
  Lock,
  Smartphone,
  Monitor,
  Check,
  type LucideIcon,
} from "lucide-react";
import type { User, BillingState } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { downloadPdf, downloadCsv, downloadJson } from "@/lib/download";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { SavedBanner, PaymentFailed } from "@/components/states/Banners";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { useParentLearners } from "../ParentLearnerContext";

type Tab = "account" | "accessibility" | "notifications" | "privacy" | "billing" | "team" | "security";
const TABS: Tab[] = ["account", "accessibility", "notifications", "privacy", "billing", "team", "security"];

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
        {tab === "accessibility" && <AccessibilityTab name={name} />}
        {tab === "notifications" && <NotificationsTab />}
        {tab === "privacy" && <PrivacyTab />}
        {tab === "billing" && <BillingTab tenantId={tenantId} name={name} />}
        {tab === "team" && <TeamTab learnerId={activeLearner?.id ?? ""} name={name} />}
        {tab === "security" && <SecurityTab />}
      </div>
    </div>
  );
}

/* =============================== ACCOUNT =============================== */
type Sub = "profile" | "family" | "communication" | "connected" | "export" | "delete";
const SUB_ICON: Record<Sub, LucideIcon> = {
  profile: UserIcon,
  family: Users,
  communication: MessageSquare,
  connected: Plug,
  export: Download,
  delete: Trash2,
};

function AccountTab({ user, name, goTab }: { user: User; name: string; goTab: (t: Tab) => void }) {
  const t = useTranslations("parent.settings.account");
  const [sub, setSub] = React.useState<Sub>("profile");
  const subs: Sub[] = ["profile", "family", "communication", "connected", "export", "delete"];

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
        {sub === "family" && <FamilyPanel />}
        {sub === "communication" && <CommunicationPanel />}
        {sub === "connected" && <ConnectedPanel />}
        {sub === "export" && <ExportPanel email={user.email} />}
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
  const [profile, setProfile] = React.useState({ name: user.name, phone: t("phoneValue"), email: user.email });
  const [editOpen, setEditOpen] = React.useState(false);
  const [draft, setDraft] = React.useState(profile);
  const [saving, setSaving] = React.useState(false);

  const openEdit = () => { setDraft(profile); setEditOpen(true); };
  const save = async () => {
    setSaving(true);
    const r = await api.updateProfile({ name: draft.name, email: draft.email, phone: draft.phone });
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
    { label: t("phone"), value: profile.phone },
    { label: t("email"), value: profile.email },
    { label: t("role"), value: t("roleValue") },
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
              <Label htmlFor="profile-phone">{t("phone")}</Label>
              <Input id="profile-phone" type="tel" value={draft.phone} onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="profile-email">{t("email")}</Label>
              <Input id="profile-email" type="email" value={draft.email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} />
            </div>
          </div>
        </Modal>
        <div className="my-5 h-px bg-subtle" />
        <div className="mb-3.5 font-heading text-[15px] font-bold text-ink">{t("langRegionTitle")}</div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label={t("language")} value={t("languageValue")} />
          <SelectField label={t("timezone")} value={t("timezoneValue")} />
        </div>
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

function FamilyPanel() {
  const t = useTranslations("parent.settings.account.family");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [guardians, setGuardians] = React.useState<Guardian[]>([
    { initials: "SH", name: "Sarah Hamilton", meta: `${t("primaryParent")} · sarah.hamilton@email.com`, badge: t("you"), badgeClass: "bg-primary/10 text-primary-dark", bg: "bg-emerald-500" },
    { initials: "MH", name: "Michael Hamilton", meta: `${t("parent")} · m.hamilton@email.com`, badge: t("invited"), badgeClass: "bg-surface text-amber-700", bg: "bg-sky-500" },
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
      const roleLabel = role === "caregiver" ? t("parent") : t(role as "parent");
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
              <option value="caregiver">{t("primaryParent")}</option>
            </select>
          </div>
        </div>
      </Modal>
      <div className="my-[18px] h-px bg-subtle" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-0.5 text-xs font-bold text-muted-faint">{t("emergencyContact")}</div>
          <div className="text-sm font-bold text-ink">{t("emergencyValue")}</div>
        </div>
        <div>
          <div className="mb-0.5 text-xs font-bold text-muted-faint">{t("homeRegion")}</div>
          <div className="text-sm font-bold text-ink">{t("homeRegionValue")}</div>
        </div>
      </div>
    </Panel>
  );
}

function CommunicationPanel() {
  const t = useTranslations("parent.settings.account.communication");
  return (
    <Panel>
      <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
      <p className="mb-4 mt-0.5 text-[13px] text-muted">{t("desc")}</p>
      <Row label={t("preferredMethod")}>
        <Segmented options={[t("email"), t("phone"), t("sms")]} initial={0} />
      </Row>
      <Divider />
      <ToggleRow title={t("quietHoursTitle")} desc={t("quietHoursDesc")} initial />
      <Divider />
      <ToggleRow title={t("careTeamTitle")} desc={t("careTeamDesc")} initial />
      <Divider />
      <Row label={t("commLanguage")}>
        <div className="min-w-[220px]"><SelectField value={t("commLanguageValue")} /></div>
      </Row>
    </Panel>
  );
}

type ConnAccount = { key: "google" | "microsoft" | "clever"; letter: string; tint: string; connectedSub: string; connected: boolean };

function ConnectedPanel() {
  const t = useTranslations("parent.settings.account.connected");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [accounts, setAccounts] = React.useState<ConnAccount[]>([
    { key: "google", letter: "G", tint: "bg-red-50 text-red-500", connectedSub: t("googleAccount"), connected: true },
    { key: "microsoft", letter: "M", tint: "bg-sky-50 text-sky-600", connectedSub: "outlook@hotmail.com", connected: false },
    { key: "clever", letter: "C", tint: "bg-indigo-50 text-indigo-500", connectedSub: t("cleverAccount"), connected: true },
  ]);
  const [pending, setPending] = React.useState<string | null>(null);
  const [confirmKey, setConfirmKey] = React.useState<ConnAccount["key"] | null>(null);

  const connect = async (key: ConnAccount["key"]) => {
    const r = await api.connectAccount(key);
    if (r.status === "success") {
      setAccounts((list) => list.map((a) => (a.key === key ? { ...a, connected: true } : a)));
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };
  const disconnect = async (key: ConnAccount["key"]) => {
    setPending(key);
    const r = await api.disconnectAccount(key);
    setPending(null);
    setConfirmKey(null);
    if (r.status === "success") {
      setAccounts((list) => list.map((a) => (a.key === key ? { ...a, connected: false } : a)));
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  return (
    <Panel>
      <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
      <p className="mb-4 mt-0.5 text-[13px] text-muted">{t("desc")}</p>
      <div className="flex flex-col gap-2.5">
        {accounts.map((a) => (
          <div key={a.key} className="flex items-center gap-3.5 rounded-[13px] border border-subtle px-3.5 py-3">
            <span className={cn("grid size-[38px] shrink-0 place-items-center rounded-[10px] text-base font-extrabold", a.tint)}>{a.letter}</span>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-extrabold text-ink">{t(a.key)}</div>
              <div className="text-xs text-muted-faint">{a.connected ? a.connectedSub : t("notConnected")}</div>
            </div>
            {a.connected ? (
              <>
                <span className="rounded-pill bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-600">{t("connected")}</span>
                <button type="button" onClick={() => setConfirmKey(a.key)} className="text-[12.5px] font-extrabold text-error hover:underline">{t("disconnect")}</button>
              </>
            ) : (
              <button type="button" onClick={() => connect(a.key)} className="rounded-[10px] border border-subtle bg-card px-4 py-2 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("connect")}</button>
            )}
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={confirmKey !== null}
        onClose={() => setConfirmKey(null)}
        onConfirm={() => confirmKey && disconnect(confirmKey)}
        title={t("disconnect")}
        body={confirmKey ? `${t("disconnect")} ${t(confirmKey)}?` : undefined}
        confirmLabel={t("disconnect")}
        cancelLabel={tc("actions.cancel")}
        tone="danger"
        loading={pending !== null}
      />
    </Panel>
  );
}

function ExportPanel({ email }: { email: string }) {
  const t = useTranslations("parent.settings.account.export");
  const [requested, setRequested] = React.useState(false);
  const [include, setInclude] = React.useState<Record<string, boolean>>({ reports: true, iep: true, messages: true, history: false });
  const includeKeys = ["reports", "iep", "messages", "history"] as const;
  const formats = ["PDF", "CSV", "JSON"] as const;
  const [format, setFormat] = React.useState(0);

  const requestExport = async () => {
    setRequested(true);
    await api.requestDataExport({
      include: includeKeys.filter((k) => include[k]),
      format: formats[format],
    });
  };

  const downloadRecent = () =>
    downloadJson("aivo-export.json", {
      account: email,
      exportedAt: new Date().toISOString(),
      include: includeKeys.filter((k) => include[k]),
    });

  return (
    <Panel>
      <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
      <p className="mb-4 mt-0.5 text-[13px] text-muted">{t("desc")}</p>
      {requested ? (
        <SavedBanner className="mb-4">{t("requestedTitle")} {t("requestedBody", { email })}</SavedBanner>
      ) : (
        <>
          <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("whatToInclude")}</div>
          <div className="mb-4 flex flex-wrap gap-2">
            {includeKeys.map((k) => {
              const on = include[k];
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setInclude((s) => ({ ...s, [k]: !s[k] }))}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-pill px-3.5 py-2 text-[12.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    on ? "border-[1.5px] border-primary bg-primary/5 text-primary-dark" : "border-[1.5px] border-default bg-card text-muted-faint",
                  )}
                >
                  {on && <Check className="size-3" strokeWidth={3} aria-hidden />}
                  {t(`include.${k}`)}
                </button>
              );
            })}
          </div>
          <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("format")}</div>
          <div className="mb-4" role="radiogroup">
            <div className="inline-flex rounded-[10px] bg-primary/10 p-[3px]">
              {formats.map((o, i) => (
                <button
                  key={o}
                  type="button"
                  role="radio"
                  aria-checked={format === i}
                  onClick={() => setFormat(i)}
                  className={cn(
                    "rounded-lg px-3.5 py-1.5 text-[12.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    format === i ? "bg-primary text-white" : "text-primary",
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
          <button type="button" onClick={requestExport} className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-[22px] py-3 font-heading text-[14.5px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <Download className="size-4" aria-hidden /> {t("requestExport")}
          </button>
        </>
      )}
      <div className="my-[18px] h-px bg-subtle" />
      <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("recentExports")}</div>
      <div className="flex items-center justify-between border-b border-subtle py-2.5">
        <div className="text-[13px] font-bold text-ink">{t("export1")}</div>
        <div className="flex items-center gap-3">
          <span className="rounded-pill bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-600">{t("ready")}</span>
          <button type="button" onClick={downloadRecent} className="text-[12.5px] font-extrabold text-primary hover:underline">{t("download")}</button>
        </div>
      </div>
      <div className="flex items-center justify-between py-2.5">
        <div className="text-[13px] font-bold text-ink">{t("export2")}</div>
        <span className="rounded-pill bg-surface px-2.5 py-1 text-[11px] font-extrabold text-muted-strong">{t("expired")}</span>
      </div>
    </Panel>
  );
}

function DeletePanel({ goTab }: { goTab: (t: Tab) => void }) {
  const t = useTranslations("parent.settings.account.deleteAccount");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const items = t.raw("items") as string[];
  return (
    <div className="rounded-[18px] border-[1.5px] border-red-200 bg-card p-[22px] shadow-card">
      <div className="mb-1.5 flex items-center gap-2.5">
        <span className="grid size-[38px] place-items-center rounded-[11px] bg-red-50">
          <Trash2 className="size-5 text-error" aria-hidden />
        </span>
        <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
      </div>
      <p className="mb-3.5 text-[13px] leading-relaxed text-muted">{t("body")}</p>
      <div className="mb-4 rounded-xl border border-red-200 bg-red-50/50 px-4 py-3.5">
        <div className="mb-1.5 text-[12.5px] font-extrabold text-red-700">{t("whatRemoved")}</div>
        <div className="flex flex-col gap-1.5 text-[12.5px] text-red-900/80">
          {items.map((it) => <div key={it}>• {it}</div>)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} className="rounded-xl bg-error px-5 py-3 text-[13.5px] font-extrabold text-white hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-2">
          {t("deleteBtn")}
        </button>
        <button type="button" onClick={() => goTab("billing")} className="text-[13px] font-extrabold text-primary hover:underline">
          {t("cancelInstead")}
        </button>
      </div>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => { setOpen(false); toast(t("deleteBtn")); }}
        title={t("confirmTitle")}
        body={t("confirmBody")}
        confirmLabel={t("confirmBtn")}
        cancelLabel={tc("actions.cancel")}
        tone="danger"
      />
    </div>
  );
}

function AccountRail({ name, goTab }: { name: string; goTab: (t: Tab) => void }) {
  const t = useTranslations("parent.settings.account.rail");
  const rows = [
    { label: t("textSize"), value: t("textSizeValue") },
    { label: t("textSpacing"), value: t("textSpacingValue") },
    { label: t("font"), value: t("fontValue") },
    { label: t("colorTheme"), value: t("colorThemeValue") },
    { label: t("audioSupport"), value: t("audioValue") },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-1 flex items-center justify-between">
          <div className="font-heading text-[15px] font-bold text-ink">{t("a11yTitle")}</div>
          <ArrowRight className="size-4 text-primary" aria-hidden />
        </div>
        <p className="mb-3.5 text-[12.5px] text-muted-faint">{t("a11yDesc", { learner: name })}</p>
        <div className="flex flex-col gap-3">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-2 text-[13px]">
              <span className="font-bold text-ink-2">{r.label}</span>
              <span className="font-bold text-muted-faint">{r.value}</span>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => goTab("accessibility")} className="mt-3.5 text-[13px] font-extrabold text-primary hover:underline">{t("manageAll")} →</button>
      </div>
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

/* ============================ ACCESSIBILITY ============================ */
function AccessibilityTab({ name }: { name: string }) {
  const t = useTranslations("parent.settings.accessibility");
  return (
    <div className="flex max-w-[780px] flex-col gap-4">
      <Panel>
        <div className="font-heading text-[17px] font-bold text-ink">{t("title", { learner: name })}</div>
        <p className="mb-[18px] mt-0.5 text-[13px] text-muted">{t("desc")}</p>
        <div className="flex flex-col gap-[18px]">
          <SegmentRow title={t("textSize")} desc={t("textSizeDesc")} options={[t("sizeDefault"), t("sizeLarge"), t("sizeXl")]} initial={1} />
          <Divider />
          <SegmentRow title={t("textSpacing")} desc={t("textSpacingDesc")} options={[t("spacingDefault"), t("spacingWide"), t("spacingWider")]} initial={2} />
          <Divider />
          <SegmentRow title={t("font")} desc={t("fontDesc")} options={[t("fontSystem"), t("fontAtkinson"), t("fontDyslexic")]} initial={1} />
          <Divider />
          <SegmentRow title={t("colorTheme")} desc={t("colorThemeDesc")} options={[t("themeCalm"), t("themeBright"), t("themeContrast")]} initial={0} />
        </div>
      </Panel>
      <Panel>
        <div className="flex flex-col gap-4">
          <ToggleRow title={t("readAloud")} desc={t("readAloudDesc")} initial />
          <Divider />
          <ToggleRow title={t("captions")} desc={t("captionsDesc")} initial />
          <Divider />
          <ToggleRow title={t("reduceMotion")} desc={t("reduceMotionDesc")} initial={false} />
        </div>
      </Panel>
    </div>
  );
}

/* =========================== NOTIFICATIONS ============================ */
function NotificationsTab() {
  const t = useTranslations("parent.settings.notifPrefs");
  const rows = t.raw("rows") as { label: string; desc: string }[];
  const channels = [t("email"), t("push"), t("sms")];
  // seed: email mostly on, push selective, sms billing-only
  const seed = [
    [true, true, false],
    [true, true, true],
    [true, false, true],
    [true, true, false],
    [true, false, true],
  ];
  const [grid, setGrid] = React.useState<boolean[][]>(seed);
  const toggle = (r: number, c: number) =>
    setGrid((g) => g.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? !v : v)) : row)));

  return (
    <div className="max-w-[780px]">
      <Panel>
        <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
        <p className="mb-[18px] mt-0.5 text-[13px] text-muted">{t("desc")}</p>
        <div className="grid grid-cols-[1fr_64px_64px_64px] items-center gap-2.5 border-b border-subtle pb-2.5">
          <span />
          {channels.map((c) => (
            <span key={c} className="text-center text-[11px] font-extrabold text-muted-faint">{c}</span>
          ))}
        </div>
        {rows.map((row, ri) => (
          <div key={row.label} className="grid grid-cols-[1fr_64px_64px_64px] items-center gap-2.5 border-b border-subtle py-3.5 last:border-0">
            <div>
              <div className="text-[13.5px] font-extrabold text-ink">{row.label}</div>
              <div className="text-xs text-muted-faint">{row.desc}</div>
            </div>
            {channels.map((c, ci) => (
              <div key={c} className="flex justify-center">
                <MiniToggle on={grid[ri][ci]} onClick={() => toggle(ri, ci)} label={`${row.label} ${c}`} />
              </div>
            ))}
          </div>
        ))}
      </Panel>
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
type BillingView = "overview" | "manage" | "invoices" | "cancel" | "cancelled";

function BillingTab({ tenantId, name }: { tenantId: string; name: string }) {
  const t = useTranslations("parent.settings.billing");
  const tc = useTranslations("common");
  const billing = useResult(() => api.getBilling(tenantId), [tenantId]);
  const [view, setView] = React.useState<BillingView>("overview");

  if (billing.status === "loading") return <div className="max-w-[780px]"><Loading label={tc("states.loading")} /></div>;
  if (billing.status === "error" || !billing.data) {
    return <div className="max-w-[780px]"><ErrorState onRetry={billing.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></div>;
  }
  const b = billing.data;

  return (
    <div className="flex max-w-[780px] flex-col gap-4">
      {view === "overview" && <BillingOverview b={b} name={name} go={setView} tenantId={tenantId} />}
      {view === "manage" && <ManagePlan tenantId={tenantId} back={() => setView("overview")} />}
      {view === "invoices" && <InvoicesView tenantId={tenantId} back={() => setView("overview")} />}
      {view === "cancel" && <CancelFlow name={name} tenantId={tenantId} back={() => setView("overview")} onCancelled={() => setView("cancelled")} />}
      {view === "cancelled" && <CancelledCard b={b} name={name} tenantId={tenantId} onReactivate={() => setView("overview")} />}
    </div>
  );
}

function BillingOverview({ b, name, go, tenantId }: { b: BillingState; name: string; go: (v: BillingView) => void; tenantId: string }) {
  const t = useTranslations("parent.settings.billing");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const pm = b.paymentMethod;
  const pastDue = b.status === "past_due" || (pm ? !pm.valid : false);
  const recent = useResult(() => api.listInvoices(tenantId), [tenantId]);
  const [updatingPayment, setUpdatingPayment] = React.useState(false);

  const updatePayment = async () => {
    setUpdatingPayment(true);
    const r = await api.updatePaymentMethod(tenantId);
    setUpdatingPayment(false);
    if (r.status === "success") {
      toast(t("paymentUpdated"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  return (
    <>
      {pastDue && pm && (
        <PaymentFailed
          title={t("paymentFailed")}
          cardLabel={`${pm.brand} •••• ${pm.last4}`}
          body={t("paymentFailedBody", { card: `${pm.brand} •••• ${pm.last4}`, learner: name })}
          actionLabel={t("updatePayment")}
          onAction={updatePayment}
        />
      )}

      {/* plan card */}
      <div className="parent-hero rounded-[18px] border border-[var(--parent-hero-border)] p-[22px]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-heading text-[19px] font-bold text-ink">{t("planName")}</span>
              <span className={cn("rounded-pill px-2.5 py-1 text-[11px] font-extrabold", pastDue ? "bg-red-50 text-error" : "bg-emerald-50 text-emerald-600")}>
                {pastDue ? t("pastDue") : t("active")}
              </span>
            </div>
            <p className="mt-1.5 text-[13px] text-muted">{t("planDesc")}</p>
          </div>
          <div className="text-right">
            <div className="font-heading text-2xl font-bold text-ink">$19<span className="text-sm text-muted">{t("perMo")}</span></div>
            <div className="text-xs text-muted">{t("nextBilling", { date: formatDate(b.renewsAt) })}</div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button type="button" onClick={() => go("manage")} className="rounded-[11px] bg-primary px-[18px] py-2.5 text-[13px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("managePlan")}</button>
          <button type="button" onClick={() => go("invoices")} className="rounded-[11px] border border-primary-light/60 bg-card px-[18px] py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("viewInvoices")}</button>
        </div>
      </div>

      {/* payment method */}
      <Panel>
        <div className="mb-3.5 font-heading text-[15px] font-bold text-ink">{t("paymentMethodTitle")}</div>
        <div className="flex items-center gap-3.5">
          <span className="grid h-8 w-[46px] shrink-0 place-items-center rounded-[7px] bg-[#1A1F71] text-[11px] font-extrabold text-white">VISA</span>
          <div className="flex-1">
            <div className="text-[13.5px] font-extrabold text-ink">•••• •••• •••• {pm?.last4 ?? "----"}</div>
            {pm && <div className="text-xs text-muted-faint">{t("expires", { month: String(pm.expMonth).padStart(2, "0"), year: String(pm.expYear).slice(-2) })}</div>}
          </div>
          <button type="button" onClick={updatePayment} disabled={updatingPayment} className="rounded-[10px] border border-subtle bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("update")}</button>
        </div>
      </Panel>

      {/* billing history */}
      <Panel>
        <div className="mb-1 font-heading text-[15px] font-bold text-ink">{t("historyTitle")}</div>
        {recent.status === "loading" && <div className="py-3"><Loading label={tc("states.loading")} card={false} /></div>}
        {recent.status === "error" && <div className="py-3"><ErrorState onRetry={recent.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></div>}
        {recent.status === "success" && recent.data!.slice(0, 3).map((inv, i, arr) => {
          const d = formatDate(inv.date);
          return (
            <div key={inv.id} className={cn("flex items-center justify-between py-2.5", i < arr.length - 1 && "border-b border-subtle")}>
              <div className="text-[13px] font-bold text-ink">{d} · {t("planName")}</div>
              <div className="flex items-center gap-3">
                <span className="text-[13px] font-extrabold text-ink">{inv.amount}</span>
                <button type="button" onClick={() => downloadPdf(`receipt-${d}.pdf`, "AIVO Receipt", [d, "AIVO Family Plan", inv.amount])} className="text-[12.5px] font-extrabold text-primary hover:underline">{t("receipt")}</button>
              </div>
            </div>
          );
        })}
      </Panel>

      {/* cancel */}
      <Panel>
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-[220px] flex-1">
            <div className="text-sm font-extrabold text-ink">{t("cancelTitle")}</div>
            <div className="mt-0.5 text-[12.5px] text-muted-faint">{t("cancelBody", { learner: name })}</div>
          </div>
          <button type="button" onClick={() => go("cancel")} className="rounded-[11px] border border-orange-200 bg-card px-[18px] py-2.5 text-[13px] font-extrabold text-orange-600 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("cancel")}</button>
        </div>
      </Panel>
    </>
  );
}

function ManagePlan({ tenantId, back }: { tenantId: string; back: () => void }) {
  const t = useTranslations("parent.settings.billing");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const plans = useResult(() => api.listPlans(), []);
  const [yearly, setYearly] = React.useState(false);
  const [changingPlanId, setChangingPlanId] = React.useState<string | null>(null);

  const changePlan = async (planId: string) => {
    setChangingPlanId(planId);
    const r = await api.changePlan(tenantId, planId);
    setChangingPlanId(null);
    if (r.status === "success") {
      toast(t("planChanged"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  return (
    <>
      <BackBtn label={t("backToBilling")} onClick={back} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-heading text-[18px] font-bold text-ink">{t("choosePlan")}</div>
          <p className="mt-0.5 text-[13px] text-muted">{t("choosePlanSub")}</p>
        </div>
        <div className="flex rounded-[10px] bg-primary/10 p-[3px]">
          <button type="button" onClick={() => setYearly(false)} className={cn("rounded-lg px-3.5 py-1.5 text-[12.5px] font-extrabold", !yearly ? "bg-primary text-white" : "text-primary")}>{t("monthly")}</button>
          <button type="button" onClick={() => setYearly(true)} className={cn("rounded-lg px-3.5 py-1.5 text-[12.5px] font-extrabold", yearly ? "bg-primary text-white" : "text-primary")}>{t("yearly")}</button>
        </div>
      </div>

      {plans.status === "loading" && <Loading label={tc("states.loading")} />}
      {plans.status === "error" && <ErrorState onRetry={plans.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />}
      {plans.status === "success" && (
        <div className="grid gap-3 md:grid-cols-3">
          {plans.data!.map((p) => {
            const price = yearly ? Math.round(p.pricePerMonth * 12 * 0.8) : p.pricePerMonth;
            const per = yearly ? t("perYear") : t("perMo");
            return (
              <div key={p.id} className={cn("relative rounded-[16px] border bg-card p-5", p.current ? "border-primary shadow-card" : "border-default")}>
                {p.current && <span className="absolute right-3.5 top-3.5 rounded-pill bg-primary/10 px-2.5 py-0.5 text-[10px] font-extrabold text-primary-dark">{t("current")}</span>}
                <div className="font-heading text-base font-bold text-ink">{p.name}</div>
                <div className="mt-1.5 font-heading text-[26px] font-bold text-ink">${price}<span className="text-[13px] font-semibold text-muted">{per}</span></div>
                <ul className="mb-4 mt-3 flex flex-col gap-1.5">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-[12.5px] text-muted-strong">
                      <Check className="size-3.5 shrink-0 text-emerald-500" strokeWidth={2.6} aria-hidden /> {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={p.current || changingPlanId !== null}
                  onClick={() => changePlan(p.id)}
                  className={cn(
                    "w-full rounded-[11px] px-4 py-2.5 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60",
                    p.current ? "cursor-default bg-surface text-muted-faint" : "bg-gradient-primary text-white shadow-purple",
                  )}
                >
                  {p.current ? t("currentPlanBtn") : changingPlanId === p.id ? tc("states.loading") : t("upgradeBtn")}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function InvoicesView({ tenantId, back }: { tenantId: string; back: () => void }) {
  const t = useTranslations("parent.settings.billing");
  const tc = useTranslations("common");
  const invoices = useResult(() => api.listInvoices(tenantId), [tenantId]);
  const desc = t("invoiceDesc");
  const paidLabel = t("paid");
  const downloadAll = () => {
    const rows = (invoices.data ?? []).map((inv) => [formatDate(inv.date), desc, inv.amount, paidLabel]);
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
        {invoices.status === "success" && invoices.data!.map((inv) => (
          <div key={inv.id} className="grid grid-cols-[1.4fr_1.6fr_1fr_0.9fr_0.6fr] items-center gap-2.5 border-b border-subtle py-3 text-[13px] last:border-0">
            <span className="font-bold text-ink">{formatDate(inv.date)}</span>
            <span className="text-muted">{t("invoiceDesc")}</span>
            <span className="font-extrabold text-ink">{inv.amount}</span>
            <span><span className="rounded-pill bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-600">{t("paid")}</span></span>
            <button type="button" onClick={() => downloadPdf(`invoice-${formatDate(inv.date)}.pdf`, "AIVO Invoice", [formatDate(inv.date), desc, inv.amount, paidLabel])} className="text-left text-[12.5px] font-extrabold text-primary hover:underline">{t("pdf")}</button>
          </div>
        ))}
      </Panel>
    </>
  );
}

function CancelFlow({ name, tenantId, back, onCancelled }: { name: string; tenantId: string; back: () => void; onCancelled: () => void }) {
  const t = useTranslations("parent.settings.billing");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const reasons = t.raw("reasons") as string[];
  const [reason, setReason] = React.useState(0);
  const [cancelling, setCancelling] = React.useState(false);

  const confirmCancel = async () => {
    setCancelling(true);
    const r = await api.cancelSubscription(tenantId, reasons[reason]);
    setCancelling(false);
    if (r.status === "success") {
      toast(t("cancelledToast"));
      onCancelled();
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };
  return (
    <div className="rounded-[18px] border-[1.5px] border-orange-200 bg-card p-[22px] shadow-card">
      <div className="font-heading text-[17px] font-bold text-ink">{t("cancelHeading")}</div>
      <p className="mb-4 mt-1 text-[13px] text-muted">{t("cancelSub")}</p>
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

function CancelledCard({ b, name, tenantId, onReactivate }: { b: BillingState; name: string; tenantId: string; onReactivate: () => void }) {
  const t = useTranslations("parent.settings.billing");
  const tc = useTranslations("common");
  const { toast } = useToast();
  async function reactivate() {
    const res = await api.reactivateSubscription(tenantId);
    if (res.status === "success") {
      toast(t("reactivatedToast"), { tone: "success" });
      onReactivate();
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  }
  return (
    <div className="flex items-start gap-4 rounded-[18px] border-[1.5px] border-amber-200 bg-amber-50/60 p-[22px]">
      <span className="grid size-[42px] shrink-0 place-items-center rounded-xl bg-white">
        <CreditCard className="size-[22px] text-amber-700" aria-hidden />
      </span>
      <div className="flex-1">
        <div className="font-heading text-base font-bold text-ink">{t("cancelledTitle")}</div>
        <p className="mb-3.5 mt-1 text-[13px] leading-relaxed text-muted">{t("cancelledBody", { learner: name, date: formatDate(b.renewsAt) })}</p>
        <button type="button" onClick={reactivate} className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-5 py-2.5 font-heading text-sm font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("reactivate")}</button>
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
    () => (learnerId ? api.listTeamMembers(learnerId) : new Promise<never>(() => {})),
    [learnerId],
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
  const { toast } = useToast();

  const sessionsResult = useResult(() => api.listAccountSessions(), []);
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

  // two-factor
  const [twoFactorOn, setTwoFactorOn] = React.useState(true);
  const [tfOpen, setTfOpen] = React.useState(false);
  const [tfSecret, setTfSecret] = React.useState("");
  const [tfToken, setTfToken] = React.useState("");
  const [tfCode, setTfCode] = React.useState("");
  const [tfSaving, setTfSaving] = React.useState(false);

  const openPw = () => { setPw({ current: "", next: "", confirm: "" }); setPwError(""); setPwOpen(true); };
  const submitPw = async () => {
    if (!pw.current || !pw.next) { setPwError(tc("validation.required")); return; }
    if (pw.next.length < 8) { setPwError("Password must be at least 8 characters."); return; }
    if (pw.next !== pw.confirm) { setPwError("Passwords don’t match."); return; }
    setPwError("");
    setPwSaving(true);
    const r = await api.changePassword(pw.current, pw.next);
    setPwSaving(false);
    if (r.status === "success") {
      setPwOpen(false);
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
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
              <div className="text-[12.5px] text-muted-faint">{t("passwordDesc")}</div>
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
      <Panel>
        <div className="mb-3.5 font-heading text-[15px] font-bold text-ink">{t("sessionsTitle")}</div>
        {sessionsResult.status === "loading" && <Loading label={tc("states.loading")} />}
        {sessionsResult.status === "error" && (
          <ErrorState onRetry={sessionsResult.reload} retryLabel={tc("actions.tryAgain")} />
        )}
        {sessionsResult.status === "success" && sessions.length === 0 && (
          <p className="text-[13px] text-muted-faint">{tc("states.emptyTitle")}</p>
        )}
        {sessionsResult.status === "success" && sessions.map((s, i) => {
          const Icon = s.current ? Monitor : Smartphone;
          const meta = [
            s.createdAt ? `Created ${formatDate(s.createdAt)}` : null,
            s.expiresAt ? `Expires ${formatDate(s.expiresAt)}` : null,
          ].filter(Boolean).join(" - ") || "Session metadata unavailable";
          return (
            <div key={s.id} className={cn("flex items-center gap-3.5 py-2.5", i < sessions.length - 1 && "border-b border-subtle")}>
              <Icon className="size-5 text-primary" aria-hidden />
              <div className="flex-1">
                <div className="flex items-center gap-2 text-[13px] font-extrabold text-ink">
                  {s.current ? t("device1") : t("device2")}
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
        body={t("device2Meta")}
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

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="min-w-[150px] flex-1 text-[13.5px] font-extrabold text-ink">{label}</div>
      {children}
    </div>
  );
}

function SelectField({ label, value }: { label?: string; value: string }) {
  return (
    <div>
      {label && <div className="mb-1.5 text-xs font-bold text-muted-faint">{label}</div>}
      <div className="flex h-[46px] items-center justify-between rounded-xl border border-subtle px-3.5 text-sm font-semibold text-ink-2">
        {value} <ChevronDown className="size-[15px] text-muted-faint" aria-hidden />
      </div>
    </div>
  );
}

function Segmented({ options, initial }: { options: string[]; initial: number }) {
  const [sel, setSel] = React.useState(initial);
  return (
    <div role="radiogroup" className="flex rounded-[10px] bg-primary/10 p-[3px]">
      {options.map((o, i) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={sel === i}
          onClick={() => setSel(i)}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-[12.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            sel === i ? "bg-primary text-white" : "text-primary",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function SegmentRow({ title, desc, options, initial }: { title: string; desc: string; options: string[]; initial: number }) {
  return (
    <Row label={title}>
      <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-faint">{desc}</div>
        <Segmented options={options} initial={initial} />
      </div>
    </Row>
  );
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex h-6 w-[42px] shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        on ? "justify-end bg-primary" : "justify-start bg-[#D6CFC2]",
      )}
    >
      <span className="size-5 rounded-full bg-white shadow-sm" />
    </button>
  );
}

function MiniToggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex h-[22px] w-9 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        on ? "justify-end bg-primary" : "justify-start bg-[#D6CFC2]",
      )}
    >
      <span className="size-[18px] rounded-full bg-white shadow-sm" />
    </button>
  );
}

function ToggleRow({ title, desc, initial }: { title: string; desc: string; initial: boolean }) {
  const [on, setOn] = React.useState(initial);
  return (
    <div className="flex items-center gap-3.5">
      <div className="flex-1">
        <div className="text-[13.5px] font-extrabold text-ink">{title}</div>
        <div className="text-xs text-muted-faint">{desc}</div>
      </div>
      <Toggle on={on} onClick={() => setOn((v) => !v)} label={title} />
    </div>
  );
}

function BackBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 self-start text-[13px] font-extrabold text-muted-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <ChevronLeft className="size-4" aria-hidden /> {label}
    </button>
  );
}
