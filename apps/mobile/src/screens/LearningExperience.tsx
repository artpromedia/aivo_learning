import * as React from "react";
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CO_LEARNING_INVITE_POLICY } from "@aivo/aivo-intelligence-contracts";
import { LEARNING_EXPERIENCE_HANDOFF_KEY, useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";
import { navIntent } from "@mobile/routeParity";
import { currentDurableAccount } from "@mobile/lib/offline";
import { C, FONT, RADIUS } from "@mobile/theme";
import * as lx from "@mobile/lib/learning-experience/api";
import { useLearningExperienceAvailability } from "@mobile/lib/learning-experience/capabilities";
import { newIdempotencyKey } from "@mobile/lib/learning-experience/transport";
import {
  contactAndReconcileOfflinePackage,
  checkOfflinePackageValidity,
  downloadOfflinePackage,
  offlinePackageDownloadsAvailable,
  OfflinePackageLifecycleError,
  type ManifestSignatureVerifier,
  type OfflineCatalogPackage,
  type OfflinePackageRecord,
} from "@mobile/lib/learning-experience/offlinePackages";
import { offlineOperationMessage, type QueuedOfflineOperation } from "@mobile/lib/learning-experience/offlineOperations";
import {
  getOrCreateOfflineDeviceId,
  offlineOperationStore,
  offlinePackageStore,
} from "@mobile/lib/learning-experience/persistence";
import { hashOfflinePackageFile, nativeOfflinePackageFileSystem } from "@mobile/lib/learning-experience/nativeFileSystem";
import { productionManifestSignatureVerifier } from "@mobile/lib/learning-experience/manifestSignatureVerifier";
import type { ArtifactRevision, ClassroomLive, CoLearningSession, CoachView, Debrief, LearnerGoal, PortfolioEntry, Project, ProjectSummary, ProjectTemplate, SupportAudience, SupportCard } from "@mobile/lib/learning-experience/types";
import type { ClassroomPrepare } from "@/lib/api/learning-experience/classroom";
import type { ClassroomGroup } from "@/lib/api/learning-experience/classroom";
import { LxCapabilityLinks } from "@mobile/components/learning-experience/CapabilityLinks";

type Props = { tablet?: boolean };
const styles = StyleSheet.create({
  page: { flex: 1, padding: 16, gap: 14 },
  row: { flexDirection: "row", gap: 16 },
  column: { flex: 1, gap: 12, minWidth: 0 },
  card: { padding: 16, borderRadius: RADIUS.lg, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, gap: 10 },
  title: { fontFamily: FONT.heading, fontSize: 24, fontWeight: "700", color: C.ink },
  heading: { fontFamily: FONT.heading, fontSize: 18, fontWeight: "700", color: C.ink },
  body: { fontFamily: FONT.adultRegular, fontSize: 16, color: C.ink },
  button: { minHeight: 48, paddingHorizontal: 16, justifyContent: "center", borderRadius: RADIUS.md, backgroundColor: C.assistantWash },
  primary: { backgroundColor: C.primary },
  buttonText: { fontFamily: FONT.adultBold, fontSize: 16, fontWeight: "600", color: C.ink },
  primaryText: { color: C.card },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  notice: { padding: 12, backgroundColor: C.assistantWash, borderRadius: RADIUS.md },
});

function Button({ label, onPress, primary = false, disabled = false, selected }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean; selected?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }} disabled={disabled} onPress={onPress} style={[styles.button, primary && styles.primary, disabled && { opacity: 0.55 }]}><Text allowFontScaling style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text></Pressable>;
}
function Field({ label, value, onChangeText, multiline = false, secureTextEntry = false, autoCapitalize, autoComplete }: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; secureTextEntry?: boolean; autoCapitalize?: "none" | "sentences" | "words" | "characters"; autoComplete?: "off" | "one-time-code" }) {
  return <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} multiline={multiline} secureTextEntry={secureTextEntry} autoCapitalize={autoCapitalize} autoComplete={autoComplete} textAlignVertical={multiline ? "top" : "center"} style={[styles.input, multiline && { minHeight: 110, paddingTop: 12 }]} />;
}
function Heading({ children }: { children: React.ReactNode }) { return <Text allowFontScaling style={styles.heading}>{children}</Text>; }
function Notice({ children }: { children: React.ReactNode }) { return <View style={styles.notice}><Text allowFontScaling style={styles.body}>{children}</Text></View>; }
function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return <ScrollView contentContainerStyle={styles.page}><Text allowFontScaling style={styles.title}>{title}</Text>{children}</ScrollView>;
}
type ProjectConflict = {
  mine: string;
  theirs: string;
  mineRevisionId: string;
  theirsRevisionId: string;
};

function conflictText(body: unknown, mineText: string, otherWorkFallback: string): ProjectConflict | null {
  if (!body || typeof body !== "object") return null;
  const error = body as {
    current?: { revisionId?: string; content?: { text?: string } };
    theirs?: { revisionId?: string; content?: { text?: string } };
    mine?: { revisionId?: string; content?: { text?: string } };
    yours?: { revisionId?: string; content?: { text?: string } };
  };
  const theirs = error.theirs ?? error.current;
  const mine = error.yours ?? error.mine;
  if (!mine?.revisionId || !theirs?.revisionId) return null;
  return {
    mine: mine.content?.text ?? mineText,
    theirs: theirs.content?.text ?? otherWorkFallback,
    mineRevisionId: mine.revisionId,
    theirsRevisionId: theirs.revisionId,
  };
}

export function LearnerProjects({ tablet = false }: Props) {
  const t = useTranslations("learningExperience");
  const { currentUser, navigate } = useApp();
  const learnerId = currentUser?.userId ?? "";
  const [projects, setProjects] = React.useState<ProjectSummary[] | null>(null);
  const [templates, setTemplates] = React.useState<ProjectTemplate[]>([]);
  React.useEffect(() => {
    if (!learnerId) return;
    void Promise.all([lx.listProjects(learnerId), lx.listProjectTemplates(learnerId)]).then(([list, starters]) => {
      setProjects(list.ok ? list.data.projects : null);
      if (starters.ok) setTemplates(starters.data.templates);
    });
  }, [learnerId]);
  const open = (projectId: string) => navigate("lx-project-workspace", { intent: navIntent({ canonicalPath: `/learner/projects/${projectId}`, role: "learner", screen: "lx-project-workspace", params: { projectId }, parentDestination: "work" }) });
  return <Page title={t("projects.title")}><Text style={styles.body}>{t("projects.subtitle")}</Text>
    <View style={tablet ? styles.row : styles.column}>
      <View style={styles.column}>{projects?.map((project) => <View key={project.projectId} style={styles.card}><Heading>{project.question}</Heading><Button label={t("projects.openProject")} onPress={() => open(project.projectId)} /></View>)}{projects?.length === 0 && <Notice>{t("projects.spaceReady")}</Notice>}{projects === null && <Notice>{t("shared.unavailable.body")}</Notice>}</View>
      <View style={styles.column}><View style={styles.card}><Heading>{t("projects.startTitle")}</Heading>{templates.length === 0 ? <Text style={styles.body}>{t("projects.noTemplates")}</Text> : templates.map((template) => <Button key={template.templateId} label={template.title} onPress={() => void lx.createProject({ learnerId, templateId: template.templateId, objectiveIds: template.objectiveIds ?? [], question: template.question }).then((r) => r.ok && open(r.data.projectId))} />)}</View></View>
    </View>
  </Page>;
}

export function LearnerProjectWorkspace({ tablet = false }: Props) {
  const t = useTranslations("learningExperience");
  const { currentUser, intent, navigate } = useApp();
  const projectId = intent?.params.projectId ?? "";
  const accountId = currentDurableAccount() ?? currentUser?.userId ?? "";
  const [project, setProject] = React.useState<Project | null>(null);
  const [text, setText] = React.useState("");
  const [reflection, setReflection] = React.useState("");
  const [altText, setAltText] = React.useState("");
  const [photoUri, setPhotoUri] = React.useState<string | null>(null);
  const [photoMime, setPhotoMime] = React.useState<string | null>(null);
  const [conflict, setConflict] = React.useState<ProjectConflict | null>(null);
  const [message, setMessage] = React.useState("");
  const [portfolioMessage, setPortfolioMessage] = React.useState("");
  const artifact = project?.artifacts[0];
  const editKey = React.useRef(newIdempotencyKey());
  const reload = React.useCallback(async () => { const result = await lx.getProject(projectId); if (result.ok) { setProject(result.data); const initial = result.data.artifacts[0]?.revisions.find((r) => r.revisionId === result.data.artifacts[0]?.currentRevisionId)?.content; if (initial?.kind === "text") setText(initial.text); } }, [projectId]);
  React.useEffect(() => { void reload(); }, [reload]);
  React.useEffect(() => {
    if (!accountId || !projectId || !artifact) return;
    const key = `lx:draft:${accountId}:${projectId}:${artifact.artifactId}`;
    let active = true;
    setText("");
    void AsyncStorage.getItem(key).then((draft) => { if (active) setText(draft ?? ""); });
    return () => { active = false; };
  }, [accountId, projectId, artifact?.artifactId]);
  const saveDraft = (value: string) => { setText(value); if (accountId && projectId && artifact) void AsyncStorage.setItem(`lx:draft:${accountId}:${projectId}:${artifact.artifactId}`, value); };
  if (!project) return <Page title={t("projects.openingProject")}><Notice>{t("shared.unavailable.body")}</Notice></Page>;
  const revisionId = artifact?.currentRevisionId ?? "";
  const save = async () => {
    if (!artifact || !revisionId) return;
    const result = await lx.saveArtifactRevision(projectId, artifact.artifactId, { baseRevisionId: revisionId, content: { kind: "text", text }, clientEditId: editKey.current });
    if (result.ok) { await AsyncStorage.removeItem(`lx:draft:${accountId}:${projectId}:${artifact.artifactId}`); editKey.current = newIdempotencyKey(); setConflict(null); setMessage(t("projects.revisionSaved")); await reload(); }
    else if (result.kind === "conflict") setConflict(conflictText(result.body, text, t("projects.differentWorkKind")));
    else setMessage(t("projects.revisionSaveFailed"));
  };
  const resolveConflict = async (keepRevisionId: string, discardRevisionId?: string, mergedText?: string) => {
    if (!artifact) return;
    const result = await lx.resolveArtifactConflict(projectId, artifact.artifactId, {
      keepRevisionId,
      ...(discardRevisionId ? { discardRevisionId } : {}),
      ...(mergedText !== undefined ? { mergedContent: { kind: "text", text: mergedText } } : {}),
    });
    if (!result.ok) {
      setMessage(t("projects.resolveFailed"));
      return;
    }
    await AsyncStorage.removeItem(`lx:draft:${accountId}:${projectId}:${artifact.artifactId}`);
    setConflict(null);
    await reload();
  };
  const finish = async (skipped: boolean) => {
    if (!project) return;
    if (!skipped) {
      const saved = await lx.saveReflection({ learnerId: currentUser?.userId ?? "", workRef: { kind: "project", id: project.projectId }, tried: reflection, mode: "text", skipped: false });
      if (!saved.ok) { setMessage(t("projects.finishFailed")); return; }
    }
    const done = await lx.completeProject(project.projectId, project.version);
    if (done.ok) setMessage(t("projects.finishSucceeded"));
    else if (done.kind === "conflict") { await reload(); setMessage(t("projects.finishConflict")); }
    else setMessage(t("projects.finishFailed"));
  };
  const addToPortfolio = async () => {
    if (!artifact || !revisionId) return;
    const result = await lx.addPortfolioEntry({
      learnerId: currentUser?.userId ?? "",
      projectId,
      artifactId: artifact.artifactId,
      revisionId,
      title: artifact.title || project?.question || "",
    });
    setPortfolioMessage(result.ok ? t("portfolio.entryPrivate") : t("projects.addToPortfolioFailed"));
  };
  const capture = async () => {
    if (!altText.trim()) { setMessage(t("projects.photoDescriptionFirst")); return; }
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) { setMessage(t("projects.photoUploadUnavailable")); return; }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"] });
    if (!result.canceled) {
      setPhotoUri(result.assets[0]?.uri ?? null);
      setPhotoMime(result.assets[0]?.mimeType ?? null);
    }
  };
  return <Page title={project.question}><View style={tablet ? styles.row : styles.column}>
    <View style={styles.column}><View style={styles.card}><Heading>{t("projects.yourWork")}</Heading>{artifact ? <Field label={t("projects.artifactTextLabel", { title: artifact.title })} value={text} onChangeText={saveDraft} multiline /> : <Notice>{t("projects.differentWorkKind")}</Notice>}<Button label={t("projects.saveVersion")} onPress={() => void save()} primary />{message ? <Notice>{message}</Notice> : null}
      {conflict ? <View style={styles.card}><Heading>{t("projects.versionConflict")}</Heading><View style={tablet ? styles.row : styles.column}><Notice>{`${t("projects.yourVersion")}: ${conflict.mine}`}</Notice><Notice>{`${t("projects.otherVersion")}: ${conflict.theirs}`}</Notice></View><Button label={t("projects.keepMine")} onPress={() => void resolveConflict(conflict.mineRevisionId, conflict.theirsRevisionId)} /><Button label={t("projects.keepOther")} onPress={() => void resolveConflict(conflict.theirsRevisionId, conflict.mineRevisionId)} /><Button label={t("projects.putBothTogether")} onPress={() => void resolveConflict(conflict.theirsRevisionId, undefined, `${conflict.theirs}\n\n${conflict.mine}`)} /></View> : null}
      <Field label={t("projects.photoDescriptionRequired")} value={altText} onChangeText={setAltText} /><Button label={t("projects.addPhoto")} onPress={() => void capture()} disabled={!altText.trim()} />{photoUri ? <Button label={t("projects.choosePhoto")} onPress={() => void lx.uploadProjectPhoto(projectId, photoUri, altText, photoMime ?? undefined).then((r) => setMessage(r.ok ? t(`projects.photoStates.${r.data.state}`) : t("projects.photoUploadUnavailable")))} /> : null}
    </View></View>
    <View style={styles.column}><View style={styles.card}><Heading>{t("projects.versionHistory")}</Heading>{artifact?.revisions.map((revision) => <View key={revision.revisionId} style={styles.notice}><Text style={styles.body}>{new Date(revision.createdAt).toLocaleString()}</Text>{revision.content.kind === "text" ? <Text style={styles.body}>{revision.content.text}</Text> : null}<View style={styles.row}>{revision.contributions.map((contribution, index) => <Text key={`${revision.revisionId}-${index}`} style={styles.body}>{t(`projects.contributions.${contribution.kind === "learner_authored" ? "me" : contribution.kind === "adult_suggestion_accepted" || contribution.kind === "adult_entered_for_learner" || contribution.kind === "adult_scribed_learner_words" ? "adultHelped" : "acceptedTutorIdea"}`)}</Text>)}</View></View>)}</View><View style={styles.card}><Heading>{t("projects.feedback")}</Heading>{project.feedback.length ? project.feedback.map((item) => <Notice key={item.feedbackId}>{`${item.text}${item.revisionId !== revisionId ? ` — ${t("projects.earlierVersion")}` : ""}`}</Notice>) : <Text style={styles.body}>{t("projects.noFeedback")}</Text>}<Button label={t("projects.askTutorFeedback")} onPress={() => void lx.requestTutorFeedback(projectId, revisionId).then((r) => setMessage(r.ok ? t("projects.feedbackRequestSent") : t("projects.feedbackRequestFailed")))} /></View>
      <View style={styles.card}><Heading>{t("projects.tutorIdeas")}</Heading>{project.suggestions.filter((s) => s.state === "proposed").map((suggestion) => <View key={suggestion.suggestionId}><Text style={styles.body}>{suggestion.text}</Text><Button label={t("projects.accept")} onPress={() => void lx.decideSuggestion(projectId, suggestion.suggestionId, "accept").then((r) => { if (r.ok) void reload(); })} /><Button label={t("projects.notNow")} onPress={() => void lx.decideSuggestion(projectId, suggestion.suggestionId, "reject").then((r) => { if (r.ok) void reload(); })} /></View>)}</View>
      <View style={styles.card}><Heading>{t("projects.milestones")}</Heading>{project.milestones.map((milestone) => <Button key={milestone.milestoneId} label={`${milestone.label} — ${milestone.state === "done" ? t("projects.done") : t("projects.markDone")}`} onPress={() => void lx.completeMilestone(projectId, milestone.milestoneId, project.version).then((r) => { if (r.ok) void reload(); })} />)}<Heading>{t("projects.finishReflection")}</Heading><Field label={t("reflection.tried")} value={reflection} onChangeText={setReflection} multiline /><Button label={t("projects.finishProject")} primary onPress={() => void finish(false)} /><Button label={t("reflection.skip")} onPress={() => void finish(true)} /><Button label={t("projects.addToPortfolio")} onPress={() => void addToPortfolio()} />{portfolioMessage ? <Notice>{portfolioMessage}</Notice> : null}</View>
    </View></View></Page>;
}

export function LearnerVoice() {
  const t = useTranslations("learningExperience");
  const { currentUser, intent } = useApp();
  const learnerId = currentUser?.userId ?? "";
  const [goals, setGoals] = React.useState<LearnerGoal[]>([]);
  const [card, setCard] = React.useState<SupportCard | null>(null);
  const [goalText, setGoalText] = React.useState("");
  const [goalChoice, setGoalChoice] = React.useState("");
  const [reflection, setReflection] = React.useState("");
  const [helped, setHelped] = React.useState("");
  const [nextTry, setNextTry] = React.useState("");
  const [helpWanted, setHelpWanted] = React.useState("");
  const [assisted, setAssisted] = React.useState(false);
  const [preview, setPreview] = React.useState<{ audienceId: string; cardVersion: number } | null>(null);
  const [audiences, setAudiences] = React.useState<SupportAudience[]>([]);
  const [audienceId, setAudienceId] = React.useState("");
  const [message, setMessage] = React.useState("");
  const voiceAvailable = useLearningExperienceAvailability("learnerVoice");
  const caps = { status: voiceAvailable ? "ready" : "failed" };
  React.useEffect(() => {
    if (!learnerId) return;
    void Promise.all([lx.getLearnerGoals(learnerId), lx.getSupportCard(learnerId), lx.getSupportAudiences(learnerId)]).then(([g, c, a]) => {
      if (g.ok) setGoals(g.data.goals);
      if (c.ok) setCard(c.data);
      if (a.ok) setAudiences(a.data.audiences);
    });
  }, [learnerId]);
  const createGoal = async (choiceId = goalChoice) => { const result = await lx.createLearnerGoal({ learnerId, text: goalText || undefined, mode: "choice", choiceId: choiceId || undefined, objectiveId: intent?.query.objectiveId, projectId: intent?.query.projectId }); if (result.ok) setGoals((old) => [...old, result.data]); else setMessage(t("voice.goalSaveFailed")); };
  const toggleGoal = async (goalId: string, version: number, state: "paused" | "active" | "done") => { const result = await lx.updateLearnerGoal(goalId, { baseVersion: version, state }); if (result.ok) setGoals((old) => old.map((goal) => goal.goalId === goalId ? result.data : goal)); };
  const saveReflection = async (skipped: boolean) => { const workKind = intent?.query.workKind; const workId = intent?.query.workId; if (!workKind || !workId) return; const result = await lx.saveReflection({ learnerId, workRef: { kind: workKind, id: workId }, tried: reflection, helped, nextTry, helpWanted, mode: "text", skipped, assistedBy: assisted ? "adult" : undefined }); setMessage(result.ok ? (skipped ? t("reflection.skipped") : t("reflection.saved")) : t("reflection.failed")); };
  return <Page title={t("voice.title")}><View style={styles.card}><Heading>{t("voice.goalsTitle")}</Heading>{goals.map((goal) => <View key={goal.goalId} style={styles.card}><Text style={styles.body}>{goal.text}</Text>{goal.nextStep ? <Text style={styles.body}>{t("voice.nextStep", { step: goal.nextStep })}</Text> : null}{goal.workloadFit === "over_budget" ? <Text style={styles.body}>{t("voice.overBudget")}</Text> : null}<Button label={goal.state === "paused" ? t("voice.startAgain") : t("voice.pause")} onPress={() => void toggleGoal(goal.goalId, goal.version, goal.state === "paused" ? "active" : "paused")} /><Button label={t("voice.done")} onPress={() => void toggleGoal(goal.goalId, goal.version, "done")} /></View>)}<Heading>{t("voice.goalPrompt")}</Heading>{Object.entries(t.raw("voice.goalChoices") as Record<string, string>).map(([choice, label]) => <Button key={choice} label={label} onPress={() => { setGoalChoice(choice); void createGoal(choice); }} />)}<Field label={t("voice.optionalGoalWords")} value={goalText} onChangeText={setGoalText} /><Button label={t("voice.addGoal")} onPress={() => void createGoal()} primary /></View>
    {intent?.query.workKind && intent?.query.workId ? <View style={styles.card}><Heading>{t("reflection.title")}</Heading><Field label={t("reflection.tried")} value={reflection} onChangeText={setReflection} multiline /><Field label={t("reflection.helped")} value={helped} onChangeText={setHelped} multiline /><Field label={t("reflection.nextTry")} value={nextTry} onChangeText={setNextTry} multiline /><Field label={t("reflection.helpWanted")} value={helpWanted} onChangeText={setHelpWanted} multiline /><Button label={t("reflection.assistedByAdult")} selected={assisted} onPress={() => setAssisted((x) => !x)} /><Button label={t("reflection.save")} onPress={() => void saveReflection(false)} /><Button label={t("reflection.skip")} onPress={() => void saveReflection(true)} /></View> : null}
    {card ? <View style={styles.card}><Heading>{t("voice.cardTitle")}</Heading><Text style={styles.body}>{t("voice.cardDescription")}</Text>{(["strengths", "preferences", "helpfulSupport", "requests"] as const).map((field) => <Field key={field} label={t(`voice.cardFields.${field}`)} value={card[field].join(", ")} onChangeText={(value) => { setCard({ ...card, [field]: value.split(",").map((v) => v.trim()).filter(Boolean) }); setPreview(null); }} />)}<Button label={t("voice.saveCard")} onPress={() => void lx.saveSupportCard({ learnerId, baseVersion: card.version, ...card }).then((r) => { setMessage(r.ok ? t("voice.cardSaved") : t("voice.cardSaveFailed")); setPreview(null); })} /><Heading>{t("voice.chooseAudience")}</Heading>{audiences.map((audience) => <Button key={audience.relationshipId} label={audience.label} onPress={() => { setAudienceId(audience.relationshipId); setPreview(null); }} />)}<Button label={t("voice.previewBeforeSharing")} disabled={!audienceId} onPress={() => setPreview({ audienceId, cardVersion: card.version })} />{preview && preview.audienceId === audienceId && preview.cardVersion === card.version ? <View><Text style={styles.body}>{t("voice.previewAudience", { audience: audiences.find((a) => a.relationshipId === audienceId)?.label ?? t("voice.chosenPerson") })}</Text><Button label={t("voice.shareCard")} onPress={() => void lx.shareSupportCard({ learnerId, relationshipIds: [audienceId], cardVersion: card.version }).then((r) => { setMessage(r.ok ? t("voice.cardShared") : r.kind === "conflict" ? t("voice.policyConflictFallback") : t("voice.cardShareFailed")); if (r.ok) setPreview(null); })} disabled={!audienceId || preview?.audienceId !== audienceId || preview?.cardVersion !== card.version} /></View> : <Button label={t("voice.shareCard")} disabled onPress={() => undefined} />}{card.shares.map((share) => <View key={share.shareId}><Text style={styles.body}>{t(`voice.shareStates.${share.state}`)}</Text><Button label={t("voice.revoke")} onPress={() => void lx.revokeSupportShare(share.shareId).then((r) => r.ok && setCard((old) => old ? { ...old, shares: old.shares.filter((s) => s.shareId !== share.shareId).concat({ ...share, state: "revoked" }) } : old))} /></View>)}</View> : null}{message ? <Notice>{message}</Notice> : null}<Text style={styles.body}>{caps.status === "failed" ? "" : ""}</Text></Page>;
}

export function LearnerPortfolio() { return <PortfolioScreen parent={false} />; }
export function ParentPortfolio() { return <PortfolioScreen parent />; }

type PinnedRevisionState =
  | { state: "loading" }
  | { state: "ready"; revision: ArtifactRevision }
  | { state: "unshared" }
  | { state: "unavailable" };

function PortfolioScreen({ parent }: { parent: boolean }) {
  const t = useTranslations("learningExperience");
  const { currentUser, activeLearnerId } = useApp();
  const learnerId = parent ? activeLearnerId ?? "" : currentUser?.userId ?? "";
  const [entries, setEntries] = React.useState<PortfolioEntry[] | null>(null);
  const [revisions, setRevisions] = React.useState<Record<string, PinnedRevisionState>>({});
  const [audiences, setAudiences] = React.useState<SupportAudience[]>([]);
  const [selectedAudience, setSelectedAudience] = React.useState<Record<string, string>>({});
  const [previewedAudience, setPreviewedAudience] = React.useState<Record<string, { audienceId: string; revisionId: string } | undefined>>({});
  const [previewEntryId, setPreviewEntryId] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState("");
  React.useEffect(() => {
    let active = true;
    if (!parent && learnerId) {
      void lx.getSupportAudiences(learnerId).then((result) => {
        if (active && result.ok) setAudiences(result.data.audiences);
      });
    }
    const request = parent ? lx.getSharedPortfolio(learnerId) : lx.getPortfolio(learnerId);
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
        result: await lx.getPinnedRevision(entry.entryId),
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
  return <Page title={t(parent ? "portfolio.sharedWork" : "portfolio.title")}>
    {!parent ? <Text style={styles.body}>{t("portfolio.privateByDefault")}</Text> : null}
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
              void lx.previewPortfolioShare(entry.entryId, item.kind).then((result) => {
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
              void lx.sharePortfolioEntry(entry.entryId, {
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
          {!parent && share.state === "active" ? <Button label={t("portfolio.revoke")} onPress={() => void lx.revokePortfolioShare(share.shareId).then((result) => {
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
  </Page>;
}

export function LearnerDownloads() {
  return <LearnerDownloadsLifecycle verifier={productionManifestSignatureVerifier} />;
}

export function LearnerDownloadsLifecycle({ verifier }: { verifier?: ManifestSignatureVerifier } = {}) {
  const t = useTranslations("learningExperience");
  const actionText = useTranslations();
  const { currentUser, activeLearnerId } = useApp();
  const offlineAvailable = useLearningExperienceAvailability("offlinePackages");
  const accountId = currentDurableAccount() ?? currentUser?.userId ?? "";
  const learnerId = activeLearnerId ?? currentUser?.userId ?? "";
  const [packages, setPackages] = React.useState<OfflineCatalogPackage[]>([]);
  const [operations, setOperations] = React.useState<QueuedOfflineOperation[]>([]);
  const [records, setRecords] = React.useState<Record<string, OfflinePackageRecord>>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [catalogDisabled, setCatalogDisabled] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const recordsRef = React.useRef(records);
  const initialContacts = React.useRef(new Set<string>());
  recordsRef.current = records;
  const platform = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : null;
  const canVerify = Boolean(platform && offlinePackageDownloadsAvailable(hashOfflinePackageFile, verifier));
  const transport = React.useMemo(() => ({
    createGrant: lx.createOfflineGrant,
    manifestKeys: lx.getOfflineManifestKeys,
    ready: lx.markOfflineGrantReady,
    contact: lx.contactOfflineGrant,
    reconcile: lx.reconcileOfflineGrant,
    remove: lx.removeOfflineGrant,
    completeSession: lx.completeOfflineSession,
  }), []);

  React.useEffect(() => {
    if (!learnerId || !offlineAvailable) return;
    let active = true;
    setLoading(true);
    void lx.getOfflineCatalog(learnerId).then((result) => {
      if (!active || !result) return;
      if (result.ok) {
        setPackages(result.data.packages);
        setCatalogDisabled(false);
        return;
      }
      if (result.error === "feature_disabled" || result.status === 503) {
        setCatalogDisabled(true);
        setPackages([]);
      } else {
        setErrors((old) => ({ ...old, catalog: result.error ?? "unavailable" }));
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [learnerId, offlineAvailable]);

  React.useEffect(() => {
    if (!accountId) return;
    let active = true;
    void Promise.all([offlinePackageStore.list(accountId), offlineOperationStore.list(accountId)]).then(async ([saved, items]) => {
      const byId: Record<string, OfflinePackageRecord> = {};
      for (const record of saved) {
        const catalogPackage = packages.find((candidate) => candidate.packageId === record.packageId);
        const checked = await checkOfflinePackageValidity(
          accountId,
          record.packageId,
          String(catalogPackage?.version ?? record.version),
          Date.now(),
          offlinePackageStore,
        );
        if (checked) byId[checked.packageId] = checked;
      }
      if (active) {
        setRecords(byId);
        setOperations(items);
      }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [accountId, packages]);

  const reconnect = React.useCallback(async (record: OfflinePackageRecord) => {
    if (!accountId || !learnerId || !canVerify) return null;
    try {
      const deviceId = await getOrCreateOfflineDeviceId();
      const outcome = await contactAndReconcileOfflinePackage({
        accountId,
        learnerId,
        packageId: record.packageId,
        packageVersion: String(packages.find((item) => item.packageId === record.packageId)?.version ?? record.version),
        deviceId,
      }, {
        store: offlinePackageStore,
        operationStore: offlineOperationStore,
        fs: nativeOfflinePackageFileSystem,
        transport,
        onPendingValidation: (pendingRecord) => setRecords((old) => ({ ...old, [record.packageId]: pendingRecord })),
      });
      setRecords((old) => {
        const next = { ...old };
        if (outcome.record) next[record.packageId] = outcome.record;
        else delete next[record.packageId];
        return next;
      });
      setOperations(await offlineOperationStore.list(accountId));
      if (outcome.pendingValidation) setErrors((old) => ({ ...old, [record.packageId]: "pending_validation" }));
      else setErrors((old) => {
        const next = { ...old };
        delete next[record.packageId];
        return next;
      });
      return outcome;
    } catch {
      setErrors((old) => ({ ...old, [record.packageId]: "offline" }));
      return null;
    }
  }, [accountId, learnerId, canVerify, packages, transport]);

  React.useEffect(() => {
    if (!accountId || !learnerId || !platform || !offlineAvailable || !canVerify || catalogDisabled) return;
    for (const record of Object.values(records)) {
      const contactKey = `${accountId}:${record.packageId}`;
      if (!record.manifest.grantId || initialContacts.current.has(contactKey)) continue;
      initialContacts.current.add(contactKey);
      void reconnect(record);
    }
  }, [accountId, learnerId, platform, offlineAvailable, canVerify, catalogDisabled, records, reconnect]);

  React.useEffect(() => {
    if (!accountId || !learnerId || !platform || !offlineAvailable || !canVerify || catalogDisabled) return;
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      for (const record of Object.values(recordsRef.current)) {
        if (record.manifest.grantId) void reconnect(record);
      }
    });
    return () => listener.remove();
  }, [accountId, learnerId, offlineAvailable, canVerify, catalogDisabled, reconnect, platform]);

  const download = async (item: OfflineCatalogPackage) => {
    if (!accountId || !learnerId) return;
    if (!platform) {
      setErrors((old) => ({ ...old, [item.packageId]: "unsupported_platform" }));
      return;
    }
    if (!canVerify) {
      setErrors((old) => ({ ...old, [item.packageId]: "manifest_verification_unavailable" }));
      return;
    }
    const previous = records[item.packageId];
    if (previous) {
      const contact = await reconnect(previous);
      if (!contact) return;
      if (!contact.actions.some((action) => ["continue", "finish_download", "renew_download", "update_package"].includes(action))) return;
    }
    setErrors((old) => {
      const next = { ...old };
      delete next[item.packageId];
      return next;
    });
    try {
      const deviceId = await getOrCreateOfflineDeviceId();
      const record = await downloadOfflinePackage({
        accountId,
        learnerId,
        packageId: item.packageId,
        packageVersion: item.version,
        deviceId,
        platform,
      }, {
        store: offlinePackageStore,
        fs: nativeOfflinePackageFileSystem,
        hashFile: hashOfflinePackageFile,
        verifier,
        transport,
        assetHeaders: { "x-aivo-device-id": deviceId },
      });
      setRecords((old) => ({ ...old, [item.packageId]: record }));
      if (previous) void reconnect(record);
    } catch (error) {
      const code = error instanceof OfflinePackageLifecycleError ? error.code : "network";
      setErrors((old) => ({ ...old, [item.packageId]: code }));
      const saved = await offlinePackageStore.get(accountId, item.packageId).catch(() => null);
      if (saved) setRecords((old) => ({ ...old, [item.packageId]: saved }));
      if (code === "feature_disabled") {
        setCatalogDisabled(true);
        setPackages([]);
      }
    }
  };

  const queueNotices = operations.flatMap((operation) => {
    const state = offlineOperationMessage(operation);
    return state ? [<Notice key={operation.opId}>{t(`offline.${state === "waiting_to_check" ? "waitingToCheck" : "needsConnection"}`)}</Notice>] : [];
  });
  if (!offlineAvailable || catalogDisabled) return <Page title={t("offline.title")}>
    <Notice>{t("offline.appOnly")}</Notice>
    {!canVerify ? <Notice>{"Can't verify downloads on this build yet."}</Notice> : null}
    {queueNotices}
  </Page>;
  return <Page title={t("offline.title")}>
    {loading ? <Notice>{t("offline.loading")}</Notice> : null}
    {packages.map((item) => {
      const record = records[item.packageId];
      const status = record?.status;
      return <View key={item.packageId} style={styles.card}>
        <Heading>{item.title}</Heading>
        <Text style={styles.body}>{`${t("offline.size")}: ${item.totalBytes} ${t("offline.bytes")}`}</Text>
        <Text style={styles.body}>{`${t("offline.languages")}: ${item.languages.join(", ")}`}</Text>
        <Text style={styles.body}>{`${t("offline.accessModes")}: ${item.accessModes.join(", ")}`}</Text>
        {item.objectives.length ? <Text style={styles.body}>{item.objectives.map((objective) => objective.label).join(", ")}</Text> : null}
        <Text style={styles.body}>{`${t("offline.supports")}: ${item.worksOffline.join(", ") || t("offline.no")}`}</Text>
        {item.notAvailableOffline.length ? <Text style={styles.body}>{`${t("offline.unsupported")}: ${item.notAvailableOffline.join(", ")}`}</Text> : null}
        {canVerify && status?.state === "ready" && record?.grantStatus === "ready" ? <Text style={styles.body}>{t("offline.availableInApp")}</Text> : null}
        {status?.state === "downloading" ? <Notice>{`${status.bytesDone}/${status.bytesTotal} ${t("offline.bytes")}`}</Notice> : null}
        {status?.state === "interrupted" ? <Notice>{t("offline.needsConnection")}</Notice> : null}
        {status?.state === "expired" || status?.state === "update_needed"
          ? <Notice>{t("offline.needsConnection")}</Notice>
          : null}
        {status?.state === "failed" ? <Notice>
          {t("offline.needsConnection")}
          {status.missing?.length ? ` · missing: ${status.missing.join(", ")}` : ""}
          {status.mismatched?.length ? ` · mismatched: ${status.mismatched.join(", ")}` : ""}
          {status.storage ? ` · storage: ${status.storage}` : ""}
        </Notice> : null}
        {record?.evidenceState === "pending_validation" || errors[item.packageId] === "pending_validation"
          ? <Notice>{t("offline.waitingToCheck")}</Notice>
          : null}
        {record?.contactActions?.includes("correct_device_clock")
          ? <Notice>Check your device date and time settings, then reconnect.</Notice>
          : null}
          {errors[item.packageId] && errors[item.packageId] !== "pending_validation"
          ? <Notice>
            {errors[item.packageId] === "manifest_verification_unavailable"
              ? "Can't verify downloads on this build yet."
              : errors[item.packageId] === "storage_insufficient"
                ? "Not enough free storage for this download. Free up space and try again."
                : t("offline.needsConnection")}
          </Notice>
          : null}
        {canVerify ? <Button
          label={status?.state === "interrupted" ? actionText("common.actions.tryAgain") : actionText("common.actions.download")}
          onPress={() => void download(item)}
          primary={!record || status?.state !== "ready"}
        /> : null}
        {canVerify && record?.status.state === "ready" && record.grantStatus === "ready"
          ? <Button label={actionText("common.actions.tryAgain")} onPress={() => void reconnect(record)} />
          : null}
      </View>;
    })}
    {!canVerify ? <Notice>{"Can't verify downloads on this build yet."}</Notice> : null}
    {errors.catalog ? <Notice>{t("offline.needsConnection")}</Notice> : null}
    {queueNotices}
  </Page>;
}

export function ParentSupportRequests() {
  const t = useTranslations("learningExperience");
  const { activeLearnerId } = useApp();
  const [requests, setRequests] = React.useState<Array<{ shareId: string; state: string; subjectKind: string }>>([]);
  React.useEffect(() => {
    if (!activeLearnerId) { setRequests([]); return; }
    void lx.getAdultSupportRequests(activeLearnerId).then((result) => result.ok && setRequests(result.data.requests.map((share) => ({
      shareId: share.id, state: share.ackStatus, subjectKind: share.subjectKind,
    }))));
  }, [activeLearnerId]);
  return <Page title={t("supportRequests.title")}><Text style={styles.body}>{t("supportRequests.description")}</Text>{requests.length ? requests.map((request) => <View key={request.shareId} style={styles.card}><Heading>{t(`supportRequests.audiences.${request.subjectKind}`)}</Heading><Text style={styles.body}>{t(`supportRequests.states.${request.state}`)}</Text><Button label={t("supportRequests.acknowledge")} onPress={() => activeLearnerId && void lx.acknowledgeSupportRequest(activeLearnerId, request.shareId).then((result) => result.ok && setRequests((old) => old.filter((item) => item.shareId !== request.shareId)))} /></View>) : <Notice>{t("supportRequests.empty")}</Notice>}</Page>;
}

export function CoLearningLearnerPanel({ sessionId }: { sessionId: string }) {
  const { logout, intent } = useApp();
  const t = useTranslations("learningExperience");
  const coLearningAvailable = useLearningExperienceAvailability("coLearning");
  const [runtimeAvailable, setRuntimeAvailable] = React.useState(true);
  const offerSessionId = intent?.query.coLearningSessionId;
  const [invitation, setInvitation] = React.useState<{ invitationId: string; coLearningId: string; sessionId: string; code: string; expiresAt: string; status: string; nextActions: string[] } | null>(null);
  const [shownCode, setShownCode] = React.useState("");
  const [seconds, setSeconds] = React.useState(0);
  const [learnerState, setLearnerState] = React.useState<import("@aivo/aivo-intelligence-contracts").CoLearningLearnerView | null>(null);
  const [message, setMessage] = React.useState("");
  const create = async () => { const result = await lx.createCoLearningInvitation(sessionId); if (result.ok) { setInvitation(result.data); setShownCode(result.data.code); setLearnerState({ contract: "co-learning/v1", sessionId: result.data.sessionId, status: result.data.status as import("@aivo/aivo-intelligence-contracts").CoLearningStatus, version: 1, mode: "paired_device", adultPresent: false, adultDisplayName: null, invite: { code: result.data.code, expiresAt: result.data.expiresAt }, nextActions: result.data.nextActions as import("@aivo/aivo-intelligence-contracts").CoLearningLearnerView["nextActions"] }); setSeconds(Math.max(0, Math.floor((Date.parse(result.data.expiresAt) - Date.now()) / 1000))); } else if (result.kind === "unavailable") setRuntimeAvailable(false); };
  React.useEffect(() => {
    const poll = () => { if (coLearningAvailable && runtimeAvailable && invitation) void lx.getLearnerCoLearningStatus(invitation.sessionId).then((r) => { if (r.ok && "nextActions" in r.data) setLearnerState(r.data); else if (!r.ok && r.kind === "unavailable") setRuntimeAvailable(false); }); };
    if (!invitation) return;
    poll();
    const handle = setInterval(poll, 5000);
    return () => clearInterval(handle);
  }, [invitation?.sessionId, coLearningAvailable, runtimeAvailable]);
  React.useEffect(() => {
    if (!coLearningAvailable || !runtimeAvailable || typeof offerSessionId !== "string") return;
    const poll = () => void lx.getLearnerCoLearningStatus(offerSessionId).then((r) => {
      if (r.ok && "nextActions" in r.data) setLearnerState(r.data);
      else if (!r.ok && r.kind === "unavailable") setRuntimeAvailable(false);
    });
    poll();
    const handle = setInterval(poll, 5000);
    return () => clearInterval(handle);
  }, [offerSessionId, coLearningAvailable, runtimeAvailable]);
  React.useEffect(() => { if (!invitation) return; const handle = setInterval(() => setSeconds(Math.max(0, Math.floor((Date.parse(invitation.expiresAt) - Date.now()) / 1000))), 1000); return () => clearInterval(handle); }, [invitation]);
  if (!coLearningAvailable || !runtimeAvailable) return null;
  return <View style={styles.card}><Heading>{t("coLearning.learner.title")}</Heading>{learnerState?.adultPresent ? <Notice>{t("coLearning.learner.adultHelping")}</Notice> : null}{learnerState?.nextActions.includes("accept_adult") ? <View><Notice>{t("coLearning.learnerOffer")}</Notice><Button label={t("coLearning.learnerAccept")} onPress={() => void lx.acceptCoLearningOffer(learnerState.sessionId).then((r) => { if (r.ok) setLearnerState(r.data); else if (r.kind === "unavailable") setRuntimeAvailable(false); })} /><Button label={t("coLearning.learnerDecline")} onPress={() => void lx.declineCoLearningOffer(learnerState.sessionId).then((r) => { if (r.ok) setLearnerState(r.data); else if (r.kind === "unavailable") setRuntimeAvailable(false); })} /></View> : null}<Button label={t("coLearning.learner.ask")} onPress={() => void create()} />{invitation && learnerState?.sessionId === invitation.sessionId && learnerState.status === "invited" ? <View><Text accessibilityLabel={t("coLearning.learnerCodeLabel", { codeLength: CO_LEARNING_INVITE_POLICY.codeLength })} style={styles.title}>{shownCode}</Text><Text style={styles.body}>{t("coLearning.learner.expiresIn", { seconds })}</Text><Button label={t("coLearning.learnerShowAgain")} onPress={() => void lx.rotateCoLearningInviteCode(invitation.sessionId).then((r) => { if (r.ok) { setLearnerState(r.data); setShownCode(r.data.invite?.code ?? ""); } else if (r.kind === "unavailable") setRuntimeAvailable(false); })} /><Button label={t("coLearning.learner.handoff")} onPress={() => void AsyncStorage.setItem(LEARNING_EXPERIENCE_HANDOFF_KEY, JSON.stringify({ segments: ["parent", "co-learning"], query: { code: shownCode }, fragment: null, source: "internal_link", receivedAt: new Date().toISOString() })).then(logout)} /></View> : null}{learnerState?.nextActions.includes("keep_going_with_tutor") ? <Notice>{t("coLearning.learner.keepGoing")}</Notice> : null}{message ? <Text style={styles.body}>{message}</Text> : null}</View>;
}

export function ClassroomLearnerBanner() {
  const t = useTranslations("learningExperience");
  const { currentUser } = useApp();
  const classroomAvailable = useLearningExperienceAvailability("classroom");
  const [state, setState] = React.useState<string | null>(null);
  React.useEffect(() => { if (!classroomAvailable) return; void lx.getLearnerClassroomSession().then((r) => setState(r.ok && r.data.active && r.data.state !== "working" ? r.data.state : null)); }, [classroomAvailable]);
  if (!state) return null;
  return <View accessibilityLabel={t(`classroom.effectiveStateValues.${state}`)} style={styles.notice}><Text style={styles.body}>{t(`classroom.effectiveStateValues.${state}`)}</Text></View>;
}

export function ParentCoLearningJoin() {
  const t = useTranslations("learningExperience");
  const { intent, navigate } = useApp();
  const featureAvailable = useLearningExperienceAvailability("coLearning");
  const [code, setCode] = React.useState(intent?.query.code ?? "");
  const [error, setError] = React.useState("");
  const [runtimeAvailable, setRuntimeAvailable] = React.useState(true);
  const join = React.useCallback(async (body: { code?: string }) => {
    const result = await lx.joinCoLearning(body);
    if (result.ok) navigate("parent-co-learning-session", { intent: navIntent({ canonicalPath: `/parent/co-learning/${result.data.coLearningId}`, role: "parent", screen: "parent-co-learning-session", params: { coLearningId: result.data.coLearningId }, parentDestination: "home" }) });
    else {
      if (result.kind === "unavailable") { setRuntimeAvailable(false); return; }
      const code = result.error ?? "joinFailed";
      const copy: Record<string, string> = {
        invite_expired: "invitationExpired",
        invite_attempts_exhausted: "invitationExpired",
        adult_relationship_required: "notLinked",
        adult_not_invited: "wrongLearner",
        invite_invalid: "joinFailed",
      };
      setError(t(`coLearning.errors.${copy[code] ?? "joinFailed"}`));
    }
  }, [navigate, t]);
  if (!featureAvailable || !runtimeAvailable) return <Page title={t("coLearning.joinTitle")}><Notice>{t("coLearning.sessionUnavailable")}</Notice></Page>;
  return <Page title={t("coLearning.joinTitle")}><Field label={t("coLearning.learnerCodeLabel", { codeLength: CO_LEARNING_INVITE_POLICY.codeLength })} value={code} onChangeText={(value) => setCode(value.toUpperCase().slice(0, CO_LEARNING_INVITE_POLICY.codeLength))} autoCapitalize="characters" autoComplete="off" /><Button label={t("coLearning.join")} onPress={() => void join({ code })} primary disabled={code.length !== CO_LEARNING_INVITE_POLICY.codeLength} />{error ? <Notice>{error}</Notice> : null}</Page>;
}

export function ParentCoLearningSession() {
  const t = useTranslations("learningExperience");
  const { intent, navigate } = useApp();
  const { list: linkedLearners, loading: linkedLearnersLoading } = useGuardianLearners();
  const featureAvailable = useLearningExperienceAvailability("coLearning");
  const id = intent?.params.coLearningId ?? "";
  const [session, setSession] = React.useState<CoLearningSession | null>(null);
  const [coach, setCoach] = React.useState<CoachView | null>(null);
  const [confirmed, setConfirmed] = React.useState(false);
  const [observation, setObservation] = React.useState("");
  const [exposure, setExposure] = React.useState<boolean | "unsure">("unsure");
  const [debrief, setDebrief] = React.useState<Debrief | null>(null);
  const [message, setMessage] = React.useState("");
  const [runtimeAvailable, setRuntimeAvailable] = React.useState(true);
  const linkedLearner = session ? linkedLearners.find((learner) => learner.id === session.learnerId) : undefined;
  const learnerName = linkedLearner
    ? [linkedLearner.firstName, linkedLearner.lastName].filter(Boolean).join(" ")
    : "";
  const load = React.useCallback(async () => {
    if (!featureAvailable || !runtimeAvailable) return;
    const s = await lx.getCoLearningSession(id);
    if (!s.ok) {
      if (s.kind === "unavailable") setRuntimeAvailable(false);
      else if (s.kind === "forbidden" || s.kind === "expired") {
        setCoach(null);
        setConfirmed(false);
        setMessage(t("coLearning.sessionUnavailable"));
      }
      return;
    }
    if (!("learnerId" in s.data)) return;
    setSession(s.data);
    if (confirmed && s.data.status === "active") {
      const c = await lx.getCoLearningCoach(id);
      if (c.ok && (!coach || c.data.version >= coach.version)) setCoach(c.data);
      else if (!c.ok && c.kind === "unavailable") setRuntimeAvailable(false);
      else if (!c.ok && (c.kind === "forbidden" || c.kind === "expired")) {
        setCoach(null);
        setConfirmed(false);
        setMessage(t("coLearning.sessionUnavailable"));
      }
    } else setCoach(null);
  }, [id, confirmed, coach, featureAvailable, runtimeAvailable, t]);
  React.useEffect(() => { void load(); if (!confirmed) return; const handle = setInterval(() => void load(), 5000); return () => clearInterval(handle); }, [load, confirmed]);
  const confirm = () => setConfirmed(true);
  React.useEffect(() => {
    if (!confirmed || session?.status !== "active") return;
    const handle = setInterval(() => void lx.heartbeatCoLearning(id).then((r) => {
      if (!r.ok && r.kind === "unavailable") setRuntimeAvailable(false);
      else if (!r.ok && (r.kind === "forbidden" || r.kind === "expired")) {
        setCoach(null);
        setConfirmed(false);
        setMessage(t("coLearning.sessionUnavailable"));
      }
    }), 30_000);
    return () => clearInterval(handle);
  }, [confirmed, id, session?.status, t]);
  const saveObservation = async () => { if (!observation) return; const result = await lx.recordCoLearningObservation(id, { kind: observation, answerExposed: exposure, stepId: coach?.currentStep?.stepId }); setMessage(result.ok ? "" : t("coLearning.observationFailed")); };
  const finish = async () => { const result = await lx.endCoLearning(id); if (result.ok) setDebrief(result.data); else if (result.kind === "unavailable") setRuntimeAvailable(false); else setMessage(t("coLearning.finishFailed")); };
  if (!featureAvailable || !runtimeAvailable) return <Page title={t("coLearning.joinTitle")}><Notice>{t("coLearning.sessionUnavailable")}</Notice></Page>;
  if (!session) return <Page title={t("coLearning.loading")}><Notice>{message || t("coLearning.loading")}</Notice></Page>;
  if (!confirmed) return <Page title={t("coLearning.confirm")}>
    {linkedLearner
      ? <Text style={styles.body}>{t("coLearning.confirmDescription", { learnerName })}</Text>
      : <Notice>{linkedLearnersLoading ? t("coLearning.loading") : t("coLearning.errors.notLinked")}</Notice>}
    {linkedLearner && session.lesson?.title ? <Text style={styles.body}>{t("coLearning.lessonTitleLabel")}: {session.lesson.title}</Text> : null}
    {linkedLearner && session.lesson?.subject ? <Text style={styles.body}>{t("coLearning.lessonSubjectLabel")}: {session.lesson.subject}</Text> : null}
    {linkedLearner && session.lesson?.goal.objective ? <Text style={styles.body}>{t("coLearning.lessonObjectiveLabel")}: {session.lesson.goal.objective}</Text> : null}
    {linkedLearner && session.lesson?.goal.whyItMatters ? <Text style={styles.body}>{t("coLearning.lessonWhyItMattersLabel")}: {session.lesson.goal.whyItMatters}</Text> : null}
    {linkedLearner ? <Button label={t("coLearning.confirm")} onPress={confirm} primary /> : null}
    {!linkedLearnersLoading ? <Button label={t("coLearning.notMyChild")} onPress={() => void lx.leaveCoLearning(id, "wrong_learner").then((r) => r.ok ? navigate("parent-co-learning") : setMessage(t("coLearning.sessionUnavailable")))} /> : null}
  </Page>;
  return <Page title={t("coLearning.joinTitle")}>
    <View style={styles.card}>
      {session.status === "active" ? <>
        <Heading>{t("coLearning.goal")}</Heading>
        <Text style={styles.body}>{coach?.goal.objective}</Text>
        <Heading>{t("coLearning.currentStep")}</Heading>
        <Text style={styles.body}>{coach?.currentStep?.prompt}</Text>
        {coach?.answerBearingWithheld
          ? <Notice>{t("coLearning.answersWithheld")}</Notice>
          : coach?.cue ? <View>
            <Heading>{t("coLearning.trySaying")}</Heading>
            {coach.cue.answerBearing ? <Text style={styles.body}>{t("coLearning.answerBearing")}</Text> : null}
            <Text style={styles.body}>{coach.cue.text}</Text>
          </View> : null}
        <Heading>{t("coLearning.listenFor")}</Heading>
        {coach?.lookFor ? <Text style={styles.body}>{coach.lookFor.text}</Text> : null}
        {coach?.options.filter((option) => option.available).map((option) => (
          <Button
            key={option.action}
            label={t(`coLearning.option.${option.action === "request_human_support" ? "request_support" : option.action}`)}
            onPress={() => void lx.sendCoLearningAction(id, option.action, coach.version, coach.currentStep?.stepId).then((r) => {
              if (r.ok) void load();
              else if (r.kind === "unavailable") setRuntimeAvailable(false);
              else if (r.kind === "conflict") void load();
              else setMessage(t("coLearning.sessionUnavailable"));
            })}
          />
        ))}
        <Heading>{t("coLearning.observationTitle")}</Heading>
        {(["tried_independently", "needed_prompt", "needed_demo", "did_not_try", "other"] as const).map((kind) => (
          <Button key={kind} label={t(`coLearning.observation.${kind}`)} onPress={() => setObservation(kind)} />
        ))}
        <Text style={styles.body}>{t("coLearning.didTheySeeAnswer")}</Text>
        {(["true", "false", "unsure"] as const).map((value) => (
          <Button key={value} label={t(`coLearning.exposure.${value}`)} onPress={() => setExposure(value === "unsure" ? "unsure" : value === "true")} />
        ))}
        <Button label={t("coLearning.saveObservation")} onPress={() => void saveObservation()} />
        <Button label={t("coLearning.finish")} onPress={() => void finish()} primary />
      </> : <Notice>{t(session.status === "ended" ? "coLearning.states.ended" : session.status === "expired" ? "coLearning.states.expired" : "coLearning.sessionUnavailable")}</Notice>}
      {message ? <Notice>{message}</Notice> : null}
      {debrief ? <View>
        <Heading>{t("coLearning.debrief.title")}</Heading>
        <Text style={styles.body}>{t("coLearning.debrief.demonstrated")}: {debrief.demonstrated.map((item) => item.stepId).join(", ")}</Text>
        <Text style={styles.body}>{t("coLearning.debrief.neededSupport")}: {debrief.neededSupport.map((item) => `${item.stepId} (${item.effect})`).join(", ")}</Text>
        {debrief.followUp ? <Text style={styles.body}>{t("coLearning.debrief.followUp", { text: debrief.followUp.title })}</Text> : null}
        <Text style={styles.body}>{t("coLearning.debrief.nextCheck", { label: debrief.nextCheck.note })}</Text>
        <Notice>{t("coLearning.observationNotValidated")}</Notice>
      </View> : null}
    </View>
  </Page>;
}

export function TeacherTeach() {
  const t = useTranslations("learningExperience");
  const { navigate } = useApp();
  const [classes, setClasses] = React.useState<Array<{ classId: string; name: string }>>([]);
  const [classId, setClassId] = React.useState("");
  const [objectives, setObjectives] = React.useState<Array<{ objectiveId: string; label: string; subject?: string }>>([]);
  const [objectiveId, setObjectiveId] = React.useState("");
  const [objectiveRef, setObjectiveRef] = React.useState("");
  const [learners, setLearners] = React.useState<ClassroomPrepare["learners"]>([]);
  const [groups, setGroups] = React.useState<ClassroomGroup[]>([]);
  const [groupName, setGroupName] = React.useState("");
  const [members, setMembers] = React.useState<string[]>([]);
  const [groupId, setGroupId] = React.useState("");
  const [groupVersion, setGroupVersion] = React.useState(0);
  const [groupMessage, setGroupMessage] = React.useState("");
  React.useEffect(() => { void lx.getTeacherClasses().then((r) => r.ok && setClasses(r.data.classes)); }, []);
  React.useEffect(() => { setObjectiveId(""); setObjectiveRef(""); setObjectives([]); setLearners([]); setGroups([]); setMembers([]); setGroupId(""); setGroupVersion(0); setGroupName(""); setGroupMessage(""); if (classId) { void lx.getClassObjectives(classId).then((r) => r.ok && setObjectives(r.data.objectives)); void lx.getClassroomGroupsForClass(classId).then((r) => r.ok && setGroups(r.data.groups.filter((group) => group.status === "active"))); } }, [classId]);
  React.useEffect(() => { if (classId && objectiveId) void lx.getClassPrepare(classId, objectiveId).then((r) => { if (r.ok) { setLearners(r.data.learners); setObjectiveRef(r.data.assignment.objectiveRef ?? ""); } }); }, [classId, objectiveId]);
  const saveGroup = async () => {
    if (!classId || !objectiveId || !groupName.trim()) return;
    if (!groupId) {
      const result = await lx.createClassGroup(classId, { objectiveId: objectiveRef || objectiveId, name: groupName.trim(), learnerIds: members });
      if (result.ok) {
        setGroupId(result.data.groupId);
        setGroupVersion(result.data.version);
        setGroupMessage("");
      } else setGroupMessage(t(result.error === "group_name_not_neutral" ? "classroom.groupNameWarning" : "classroom.groupFailed"));
      return;
    }
    const result = await lx.updateClassGroup(classId, groupId, { name: groupName.trim(), learnerIds: members, baseVersion: groupVersion });
    if (result.ok) {
      setGroupVersion(groupVersion + 1);
      setGroupMessage("");
    } else setGroupMessage(t(result.error === "group_name_not_neutral" ? "classroom.groupNameWarning" : "classroom.groupFailed"));
  };
  const removeGroup = async () => {
    if (!classId || !groupId) return;
    const result = await lx.deleteClassGroup(classId, groupId);
    if (result.ok) {
      setGroupId("");
      setGroupVersion(0);
      setGroupName("");
      setMembers([]);
    } else setGroupMessage(t("classroom.groupFailed"));
  };
  return <Page title={t("classroom.prepareTitle")}><View style={styles.card}><Heading>{t("classroom.chooseClass")}</Heading>{classes.map((item) => <Button key={item.classId} label={item.name} selected={classId === item.classId} onPress={() => setClassId(item.classId)} />)}<Heading>{t("classroom.chooseObjective")}</Heading>{objectives.map((item) => <Button key={item.objectiveId} label={item.label} selected={objectiveId === item.objectiveId} onPress={() => setObjectiveId(item.objectiveId)} />)}</View>{learners.map((item) => <View key={item.learnerId} style={styles.card}><Text style={styles.body}>{item.displayName}</Text><Text style={styles.body}>{item.inAssignment ? t("classroom.assignmentState") : t("classroom.none")}</Text><Button label={members.includes(item.learnerId) ? `✓ ${item.displayName}` : item.displayName} selected={members.includes(item.learnerId)} onPress={() => setMembers((old) => old.includes(item.learnerId) ? old.filter((m) => m !== item.learnerId) : [...old, item.learnerId])} /></View>)}<View style={styles.card}><Heading>{t("classroom.groups")}</Heading>{groups.map((group) => <Button key={group.groupId} label={group.displayName} selected={groupId === group.groupId} onPress={() => { setGroupId(group.groupId); setGroupVersion(group.version); setGroupName(group.displayName); setMembers(group.learnerIds); }} />)}<Text style={styles.body}>{t("classroom.groupNameWarning")}</Text><Field label={t("classroom.groupName")} value={groupName} onChangeText={setGroupName} /><Button label={t(groupId ? "classroom.renameGroup" : "classroom.createGroup")} onPress={() => void saveGroup()} primary disabled={!classId || !objectiveId || !groupName.trim()} />{groupId ? <Button label={t("classroom.deleteGroup")} onPress={() => void removeGroup()} /> : null}{groupMessage ? <Notice>{groupMessage}</Notice> : null}</View><Button label={t("classroom.startSession")} onPress={() => void lx.createClassSession({ classId, objectiveId, assignmentIds: [] }).then((r) => { const body = !r.ok ? r.body as { sessionId?: unknown } | null : null; const sessionId = r.ok ? r.data.sessionId : r.error === "session_already_live" && typeof body?.sessionId === "string" ? body.sessionId : null; if (sessionId) navigate("teacher-teach-live", { intent: navIntent({ canonicalPath: `/teacher/teach/${sessionId}`, role: "teacher", screen: "teacher-teach-live", params: { sessionId }, parentDestination: "home" }) }); })} disabled={!classId || !objectiveId} primary /></Page>;
}

export function TeacherTeachLive() {
  const t = useTranslations("learningExperience");
  const { intent } = useApp();
  const sessionId = intent?.params.sessionId ?? "";
  const [live, setLive] = React.useState<ClassroomLive | null>(null);
  const [groups, setGroups] = React.useState<ClassroomGroup[]>([]);
  const [message, setMessage] = React.useState("");
  const [helpCount, setHelpCount] = React.useState(0);
  const lastAppliedSeq = React.useRef(-1);
  React.useEffect(() => { lastAppliedSeq.current = -1; const poll = () => void lx.getClassroomLive(sessionId).then((r) => { if (!r.ok || r.data.sessionId !== sessionId || r.data.seq < lastAppliedSeq.current) return; lastAppliedSeq.current = r.data.seq; setLive((old) => { if (old) setHelpCount(Math.max(0, r.data.learners.filter((x) => x.signals.some((signal) => signal.kind === "help_requested")).length - old.learners.filter((x) => x.signals.some((signal) => signal.kind === "help_requested")).length)); return r.data; }); }); poll(); const handle = setInterval(poll, 10_000); return () => clearInterval(handle); }, [sessionId]);
  React.useEffect(() => { if (!live?.classroomId) return; void lx.getClassroomGroupsForClass(live.classroomId).then((r) => r.ok && setGroups(r.data.groups.filter((group) => group.status === "active"))); }, [live?.classroomId]);
  const command = async (
    type: Parameters<typeof lx.sendClassroomCommand>[1]["type"],
    targets?: { groupId?: string; learnerIds?: string[] },
  ) => {
    if (!live) return;
    const result = await lx.sendClassroomCommand(sessionId, { type, ...(targets ? { targets } : {}), expectedSeq: live.seq });
    if (result.ok) {
      setMessage(t(`classroom.commandDisposition.${result.data.command.disposition}`));
      return;
    }
    if (result.kind === "conflict" && result.error === "stale_session") {
      setMessage(t("classroom.staleCommand"));
      void lx.getClassroomLive(sessionId).then((fresh) => {
        if (!fresh.ok || fresh.data.sessionId !== sessionId || fresh.data.seq < lastAppliedSeq.current) return;
        lastAppliedSeq.current = fresh.data.seq;
        setLive(fresh.data);
      });
      return;
    }
    setMessage(t("classroom.commandFailed"));
  };
  return <Page title={t("classroom.liveTitle")}><Text accessibilityLiveRegion="polite" style={styles.body}>{helpCount ? t("classroom.newHelpRequests", { count: helpCount }) : ""}</Text><View style={styles.card}><View style={styles.row}><Button label={t("classroom.pauseAll")} onPress={() => void command("pause_all")} /><Button label={t("classroom.resumeAll")} onPress={() => void command("resume_all")} /><Button label={t("classroom.endSession")} onPress={() => void command("end_session")} /></View>{groups.map((group) => <View key={group.groupId}><Text style={styles.body}>{group.displayName}</Text><Button label={t("classroom.startGroup")} onPress={() => void command("start_group", { groupId: group.groupId })} /><Button label={t("classroom.endGroup")} onPress={() => void command("end_group", { groupId: group.groupId })} /></View>)}{live?.learners.map((learner) => <View key={learner.learnerId} style={styles.card}><Heading>{learner.displayName}</Heading><Text style={styles.body}>{t(`classroom.attendanceValues.${learner.joinStatus}`)} · {t(`classroom.effectiveStateValues.${learner.effectiveState}`)}</Text>{learner.signals.map((signal, index) => <Text key={`${signal.kind}-${index}`} style={styles.body}>{t(`classroom.signalValues.${signal.kind}`)} · {t(`classroom.freshnessValues.${signal.freshness}`)}</Text>)}<Button label={t("classroom.pauseLearner")} onPress={() => void command("pause_learner", { learnerIds: [learner.learnerId] })} /><Button label={t("classroom.resumeLearner")} onPress={() => void command("resume_learner", { learnerIds: [learner.learnerId] })} /></View>)}{message ? <Notice>{message}</Notice> : null}</View></Page>;
}

export function TeacherTeachReview() {
  const t = useTranslations("learningExperience");
  const tRecommendation = useTranslations("learningExperience.recommendationKinds");
  const { intent } = useApp();
  type ClassroomReview = Extract<Awaited<ReturnType<typeof lx.getClassroomReview>>, { ok: true }>["data"];
  const [review, setReview] = React.useState<ClassroomReview | null>(null);
  const [approvingIndex, setApprovingIndex] = React.useState<number | null>(null);
  const [approvalMessage, setApprovalMessage] = React.useState("");
  React.useEffect(() => { const id = intent?.params.sessionId; if (id) void lx.getClassroomReview(id).then((r) => r.ok && setReview(r.data)); }, [intent?.params.sessionId]);
  const approve = async (approveVia: NonNullable<ClassroomReview["nextTeaching"][number]["approveVia"]>, index: number) => {
    const sessionId = intent?.params.sessionId;
    setApprovingIndex(index);
    setApprovalMessage("");
    try {
      const result = await lx.approveClassroomNextTeaching(approveVia);
      if (result.ok) {
        setApprovalMessage(t("classroom.approved"));
        if (sessionId) {
          const refreshed = await lx.getClassroomReview(sessionId);
          if (refreshed.ok) setReview(refreshed.data);
        }
      } else setApprovalMessage(t("classroom.commandFailed"));
    } finally {
      setApprovingIndex(null);
    }
  };
  const localizedRecommendationKinds = new Set([
    "small_group_reteach",
    "catch_up_for_missed_session",
    "address_misconception",
    "continue_to_next_objective",
  ]);
  return <Page title={t("classroom.reviewTitle")}>{review ? <><Heading>{t("classroom.nextTeaching")}</Heading>{review.nextTeaching.map((item, index) => <View key={`${item.kind}-${index}`}><Heading>{localizedRecommendationKinds.has(item.kind) ? tRecommendation(item.kind) : item.title}</Heading><Text style={styles.body}>{item.reason}</Text>{item.approveVia ? <Button label={t("classroom.approveAssignment", { title: typeof item.approveVia.body.title === "string" ? item.approveVia.body.title : item.kind })} onPress={() => void approve(item.approveVia!, index)} disabled={approvingIndex !== null} /> : null}</View>)}{approvalMessage ? <Notice>{approvalMessage}</Notice> : null}<Heading>{t("classroom.misconceptions")}</Heading>{review.misconceptions.map((item, index) => <Text key={index} style={styles.body}>{item.label}</Text>)}<Heading>{t("classroom.checkIns")}</Heading>{review.needsCheckIn.map((item) => <Text key={item.learnerId} style={styles.body}>{item.displayName}</Text>)}<Heading>{t("classroom.workToReview")}</Heading>{review.workToReview.map((item) => <Text key={item.helpRequestId} style={styles.body}>{t("classroom.workItem")}</Text>)}</> : <Notice>{t("classroom.unavailable")}</Notice>}</Page>;
}
