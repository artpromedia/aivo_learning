"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictUsage } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

/**
 * District usage & limits — Phase 2 of the admin-review plan (Inc 37).
 *
 * Real GET /api/district/usage: counts come from live tables (users,
 * learners, schools), limits come from `tenants.settings.subscription
 * .limits`. AI calls + tutor sessions are REAL monthly counts (token_usage
 * rows + tutor_sessions started this calendar month), shown with a "this
 * month" badge. Storage is in megabytes and reads 0 until platform storage
 * metering exists (no storage-accounting table today) — never a fake figure.
 */
export default function DistrictUsagePage() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const res = useResult(() => api.getDistrictUsage(), []);

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">
        {t("usageTitle")}
      </h1>
      {res.status === "success" && res.data && (
        <p className="mb-5 text-sm text-muted-faint">
          {t("usageSub", { plan: res.data.plan })}
        </p>
      )}

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} />
        )}
        {res.status === "success" && res.data && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <UsageTile
              label={t("usageUsers")}
              used={res.data.users.used}
              limit={res.data.users.limit}
              limitTemplate={t("usageOf", { limit: res.data.users.limit })}
            />
            <UsageTile
              label={t("usageLearners")}
              used={res.data.learners.used}
              limit={res.data.learners.limit}
              limitTemplate={t("usageOf", { limit: res.data.learners.limit })}
            />
            <UsageTile
              label={t("usageTeachers")}
              used={res.data.teachers.used}
              limit={res.data.teachers.limit}
              limitTemplate={t("usageOf", { limit: res.data.teachers.limit })}
            />
            <UsageTile
              label={t("usageSchools")}
              used={res.data.schools.used}
              limit={res.data.schools.limit}
              limitTemplate={t("usageOf", { limit: res.data.schools.limit })}
            />
            <UsageTile
              label={t("usageAiCalls")}
              used={res.data.aiCalls.used}
              limit={res.data.aiCalls.limit}
              limitTemplate={t("usageOf", { limit: res.data.aiCalls.limit })}
              periodLabel={t("usagePeriodMonthly")}
            />
            <UsageTile
              label={t("usageTutorSessions")}
              used={res.data.tutorSessions.used}
              limit={res.data.tutorSessions.limit}
              limitTemplate={t("usageOf", { limit: res.data.tutorSessions.limit })}
              periodLabel={t("usagePeriodMonthly")}
            />
            <UsageTile
              label={t("usageStorage")}
              used={res.data.storage.usedMb}
              limit={res.data.storage.limitMb}
              limitTemplate={t("usageOfMb", { limitMb: res.data.storage.limitMb })}
              isStorage
            />
          </div>
        )}
      </div>
    </div>
  );
}

function UsageTile({
  label,
  used,
  limit,
  limitTemplate,
  periodLabel,
  isStorage,
}: {
  label: string;
  used: number;
  limit: number;
  limitTemplate: string;
  periodLabel?: string;
  isStorage?: boolean;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const barColor =
    pct >= 90 ? "bg-red-500" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
      <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
        <span>{label}</span>
        {periodLabel && (
          <span className="rounded-full bg-card px-2 py-0.5 text-[10px] normal-case tracking-normal text-muted-strong">
            {periodLabel}
          </span>
        )}
      </div>
      <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
        {used.toLocaleString()}
        {isStorage && "MB"}
      </div>
      <div className="mt-0.5 text-xs text-muted-faint">{limitTemplate}</div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-default/30">
        <div
          className={`h-full ${barColor}`}
          style={{ width: `${pct}%` }}
          aria-hidden
        />
      </div>
    </div>
  );
}

// Surface the imported type so a future contract change shows up at
// compile time.
export type _DistrictUsageContract = DistrictUsage;
