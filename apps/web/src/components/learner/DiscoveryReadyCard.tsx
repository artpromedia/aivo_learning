"use client";

/**
 * Learner hub "Discovery is ready" card (FD-1). Calm, low-stimulation and
 * read-aloud: it appears only when the canonical readiness projection says
 * discovery can start and the learner hasn't finished it (fail closed — any
 * read failure or an older projection renders nothing), and opens the
 * learner's own discovery at /learner/baseline. Submitting an assessment
 * never starts discovery; a person does (owner decision H-1).
 */
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Compass } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { learnerDiscoveryReady } from "@/lib/readiness/model";
import { ReadAloudButton } from "@/components/learner/ReadAloudButton";

export function DiscoveryReadyCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.discoveryReady");
  const readiness = useResult(() => api.getBaselineReadiness(learnerId), [learnerId]);
  if (readiness.status !== "success" || !learnerDiscoveryReady(readiness.data)) return null;

  return (
    <section
      aria-labelledby="discovery-ready-title"
      data-testid="learner-discovery-ready"
      className="mx-auto mb-4 flex w-full max-w-4xl items-start gap-4 rounded-lg border border-default bg-white p-5"
    >
      <Compass className="mt-1 size-6 shrink-0 text-action" strokeWidth={1.75} aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 id="discovery-ready-title" className="font-heading text-xl font-semibold text-ink">
          {t("title")}
        </h2>
        <p className="mt-1 text-base leading-relaxed text-muted-strong">{t("body")}</p>
        <Link
          href="/learner/baseline"
          data-testid="learner-discovery-ready-cta"
          className="mt-3 inline-flex min-h-[56px] items-center rounded-lg bg-action px-6 font-heading text-lg font-semibold text-white hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {t("cta")}
        </Link>
      </div>
      <ReadAloudButton label={t("readAloud")} text={`${t("title")}. ${t("body")}`} />
    </section>
  );
}
