import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { createProject, listProjectTemplates, listProjects } from "@mobile/lib/learning-experience/api";
import type { ProjectSummary, ProjectTemplate } from "@mobile/lib/learning-experience/types";
import { MobileButton, MobileCard, MobileListRow, MobileState } from "@mobile/components/mobile-foundation";
import { UnitColumns, UnitNotice, UnitTitle } from "@mobile/components/mobile-learner-auth-b";
import { C, FONT } from "@mobile/theme";

type Load<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "unavailable" };

export function LearnerProjects({ tablet: _tablet = false }: { tablet?: boolean }) {
  const t = useTranslations("learningExperience");
  const u = useTranslations("learnerAuthB.projects");
  const { navigate } = useApp();
  const learnerId = useSessionUserId();
  const [projects, setProjects] = React.useState<Load<ProjectSummary[]>>({ status: "loading" });
  const [templates, setTemplates] = React.useState<Load<ProjectTemplate[]>>({ status: "loading" });
  const [creating, setCreating] = React.useState<string | null>(null);
  const [createFailed, setCreateFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    if (!learnerId) return;
    setProjects({ status: "loading" });
    setTemplates({ status: "loading" });
    void Promise.all([listProjects(learnerId), listProjectTemplates(learnerId)]).then(([list, starters]) => {
      setProjects(list.ok ? { status: "ready", data: list.data.projects } : { status: "unavailable" });
      setTemplates(starters.ok ? { status: "ready", data: starters.data.templates } : { status: "unavailable" });
    });
  }, [learnerId, attempt]);
  const retry = () => setAttempt((n) => n + 1);
  const open = (projectId: string) => navigate("lx-project-workspace", { intent: navIntent({ canonicalPath: `/learner/projects/${projectId}`, role: "learner", screen: "lx-project-workspace", params: { projectId }, parentDestination: "work" }) });
  const start = (template: ProjectTemplate) => {
    setCreating(template.templateId);
    setCreateFailed(false);
    void createProject({ learnerId, templateId: template.templateId, objectiveIds: template.objectiveIds ?? [], question: template.question }).then((r) => {
      setCreating(null);
      if (r.ok) open(r.data.projectId);
      else setCreateFailed(true);
    });
  };
  return (
    <View style={s.page} testID="learner-projects-root">
      <UnitTitle title={t("projects.title")} subtitle={t("projects.subtitle")} />
      <UnitColumns>
        <MobileCard title={u("yourProjects")} testID="learner-projects-list">
          {projects.status === "loading" ? <MobileState kind="loading" testID="learner-projects-loading" /> : null}
          {projects.status === "unavailable" ? <MobileState kind="unavailable" reason={t("shared.unavailable.body")} onRetry={retry} testID="learner-projects-unavailable" /> : null}
          {projects.status === "ready" && projects.data.length === 0 ? <MobileState kind="empty" title={t("projects.spaceReady")} reason={u("emptyBody")} testID="learner-projects-empty" /> : null}
          {projects.status === "ready" ? projects.data.map((project) => (
            <MobileListRow key={project.projectId} icon="notes" title={project.question} description={t("projects.openProject")} onPress={() => open(project.projectId)} testID={`learner-project-${project.projectId}`} />
          )) : null}
        </MobileCard>
        <MobileCard title={t("projects.startTitle")} testID="learner-projects-templates">
          {templates.status === "loading" ? <MobileState kind="loading" /> : null}
          {templates.status === "unavailable" ? <MobileState kind="unavailable" reason={u("templatesUnavailable")} onRetry={retry} /> : null}
          {templates.status === "ready" && templates.data.length === 0 ? <Text style={s.body}>{t("projects.noTemplates")}</Text> : null}
          {templates.status === "ready" ? templates.data.map((template) => (
            <MobileButton key={template.templateId} variant="outline" icon="syllabus" label={template.title} loading={creating === template.templateId}
              disabled={creating !== null || !learnerId} onPress={() => start(template)} testID={`learner-project-template-${template.templateId}`} />
          )) : null}
          {createFailed ? <UnitNotice tone="danger" testID="learner-projects-create-failed">{u("createFailed")}</UnitNotice> : null}
        </MobileCard>
      </UnitColumns>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, padding: 16, gap: 18 },
  body: { fontFamily: FONT.bodyMd, fontSize: 16, lineHeight: 24, color: C.ink },
});
