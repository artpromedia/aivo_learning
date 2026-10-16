"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import { listAdaptiveDomains } from "@/lib/api/adaptive-learning";
import { Card } from "@/components/primitives/Card";
import { DomainList } from "./DomainPanels";

/** WS8 D — the domain list embedded on the brain-profile tab. Quiet when the
 *  read is unserved (SERVICE_UNCONFIGURED): never a fabricated list. */
export function BrainDomainListCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("adaptive.domain.page");
  const domains = useResult(() => listAdaptiveDomains(learnerId), [learnerId]);
  if (domains.status !== "success" || !domains.data) return null;
  return (
    <Card padding="md">
      <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("title")}</div>
      <DomainList learnerId={learnerId} domains={domains.data.domains} compact />
    </Card>
  );
}
