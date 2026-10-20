"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import type { ProjectCapabilityCell } from "@aivo/aivo-intelligence-contracts";
import { isLxEnabled, useLxCapabilities } from "@/lib/api/learning-experience/capabilities";
import {
  createProject,
  getProjectCapabilities,
  listProjectTemplates,
  listProjects,
  type ProjectSummary,
  type ProjectTemplate,
} from "@/lib/api/learning-experience/projects";

export function ProjectsExperience({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learningExperience");
  const capability = useLxCapabilities(learnerId);
  const enabled = isLxEnabled(capability, "projects");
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

  if (capability.status === "loading" || loading) return <p className="p-6 text-muted">{t("projects.opening")}</p>;
  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/learner/work" />;
  if (offline) return <LxOffline onRetry={() => void reload()} backHref="/learner/work" />;
  if (failed || !projects || !templates || !capabilityCells) return <LxUnavailable onRetry={() => void reload()} backHref="/learner/work" />;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
      <header>
        <h1 className="font-heading text-3xl font-bold text-ink">{t("projects.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("projects.subtitle")}</p>
      </header>
      {projects.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {projects.map((project) => (
            <li key={project.projectId}>
              <Card className="h-full">
                <h2 className="font-heading text-lg font-bold text-ink">{project.question}</h2>
                <Link className="mt-4 inline-flex min-h-11 items-center font-bold text-primary underline" href={`/learner/projects/${encodeURIComponent(project.projectId)}`}>{t("projects.openProject")}</Link>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <h2 className="font-heading text-xl font-bold text-ink">{t("projects.spaceReady")}</h2>
          <p className="mt-1 text-sm text-muted">{t("projects.spaceReadyHint")}</p>
        </Card>
      )}
      <Card>
        <h2 className="font-heading text-xl font-bold text-ink">{t("projects.startTitle")}</h2>
        <ul className="mt-2 space-y-1 text-sm text-muted">
          {capabilityCells.map((cell) => <li key={`${cell.subjectKey}-${cell.responseMethod}`}>
            {cell.subjectKey}: {cell.support === "unsupported" ? cell.explanation : t(`projects.responseModes.${cell.responseMethod}`)}
          </li>)}
        </ul>
        {templates.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t("projects.noTemplates")}</p>
        ) : (
          <>
            <label className="mt-3 block text-sm font-bold">{t("projects.chooseStartingPoint")}
              <select className="mt-1 min-h-11 w-full rounded-input border border-default bg-card px-3" value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
                <option value="">{t("projects.chooseTemplate")}</option>
                {templates.map((template) => <option key={template.templateId} value={template.templateId}>{template.title}</option>)}
              </select>
            </label>
            <label className="mt-3 block text-sm font-bold">{t("projects.questionPrompt")}
              <textarea maxLength={280} className="mt-1 min-h-20 w-full rounded-input border border-default p-3 font-normal" value={question} onChange={(event) => setQuestion(event.target.value)} />
            </label>
            <Button className="mt-3 min-h-11" disabled={!templateId || !question.trim()} onClick={() => void startProject()}>{t("projects.createProject")}</Button>
          </>
        )}
        {message ? <p aria-live="polite" className="mt-2 text-sm text-muted">{message}</p> : null}
      </Card>
      <Link href="/learner/portfolio" className="inline-flex min-h-11 items-center font-bold text-primary underline">{t("projects.goToPortfolio")}</Link>
    </main>
  );
}
