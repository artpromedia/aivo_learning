import * as React from "react";
import { Text, View } from "react-native";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { createProject, listProjectTemplates, listProjects } from "@mobile/lib/learning-experience/api";
import type { ProjectSummary, ProjectTemplate } from "@mobile/lib/learning-experience/types";
import { Button, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/learning-experience/ui";

/** Learner project list + starters (web /learner/projects). */
export function LearnerProjects({ tablet = false }: { tablet?: boolean }) {
  const t = useTranslations("learningExperience");
  const { navigate } = useApp();
  // Fail closed: the session hook throws outside an authenticated session, so
  // no project read or create is ever issued under an empty learner id.
  const learnerId = useSessionUserId();
  const [projects, setProjects] = React.useState<ProjectSummary[] | null>(null);
  const [templates, setTemplates] = React.useState<ProjectTemplate[]>([]);
  React.useEffect(() => {
    if (!learnerId) return;
    void Promise.all([listProjects(learnerId), listProjectTemplates(learnerId)]).then(([list, starters]) => {
      setProjects(list.ok ? list.data.projects : null);
      if (starters.ok) setTemplates(starters.data.templates);
    });
  }, [learnerId]);
  const open = (projectId: string) => navigate("lx-project-workspace", { intent: navIntent({ canonicalPath: `/learner/projects/${projectId}`, role: "learner", screen: "lx-project-workspace", params: { projectId }, parentDestination: "work" }) });
  return <Page title={t("projects.title")}><Text style={styles.body}>{t("projects.subtitle")}</Text>
    <View style={tablet ? styles.row : styles.column}>
      <View style={styles.column}>{projects?.map((project) => <View key={project.projectId} style={styles.card}><Heading>{project.question}</Heading><Button label={t("projects.openProject")} onPress={() => open(project.projectId)} /></View>)}{projects?.length === 0 && <Notice>{t("projects.spaceReady")}</Notice>}{projects === null && <Notice>{t("shared.unavailable.body")}</Notice>}</View>
      <View style={styles.column}><View style={styles.card}><Heading>{t("projects.startTitle")}</Heading>{templates.length === 0 ? <Text style={styles.body}>{t("projects.noTemplates")}</Text> : templates.map((template) => <Button key={template.templateId} label={template.title} onPress={() => void createProject({ learnerId, templateId: template.templateId, objectiveIds: template.objectiveIds ?? [], question: template.question }).then((r) => r.ok && open(r.data.projectId))} />)}</View></View>
    </View>
  </Page>;
}
