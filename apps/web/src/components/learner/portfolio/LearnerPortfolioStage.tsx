"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { PORTFOLIO_SHARE_AUDIENCES, type PortfolioShareAudience } from "@aivo/aivo-intelligence-contracts";
import { StageAction } from "@/components/learner/stage/StageAction";
import { PortfolioRevisionContent, type PortfolioRevisionState } from "@/components/learning-experience/PortfolioRevisionContent";
import {
  getPortfolioEntryRevision,
  listPortfolio,
  previewPortfolioShare,
  revokePortfolioShare,
  sharePortfolioEntry,
  type PortfolioEntry,
  type PortfolioSharePreview,
} from "@/lib/api/learning-experience/projects";
import styles from "./LearnerPortfolioStage.module.css";

export function LearnerPortfolioStage({
  learnerId,
  enabled,
}: {
  learnerId: string;
  enabled: boolean;
}) {
  const t = useTranslations("learningExperience");
  const [entries, setEntries] = React.useState<PortfolioEntry[] | null>(null);
  const [, setRevisions] = React.useState<Record<string, PortfolioRevisionState>>({});
  const [selected, setSelected] = React.useState<Record<string, PortfolioShareAudience | "">>({});
  const [previews, setPreviews] = React.useState<Record<string, PortfolioSharePreview | undefined>>({});
  const [previewLoading, setPreviewLoading] = React.useState<Record<string, boolean>>({});
  const [preview, setPreview] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [offline, setOffline] = React.useState(false);

  const reload = React.useCallback(async () => {
    if (!enabled) return;
    const entryResult = await listPortfolio(learnerId);
    if (entryResult.status === "success" && entryResult.data) {
      const revisionResults = await Promise.all(
        entryResult.data.entries.map(async (entry) => ({
          entryId: entry.entryId,
          result: await getPortfolioEntryRevision(entry.artifactId, entry.revisionId),
        })),
      );
      const nextRevisions: Record<string, PortfolioRevisionState> = {};
      for (const { entryId, result } of revisionResults) {
        nextRevisions[entryId] =
          result.status === "success" && result.data
            ? { status: "ready", revision: result.data }
            : result.status === "error" && result.error?.code === "FORBIDDEN"
              ? { status: "unshared" }
              : { status: "unavailable" };
      }
      setEntries(entryResult.data.entries);
      setRevisions(nextRevisions);
      setFailed(false);
      setOffline(revisionResults.some(({ result }) => result.status === "error" && result.error?.code === "SERVICE_UNREACHABLE"));
    } else {
      setEntries(null);
      setRevisions({});
      setFailed(true);
      setOffline(entryResult.status === "error" && entryResult.error?.code === "SERVICE_UNREACHABLE");
    }
  }, [enabled, learnerId]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  if (!enabled || failed || !entries) {
    return (
      <main className={styles.root} data-learner-stage="" data-theme="light" data-testid="learner-portfolio-stage">
        <section className={styles.card}>
          <h1 className={styles.heading}>
            {t("shared.unavailable.title")}
          </h1>
          <p className={styles.subtitle}>
            {offline ? t("shared.offline") : t("shared.unavailable.body")}
          </p>
          <div className={styles.actionsRow}>
            <StageAction
              actionId="portfolio-retry"
              label={t("shared.actions.tryAgain")}
              primary
              minimumTarget={T.geometry.target}
              onPress={() => (enabled ? reload() : window.location.reload())}
            >
              {t("shared.actions.tryAgain")}
            </StageAction>
            <Link
              href="/learner"
              className={styles.actionLink}
              style={{ minHeight: "var(--stage-geometry-target, 64px)" }}
            >
              {t("shared.actions.goBack")}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className={styles.root} data-learner-stage="" data-theme="light" data-testid="learner-portfolio">
      <header className={styles.header}>
        <h1 className={styles.heading}>{t("portfolio.title")}</h1>
        <p className={styles.subtitle}>{t("portfolio.privateByDefault")}</p>
      </header>

      {entries.length === 0 ? (
        <section className={styles.card}>
          <p className={styles.subtitle}>{t("portfolio.empty")}</p>
        </section>
      ) : null}

      <ul className={styles.grid}>
        {entries.map((entry) => {
          const audience = selected[entry.entryId] || "";
          const sharePreview = previews[entry.entryId];
          const previewIsCurrent =
            sharePreview?.audience === audience && sharePreview.revision.revisionId === entry.revisionId;

          return (
            <li key={entry.entryId} className={styles.card}>
              <h2 className={styles.cardTitle}>{entry.title}</h2>
              <p className={styles.meta}>
                {entry.visibility === "private" ? t("portfolio.private") : t("portfolio.shared")}
              </p>
              {entry.reflection ? <p className={styles.body}>{entry.reflection}</p> : null}

              <div className={styles.actionsRow}>
                <StageAction
                  actionId={`portfolio-preview-toggle-${entry.entryId}`}
                  label={t("portfolio.previewAsAudience")}
                  minimumTarget={T.geometry.target}
                  expanded={preview === entry.entryId}
                  onPress={() => setPreview(preview === entry.entryId ? null : entry.entryId)}
                >
                  {t("portfolio.previewAsAudience")}
                </StageAction>
              </div>

              {preview === entry.entryId ? (
                <div className={styles.sharePanel}>
                  <label className={styles.fieldLabel}>
                    <span>{t("portfolio.chooseWhoCanSee")}</span>
                    <select
                      className={styles.select}
                      style={{ minHeight: "var(--stage-geometry-target, 64px)" }}
                      value={selected[entry.entryId] ?? ""}
                      onChange={(event) => {
                        setSelected({ ...selected, [entry.entryId]: event.target.value as PortfolioShareAudience | "" });
                        setPreviews((current) => ({ ...current, [entry.entryId]: undefined }));
                      }}
                    >
                      <option value="">{t("portfolio.chooseSomeone")}</option>
                      {PORTFOLIO_SHARE_AUDIENCES.map((item) => (
                        <option key={item} value={item}>
                          {t(`supportRequests.audiences.${item}`)}
                        </option>
                      ))}
                    </select>
                  </label>

                  {audience ? (
                    <div className={styles.actionsRow}>
                      <StageAction
                        actionId={`portfolio-preview-run-${entry.entryId}`}
                        label={
                          previewLoading[entry.entryId]
                            ? t("portfolio.loadingRevision")
                            : t("portfolio.previewAs", { audience: t(`supportRequests.audiences.${audience}`) })
                        }
                        minimumTarget={T.geometry.target}
                        disabled={previewLoading[entry.entryId]}
                        onPress={async () => {
                          setPreviewLoading({ ...previewLoading, [entry.entryId]: true });
                          const result = await previewPortfolioShare(entry.entryId, audience as PortfolioShareAudience);
                          if (result.status === "success" && result.data) {
                            setPreviews({ ...previews, [entry.entryId]: result.data });
                          } else {
                            setPreviews({ ...previews, [entry.entryId]: undefined });
                          }
                          setPreviewLoading({ ...previewLoading, [entry.entryId]: false });
                        }}
                      >
                        {previewLoading[entry.entryId]
                          ? t("portfolio.loadingRevision")
                          : t("portfolio.previewAs", { audience: t(`supportRequests.audiences.${audience}`) })}
                      </StageAction>
                    </div>
                  ) : null}

                  {sharePreview && previewIsCurrent ? (
                    <>
                      <p className={styles.previewBox}>
                        {t("portfolio.preview", {
                          audience:
                            sharePreview.members.map((member) => member.displayName).join(", ") ||
                            t(`supportRequests.audiences.${sharePreview.audience}`),
                          title: entry.title,
                        })}
                      </p>
                      <p className={styles.meta}>{t("portfolio.pinnedVersion")}</p>
                      <PortfolioRevisionContent state={{ status: "ready", revision: sharePreview.revision }} />
                      <p className={styles.meta}>{sharePreview.copyNotice}</p>
                    </>
                  ) : null}

                  {audience ? (
                    <div className={styles.actionsRow}>
                      <StageAction
                        actionId={`portfolio-share-confirm-${entry.entryId}`}
                        label={t("portfolio.shareThisVersion")}
                        primary
                        minimumTarget={T.geometry.target}
                        disabled={!previewIsCurrent || !sharePreview?.audienceAvailable || !sharePreview?.mediaReady}
                        onPress={async () => {
                          if (!previewIsCurrent) return;
                          const result = await sharePortfolioEntry(entry.entryId, audience as PortfolioShareAudience);
                          if (result.status === "success" && result.data) {
                            const share = result.data;
                            setEntries(
                              entries.map((item) =>
                                item.entryId === entry.entryId
                                  ? { ...item, visibility: "shared", shares: [...item.shares, share] }
                                  : item,
                              ),
                            );
                            setPreview(null);
                          }
                        }}
                      >
                        {t("portfolio.shareThisVersion")}
                      </StageAction>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {entry.shares.length > 0 ? (
                <ul className={styles.shareList}>
                  {entry.shares.map((share) => (
                    <li key={share.shareId} className={styles.shareItem}>
                      <span className={styles.body}>
                        {share.audienceNames.join(", ") || t(`supportRequests.audiences.${share.audience}`)} ·{" "}
                        {share.state === "active" ? t("portfolio.shared") : t("portfolio.revoked")}
                      </span>
                      {share.state === "active" ? (
                        <StageAction
                          actionId={`portfolio-revoke-${share.shareId}`}
                          label={t("portfolio.revoke")}
                          minimumTarget={T.geometry.target}
                          onPress={async () => {
                            const result = await revokePortfolioShare(share.shareId);
                            if (result.status === "success" && result.data) {
                              setEntries(
                                entries.map((item) =>
                                  item.entryId === entry.entryId
                                    ? {
                                        ...item,
                                        shares: item.shares.map((shareItem) =>
                                          shareItem.shareId === share.shareId
                                            ? { ...shareItem, state: "revoked" }
                                            : shareItem,
                                        ),
                                        visibility: item.shares.every(
                                          (shareItem) =>
                                            shareItem.shareId === share.shareId || shareItem.state !== "active",
                                        )
                                          ? "private"
                                          : item.visibility,
                                      }
                                    : item,
                                ),
                              );
                            }
                          }}
                        >
                          {t("portfolio.revoke")}
                        </StageAction>
                      ) : null}
                      {share.copyNotice ? <span className={styles.meta}>{share.copyNotice}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
