"use client";

import Link from "next/link";
import type * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowLeft, Check } from "lucide-react";
import { GoalReportCard } from "./GoalReportCard";
import { StageAction } from "@/components/learner/stage/StageAction";
import { LearnerStagePage, stageStyles as s } from "@/components/learning-experience/LearnerStagePage";
import { unavailableMethods } from "@/components/learning-experience/project-methods";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { PortfolioRevisionContent } from "@/components/learning-experience/PortfolioRevisionContent";
import { ReflectionForm, type ReflectionAnswers } from "@/components/learning-experience/ReflectionForm";
import { SaveStatus, type SaveState } from "@/components/learning-experience/SaveStatus";
import { MEDIA_STATUSES, PORTFOLIO_SHARE_AUDIENCES, type MediaStatus, type ProjectCapabilityCell as ContractProjectCapabilityCell, type PortfolioShareAudience } from "@aivo/aivo-intelligence-contracts";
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

export function ProjectWorkspace({ learnerId, projectId, enabled }: { learnerId: string; projectId: string; enabled: boolean }) {
  const t = useTranslations("learningExperience");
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

  const page = (children: React.ReactNode) => <LearnerStagePage testId="project-workspace">{children}</LearnerStagePage>;
  if (loading) return page(<p role="status" className={s.lead}>{t("projects.openingProject")}</p>);
  if (!enabled) return page(<LxUnavailable onRetry={() => window.location.reload()} backHref="/learner/projects" />);
  if (offline) return page(<LxOffline onRetry={() => void reload()} backHref="/learner/projects" />);
  if (failed || !project || !cells) return page(<LxUnavailable onRetry={() => void reload()} backHref="/learner/projects" />);

  // One line per method no subject of this project supports; never the matrix.
  const unavailable = unavailableMethods([...new Set(project.objectives.map((objective) => objective.subject))], cells);
  return (
    <LearnerStagePage testId="project-workspace" labelledBy="project-workspace-title">
      <header className={`${s.card} ${s.header}`}>
        <Link href="/learner/projects" className={s.link}><ArrowLeft aria-hidden="true" className={s.chipIcon} />{t("projects.myProjects")}</Link>
        <h1 id="project-workspace-title">{project.question}</h1>
        <ul className={s.chips}>
          {project.objectives.map((objective) => <li key={objective.objectiveId} className={s.chip}>{objective.label}</li>)}
        </ul>
        {unavailable.length ? <ul className={s.list} data-testid="project-unavailable-methods">{unavailable.map((method) => <li key={method} className={s.small}>{t("projects.unsupportedMode", { mode: t(`projects.responseModes.${method}`) })}</li>)}</ul> : null}
      </header>
      <GoalReportCard projectId={project.projectId} />
      <div className={s.columns}>
        <section className={s.stack}>
          <section className={s.card} aria-labelledby="project-milestones">
            <h2 id="project-milestones">{t("projects.milestones")}</h2>
            <ul className={s.list}>
              {project.milestones.map((milestone) => <li key={milestone.milestoneId} className={`${s.item} ${s.itemRow}`}>
                <span>{milestone.label}</span>
                {milestone.state === "done" ? <span className={s.done}><Check aria-hidden="true" className={s.chipIcon} />{t("projects.done")}</span> : <StageAction actionId={`milestone-done-${milestone.milestoneId}`} label={t("projects.markDone")} onPress={async () => {
                  const result = await completeProjectMilestone(project.projectId, milestone.milestoneId, milestone.version);
                  if (result.status === "success") void reload();
                  else setNotice(t("projects.milestoneFailed"));
                }}>{t("projects.markDone")}</StageAction>}
              </li>)}
            </ul>
          </section>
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
          <section className={s.card} aria-labelledby="project-finish">
            <h2 id="project-finish">{t("projects.finishReflection")}</h2>
            <p className={s.muted}>{t("projects.finishReflectionHint")}</p>
            <ReflectionForm projectMode onSubmit={async (answers) => {
              const result = await submitProjectReflection(project.projectId, {
                ...(answers.tried ? { text: answers.tried } : {}),
                skipped: answers.skipped,
              });
              if (result.status !== "success") throw new Error("Reflection not saved");
            }} />
            {project.state === "completed" ? (
              <p className={s.done}><Check aria-hidden="true" className={s.chipIcon} />{t("projects.finishSucceeded")}</p>
            ) : (
              <div className={s.actions}>
                <StageAction actionId="project-finish" label={t("projects.finishProject")} primary disabled={finishing} onPress={() => finishProject()}>
                  {t("projects.finishProject")}
                </StageAction>
              </div>
            )}
          </section>
        </section>
        <aside className={s.stack}>
          <section className={s.card} aria-labelledby="project-feedback">
            <h2 id="project-feedback">{t("projects.feedback")}</h2>
            {project.feedback.length === 0 ? <p className={s.muted}>{t("projects.noFeedback")}</p> : (
              <ul className={s.list}>{project.feedback.map((item) => <li key={item.feedbackId} className={s.item}>
                {item.currency === "stale" ? <p className={s.small}>{t("projects.earlierVersion")}</p> : null}
                <p>{item.text}</p>
              </li>)}</ul>
            )}
          </section>
          <section className={s.card} aria-labelledby="project-ideas">
            <h2 id="project-ideas">{t("projects.tutorIdeas")}</h2>
            <ul className={s.list}>{project.suggestions.filter((suggestion) => suggestion.state === "proposed").map((suggestion) => <li key={suggestion.suggestionId} className={s.item}>
              <p className={s.small}>{t(suggestion.source === "adult" ? "projects.adultSuggestion" : "projects.tutorSuggestion")}</p>
              <p>{suggestion.text}</p>
              <div className={s.actions}>
                <StageAction actionId={`idea-accept-${suggestion.suggestionId}`} label={t("projects.accept")} onPress={async () => {
                  const result = await decideProjectSuggestion(project.projectId, suggestion.suggestionId, "accept");
                  if (result.status === "success") void reload();
                  else setNotice(result.error?.code === "suggestion_stale" ? t("projects.suggestionStale") : t("projects.acceptIdeaFailed"));
                }}>{t("projects.accept")}</StageAction>
                <StageAction actionId={`idea-reject-${suggestion.suggestionId}`} label={t("projects.notNow")} onPress={async () => {
                  const result = await decideProjectSuggestion(project.projectId, suggestion.suggestionId, "reject");
                  if (result.status === "success") void reload();
                }}>{t("projects.notNow")}</StageAction>
              </div>
            </li>)}</ul>
          </section>
          <section className={s.card} aria-labelledby="project-ask-feedback">
            <h2 id="project-ask-feedback">{t("projects.askTutorFeedback")}</h2>
            <p className={s.muted}>{t("projects.feedbackRequestHint")}</p>
            {project.artifacts.map((artifact) => <StageAction key={artifact.artifactId} actionId={`feedback-request-${artifact.artifactId}`} label={t("projects.askAbout", { title: artifact.title })} onPress={async () => {
              const result = await requestProjectFeedback(project.projectId, { artifactId: artifact.artifactId, revisionId: artifact.currentRevisionId });
              setNotice(result.status === "success" ? t("projects.feedbackRequestSent") : t("projects.feedbackRequestFailed"));
            }}>{t("projects.askAbout", { title: artifact.title })}</StageAction>)}
          </section>
          {notice ? <p role="status" className={s.notice}>{notice}</p> : null}
        </aside>
      </div>
    </LearnerStagePage>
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
  const format = useFormatter();
  // A state outside the contract (plus the legacy "processing") never becomes a key path.
  const photoStateMessage = (state: string) => (MEDIA_STATUSES as readonly string[]).includes(state) || state === "processing"
    ? t(`projects.photoStates.${state as MediaStatus | "processing"}`)
    : t("projects.photoUploadUnavailable");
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
  const portfolioAudience = async (audience: PortfolioShareAudience) => {
    if (!portfolioEntry) return;
    setAudienceId(audience);
    setPortfolioPreview(null);
    setPreviewLoading(true);
    const result = await previewPortfolioShare(portfolioEntry, audience);
    if (result.status === "success" && result.data) setPortfolioPreview(result.data);
    else onNotice(t("portfolio.previewUnavailable"));
    setPreviewLoading(false);
  };
  return (
    <section className={s.card} data-testid={`artifact-${artifact.artifactId}`} aria-labelledby={`artifact-title-${artifact.artifactId}`}>
      <h2 id={`artifact-title-${artifact.artifactId}`}>{artifact.title}</h2>
      <label className={s.field}>{t("projects.yourWork")}
        <textarea aria-label={t("projects.artifactTextLabel", { title: artifact.title })} className={s.tall} value={text} onChange={(event) => changeText(event.target.value)} />
      </label>
      <div className={`${s.actions} ${s.itemRow}`}>
        <StageAction actionId={`artifact-save-${artifact.artifactId}`} label={t("projects.saveVersion")} primary onPress={() => save()}>{t("projects.saveVersion")}</StageAction>
        <SaveStatus state={saveState} />
      </div>
      {conflict ? (
        <section className={s.notice} aria-label={t("projects.versionConflict")}>
          <h3>{t("projects.workChangedElsewhere")}</h3>
          <div className={s.split}>
            <div className={s.pane}><h4>{t("projects.yourVersion")}</h4><p>{conflict.mineText}</p></div>
            <div className={s.pane}><h4>{t("projects.otherVersion")}</h4><p>{conflict.theirs.content.kind === "text" ? conflict.theirs.content.text : t("projects.differentWorkKind")}</p></div>
          </div>
          <div className={s.actions}>
            <StageAction actionId={`conflict-mine-${artifact.artifactId}`} label={t("projects.keepMine")} onPress={() => resolve(conflict.mineId, conflict.theirs.revisionId, { kind: "text", text: conflict.mineText })}>{t("projects.keepMine")}</StageAction>
            <StageAction actionId={`conflict-other-${artifact.artifactId}`} label={t("projects.keepOther")} onPress={() => resolve(conflict.theirs.revisionId, conflict.mineId, conflict.theirs.content)}>{t("projects.keepOther")}</StageAction>
            <StageAction actionId={`conflict-both-${artifact.artifactId}`} label={t("projects.putBothTogether")} onPress={() => resolve(conflict.mineId, conflict.theirs.revisionId, { kind: "text", text: `${conflict.theirs.content.kind === "text" ? conflict.theirs.content.text : ""}\n\n${conflict.mineText}` })}>{t("projects.putBothTogether")}</StageAction>
          </div>
        </section>
      ) : null}
      <section className={s.stack} aria-labelledby={`artifact-history-${artifact.artifactId}`}>
        <h3 id={`artifact-history-${artifact.artifactId}`}>{t("projects.versionHistory")}</h3>
        <ol className={s.list}>{revisions.map((item) => <li key={item.revisionId} className={s.item}>
          <p className={s.small}>{format.dateTime(new Date(item.createdAt), { dateStyle: "medium", timeStyle: "short" })}</p>
          <ul className={s.chips}>{item.contributions.map((contribution, index) => {
            const label = contribution === "learner_authored" ? t("projects.contributions.me")
              : contribution === "adult_entered_for_learner" || contribution === "adult_scribed_learner_words" ? t("projects.contributions.adultHelped")
                : contribution === "ai_suggestion_accepted" || contribution === "adult_suggestion_accepted" ? t("projects.contributions.acceptedTutorIdea")
                  : t("projects.contributions.adultHelped");
            return <li key={`${item.revisionId}-${index}`} className={s.chip}>{label}</li>;
          })}</ul>
        </li>)}</ol>
      </section>
      <section className={s.stack} aria-labelledby={`artifact-portfolio-${artifact.artifactId}`}>
        <h3 id={`artifact-portfolio-${artifact.artifactId}`}>{t("projects.addToPortfolio")}</h3>
        <p className={s.muted}>{t("portfolio.privateByDefault")}</p>
        <div className={s.actions}>
          <StageAction actionId={`portfolio-add-${artifact.artifactId}`} label={t("portfolio.addToPortfolio")} onPress={async () => {
            const result = await addPortfolioEntry({
              learnerId: project.learnerId,
              projectId: project.projectId,
              artifactId: artifact.artifactId,
              revisionId: artifact.currentRevisionId,
              title: artifact.title,
            });
            if (result.status === "success" && result.data) setPortfolioEntry(result.data.entryId);
            else onNotice(t("projects.addToPortfolioFailed"));
          }}>{t("portfolio.addToPortfolio")}</StageAction>
        </div>
        {portfolioEntry ? (
          <div className={s.item}>
            <p><strong>{t("portfolio.entryPrivate")}</strong></p>
            <fieldset className={s.choices}>
              <legend>{t("portfolio.chooseWhoCanSee")}</legend>
              {PORTFOLIO_SHARE_AUDIENCES.map((audience) => (
                <StageAction key={audience} actionId={`portfolio-audience-${artifact.artifactId}-${audience}`} label={t(`supportRequests.audiences.${audience}`)}
                  selected={audienceId === audience} onPress={() => portfolioAudience(audience)}>
                  {t(`supportRequests.audiences.${audience}`)}
                </StageAction>
              ))}
            </fieldset>
            {previewLoading ? <p role="status" className={s.muted}>{t("portfolio.loadingRevision")}</p> : null}
            {portfolioPreview ? (
              <>
                <div className={s.pane}>
                  <p>{t("portfolio.preview", { audience: portfolioPreview.members.map((member) => member.displayName).join(", ") || t("portfolio.anAudience"), title: artifact.title })}</p>
                  <PortfolioRevisionContent state={{ status: "ready", revision: portfolioPreview.revision }} />
                  <p className={s.small}>{portfolioPreview.copyNotice}</p>
                </div>
                <div className={s.actions}>
                  <StageAction actionId={`portfolio-share-${artifact.artifactId}`} label={t("portfolio.shareThisVersion")} primary
                    disabled={!portfolioPreview.audienceAvailable || !portfolioPreview.mediaReady} onPress={async () => {
                      const result = await sharePortfolioEntry(portfolioEntry, audienceId as PortfolioShareAudience);
                      if (result.status === "success" && result.data) {
                        onNotice([t("portfolio.shareSuccess"), ...result.data.audienceNames, result.data.copyNotice].filter(Boolean).join(" "));
                      } else onNotice(t("portfolio.shareFailed"));
                    }}>{t("portfolio.shareThisVersion")}</StageAction>
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </section>
      <section className={s.stack} aria-labelledby={`artifact-photo-${artifact.artifactId}`}>
        <h3 id={`artifact-photo-${artifact.artifactId}`}>{t("projects.addPhoto")}</h3>
        <label className={s.field}>{t("projects.photoDescriptionRequired")}
          <input value={altText} onChange={(event) => setAltText(event.target.value)} />
        </label>
        <label className={s.field}>{t("projects.choosePhoto")}
          <input type="file" accept="image/*" aria-label={t("projects.choosePhoto")} onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file || !altText.trim()) {
              setPhotoState(t("projects.photoDescriptionFirst"));
              return;
            }
            const form = new FormData();
            form.set("file", file);
            form.set("altText", altText.trim());
            const result = await uploadProjectPhoto(project.projectId, form, altText.trim());
            setPhotoState(result.status === "success" && result.data ? photoStateMessage(result.data.state) : t("projects.photoUploadUnavailable"));
          }} />
        </label>
        {photoState ? <p aria-live="polite" className={s.notice}>{photoState}</p> : null}
      </section>
    </section>
  );
}
