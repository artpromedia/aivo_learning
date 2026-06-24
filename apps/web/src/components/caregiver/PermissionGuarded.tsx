"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { useCaregiverScope } from "./CaregiverScope";

/**
 * Renders `children` only when the caregiver's effective permission set
 * includes `permission`. Otherwise it renders an accessible
 * "permission denied" panel. This is a UX gate — the backend still
 * enforces the same key.
 */
export function PermissionGuarded({
  permission,
  children,
}: {
  permission: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("caregiver.denied");
  const { has, status } = useCaregiverScope();
  if (status === "loading") return null;
  if (!has(permission)) {
    return (
      <div
        role="status"
        className="rounded-[18px] border border-default bg-card p-6 shadow-card"
      >
        <div className="mb-2 flex items-center gap-2 text-[13px] font-extrabold text-muted">
          <Lock className="size-4" aria-hidden /> {t("title")}
        </div>
        <p className="text-[14px] text-muted">{t("body")}</p>
      </div>
    );
  }
  return <>{children}</>;
}
