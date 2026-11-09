"use client";

import { useTranslations } from "next-intl";
import type { ArtifactRevision } from "@/lib/api/learning-experience/projects";

export type PortfolioRevisionState =
  | { status: "ready"; revision: ArtifactRevision }
  | { status: "unshared" }
  | { status: "unavailable" };

export function PortfolioRevisionContent({ state }: { state?: PortfolioRevisionState }) {
  const t = useTranslations("learningExperience");

  if (!state) return <p className="mt-3 text-sm text-muted">{t("portfolio.loadingRevision")}</p>;
  if (state.status === "unshared") return <p className="mt-3 text-sm font-semibold text-muted">{t("portfolio.thisWasUnshared")}</p>;
  if (state.status === "unavailable") return <p className="mt-3 text-sm text-muted">{t("portfolio.revisionUnavailable")}</p>;

  const { content } = state.revision;
  if (content.kind === "text") {
    return <p className="mt-3 whitespace-pre-wrap text-sm">{content.text}</p>;
  }
  if (content.kind === "photo") {
    return <p className="mt-3 text-sm">{t("portfolio.photoAltText", { altText: content.altText })}</p>;
  }
  return <p className="mt-3 text-sm text-muted">{t("portfolio.otherContent")}</p>;
}
