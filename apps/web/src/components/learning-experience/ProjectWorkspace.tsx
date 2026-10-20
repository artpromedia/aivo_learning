"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { PortfolioRevisionContent } from "@/components/learning-experience/PortfolioRevisionContent";
import { ReflectionForm, type ReflectionAnswers } from "@/components/learning-experience/ReflectionForm";
import { SaveStatus, type SaveState } from "@/components/learning-experience/SaveStatus";
import { isLxEnabled, useLxCapabilities } from "@/lib/api/learning-experience/capabilities";
import { PORTFOLIO_SHARE_AUDIENCES, type ProjectCapabilityCell as ContractProjectCapabilityCell, type PortfolioShareAudience } from "@aivo/aivo-intelligence-contracts";
import {
  addPortfolioEntry,
  completeProject,
  completeProjectMilestone,
  decideProjectSuggestion,
  getProject,
  getProjectCapabilities,
  previewPortfolioShare,
  requestProjectFeedback,
  revisionConflictDetails,
  resolveArtifactConflict,
  saveArtifactRevision,
  sharePortfolioEntry,
  submitProjectReflection,
  uploadProjectPhoto,
  type ArtifactRevision,
  type ArtifactContent,
  type PortfolioSharePreview,
  type Project,
} from "@/lib/api/learning-experience/projects";

function currentRevision(project: Project, artifactId: string): ArtifactRevision | undefined {
  const artifact = project.artifacts.find((item) => item.artifactId === artifactId);
  return artifact?.revisions.find((item) => item.revisionId === artifact.currentRevisionId);
}

function draftStorageKey(accountId: string, projectId: string, artifactId: string) {
  return `lx:draft:${accountId}:${projectId}:${artifactId}`;
}

export function ProjectWorkspace({ learnerId, projectId }: { learnerId: string; projectId: string }) {
  const t = useTranslations("learningExperience");
  const capability = useLxCapabilities(learnerId);
  const enabled = isLxEnabled(capability, "projects");
  const [project, setProject] = useState<Project | null>(null);
  const [cells, setCells] = useState<ContractProjectCapabilityCell[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    const [projectResult, cellResult] = await Promise.all([
      getProject(projectId),
      getProjectCapabilities(learnerId),
    ]);
    if (projectResult.status === "success" && projectResult.data && cellResult.status === "success" && cellResult.data) {
      setProject(projectResult.data);
      setCells(cellResult.data.cells);
      setFailed(false);
      setOffline(false);
    } else {
      setProject(null);
      setCells(null);
      setFailed(true);
      setOffline(
        (projectResult.status === "error" && projectResult.error?.code === "SERVICE_UNREACHABLE")
        || (cellResult.status === "error" && cellResult.error?.code === "SERVICE_UNREACHABLE"),
      );
    }
    setLoading(false);
  }, [enabled, learnerId, projectId]);

  useEffect(() => { void reload(); }, [reload]);

  const finishProject = async () => {
    if (!project || project.state === "completed" || finishing) return;
    setFinishing(true);
    const result = await completeProject(project.projectId, project.version);
    if (result.status === "success" && result.data) {
      setProject(result.data);
      setNotice(t("projects.finishSucceeded"));
    } else if (result.status === "error" && result.error?.code === "stale_version") {
      await reload();
      setNotice(t("projects.finishConflict"));
    } else {
      setNotice(t("projects.finishFailed"));
    }
    setFinishing(false);
  };

  if (capability.status === "loading" || loading) return <p className="p-6 text-muted">{t("projects.openingProject")}</p>;
  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/learner/projects" />;
  if (offline) return <LxOffline onRetry={() => void reload()} backHref="/learner/projects" />;
  if (failed || !project || !cells) return <LxUnavailable onRetry={() => void reload()} backHref="/learner/projects" />;

  const unsupported = cells.filter((cell) => cell.support === "unsupported");
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6" data-testid="project-workspace">
      <header className="rounded-card border border-subtle bg-card p-5 shadow-card">
        <Link href="/learner/projects" className="inline-flex min-h-11 items-center font-bold text-primary underline">{t("projects.myProjects")}</Link>
        <h1 className="mt-2 font-heading text-2xl font-bold text-ink">{project.question}</h1>
        <ul className="mt-2 flex flex-wrap gap-2">
          {project.objectives.map((objective) => <li key={objective.objectiveId} className="rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary">{objective.label}</li>)}
        </ul>
        {unsupported.length ? <ul className="mt-2 flex flex-wrap gap-2 text-sm text-muted">{unsupported.map((cell) => <li key={`${cell.subjectKey}-${cell.responseMethod}`}>{t("projects.unsupportedMode", { mode: t(`projects.responseModes.${cell.responseMethod}`) })}: {cell.explanation}</li>)}</ul> : null}
      </header>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        <section className="min-w-0 space-y-5">
          <Card>
            <h2 className="font-heading text-xl font-bold text-ink">{t("projects.milestones")}</h2>
            <ul className="mt-3 space-y-2">
              {project.milestones.map((milestone) => <li key={milestone.milestoneId} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-subtle p-3">
                <span>{milestone.label}</span>
                {milestone.state === "done" ? <span className="font-semibold text-emerald-700">{t("projects.done")}</span> : <Button className="min-h-11" size="sm" onClick={async () => {
                  const result = await completeProjectMilestone(project.projectId, milestone.milestoneId, milestone.version);
                  if (result.status === "success") void reload();
                  else setNotice(t("projects.milestoneFailed"));
                }}>{t("projects.markDone")}</Button>}
              </li>)}
            </ul>
          </Card>
          {project.artifacts.map((artifact) => (
            <ArtifactEditor
              key={artifact.artifactId}
              accountId={learnerId}
              project={project}
              artifact={artifact}
              onReload={reload}
              onNotice={setNotice}
            />
          ))}
          <Card>
            <h2 className="font-heading text-xl font-bold text-ink">{t("projects.finishReflection")}</h2>
            <p className="mt-1 text-sm text-muted">{t("projects.finishReflectionHint")}</p>
            <ReflectionForm projectMode onSubmit={async (answers) => {
              const result = await submitProjectReflection(project.projectId, {
                ...(answers.tried ? { text: answers.tried } : {}),
                skipped: answers.skipped,
              });
              if (result.status !== "success") throw new Error("Reflection not saved");
            }} />
            {project.state === "completed" ? (
              <p className="mt-4 text-sm font-semibold text-emerald-700">{t("projects.finishSucceeded")}</p>
            ) : (
              <Button className="mt-4 min-h-11" disabled={finishing} onClick={() => void finishProject()}>
                {t("projects.finishProject")}
              </Button>
            )}
          </Card>
        </section>
        <aside className="min-w-0 space-y-5">
          <Card>
            <h2 className="font-heading text-xl font-bold text-ink">{t("projects.feedback")}</h2>
            {project.feedback.length === 0 ? <p className="mt-2 text-sm text-muted">{t("projects.noFeedback")}</p> : (
              <ul className="mt-3 space-y-3">{project.feedback.map((item) => <li key={item.feedbackId} className="rounded-xl border border-subtle p-3">
                {item.currency === "stale" ? <p className="mb-1 text-xs font-bold text-muted">{t("projects.earlierVersion")}</p> : null}
                <p className="text-sm">{item.text}</p>
              </li>)}</ul>
            )}
          </Card>
          <Card>
            <h2 className="font-heading text-xl font-bold text-ink">{t("projects.tutorIdeas")}</h2>
            <ul className="mt-3 space-y-3">{project.suggestions.filter((suggestion) => suggestion.state === "proposed").map((suggestion) => <li key={suggestion.suggestionId} className="rounded-xl border border-primary/20 bg-primary/5 p-3">
              <p className="mb-1 text-xs font-bold text-muted">{t(suggestion.source === "adult" ? "projects.adultSuggestion" : "projects.tutorSuggestion")}</p>
              <p className="text-sm">{suggestion.text}</p>
              <div className="mt-3 flex gap-2">
                <Button className="min-h-11" size="sm" onClick={async () => {
                  const result = await decideProjectSuggestion(project.projectId, suggestion.suggestionId, "accept");
                  if (result.status === "success") void reload();
                  else setNotice(result.error?.code === "suggestion_stale" ? t("projects.suggestionStale") : t("projects.acceptIdeaFailed"));
                }}>{t("projects.accept")}</Button>
                <Button className="min-h-11" size="sm" variant="secondary" onClick={async () => {
                  const result = await decideProjectSuggestion(project.projectId, suggestion.suggestionId, "reject");
                  if (result.status === "success") void reload();
                }}>{t("projects.notNow")}</Button>
              </div>
            </li>)}</ul>
          </Card>
          <Card>
            <h2 className="font-heading text-xl font-bold text-ink">{t("projects.askTutorFeedback")}</h2>
            <p className="mt-1 text-sm text-muted">{t("projects.feedbackRequestHint")}</p>
            {project.artifacts.map((artifact) => <Button key={artifact.artifactId} className="mt-3 w-full" variant="secondary" onClick={async () => {
              const result = await requestProjectFeedback(project.projectId, { artifactId: artifact.artifactId, revisionId: artifact.currentRevisionId });
              setNotice(result.status === "success" ? t("projects.feedbackRequestSent") : t("projects.feedbackRequestFailed"));
            }}>{t("projects.askAbout", { title: artifact.title })}</Button>)}
          </Card>
          {notice ? <p role="status" className="text-sm font-semibold text-muted">{notice}</p> : null}
        </aside>
      </div>
    </main>
  );
}

function ArtifactEditor({
  accountId,
  project,
  artifact,
  onReload,
  onNotice,
}: {
  accountId: string;
  project: Project;
  artifact: Project["artifacts"][number];
  onReload: () => Promise<void>;
  onNotice: (notice: string) => void;
}) {
  const t = useTranslations("learningExperience");
  const revision = currentRevision(project, artifact.artifactId);
  const initialText = revision?.content.kind === "text" ? revision.content.text : "";
  const [text, setText] = useState(initialText);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [restored, setRestored] = useState(false);
  const [conflict, setConflict] = useState<{ theirs: ArtifactRevision; mineId: string; mineText: string; expectedVersion: number } | null>(null);
  const [altText, setAltText] = useState("");
  const [photoState, setPhotoState] = useState("");
  const [audienceId, setAudienceId] = useState("");
  const [portfolioEntry, setPortfolioEntry] = useState("");
  const [portfolioPreview, setPortfolioPreview] = useState<PortfolioSharePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const pendingRevision = useRef<{ draft: string; id: string } | null>(null);
  const key = useMemo(() => draftStorageKey(accountId, project.projectId, artifact.artifactId), [accountId, project.projectId, artifact.artifactId]);

  useEffect(() => {
    try {
      const draft = localStorage.getItem(key);
      if (draft !== null) {
        setText(draft);
        setSaveState("device");
      } else {
        setText(initialText);
      }
    } catch {
      setSaveState("retry");
    }
    setRestored(true);
  }, [initialText, key]);

  const changeText = (next: string) => {
    setText(next);
    setSaveState("device");
    try {
      localStorage.setItem(key, next);
    } catch {
      setSaveState("retry");
    }
  };

  const save = async () => {
    if (!restored) return;
    setSaveState("saving");
    const draft = JSON.stringify({ baseRevisionId: artifact.currentRevisionId || null, text });
    if (pendingRevision.current?.draft !== draft) pendingRevision.current = { draft, id: crypto.randomUUID() };
    const result = await saveArtifactRevision(project.projectId, artifact.artifactId, {
      baseRevisionId: artifact.currentRevisionId || null,
      content: { kind: "text", text },
      clientRevisionId: pendingRevision.current.id,
    });
    if (result.status === "success") {
      pendingRevision.current = null;
      try { localStorage.removeItem(key); } catch { /* local draft storage can be unavailable */ }
      setSaveState("saved");
      setConflict(null);
      await onReload();
      return;
    }
    const versions = revisionConflictDetails(result);
    if (versions) {
      setConflict({ theirs: versions.head, mineId: versions.preserved.revisionId, mineText: text, expectedVersion: versions.expectedVersion });
    }
    setSaveState("retry");
  };

  const resolve = async (keepRevisionId: string, discardRevisionId: string, content: ArtifactContent) => {
    if (!conflict) return;
    const result = await resolveArtifactConflict(project.projectId, artifact.artifactId, {
      keepRevisionId,
      discardRevisionId,
      content,
      expectedVersion: conflict.expectedVersion,
    });
    if (result.status === "success") {
      try { localStorage.removeItem(key); } catch { /* keep the server revision authoritative */ }
      setConflict(null);
      setSaveState("saved");
      await onReload();
    } else onNotice(t("projects.resolveFailed"));
  };

  const revisions = artifact.revisions;
  return (
    <Card data-testid={`artifact-${artifact.artifactId}`}>
      <h2 className="font-heading text-xl font-bold text-ink">{artifact.title}</h2>
      <label className="mt-3 block text-sm font-bold">{t("projects.yourWork")}
        <textarea aria-label={t("projects.artifactTextLabel", { title: artifact.title })} className="mt-1 min-h-48 w-full rounded-input border border-default p-3 font-normal" value={text} onChange={(event) => changeText(event.target.value)} />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={() => void save()}>{t("projects.saveVersion")}</Button>
        <SaveStatus state={saveState} />
      </div>
      {conflict ? (
        <section className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4" aria-label={t("projects.versionConflict")}>
          <h3 className="font-bold text-amber-950">{t("projects.workChangedElsewhere")}</h3>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="rounded-lg bg-white p-3"><h4 className="font-bold">{t("projects.yourVersion")}</h4><p className="mt-1 whitespace-pre-wrap text-sm">{conflict.mineText}</p></div>
            <div className="rounded-lg bg-white p-3"><h4 className="font-bold">{t("projects.otherVersion")}</h4><p className="mt-1 whitespace-pre-wrap text-sm">{conflict.theirs.content.kind === "text" ? conflict.theirs.content.text : t("projects.differentWorkKind")}</p></div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button className="min-h-11" size="sm" onClick={() => void resolve(conflict.mineId, conflict.theirs.revisionId, { kind: "text", text: conflict.mineText })}>{t("projects.keepMine")}</Button>
            <Button className="min-h-11" size="sm" variant="secondary" onClick={() => void resolve(conflict.theirs.revisionId, conflict.mineId, conflict.theirs.content)}>{t("projects.keepOther")}</Button>
            <Button className="min-h-11" size="sm" variant="ghost" onClick={() => void resolve(conflict.mineId, conflict.theirs.revisionId, { kind: "text", text: `${conflict.theirs.content.kind === "text" ? conflict.theirs.content.text : ""}\n\n${conflict.mineText}` })}>{t("projects.putBothTogether")}</Button>
          </div>
        </section>
      ) : null}
      <section className="mt-5">
        <h3 className="font-bold text-ink">{t("projects.versionHistory")}</h3>
        <ol className="mt-2 space-y-2">{revisions.map((item) => <li key={item.revisionId} className="rounded-lg border border-subtle p-3">
          <p className="text-xs text-muted">{new Date(item.createdAt).toLocaleString()}</p>
          <div className="mt-1 flex flex-wrap gap-2">{item.contributions.map((contribution, index) => {
            const label = contribution === "learner_authored" ? t("projects.contributions.me")
              : contribution === "adult_entered_for_learner" || contribution === "adult_scribed_learner_words" ? t("projects.contributions.adultHelped")
                : contribution === "ai_suggestion_accepted" || contribution === "adult_suggestion_accepted" ? t("projects.contributions.acceptedTutorIdea")
                  : t("projects.contributions.adultHelped");
            return <span key={`${item.revisionId}-${index}`} className="rounded-full bg-surface px-2.5 py-1 text-xs font-bold">{label}</span>;
          })}</div>
        </li>)}</ol>
      </section>
      <section className="mt-5 border-t border-subtle pt-4">
        <h3 className="font-bold text-ink">{t("projects.addToPortfolio")}</h3>
        <p className="mt-1 text-sm text-muted">{t("portfolio.privateByDefault")}</p>
        <Button className="mt-2 min-h-11" size="sm" onClick={async () => {
          const result = await addPortfolioEntry({
            learnerId: project.learnerId,
            projectId: project.projectId,
            artifactId: artifact.artifactId,
            revisionId: artifact.currentRevisionId,
            title: artifact.title,
          });
          if (result.status === "success" && result.data) setPortfolioEntry(result.data.entryId);
          else onNotice(t("projects.addToPortfolioFailed"));
        }}>{t("portfolio.addToPortfolio")}</Button>
        {portfolioEntry ? (
          <div className="mt-3 rounded-lg bg-surface p-3">
            <p className="text-sm font-bold">{t("portfolio.entryPrivate")}</p>
            <label className="mt-2 block text-sm">{t("portfolio.chooseWhoCanSee")}
              <select className="mt-1 min-h-11 w-full rounded-input border border-default bg-card px-3" value={audienceId} onChange={async (event) => {
                const audience = event.target.value as PortfolioShareAudience;
                setAudienceId(audience);
                setPortfolioPreview(null);
                if (!audience) return;
                setPreviewLoading(true);
                const result = await previewPortfolioShare(portfolioEntry, audience);
                if (result.status === "success" && result.data) setPortfolioPreview(result.data);
                else onNotice(t("portfolio.previewUnavailable"));
                setPreviewLoading(false);
              }}>
                <option value="">{t("portfolio.chooseSomeone")}</option>
                {PORTFOLIO_SHARE_AUDIENCES.map((audience) => <option key={audience} value={audience}>{t(`supportRequests.audiences.${audience}`)}</option>)}
              </select>
            </label>
            {previewLoading ? <p className="mt-2 text-sm text-muted">{t("portfolio.loadingRevision")}</p> : null}
            {portfolioPreview ? (
              <>
                <div className="mt-2 rounded-lg border border-default bg-card p-3 text-sm">
                  <p>{t("portfolio.preview", { audience: portfolioPreview.members.map((member) => member.displayName).join(", ") || t("portfolio.anAudience"), title: artifact.title })}</p>
                  <PortfolioRevisionContent state={{ status: "ready", revision: portfolioPreview.revision }} />
                  <p className="mt-2 text-xs text-muted">{portfolioPreview.copyNotice}</p>
                </div>
                <Button className="mt-3 min-h-11" size="sm" onClick={async () => {
                  const result = await sharePortfolioEntry(portfolioEntry, audienceId as PortfolioShareAudience);
                  if (result.status === "success" && result.data) {
                    onNotice([t("portfolio.shareSuccess"), ...result.data.audienceNames, result.data.copyNotice].filter(Boolean).join(" "));
                  } else onNotice(t("portfolio.shareFailed"));
                }} disabled={!portfolioPreview.audienceAvailable || !portfolioPreview.mediaReady}>{t("portfolio.shareThisVersion")}</Button>
              </>
            ) : null}
          </div>
        ) : null}
      </section>
      <section className="mt-5 border-t border-subtle pt-4">
        <h3 className="font-bold text-ink">{t("projects.addPhoto")}</h3>
        <label className="mt-2 block text-sm font-bold">{t("projects.photoDescriptionRequired")}
          <input className="mt-1 min-h-11 w-full rounded-input border border-default px-3" value={altText} onChange={(event) => setAltText(event.target.value)} />
        </label>
        <input className="mt-2 block min-h-11 w-full text-sm" type="file" accept="image/*" aria-label={t("projects.choosePhoto")} onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file || !altText.trim()) {
            setPhotoState(t("projects.photoDescriptionFirst"));
            return;
          }
          const form = new FormData();
          form.set("file", file);
          form.set("altText", altText.trim());
          const result = await uploadProjectPhoto(project.projectId, form, altText.trim());
          setPhotoState(result.status === "success" && result.data ? t(`projects.photoStates.${result.data.state}`) : t("projects.photoUploadUnavailable"));
        }} />
        {photoState ? <p aria-live="polite" className="mt-2 text-sm text-muted">{photoState}</p> : null}
      </section>
    </Card>
  );
}
