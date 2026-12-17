"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useFamilyChoice } from "@/components/parent/FamilyChoice";
import { initialsFrom } from "@aivo/identity-display";
import { ChevronLeft, CircleCheck, CirclePause, ClipboardList } from "lucide-react";
import { Avatar } from "@/components/primitives/Avatar";
import { Button } from "@/components/primitives/Button";
import type { Learner } from "@/lib/contracts/types";
import styles from "./FamilyProfileHeader.module.css";

type Props = {
  learnerId: string;
  name: string;
  avatarUrl?: string;
  status: Learner["status"];
  placement: string;
};

const statusIcons = { active: CircleCheck, setup_needed: ClipboardList, inactive: CirclePause };

/** This record is already authorized by the profile layout. The household picker can point elsewhere. */
export function FamilyProfileHeader({ children, ...props }: Props & { children: ReactNode }) {
  return useFamilyChoice() ? <RecordHeader {...props} /> : children;
}

function RecordHeader({ learnerId, name, avatarUrl, status, placement }: Props) {
  const t = useTranslations("parent");
  const labels = {
    active: t("learners.activeLearning"),
    setup_needed: t("learners.assessmentNeeded"),
    inactive: t("settings.account.familyOverview.inactive"),
  };
  const Icon = status === "unknown" ? null : statusIcons[status];
  return (
    <div className={styles.profile}>
      <Button href="/parent/home" variant="ghost" leftIcon={<ChevronLeft size={18} aria-hidden />}>
        {t("learnerProfile.back")}
      </Button>
      <header className={styles.header}>
        <Avatar src={avatarUrl} initials={initialsFrom(name)} alt="" background="var(--access-ink)" />
        <div className={styles.identity}>
          <h1 dir="auto">{name}</h1>
          <div className={styles.meta} data-testid="learner-profile-meta">
            {placement}
            {status !== "unknown" && Icon && (
              <> · <span><Icon aria-hidden size={18} />{labels[status]}</span></>
            )}
          </div>
        </div>
        <Button variant="secondary" shape="rounded" href={`/parent/learners/${encodeURIComponent(learnerId)}/edit`}>
          {t("learnerProfile.editProfile")}
        </Button>
        <Button shape="rounded" href={`/onboarding/pin-gate?learnerId=${encodeURIComponent(learnerId)}`}>
          {t("learnerProfile.openLearning")}
        </Button>
      </header>
    </div>
  );
}
