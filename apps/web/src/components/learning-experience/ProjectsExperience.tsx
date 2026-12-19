"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { FolderOpen } from "lucide-react";
import { StageAction } from "@/components/learner/stage/StageAction";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { LearnerStagePage, RESPONSE_METHOD_ICONS, stageStyles as s } from "@/components/learning-experience/LearnerStagePage";
import { methodNoteKey, methodOptions } from "@/components/learning-experience/project-methods";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import type { ProjectCapabilityCell } from "@aivo/aivo-intelligence-contracts";
import {
  createProject,
  getProjectCapabilities,
  listProjectTemplates,
  listProjects,
  type ProjectSummary,
  type ProjectTemplate,
} from "@/lib/api/learning-experience/projects";

export function ProjectsExperience({ learnerId, enabled }: { learnerId: string; enabled: boolean }) {
  const t = useTranslations("learningExperience");
  const tsn = useTranslations("subjectNames");
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [templates, setTemplates] = useState<ProjectTemplate[] | null>(null);
  const [capabilityCells, setCapabilityCells] = useState<ProjectCapabilityCell[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(false);
  const [templateId, setTemplateId] = useState("");
  const [question, setQuestion] = useState("");
  const [message, setMessage] = useState("");

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    const [projectResult, templateResult, capabilityResult] = await Promise.all([
      listProjects(learnerId),
      listProjectTemplates(learnerId),
      getProjectCapabilities(learnerId),
    ]);
    if (projectResult.status === "success" && projectResult.data && templateResult.status === "success" && templateResult.data && capabilityResult.status === "success" && capabilityResult.data) {
      setProjects(projectResult.data.projects);
      setTemplates(templateResult.data.templates);
      setCapabilityCells(capabilityResult.data.cells);
      setFailed(false);
      setOffline(false);
    } else {
      setProjects(null);
      setTemplates(null);
      setCapabilityCells(null);
      setFailed(true);
      setOffline(
        [projectResult, templateResult, capabilityResult].some((result) => result.status === "error" && result.error?.code === "SERVICE_UNREACHABLE"),
      );
    }
    setLoading(false);
  }, [enabled, learnerId]);

  useEffect(() => { void reload(); }, [reload]);

  const startProject = async () => {
    const template = templates?.find((item) => item.templateId === templateId);
    if (!template || !question.trim()) return;
    const result = await createProject({
      learnerId,
      templateId,
      objectiveRefs: template.objectiveRefs.map((item) => item.ref),
      question: question.trim(),
      subjectKeys: template.subjectKeys,
      responseMethods: template.responseMethods,
      milestones: template.milestones,
    });
    if (result.status === "success" && result.data) window.location.assign(`/learner/projects/${encodeURIComponent(result.data.projectId)}`);
    else setMessage(t("projects.startFailed"));
  };

  if (loading) return <LearnerStagePage testId="learner-projects"><p role="status" className={s.lead}>{t("projects.opening")}</p></LearnerStagePage>;
  if (!enabled) return <LearnerStagePage testId="learner-projects"><LxUnavailable onRetry={() => window.location.reload()} backHref="/learner/work" /></LearnerStagePage>;
  if (offline) return <LearnerStagePage testId="learner-projects"><LxOffline onRetry={() => void reload()} backHref="/learner/work" /></LearnerStagePage>;
  if (failed || !projects || !templates || !capabilityCells) return <LearnerStagePage testId="learner-projects"><LxUnavailable onRetry={() => void reload()} backHref="/learner/work" /></LearnerStagePage>;

  const chosen = templates.find((item) => item.templateId === templateId) ?? null;
  const options = chosen ? methodOptions(chosen, capabilityCells) : [];
  const notes = options.flatMap((option) => {
    const key = methodNoteKey(option);
    return key ? [key] : [];
  });

  return (
    <LearnerStagePage testId="learner-projects" labelledBy="learner-projects-title">
      <header className={s.header}>
        <h1 id="learner-projects-title">{t("projects.title")}</h1>
        <p className={s.lead}>{t("projects.subtitle")}</p>
      </header>
      <div className={s.columns}>
        <section className={s.stack} aria-label={t("projects.myProjects")}>
          {projects.length > 0 ? (
            <ul className={s.list}>
              {projects.map((project) => (
                <li key={project.projectId} className={s.card}>
                  <h2>{project.question}</h2>
                  <Link className={s.link} href={`/learner/projects/${encodeURIComponent(project.projectId)}`}>
                    <FolderOpen aria-hidden="true" className={s.chipIcon} />
                    {t("projects.openProject")}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className={s.card}>
              <h2>{t("projects.spaceReady")}</h2>
              <p className={s.muted}>{t("projects.spaceReadyHint")}</p>
            </div>
          )}
        </section>
        <section className={s.card} aria-labelledby="learner-projects-start">
          <h2 id="learner-projects-start">{t("projects.startTitle")}</h2>
          {templates.length === 0 ? (
            <p className={s.muted}>{t("projects.noTemplates")}</p>
          ) : (
            <>
              <fieldset className={s.choices}>
                <legend>{t("projects.chooseStartingPoint")}</legend>
                {templates.map((template) => (
                  <StageAction
                    key={template.templateId}
                    actionId={`project-template-${template.templateId}`}
                    label={template.title}
                    selected={template.templateId === templateId}
                    onPress={() => { setTemplateId(template.templateId); setMessage(""); }}
                  >
                    {template.title}
                  </StageAction>
                ))}
              </fieldset>
              <section aria-labelledby="learner-projects-ways" className={s.stack} data-testid="project-ways-to-show">
                <h3 id="learner-projects-ways">{t("projects.waysToShow")}</h3>
                {chosen ? (
                  <>
                    {chosen.subjectKeys.length > 0 ? (
                      <p className={s.small}>{t("projects.templateSubjects", { subjects: chosen.subjectKeys.map((key) => subjectDisplayName(key, tsn)).join(", ") })}</p>
                    ) : null}
                    <ul className={s.chips}>
                      {options.map((option) => {
                        const Icon = RESPONSE_METHOD_ICONS[option.method];
                        return (
                          <li key={option.method} className={s.chip} data-method={option.method}>
                            <Icon aria-hidden="true" className={s.chipIcon} />
                            <span>{t(`projects.responseModes.${option.method}`)}</span>
                            {option.withAdult ? <span className={s.tag}>{t("projects.withAdult")}</span> : null}
                          </li>
                        );
                      })}
                    </ul>
                    {notes.map((key) => <p key={key} className={s.small}>{t(`projects.methodNote.${key}`)}</p>)}
                  </>
                ) : (
                  <p className={s.muted}>{t("projects.waysToShowHint")}</p>
                )}
              </section>
              <label className={s.field}>
                {t("projects.questionPrompt")}
                <textarea maxLength={280} value={question} onChange={(event) => setQuestion(event.target.value)} />
              </label>
              <div className={s.actions}>
                <StageAction actionId="project-create" label={t("projects.createProject")} primary disabled={!templateId || !question.trim()} onPress={() => startProject()}>
                  {t("projects.createProject")}
                </StageAction>
              </div>
            </>
          )}
          {message ? <p aria-live="polite" className={s.notice}>{message}</p> : null}
        </section>
      </div>
      <Link href="/learner/portfolio" className={s.link}>{t("projects.goToPortfolio")}</Link>
    </LearnerStagePage>
  );
}
