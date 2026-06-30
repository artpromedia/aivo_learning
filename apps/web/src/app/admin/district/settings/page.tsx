"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  Building2,
  GraduationCap,
  BookOpen,
  Gauge,
  Bell,
  KeyRound,
  Palette,
  ToggleLeft,
  UserPlus,
} from "lucide-react";
import * as api from "@/lib/api";
import type { DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

/**
 * District settings console (admin-review Inc 37, expanded).
 *
 * Renders the full, section-per-concern settings picture from
 * `GET /api/district/settings` — district profile, organization (school/program)
 * system, curriculum policy, usage + license, notifications, SSO, branding,
 * feature overrides, and provisioning policy. Every value is REAL (resolved from
 * the tenant / settings / seat / subscription rows) or a clearly-labelled
 * platform default. Sections whose edits live on a dedicated screen show a
 * "Managed by platform admin" badge instead of a dead edit link.
 */
export default function DistrictSettingsPage() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const res = useResult(() => api.getDistrictSettings(), []);

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("settingsTitle")}</h1>
      <p className="mb-5 max-w-3xl text-sm text-muted-faint">{t("settingsSub")}</p>

      {res.status === "loading" && <Loading label={tc("states.loading")} />}
      {res.status === "error" && <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} />}
      {res.status === "success" && res.data && <SettingsBody d={res.data} t={t} />}
    </div>
  );
}

type T = ReturnType<typeof useTranslations>;

function SettingsBody({ d, t }: { d: DistrictSettings; t: T }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* District profile */}
      <Section icon={<Building2 className="size-5" aria-hidden />} title={t("settingsSectionProfile")}>
        <Field label="" valueNode={<div className="text-[15px] font-bold text-ink">{d.profile.name}</div>} />
        <Field label={t("settingsOrgType")} value={d.profile.organizationTypeLabel} />
        <Field
          label={t("settingsStatus")}
          valueNode={<StatusBadge status={d.profile.status} />}
        />
        <Field label={t("settingsLocation")} value={d.profile.location ?? t("settingsNotSet")} />
        <Field label={t("settingsCreated")} value={fmtDate(d.profile.createdAt) ?? t("settingsNotSet")} />
      </Section>

      {/* Organization (school/program) system */}
      <Section icon={<GraduationCap className="size-5" aria-hidden />} title={t("settingsSectionOrgSystem")}>
        <Field label={t("settingsSectionOrgSystem")} value={d.orgSystem.label} />
        <Field label="" valueNode={<div className="text-[15px] font-bold text-ink">{d.orgSystem.displayName}</div>} />
        <Field label={t("settingsStatus")} valueNode={<StatusBadge status={d.orgSystem.status} />} />
      </Section>

      {/* Curriculum policy */}
      <Section
        icon={<BookOpen className="size-5" aria-hidden />}
        title={t("settingsSectionCurriculum")}
        badge={d.curriculumPolicy.source === "platform_default" ? <Badge tone="slate">{t("settingsPlatformDefault")}</Badge> : <Badge tone="teal">{t("settingsConfigured")}</Badge>}
      >
        <Field label={t("settingsCurriculumMode")} value={humanize(d.curriculumPolicy.mode)} />
        <Field label={t("settingsCurriculumDefault")} value={d.curriculumPolicy.defaultCurriculum ?? t("settingsNotSet")} />
        <Field label={t("settingsCurriculumSchoolOverrides")} valueNode={<BoolPill on={d.curriculumPolicy.allowSchoolOverrides} t={t} />} />
        <Field label={t("settingsCurriculumManualOverrides")} valueNode={<BoolPill on={d.curriculumPolicy.allowManualOverrides} t={t} />} />
        <Field label={t("settingsCurriculumUnmapped")} value={humanize(d.curriculumPolicy.unmappedLearnerBehavior)} />
      </Section>

      {/* Usage & license */}
      <Section icon={<Gauge className="size-5" aria-hidden />} title={t("settingsSectionLicense")}>
        <Field label={t("settingsLicensePlan")} value={titleCase(d.license.plan) ?? "—"} />
        <Field label={t("settingsLicenseTier")} value={humanize(d.license.licensingTier) ?? "—"} />
        <Field label={t("settingsStatus")} valueNode={<StatusBadge status={d.license.status} />} />
        {d.license.seatsTotal != null && (
          <div className="pt-1">
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="font-bold text-muted-strong">{t("settingsSeatsUtilization")}</span>
              <span className="tabular-nums text-muted-faint">
                {d.license.seatsUsed ?? 0} / {d.license.seatsTotal}
                {d.license.utilizationPct != null ? ` · ${d.license.utilizationPct}%` : ""}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F1ECE2]">
              <div
                className={cn(
                  "h-full rounded-full",
                  (d.license.utilizationPct ?? 0) >= 90 ? "bg-red-500" : (d.license.utilizationPct ?? 0) >= 75 ? "bg-amber-500" : "bg-teal-500",
                )}
                style={{ width: `${Math.min(100, d.license.utilizationPct ?? 0)}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[11.5px] text-muted-faint">
              <span>{t("settingsSeatsTotal")}: {d.license.seatsTotal}</span>
              {d.license.seatsRemaining != null && <span>{t("settingsSeatsRemaining")}: {d.license.seatsRemaining}</span>}
            </div>
          </div>
        )}
        {d.license.periodEnd && <Field label={t("settingsLicenseRenews")} value={fmtDate(d.license.periodEnd) ?? "—"} />}
      </Section>

      {/* Notification preferences */}
      <Section icon={<Bell className="size-5" aria-hidden />} title={t("settingsSectionNotificationPrefs")}>
        <div className="flex flex-col gap-2.5">
          {d.notifications.map((n) => (
            <div key={n.key} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-bold text-ink">{n.label}</div>
                {n.source === "default" && (
                  <div className="text-[11px] text-muted-faint">{t("settingsPlatformDefault")}</div>
                )}
              </div>
              <BoolPill on={n.enabled} t={t} onLabel={t("settingsEnabled")} offLabel={t("settingsDisabled")} />
            </div>
          ))}
        </div>
      </Section>

      {/* SSO configuration */}
      <Section
        icon={<KeyRound className="size-5" aria-hidden />}
        title={t("settingsSectionSsoConfig")}
        badge={<Badge tone="slate">{t("settingsManaged")}</Badge>}
      >
        <Field
          label={t("settingsStatus")}
          valueNode={d.sso.enabled ? <Badge tone="emerald">{t("settingsEnabled")}</Badge> : <Badge tone="slate">{t("settingsNotConfigured")}</Badge>}
        />
        {d.sso.provider && <Field label={t("settingsSsoProvider")} value={titleCase(d.sso.provider) ?? "—"} />}
        {d.sso.enabled && <Field label={t("settingsStatus")} value={humanize(d.sso.status)} />}
      </Section>

      {/* Branding */}
      <Section
        icon={<Palette className="size-5" aria-hidden />}
        title={t("settingsSectionBranding")}
        badge={<Badge tone={d.brandingSummary.source === "custom" ? "teal" : "slate"}>{d.brandingSummary.source === "custom" ? t("settingsBrandingCustom") : t("settingsBrandingDefault")}</Badge>}
      >
        <Field label={t("settingsBrandingDisplayName")} value={d.brandingSummary.displayName ?? t("settingsNotSet")} />
        <Field
          label={t("settingsBrandingColor")}
          valueNode={
            d.brandingSummary.primaryColor ? (
              <span className="inline-flex items-center gap-2">
                <span className="size-4 rounded-full border border-default" style={{ backgroundColor: d.brandingSummary.primaryColor }} aria-hidden />
                <span className="tabular-nums">{d.brandingSummary.primaryColor}</span>
              </span>
            ) : (
              <span className="text-muted-faint">{t("settingsNotSet")}</span>
            )
          }
        />
        <Field label={t("settingsBrandingLogo")} valueNode={<BoolPill on={d.brandingSummary.hasLogo} t={t} onLabel={t("settingsBrandingCustom")} offLabel={t("settingsBrandingDefault")} />} />
      </Section>

      {/* Feature overrides */}
      <Section icon={<ToggleLeft className="size-5" aria-hidden />} title={t("settingsSectionFeatureOverrides")}>
        {d.features.length === 0 ? (
          <p className="py-2 text-[13px] text-muted-faint">{t("settingsFeaturesEmpty")}</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {d.features.map((f) => (
              <div key={f.key} className="flex items-center justify-between gap-3">
                <span className="truncate text-[13.5px] font-semibold text-ink">{humanize(f.key)}</span>
                <BoolPill on={f.enabled} t={t} onLabel={t("settingsEnabled")} offLabel={t("settingsDisabled")} />
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Provisioning policy */}
      <Section
        icon={<UserPlus className="size-5" aria-hidden />}
        title={t("settingsSectionProvisioning")}
        badge={d.provisioningPolicy.source === "platform_default" ? <Badge tone="slate">{t("settingsPlatformDefault")}</Badge> : <Badge tone="teal">{t("settingsConfigured")}</Badge>}
      >
        {(
          [
            ["settingsProvDistrict", d.provisioningPolicy.districtLearnerProvisioning],
            ["settingsProvSchool", d.provisioningPolicy.schoolLearnerProvisioning],
            ["settingsProvTeacher", d.provisioningPolicy.teacherLearnerProvisioning],
            ["settingsProvBulk", d.provisioningPolicy.bulkImport],
            ["settingsProvParent", d.provisioningPolicy.parentConnectionRequired],
          ] as const
        ).map(([key, on]) => (
          <Field key={key} label={t(key)} valueNode={<BoolPill on={on} t={t} />} />
        ))}
      </Section>
    </div>
  );
}

function Section({
  icon,
  title,
  badge,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-surface text-primary">{icon}</span>
          <h2 className="font-heading text-[16px] font-bold text-ink">{title}</h2>
        </div>
        {badge}
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

function Field({ label, value, valueNode }: { label: string; value?: string; valueNode?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-subtle py-1.5 last:border-0">
      {label ? <span className="text-[12.5px] font-bold text-muted-faint">{label}</span> : <span />}
      {valueNode ?? <span className="text-right text-[13.5px] font-semibold text-ink">{value}</span>}
    </div>
  );
}

function Badge({ tone, children }: { tone: "emerald" | "amber" | "slate" | "teal" | "red"; children: React.ReactNode }) {
  const tones: Record<string, string> = {
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    slate: "bg-slate-50 text-slate-600 border-slate-200",
    teal: "bg-teal-50 text-teal-700 border-teal-200",
    red: "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold", tones[tone])}>{children}</span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  const tone = s === "active" ? "emerald" : s === "suspended" || s === "pending" || s === "grace_period" ? "amber" : s === "archived" || s === "cancelled" ? "slate" : "teal";
  return <Badge tone={tone as "emerald" | "amber" | "slate" | "teal"}>{titleCase(status)}</Badge>;
}

function BoolPill({ on, t, onLabel, offLabel }: { on: boolean; t: T; onLabel?: string; offLabel?: string }) {
  return <Badge tone={on ? "emerald" : "slate"}>{on ? (onLabel ?? t("settingsYes")) : (offLabel ?? t("settingsNo"))}</Badge>;
}

function humanize(s: string | null | undefined): string {
  if (!s) return "—";
  return s
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bB2b\b/i, "B2B");
}

function titleCase(s: string | null | undefined): string | null {
  if (!s) return null;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function fmtDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
