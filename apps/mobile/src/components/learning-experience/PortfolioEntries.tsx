import * as React from "react";
import { Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import {
  getPinnedRevision,
  getPortfolio,
  getSharedPortfolio,
  getSupportAudiences,
  previewPortfolioShare,
  revokePortfolioShare,
  sharePortfolioEntry,
} from "@mobile/lib/learning-experience/api";
import type { ArtifactRevision, PortfolioEntry, SupportAudience } from "@mobile/lib/learning-experience/types";
import { Button, Heading, Notice, lxStyles as styles } from "@mobile/components/learning-experience/ui";

type PinnedRevisionState =
  | { state: "loading" }
  | { state: "ready"; revision: ArtifactRevision }
  | { state: "unshared" }
  | { state: "unavailable" };

/**
 * Portfolio entry list shared by the learner's own portfolio (LearnerPortfolio,
 * web /learner/portfolio) and the work a learner chose to share with a grown-up
 * (ParentPortfolio, web /parent/portfolio).
 *
 * `learnerId` comes from the hosting screen's session identity; while it is
 * absent nothing is requested — a portfolio read is never issued under an
 * empty learner id.
 */
export function PortfolioEntries({ parent, learnerId }: { parent: boolean; learnerId: string | null }) {
  const t = useTranslations("learningExperience");
  const [entries, setEntries] = React.useState<PortfolioEntry[] | null>(null);
  const [revisions, setRevisions] = React.useState<Record<string, PinnedRevisionState>>({});
  const [audiences, setAudiences] = React.useState<SupportAudience[]>([]);
  const [selectedAudience, setSelectedAudience] = React.useState<Record<string, string>>({});
  const [previewedAudience, setPreviewedAudience] = React.useState<Record<string, { audienceId: string; revisionId: string } | undefined>>({});
  const [previewEntryId, setPreviewEntryId] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState("");
  React.useEffect(() => {
    if (!learnerId) {
      setEntries(null);
      return;
    }
    let active = true;
    if (!parent) {
      void getSupportAudiences(learnerId).then((result) => {
        if (active && result.ok) setAudiences(result.data.audiences);
      });
    }
    const request = parent ? getSharedPortfolio(learnerId) : getPortfolio(learnerId);
    void request.then(async (result) => {
      if (!active) return;
      if (!result.ok) {
        setEntries(null);
        return;
      }
      setEntries(result.data.entries);
      setRevisions(Object.fromEntries(result.data.entries.map((entry) => [entry.entryId, { state: "loading" as const }])));
      const pinned = await Promise.all(result.data.entries.map(async (entry) => ({
        entryId: entry.entryId,
        result: await getPinnedRevision(entry.entryId),
      })));
      if (!active) return;
      setRevisions(Object.fromEntries(pinned.map(({ entryId, result: revisionResult }) => [
        entryId,
        revisionResult.ok
          ? { state: "ready" as const, revision: revisionResult.data }
          : revisionResult.kind === "forbidden"
            ? { state: "unshared" as const }
            : { state: "unavailable" as const },
      ])));
    });
    return () => { active = false; };
  }, [parent, learnerId]);

  const entriesUnavailable = entries === null;
  return <>
    {entriesUnavailable ? <Notice>{t("portfolio.revisionUnavailable")}</Notice> : null}
    {entries?.length === 0 ? <Notice>{t(parent ? "portfolio.noSharedWork" : "portfolio.empty")}</Notice> : null}
    {entries?.map((entry) => {
      const pinned = revisions[entry.entryId] ?? { state: "loading" as const };
      const canPreview = parent || previewEntryId === entry.entryId;
      const audienceId = selectedAudience[entry.entryId];
      const audience = audiences.find((item) => item.relationshipId === audienceId);
      const showPinnedRevision = () => {
        if (pinned.state === "unshared") return <Notice>{t("portfolio.thisWasUnshared")}</Notice>;
        if (pinned.state === "unavailable") return <Notice>{t("portfolio.revisionUnavailable")}</Notice>;
        if (pinned.state === "loading") return <Notice>{t("portfolio.loadingRevision")}</Notice>;
        const content = pinned.revision.content;
        if (content.kind === "text") return <Text style={styles.body}>{content.text}</Text>;
        if (content.kind === "photo") return <Text style={styles.body}>{t("portfolio.photoAltText", { altText: content.altText })}</Text>;
        return <Notice>{t("portfolio.otherContent")}</Notice>;
      };
      return <View style={styles.card} key={entry.entryId}>
        <Heading>{entry.title}</Heading>
        <Text style={styles.body}>{t(entry.visibility === "private" ? "portfolio.private" : "portfolio.shared")}</Text>
        {entry.reflection ? <Text style={styles.body}>{entry.reflection}</Text> : null}
        {canPreview ? <View style={styles.card}>
          <Text style={styles.body}>{t("portfolio.pinnedVersion")}</Text>
          {showPinnedRevision()}
          {!parent ? <>
            <Text style={styles.body}>{t("portfolio.chooseWhoCanSee")}</Text>
            {audiences.filter((item) => ["guardian", "teacher", "care_team"].includes(item.kind)).map((item) => <Button key={item.relationshipId} label={item.label} selected={audienceId === item.relationshipId} onPress={() => {
              setSelectedAudience((old) => ({ ...old, [entry.entryId]: item.relationshipId }));
              setPreviewedAudience((old) => ({ ...old, [entry.entryId]: undefined }));
              void previewPortfolioShare(entry.entryId, item.kind).then((result) => {
                if (!result.ok) {
                  setMessage(t("portfolio.shareFailed"));
                  return;
                }
                setRevisions((old) => ({ ...old, [entry.entryId]: { state: "ready", revision: result.data.revision } }));
                setPreviewedAudience((old) => ({ ...old, [entry.entryId]: { audienceId: item.relationshipId, revisionId: result.data.revision.revisionId } }));
              });
            }} />)}
            {audience ? <Notice>{t("portfolio.preview", { audience: audience.label, title: entry.title })}</Notice> : null}
            <Button label={t("portfolio.shareThisVersion")} disabled={!audience || pinned.state !== "ready" || (previewedAudience[entry.entryId]?.audienceId !== audienceId || previewedAudience[entry.entryId]?.revisionId !== entry.revisionId)} onPress={() => {
              if (!audience) return;
              void sharePortfolioEntry(entry.entryId, {
                audience: [{ kind: audience.kind as "guardian" | "teacher" | "care_team", relationshipId: audience.relationshipId }],
                revisionId: entry.revisionId,
              }).then((result) => {
                if (!result.ok) {
                  setMessage(t("portfolio.shareFailed"));
                  return;
                }
                setEntries((old) => old?.map((item) => item.entryId === entry.entryId
                  ? { ...item, visibility: "shared", shares: [...item.shares, result.data] }
                  : item) ?? null);
                setPreviewEntryId(null);
                setMessage(t("portfolio.shareSuccess"));
              });
            }} />
          </> : null}
        </View> : !parent ? <Button label={t("portfolio.previewAsAudience")} onPress={() => setPreviewEntryId(entry.entryId)} /> : <View style={styles.card}><Text style={styles.body}>{t("portfolio.pinnedVersion")}</Text>{showPinnedRevision()}</View>}
        {entry.shares.map((share) => <View style={styles.notice} key={share.shareId}>
          <Text style={styles.body}>{t(share.state === "active" ? "portfolio.shared" : "portfolio.revoked")}</Text>
          {(share.downloadedCopies ?? 0) > 0 ? <Text style={styles.body}>{t("portfolio.downloadedCopies", { count: share.downloadedCopies })}</Text> : null}
          <Text style={styles.body}>{t("portfolio.downloadedCopiesNotice")}</Text>
          {!parent && share.state === "active" ? <Button label={t("portfolio.revoke")} onPress={() => void revokePortfolioShare(share.shareId).then((result) => {
            if (!result.ok) return;
            setEntries((old) => old?.map((item) => item.entryId === entry.entryId ? {
              ...item,
              shares: item.shares.map((candidate) => candidate.shareId === share.shareId ? { ...candidate, state: "revoked" } : candidate),
              visibility: item.shares.every((candidate) => candidate.shareId === share.shareId || candidate.state !== "active") ? "private" : item.visibility,
            } : item) ?? null);
          })} /> : null}
        </View>)}
      </View>;
    })}
    {message ? <Notice>{message}</Notice> : null}
  </>;
}
