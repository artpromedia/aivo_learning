"use client";

/**
 * Renders the persistent access banner at the top of every caregiver
 * page. It surfaces:
 *  - the active learner the caregiver is currently scoped to,
 *  - the inviting parent's display name,
 *  - and the current status (active / suspended / revoked).
 *
 * Suspended/revoked states are rendered as banners that explain WHY the
 * user can't see content, so the experience is never silently empty.
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck, ShieldAlert, ShieldOff } from "lucide-react";
import { useCaregiverScope } from "./CaregiverScope";

interface Props {
  /** Display label for the active learner (resolved by the parent page). */
  learnerLabel?: string;
}

export function CaregiverAccessBanner({ learnerLabel }: Props) {
  const t = useTranslations("caregiver");
  const { suspended, revoked, invitingParentName, activeLearner } = useCaregiverScope();
  const inviter = invitingParentName ?? t("trustedCaregiver");
  const learner = learnerLabel ?? activeLearner?.learnerId ?? "your learner";

  if (revoked) {
    return (
      <div
        role="alert"
        className="mb-5 flex items-start gap-3 rounded-[16px] border border-rose-200 bg-rose-50 px-4 py-3.5"
      >
        <ShieldOff className="mt-0.5 size-[18px] shrink-0 text-rose-700" aria-hidden />
        <div>
          <div className="text-[13px] font-extrabold text-rose-800">{t("accessRevokedTitle")}</div>
          <div className="text-[12.5px] text-rose-900/80">
            {t("accessRevokedBody", { inviter })}
          </div>
        </div>
      </div>
    );
  }
  if (suspended) {
    return (
      <div
        role="alert"
        className="mb-5 flex items-start gap-3 rounded-[16px] border border-amber-300 bg-amber-50 px-4 py-3.5"
      >
        <ShieldAlert className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />
        <div>
          <div className="text-[13px] font-extrabold text-amber-900">{t("accessSuspendedTitle")}</div>
          <div className="text-[12.5px] text-amber-900/80">
            {t("accessSuspendedBody", { inviter })}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="mb-5 flex items-start gap-3 rounded-[16px] border border-amber-200 bg-amber-50/70 px-4 py-3.5">
      <ShieldCheck className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />
      <div>
        <div className="text-[13px] font-extrabold text-amber-800">{t("accessTitle")}</div>
        <div className="text-[12.5px] text-amber-900/80">
          {t("accessBody", { inviter, learner })}
        </div>
      </div>
    </div>
  );
}
