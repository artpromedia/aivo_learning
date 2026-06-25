"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

/**
 * District settings — Phase 2 of the admin-review plan (Inc 37).
 *
 * Read-only view of the four district_settings jsonb fields
 * (notificationPrefs, ssoConfig, branding, featureOverrides). Each
 * section renders the top-level key count and a JSON-style preview;
 * edits land via the dedicated SSO, branding, and feature-flag screens
 * (not yet built — tracked separately under Phase 2's
 * /district/settings backlog and the existing feature-flags surface).
 */
export default function DistrictSettingsPage() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const res = useResult(() => api.getDistrictSettings(), []);

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">
        {t("settingsTitle")}
      </h1>
      <p className="mb-5 text-sm text-muted-faint">{t("settingsSub")}</p>

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} />
        )}
        {res.status === "success" && res.data && (
          <div className="grid gap-4 md:grid-cols-2">
            <SettingsSection
              title={t("settingsSectionNotificationPrefs")}
              data={res.data.notificationPrefs}
              emptyLabel={t("settingsEmpty")}
              keyCountTemplate={(count) => t("settingsKeyCount", { count })}
            />
            <SettingsSection
              title={t("settingsSectionSsoConfig")}
              data={res.data.ssoConfig}
              emptyLabel={t("settingsEmpty")}
              keyCountTemplate={(count) => t("settingsKeyCount", { count })}
            />
            <SettingsSection
              title={t("settingsSectionBranding")}
              data={res.data.branding}
              emptyLabel={t("settingsEmpty")}
              keyCountTemplate={(count) => t("settingsKeyCount", { count })}
            />
            <SettingsSection
              title={t("settingsSectionFeatureOverrides")}
              data={res.data.featureOverrides}
              emptyLabel={t("settingsEmpty")}
              keyCountTemplate={(count) => t("settingsKeyCount", { count })}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsSection({
  title,
  data,
  emptyLabel,
  keyCountTemplate,
}: {
  title: string;
  data: Record<string, unknown>;
  emptyLabel: string;
  keyCountTemplate: (count: number) => string;
}) {
  const keys = Object.keys(data ?? {});
  return (
    <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
      <div className="mb-1 text-[13px] font-extrabold text-ink">{title}</div>
      <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-faint">
        {keys.length === 0 ? emptyLabel : keyCountTemplate(keys.length)}
      </div>
      {keys.length > 0 && (
        <pre className="overflow-x-auto rounded-[8px] bg-card p-2 text-[11.5px] leading-relaxed text-muted-strong">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}
