"use client";

import { useTranslations } from "next-intl";
import { Card } from "@/components/primitives";
import { AdminLanguagePicker } from "@/components/language/AdminLanguagePicker";
import type { LanguageAnnouncements } from "@/i18n/announcements";

/**
 * The interface-language row of /platform/settings. Its own section, above the
 * account tabs: the choice is device-scoped (aivo_admin_locale cookie), so it
 * deliberately does not live inside the server-persisted preference tabs — the
 * worded device note says exactly that. Changing it never touches notification
 * preferences or any other setting.
 */
export function LanguageSettingsCard({ announcements }: { announcements: LanguageAnnouncements }) {
  const t = useTranslations("settings.language");
  return (
    <Card className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="mb-1 font-heading text-base font-semibold text-ink">{t("title")}</h2>
          <p className="text-xs text-slate-500">
            {t("help")} {t("deviceNote")}
          </p>
        </div>
        <AdminLanguagePicker announcements={announcements} variant="light" align="end" testIdPrefix="pa-lang-settings" />
      </div>
    </Card>
  );
}
