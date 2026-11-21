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
  ShieldCheck,
  ToggleLeft,
  UserPlus,
} from "lucide-react";
import * as api from "@/lib/api";
import type { DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";
import { Pencil, Plus, X } from "lucide-react";
import { AdminDataGrid } from "@/components/admin/ui/AdminDataGrid";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { statValue } from "@/lib/admin-dashboard/grid-state";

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
      <AdminPageHeader title={t("settingsTitle")} description={t("settingsSub")} />

      {res.status === "loading" && (
        <AdminDataGrid<{ id: string }>
          heading={t("settingsTitle")}
          columns={[]}
          state={{ status: "loading" }}
          rowName={() => t("settingsTitle")}
          sourceId="district-settings"
          emptyTitle={t("settingsTitle")}
        />
      )}
      {res.status === "error" && <AdminUnavailablePanel onRetry={res.reload} />}
      {res.status === "success" && res.data && <SettingsBody d={res.data} t={t} onSaved={res.reload} />}
    </div>
  );
}

type T = ReturnType<typeof useTranslations>;

/**
 * Per-learner drill-down (design §7 — off by default for District). The toggle
 * persists as the `perLearnerDrilldown` boolean in the district
 * feature-override store (`district_settings.feature_overrides`, the row the
 * feature-overrides section below also edits), so it rides the existing
 * `PUT /api/district/settings` write with no new endpoint. Absent key = OFF.
 */
const PER_LEARNER_DRILLDOWN_KEY = "perLearnerDrilldown";

/** Effective drill-down state from the settings read model — the server
 *  boolifies overrides into `features`; the raw jsonb is the back-compat
 *  fallback. Anything else fails CLOSED (off). */
function perLearnerDrilldownEnabled(d: DistrictSettings): boolean {
  const f = d.features.find((x) => x.key === PER_LEARNER_DRILLDOWN_KEY);
  if (f) return f.enabled;
  const raw = d.featureOverrides?.[PER_LEARNER_DRILLDOWN_KEY];
  return raw === true || raw === "true";
}

function SettingsBody({ d, t, onSaved }: { d: DistrictSettings; t: T; onSaved: () => void }) {
  const numberFormat = React.useMemo(() => new Intl.NumberFormat(), []);

  return (
    <div className="space-y-4">
      <AdminStatStrip
        sourceId="district-settings"
        label={t("settingsSectionLicense")}
        items={[
          { id: "seats-used", label: t("settingsSeatsUtilization"), value: statValue(d.license.seatsUsed, numberFormat) },
          { id: "seats-total", label: t("settingsSeatsTotal"), value: statValue(d.license.seatsTotal, numberFormat) },
          { id: "seats-remaining", label: t("settingsSeatsRemaining"), value: statValue(d.license.seatsRemaining, numberFormat) },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
      {/* District profile */}
      <Section icon={<Building2 className="size-5" aria-hidden />} title={t("settingsSectionProfile")}>
        <Field label="" valueNode={<div className="text-base font-bold text-ink">{d.profile.name}</div>} />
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
        <Field label="" valueNode={<div className="text-base font-bold text-ink">{d.orgSystem.displayName || t("notRecorded")}</div>} />
        <Field label={t("settingsStatus")} valueNode={<StatusBadge status={d.orgSystem.status} />} />
      </Section>

      {/* Curriculum policy */}
      <Section
        icon={<BookOpen className="size-5" aria-hidden />}
        title={t("settingsSectionCurriculum")}
        badge={d.curriculumPolicy.source === "platform_default" ? <Badge tone="slate">{t("settingsPlatformDefault")}</Badge> : <Badge tone="teal">{t("settingsConfigured")}</Badge>}
      >
        <Field label={t("settingsCurriculumMode")} value={humanize(d.curriculumPolicy.mode, t("notRecorded"))} />
        <Field label={t("settingsCurriculumDefault")} value={d.curriculumPolicy.defaultCurriculum ?? t("settingsNotSet")} />
        <Field label={t("settingsCurriculumSchoolOverrides")} valueNode={<BoolPill on={d.curriculumPolicy.allowSchoolOverrides} t={t} />} />
        <Field label={t("settingsCurriculumManualOverrides")} valueNode={<BoolPill on={d.curriculumPolicy.allowManualOverrides} t={t} />} />
        <Field label={t("settingsCurriculumUnmapped")} value={humanize(d.curriculumPolicy.unmappedLearnerBehavior, t("notRecorded"))} />
      </Section>

      {/* Usage & license */}
      <Section icon={<Gauge className="size-5" aria-hidden />} title={t("settingsSectionLicense")}>
        <Field label={t("settingsLicensePlan")} value={titleCase(d.license.plan) ?? t("notRecorded")} />
        <Field label={t("settingsLicenseTier")} value={humanize(d.license.licensingTier, t("notRecorded"))} />
        <Field label={t("settingsStatus")} valueNode={<StatusBadge status={d.license.status} />} />
        {d.license.periodEnd && <Field label={t("settingsLicenseRenews")} value={fmtDate(d.license.periodEnd) ?? t("notRecorded")} />}
      </Section>

      {/* Notification preferences — editable (F-35b) */}
      <NotificationsSection d={d} t={t} onSaved={onSaved} />

      {/* SSO configuration — managed on a dedicated encrypted screen */}
      <Section
        icon={<KeyRound className="size-5" aria-hidden />}
        title={t("settingsSectionSsoConfig")}
        badge={<Badge tone="slate">{t("settingsManaged")}</Badge>}
      >
        <Field
          label={t("settingsStatus")}
          valueNode={d.sso.enabled ? <Badge tone="emerald">{t("settingsEnabled")}</Badge> : <Badge tone="slate">{t("settingsNotConfigured")}</Badge>}
        />
        {d.sso.provider && <Field label={t("settingsSsoProvider")} value={titleCase(d.sso.provider) ?? t("notRecorded")} />}
        {d.sso.enabled && <Field label={t("settingsStatus")} value={humanize(d.sso.status, t("notRecorded"))} />}
      </Section>

      {/* Branding — editable (F-35b) */}
      <BrandingSection d={d} t={t} onSaved={onSaved} />

      {/* Feature overrides — editable (F-35b) */}
      <FeatureOverridesSection d={d} t={t} onSaved={onSaved} />

      {/* Privacy & reporting — per-learner drill-down, off by default (design §7) */}
      <PrivacySection d={d} t={t} onSaved={onSaved} />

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
    </div>
  );
}

function Section({
  icon,
  title,
  badge,
  action,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-default bg-card p-5 ">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-sm bg-surface text-primary">{icon}</span>
          <h2 className="font-heading text-base font-bold text-ink">{title}</h2>
        </div>
        <div className="flex items-center gap-2">
          {badge}
          {action}
        </div>
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

/**
 * Shared edit/save/cancel affordances for the editable settings sections
 * (F-35b). `save` performs a REAL awaited `updateDistrictSettings` mutation;
 * on success we toast, close the editor, and call `onSaved()` so the page
 * refetches `GET /api/district/settings` — meaning the saved value is reflected
 * on reload straight from the persisted row.
 */
function useSectionEditor(save: () => Promise<api.DistrictSettingsUpdate | null>, onSaved: () => void, t: T) {
  const { toast } = useToast();
  const [editing, setEditing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const open = () => {
    setError(null);
    setEditing(true);
  };
  const cancel = () => {
    setError(null);
    setEditing(false);
  };
  const commit = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const patch = await save();
      if (patch === null) {
        // nothing to persist — treat as a clean close
        setEditing(false);
        return;
      }
      const r = await api.updateDistrictSettings(patch);
      if (r.status === "success") {
        toast(t("settingsSaved"), { tone: "success" });
        setEditing(false);
        onSaved();
      } else {
        const msg = r.error?.message ?? t("settingsSaveError");
        setError(msg);
        toast(msg, { tone: "error" });
      }
    } catch {
      setError(t("settingsSaveError"));
      toast(t("settingsSaveError"), { tone: "error" });
    } finally {
      setSaving(false);
    }
  };
  return { editing, saving, error, open, cancel, commit };
}

function EditButton({ t, onClick }: { t: T; onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" leftIcon={<Pencil className="size-4" aria-hidden />} onClick={onClick}>
      {t("settingsEdit")}
    </Button>
  );
}

function EditorFooter({
  t,
  saving,
  error,
  onCancel,
  onSave,
}: {
  t: T;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-subtle pt-3">
      {error && (
        <p role="alert" className="text-xs font-semibold text-red-600">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
          {t("settingsCancel")}
        </Button>
        <Button className="admin-primary-action" variant="dark" size="sm" onClick={onSave} loading={saving} disabled={saving}>
          {saving ? t("settingsSaving") : t("settingsSave")}
        </Button>
      </div>
    </div>
  );
}

/** Small controlled on/off toggle used by the editable sections. */
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
        on ? "bg-emerald-500" : "bg-slate-300",
      )}
    >
      <span
        className={cn(
          "inline-block size-5 transform rounded-full bg-white shadow transition-transform",
          on ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

// ---------------------------------------------------------------------------
// Editable sections (F-35b). Each persists via updateDistrictSettings and
// refetches the settings read model on save.
// ---------------------------------------------------------------------------

function NotificationsSection({ d, t, onSaved }: { d: DistrictSettings; t: T; onSaved: () => void }) {
  const [prefs, setPrefs] = React.useState<Record<string, boolean>>({});
  const ed = useSectionEditor(async () => ({ notificationPrefs: prefsFrom(d, prefs) }), onSaved, t);

  // Seed local edit state from the resolved (effective) values when opening.
  const open = () => {
    setPrefs(Object.fromEntries(d.notifications.map((n) => [n.key, n.enabled])));
    ed.open();
  };

  return (
    <Section
      icon={<Bell className="size-5" aria-hidden />}
      title={t("settingsSectionNotificationPrefs")}
      action={ed.editing ? undefined : <EditButton t={t} onClick={open} />}
    >
      {ed.editing ? (
        <div className="flex flex-col gap-2.5">
        {d.notifications.map((n) => {
          const on = ed.editing ? prefs[n.key] ?? n.enabled : n.enabled;
          return (
            <div key={n.key} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-ink">{n.label}</div>
                {!ed.editing && n.source === "default" && (
                  <div className="text-xs text-muted-faint">{t("settingsPlatformDefault")}</div>
                )}
              </div>
              {ed.editing ? (
                <Toggle on={on} onChange={(v) => setPrefs((p) => ({ ...p, [n.key]: v }))} label={n.label} />
              ) : (
                <BoolPill on={on} t={t} onLabel={t("settingsEnabled")} offLabel={t("settingsDisabled")} />
              )}
            </div>
          );
        })}
        </div>
      ) : (
        <AdminDataGrid
          heading={t("settingsSectionNotificationPrefs")}
          sourceId="district-settings"
          columns={[
            { key: "label", label: t("settingsSectionNotificationPrefs"), cardRole: "title", cell: (row) => row.label },
            { key: "status", label: t("settingsStatus"), cardRole: "badge", cell: (row) => <BoolPill on={row.enabled} t={t} onLabel={t("settingsEnabled")} offLabel={t("settingsDisabled")} /> },
            { key: "source", label: t("settingsManaged"), cell: (row) => row.source === "default" ? t("settingsPlatformDefault") : t("settingsConfigured") },
          ]}
          state={{ status: "ready", rows: d.notifications.map((row) => ({ ...row, id: row.key })) }}
          rowName={(row) => row.label}
          emptyTitle={t("settingsSectionNotificationPrefs")}
        />
      )}
      {ed.editing && (
        <EditorFooter t={t} saving={ed.saving} error={ed.error} onCancel={ed.cancel} onSave={ed.commit} />
      )}
    </Section>
  );
}

/** Persist every known notification category so a saved row is authoritative. */
function prefsFrom(d: DistrictSettings, edited: Record<string, boolean>): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const n of d.notifications) out[n.key] = edited[n.key] ?? n.enabled;
  return out;
}

function BrandingSection({ d, t, onSaved }: { d: DistrictSettings; t: T; onSaved: () => void }) {
  const [displayName, setDisplayName] = React.useState("");
  const [primaryColor, setPrimaryColor] = React.useState("#7C3AED");
  const ed = useSectionEditor(
    async () => ({
      branding: {
        displayName: displayName.trim() ? displayName.trim() : null,
        primaryColor: primaryColor,
      },
    }),
    onSaved,
    t,
  );

  const open = () => {
    setDisplayName(d.brandingSummary.displayName ?? "");
    setPrimaryColor(d.brandingSummary.primaryColor ?? "#7C3AED");
    ed.open();
  };

  return (
    <Section
      icon={<Palette className="size-5" aria-hidden />}
      title={t("settingsSectionBranding")}
      badge={
        <Badge tone={d.brandingSummary.source === "custom" ? "teal" : "slate"}>
          {d.brandingSummary.source === "custom" ? t("settingsBrandingCustom") : t("settingsBrandingDefault")}
        </Badge>
      }
      action={ed.editing ? undefined : <EditButton t={t} onClick={open} />}
    >
      {ed.editing ? (
        <div className="flex flex-col gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-muted-faint">{t("settingsBrandingDisplayName")}</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t("settingsBrandingDisplayNamePlaceholder")}
              aria-label={t("settingsBrandingDisplayName")}
              className="w-full rounded-sm border border-default bg-surface px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-muted-faint">{t("settingsBrandingColor")}</span>
            <span className="inline-flex items-center gap-2">
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                aria-label={t("settingsBrandingColor")}
                className="size-9 cursor-pointer rounded border border-default bg-surface"
              />
              <span className="tabular-nums text-sm text-muted-strong">{primaryColor}</span>
            </span>
          </label>
        </div>
      ) : (
        <>
          <Field label={t("settingsBrandingDisplayName")} value={d.brandingSummary.displayName ?? t("settingsNotSet")} />
          <Field
            label={t("settingsBrandingColor")}
            valueNode={
              d.brandingSummary.primaryColor ? (
                <span className="inline-flex items-center gap-2">
                  <span className="size-4 rounded-sm border border-default" style={{ backgroundColor: d.brandingSummary.primaryColor }} aria-hidden />
                  <span className="tabular-nums">{d.brandingSummary.primaryColor}</span>
                </span>
              ) : (
                <span className="text-muted-faint">{t("settingsNotSet")}</span>
              )
            }
          />
          <Field label={t("settingsBrandingLogo")} valueNode={<BoolPill on={d.brandingSummary.hasLogo} t={t} onLabel={t("settingsBrandingCustom")} offLabel={t("settingsBrandingDefault")} />} />
        </>
      )}
      {ed.editing && (
        <EditorFooter t={t} saving={ed.saving} error={ed.error} onCancel={ed.cancel} onSave={ed.commit} />
      )}
    </Section>
  );
}

/**
 * Privacy & reporting (design §7): per-learner drill-down is OFF by default so
 * district reporting stays aggregate-first — the district console shows school
 * and district trends without opening individual learner records. Saving
 * merges the toggle into the EXISTING feature overrides (never clobbering
 * other keys) and persists through the same `updateDistrictSettings` write the
 * feature-overrides section uses; the learners list and learner detail pages
 * read the saved value and close per-learner links/pages while it is off.
 */
function PrivacySection({ d, t, onSaved }: { d: DistrictSettings; t: T; onSaved: () => void }) {
  const [on, setOn] = React.useState(false);
  const enabled = perLearnerDrilldownEnabled(d);
  const configured =
    d.features.some((f) => f.key === PER_LEARNER_DRILLDOWN_KEY) ||
    Object.prototype.hasOwnProperty.call(d.featureOverrides ?? {}, PER_LEARNER_DRILLDOWN_KEY);
  const ed = useSectionEditor(
    async () => {
      // Preserve every other stored override; only this key changes.
      const merged: Record<string, boolean> = Object.fromEntries(d.features.map((f) => [f.key, f.enabled]));
      merged[PER_LEARNER_DRILLDOWN_KEY] = on;
      return { featureOverrides: merged };
    },
    onSaved,
    t,
  );

  const open = () => {
    setOn(enabled);
    ed.open();
  };

  return (
    <Section
      icon={<ShieldCheck className="size-5" aria-hidden />}
      title={t("settingsSectionPrivacy")}
      badge={configured ? <Badge tone="teal">{t("settingsConfigured")}</Badge> : <Badge tone="slate">{t("settingsPlatformDefault")}</Badge>}
      action={ed.editing ? undefined : <EditButton t={t} onClick={open} />}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-bold text-ink">{t("settingsPerLearnerDrilldown")}</span>
        {ed.editing ? (
          <Toggle on={on} onChange={setOn} label={t("settingsPerLearnerDrilldown")} />
        ) : (
          <BoolPill on={enabled} t={t} onLabel={t("settingsEnabled")} offLabel={t("settingsDisabled")} />
        )}
      </div>
      <p className="text-xs leading-relaxed text-muted-faint">{t("settingsPerLearnerDrilldownHint")}</p>
      {ed.editing && (
        <EditorFooter t={t} saving={ed.saving} error={ed.error} onCancel={ed.cancel} onSave={ed.commit} />
      )}
    </Section>
  );
}

function FeatureOverridesSection({ d, t, onSaved }: { d: DistrictSettings; t: T; onSaved: () => void }) {
  const [flags, setFlags] = React.useState<Record<string, boolean>>({});
  const [newKey, setNewKey] = React.useState("");
  const ed = useSectionEditor(async () => ({ featureOverrides: flags }), onSaved, t);

  const open = () => {
    setFlags(Object.fromEntries(d.features.map((f) => [f.key, f.enabled])));
    setNewKey("");
    ed.open();
  };

  const addKey = () => {
    const key = newKey.trim();
    if (!key) return;
    setFlags((f) => ({ ...f, [key]: true }));
    setNewKey("");
  };

  const entries = Object.entries(flags);

  return (
    <Section
      icon={<ToggleLeft className="size-5" aria-hidden />}
      title={t("settingsSectionFeatureOverrides")}
      action={ed.editing ? undefined : <EditButton t={t} onClick={open} />}
    >
      {ed.editing ? (
        <div className="flex flex-col gap-2.5">
          {entries.length === 0 && <p className="text-sm text-muted-faint">{t("settingsFeaturesEmpty")}</p>}
          {entries.map(([key, on]) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="truncate text-sm font-semibold text-ink">{humanize(key, t("notRecorded"))}</span>
              <div className="flex items-center gap-2">
                <Toggle on={on} onChange={(v) => setFlags((f) => ({ ...f, [key]: v }))} label={humanize(key, t("notRecorded"))} />
                <button
                  type="button"
                  aria-label={`remove ${key}`}
                  onClick={() => setFlags((f) => { const n = { ...f }; delete n[key]; return n; })}
                  className="grid size-7 place-items-center rounded-sm text-muted-faint hover:bg-surface hover:text-ink"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            </div>
          ))}
          <div className="mt-1 flex items-center gap-2">
            <input
              type="text"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKey(); } }}
              placeholder={t("settingsFeatureKeyPlaceholder")}
              aria-label={t("settingsAddFeature")}
              className="flex-1 rounded-sm border border-default bg-surface px-3.5 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={<Plus className="size-4" aria-hidden />}
              onClick={addKey}
              disabled={!newKey.trim()}
            >
              {t("settingsAddFeature")}
            </Button>
          </div>
        </div>
      ) : (
        <AdminDataGrid
          heading={t("settingsSectionFeatureOverrides")}
          sourceId="district-settings"
          columns={[
            { key: "feature", label: t("settingsSectionFeatureOverrides"), cardRole: "title", cell: (feature) => humanize(feature.key, t("notRecorded")) },
            { key: "enabled", label: t("settingsStatus"), cardRole: "badge", cell: (feature) => <BoolPill on={feature.enabled} t={t} onLabel={t("settingsEnabled")} offLabel={t("settingsDisabled")} /> },
          ]}
          state={{ status: "ready", rows: d.features.map((feature) => ({ ...feature, id: feature.key })) }}
          rowName={(feature) => humanize(feature.key, t("notRecorded"))}
          emptyTitle={t("settingsFeaturesEmpty")}
        />
      )}
      {ed.editing && (
        <EditorFooter t={t} saving={ed.saving} error={ed.error} onCancel={ed.cancel} onSave={ed.commit} />
      )}
    </Section>
  );
}

function Field({ label, value, valueNode }: { label: string; value?: string; valueNode?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-subtle py-1.5 last:border-0">
      {label ? <span className="text-xs font-bold text-muted-faint">{label}</span> : <span />}
      {valueNode ?? <span className="text-right text-sm font-semibold text-ink">{value}</span>}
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
    <span className={cn("shrink-0 rounded-chip border px-2.5 py-0.5 text-xs font-extrabold", tones[tone])}>{children}</span>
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

function humanize(s: string | null | undefined, fallback: string): string {
  if (!s) return fallback;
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
