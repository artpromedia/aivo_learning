"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

export function DiscoveryResultsReadyCard({ learnerId, name }: { learnerId: string; name: string }) {
  const t = useTranslations("parent.home");
  return (
    <Link
      href={`/onboarding/brain-review?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`}
      className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-default bg-card px-4 py-3 text-sm font-bold text-ink hover:bg-surface"
      data-testid="parent-discovery-results-ready"
    >
      <span>{t("discoveryResultsReady")}</span>
      <span className="font-extrabold text-primary">{t("reviewDiscovery")}</span>
    </Link>
  );
}
