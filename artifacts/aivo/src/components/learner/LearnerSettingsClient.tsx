"use client";

import * as React from "react";
import { ConnectedAccountsPanel } from "@/components/account/ConnectedAccountsPanel";
import { LearnerLanguageSection } from "@/components/learner/LearnerLanguageSection";
import { useTranslations } from "next-intl";
import { UserRound } from "lucide-react";
import { initialsFrom } from "@aivo/identity-display";
import type { User } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";

export function LearnerSettingsClient({ user }: { user: User }) {
  const t = useTranslations("learner.settings");
  const { toast } = useToast();
  const [profile, setProfile] = React.useState({ name: user.name, email: user.email });
  const initials = initialsFrom(profile.name);
  const [draft, setDraft] = React.useState(profile);
  const [saving, setSaving] = React.useState(false);

  const saveProfile = async () => {
    setSaving(true);
    const r = await api.updateProfile({ name: draft.name, email: draft.email });
    setSaving(false);
    if (r.status === "success") {
      setProfile(draft);
      toast(t("savedToast"), { tone: "success" });
    } else {
      toast(t("saveFailedToast"), { tone: "error" });
    }
  };

  return (
    <div className="mx-auto max-w-[760px] px-6 pb-16 pt-2 sm:px-8">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-base text-muted">{t("subtitle")}</p>

      <div className="mt-5 rounded-lg border border-subtle bg-white p-5 shadow-card">
        <div className="mb-4 flex items-center gap-4">
          <span className="grid size-[60px] place-items-center rounded-full bg-primary font-heading text-xl font-bold text-white">
            {initials || <UserRound className="size-6" aria-hidden />}
          </span>
          <div>
            <div className="text-base font-extrabold text-ink">{profile.name}</div>
            <div className="text-xs text-muted-faint">{profile.email || t("emailNotConfigured")}</div>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="learner-name">{t("name")}</Label>
            <Input id="learner-name" value={draft.name} onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))} />
          </div>
          <div>
            <Label htmlFor="learner-email">{t("email")}</Label>
            <Input id="learner-email" type="email" value={draft.email} onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))} />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={saveProfile} disabled={saving} className="rounded-lg bg-gradient-primary px-5 py-2.5 text-sm font-extrabold text-white shadow-purple disabled:opacity-60">
            {t("save")}
          </button>
        </div>
      </div>

      {/* Interface language only — the learner's menus, never their teaching language, and
          never a family action (the section enforces both; see its contract note). */}
      <LearnerLanguageSection />

      {/* Linked sign-in identities — same surface as mobile Settings */}
      <ConnectedAccountsPanel />
    </div>
  );
}
