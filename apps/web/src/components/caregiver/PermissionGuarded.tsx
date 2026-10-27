"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { useCaregiverScope } from "./CaregiverScope";
import { getEffectivePermissions } from "@/lib/api/wire/access";
import { hasPermission as hasCataloguePermission, type EffectivePermissionResult } from "@/lib/contracts/learner-permissions";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";

/**
 * Renders `children` only when the caregiver's effective permission set
 * includes `permission`. Otherwise it renders an accessible
 * "permission denied" panel. This is a UX gate — the backend still
 * enforces the same key.
 */
export function PermissionGuarded({
  permission,
  requestedLearnerId,
  children,
}: {
  permission: string;
  requestedLearnerId?: string | null;
  children: React.ReactNode;
}) {
  const t = useTranslations("caregiver.denied");
  const tc = useTranslations("common");
  const scope = useCaregiverScope();
  const exactGrant = requestedLearnerId
    ? scope.learners.find((learner) => learner.learnerId === requestedLearnerId)
    : null;
  const exactEffective = useResult(
    () => requestedLearnerId && exactGrant
      ? getEffectivePermissions(requestedLearnerId).then((data) => ({ status: "success", data }) as { status: "success"; data: EffectivePermissionResult })
      : Promise.resolve({ status: "success", data: undefined } as { status: "success"; data: undefined }),
    [requestedLearnerId, exactGrant?.learnerId, scope.status],
    { enabled: Boolean(requestedLearnerId && exactGrant && scope.status !== "loading"), identity: requestedLearnerId },
  );
  if (scope.status === "loading" || (requestedLearnerId && exactGrant && exactEffective.status === "loading")) {
    return <Loading label={tc("states.loading")} card />;
  }
  if (requestedLearnerId && !exactGrant) {
    return (
      <div role="alert" className="rounded-[18px] border border-default bg-card p-6 shadow-card">
        <div className="mb-2 text-[14px] font-extrabold text-ink">{tc("states.notFoundTitle")}</div>
        <p className="text-[14px] text-muted">{tc("states.notFoundBody")}</p>
      </div>
    );
  }
  const allowed = requestedLearnerId
    ? exactEffective.status === "success" &&
      Boolean(exactEffective.data) &&
      hasCataloguePermission(exactEffective.data, permission)
    : scope.has(permission);
  if (!allowed) {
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
