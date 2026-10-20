import * as React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LEARNING_EXPERIENCE_HANDOFF_KEY, useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { currentDurableAccount } from "@mobile/lib/offline";
import { C, FONT, RADIUS } from "@mobile/theme";
import * as lx from "@mobile/lib/learning-experience/api";
import { isLxEnabled, useLxCapabilities } from "@mobile/lib/learning-experience/capabilities";
import { newIdempotencyKey } from "@mobile/lib/learning-experience/transport";
import { offlinePackageDownloadsAvailable } from "@mobile/lib/learning-experience/offlinePackages";
import type { ArtifactRevision, ClassroomLive, CoLearningSession, CoachView, Debrief, LearnerGoal, OfflineManifest, PortfolioEntry, Project, ProjectSummary, ProjectTemplate, SupportAudience, SupportCard } from "@mobile/lib/learning-experience/types";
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
function conflictText(body: unknown): { mine: string; theirs: string } | null {
  if (!body || typeof body !== "object") return null;
  const error = body as { current?: { content?: { text?: string } }; theirs?: { content?: { text?: string } }; mine?: { content?: { text?: string } }; yours?: { content?: { text?: string } } };
  const theirs = error.current?.content?.text ?? error.theirs?.content?.text;
  const mine = error.mine?.content?.text ?? error.yours?.content?.text;
  return typeof mine === "string" && typeof theirs === "string" ? { mine, theirs } : null;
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
  const [conflict, setConflict] = React.useState<{ mine: string; theirs: string } | null>(null);
  const [message, setMessage] = React.useState("");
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
    else if (result.kind === "conflict") setConflict(conflictText(result.body) ?? { mine: text, theirs: t("projects.workChangedElsewhere") });
    else setMessage(t("projects.revisionSaveFailed"));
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
  const capture = async () => {
    if (!altText.trim()) { setMessage(t("projects.photoDescriptionFirst")); return; }
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) { setMessage(t("projects.photoUploadUnavailable")); return; }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"] });
    if (!result.canceled) setPhotoUri(result.assets[0]?.uri ?? null);
  };
  return <Page title={project.question}><View style={tablet ? styles.row : styles.column}>
    <View style={styles.column}><View style={styles.card}><Heading>{t("projects.yourWork")}</Heading>{artifact ? <Field label={t("projects.artifactTextLabel", { title: artifact.title })} value={text} onChangeText={saveDraft} multiline /> : <Notice>{t("projects.differentWorkKind")}</Notice>}<Button label={t("projects.saveVersion")} onPress={() => void save()} primary />{message ? <Notice>{message}</Notice> : null}
      {conflict ? <View style={styles.card}><Heading>{t("projects.versionConflict")}</Heading><View style={tablet ? styles.row : styles.column}><Notice>{`${t("projects.yourVersion")}: ${conflict.mine}`}</Notice><Notice>{`${t("projects.otherVersion")}: ${conflict.theirs}`}</Notice></View><Button label={t("projects.keepMine")} onPress={() => artifact && void lx.resolveArtifactConflict(projectId, artifact.artifactId, { keepRevisionId: revisionId }).then((r) => r.ok && setConflict(null))} /><Button label={t("projects.keepOther")} onPress={() => artifact && void lx.resolveArtifactConflict(projectId, artifact.artifactId, { keepRevisionId: revisionId, discardRevisionId: revisionId }).then((r) => r.ok && setConflict(null))} /><Button label={t("projects.putBothTogether")} onPress={() => artifact && void lx.resolveArtifactConflict(projectId, artifact.artifactId, { keepRevisionId: revisionId, mergedContent: { kind: "text", text: `${conflict.mine}\n\n${conflict.theirs}` } }).then((r) => r.ok && setConflict(null))} /></View> : null}
      <Field label={t("projects.photoDescriptionRequired")} value={altText} onChangeText={setAltText} /><Button label={t("projects.addPhoto")} onPress={() => void capture()} disabled={!altText.trim()} />{photoUri ? <Button label={t("projects.choosePhoto")} onPress={() => void lx.uploadProjectPhoto(projectId, photoUri, altText).then((r) => setMessage(r.ok ? t(`projects.photoStates.${r.data.state}`) : t("projects.photoUploadUnavailable")))} /> : null}
    </View></View>
    <View style={styles.column}><View style={styles.card}><Heading>{t("projects.feedback")}</Heading>{project.feedback.length ? project.feedback.map((item) => <Notice key={item.feedbackId}>{`${item.text}${item.revisionId !== revisionId ? ` — ${t("projects.earlierVersion")}` : ""}`}</Notice>) : <Text style={styles.body}>{t("projects.noFeedback")}</Text>}<Button label={t("projects.askTutorFeedback")} onPress={() => void lx.requestTutorFeedback(projectId, revisionId).then((r) => setMessage(r.ok ? t("projects.feedbackRequestSent") : t("projects.feedbackRequestFailed")))} /></View>
      <View style={styles.card}><Heading>{t("projects.tutorIdeas")}</Heading>{project.suggestions.filter((s) => s.state === "open").map((suggestion) => <View key={suggestion.suggestionId}><Text style={styles.body}>{suggestion.text}</Text><Button label={t("projects.accept")} onPress={() => void lx.decideSuggestion(projectId, suggestion.suggestionId, "accept").then((r) => { if (r.ok) void reload(); })} /><Button label={t("projects.notNow")} onPress={() => void lx.decideSuggestion(projectId, suggestion.suggestionId, "reject").then((r) => { if (r.ok) void reload(); })} /></View>)}</View>
      <View style={styles.card}><Heading>{t("projects.milestones")}</Heading>{project.milestones.map((milestone) => <Button key={milestone.milestoneId} label={`${milestone.label} — ${milestone.state === "done" ? t("projects.done") : t("projects.markDone")}`} onPress={() => void lx.completeMilestone(projectId, milestone.milestoneId, project.version).then((r) => { if (r.ok) void reload(); })} />)}<Heading>{t("projects.finishReflection")}</Heading><Field label={t("reflection.tried")} value={reflection} onChangeText={setReflection} multiline /><Button label={t("projects.finishProject")} primary onPress={() => void finish(false)} /><Button label={t("reflection.skip")} onPress={() => void finish(true)} /></View>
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
  const [preview, setPreview] = React.useState(false);
  const [audiences, setAudiences] = React.useState<SupportAudience[]>([]);
  const [audienceId, setAudienceId] = React.useState("");
  const [message, setMessage] = React.useState("");
  const caps = useLxCapabilities(learnerId);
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
    {card ? <View style={styles.card}><Heading>{t("voice.cardTitle")}</Heading><Text style={styles.body}>{t("voice.cardDescription")}</Text>{(["strengths", "preferences", "helpfulSupport", "requests"] as const).map((field) => <Field key={field} label={t(`voice.cardFields.${field}`)} value={card[field].join(", ")} onChangeText={(value) => setCard({ ...card, [field]: value.split(",").map((v) => v.trim()).filter(Boolean) })} />)}<Button label={t("voice.saveCard")} onPress={() => void lx.saveSupportCard({ learnerId, baseVersion: card.version, ...card }).then((r) => setMessage(r.ok ? t("voice.cardSaved") : t("voice.cardSaveFailed")))} /><Heading>{t("voice.chooseAudience")}</Heading>{audiences.map((audience) => <Button key={audience.relationshipId} label={audience.label} onPress={() => setAudienceId(audience.relationshipId)} />)}<Button label={t("voice.previewBeforeSharing")} onPress={() => setPreview(true)} />{preview ? <View><Text style={styles.body}>{t("voice.previewAudience", { audience: audiences.find((a) => a.relationshipId === audienceId)?.label ?? t("voice.chosenPerson") })}</Text><Button label={t("voice.shareCard")} onPress={() => void lx.shareSupportCard({ learnerId, relationshipIds: [audienceId], cardVersion: card.version }).then((r) => { setMessage(r.ok ? t("voice.cardShared") : r.kind === "conflict" ? t("voice.policyConflictFallback") : t("voice.cardShareFailed")); if (r.ok) setPreview(false); })} disabled={!audienceId} /></View> : null}{card.shares.map((share) => <View key={share.shareId}><Text style={styles.body}>{t(`voice.shareStates.${share.state}`)}</Text><Button label={t("voice.revoke")} onPress={() => void lx.revokeSupportShare(share.shareId).then((r) => r.ok && setCard((old) => old ? { ...old, shares: old.shares.filter((s) => s.shareId !== share.shareId).concat({ ...share, state: "revoked" }) } : old))} /></View>)}</View> : null}{message ? <Notice>{message}</Notice> : null}<Text style={styles.body}>{caps.status === "failed" ? "" : ""}</Text></Page>;
}

export function LearnerPortfolio() { return <PortfolioScreen parent={false} />; }
export function ParentPortfolio() { return <PortfolioScreen parent />; }
function PortfolioScreen({ parent }: { parent: boolean }) {
  const t = useTranslations("learningExperience");
  const { currentUser } = useApp();
  const [entries, setEntries] = React.useState<PortfolioEntry[]>([]);
  const [previews, setPreviews] = React.useState<Record<string, ArtifactRevision | null>>({});
  React.useEffect(() => {
    const request = parent ? lx.getSharedPortfolio() : lx.getPortfolio(currentUser?.userId ?? "");
    void request.then((r) => { if (r.ok) setEntries(r.data.entries); });
  }, [parent, currentUser?.userId]);
  React.useEffect(() => {
    for (const entry of entries) void lx.getPinnedRevision(entry.entryId).then((r) => setPreviews((old) => ({ ...old, [entry.entryId]: r.ok ? r.data : null })));
  }, [entries]);
  return <Page title={t(parent ? "portfolio.sharedWork" : "portfolio.title")}>{entries.length === 0 ? <Notice>{t(parent ? "portfolio.noSharedWork" : "portfolio.empty")}</Notice> : entries.map((entry) => {
    const revision = previews[entry.entryId];
    const content = revision?.content;
    return <View style={styles.card} key={entry.entryId}><Heading>{entry.title}</Heading><Text style={styles.body}>{t("portfolio.pinnedVersion")}</Text>{revision === null ? <Notice>{t("portfolio.thisWasUnshared")}</Notice> : content?.kind === "text" ? <Text style={styles.body}>{content.text}</Text> : content?.kind === "photo" ? <Text style={styles.body}>{t("portfolio.photoAltText", { altText: content.altText })}</Text> : null}{!parent && entry.visibility === "private" ? <Text style={styles.body}>{t("portfolio.privateByDefault")}</Text> : null}{entry.shares.map((share) => <View key={share.shareId}><Text style={styles.body}>{share.state}</Text>{share.downloadedCopies ? <Text style={styles.body}>{t("portfolio.downloadedCopiesNotice")}</Text> : null}<Button label={t("portfolio.revoke")} onPress={() => void lx.revokePortfolioShare(share.shareId)} /></View>)}</View>;
  })}</Page>;
}

export function LearnerDownloads() {
  const t = useTranslations("learningExperience");
  const { currentUser } = useApp();
  const caps = useLxCapabilities(currentUser?.userId);
  const [packages, setPackages] = React.useState<Array<{ packageId: string; version: string; title: string; sizeBytes: number; accessModes: string[]; languages: string[]; supports: OfflineManifest["supports"] }>>([]);
  React.useEffect(() => { if (currentUser?.userId && isLxEnabled(caps, "offlinePackages")) void lx.getOfflineCatalog(currentUser.userId).then((r) => r.ok && setPackages(r.data.packages)); }, [currentUser?.userId, caps.status]);
  if (!isLxEnabled(caps, "offlinePackages") || caps.status !== "ready" || !caps.caps?.offlinePackages.platforms.includes(Platform.OS === "ios" ? "ios" : "android")) return <Page title={t("offline.title")}><Notice>{t("offline.appOnly")}</Notice></Page>;
  return <Page title={t("offline.title")}>{packages.map((item) => <View key={item.packageId} style={styles.card}><Heading>{item.title}</Heading><Text style={styles.body}>{`${t("offline.size")}: ${item.sizeBytes} ${t("offline.bytes")}`}</Text><Text style={styles.body}>{`${t("offline.languages")}: ${item.languages.join(", ")}`}</Text><Text style={styles.body}>{`${t("offline.accessModes")}: ${item.accessModes.join(", ")}`}</Text><Text style={styles.body}>{t("offline.availableInApp")}</Text></View>)}{!offlinePackageDownloadsAvailable() ? <Notice>{t("offline.nativeUnavailable")}</Notice> : null}</Page>;
}

export function ParentSupportRequests() {
  const t = useTranslations("learningExperience");
  const [requests, setRequests] = React.useState<Array<{ shareId: string; learnerName: string; state: string }>>([]);
  const [note, setNote] = React.useState("");
  React.useEffect(() => { void lx.getAdultSupportRequests().then((r) => r.ok && setRequests(r.data.requests)); }, []);
  return <Page title={t("supportRequests.title")}><Text style={styles.body}>{t("supportRequests.description")}</Text>{requests.length ? requests.map((request) => <View key={request.shareId} style={styles.card}><Heading>{t("supportRequests.sharedBy", { learner: request.learnerName })}</Heading><Text style={styles.body}>{t(`supportRequests.states.${request.state}`)}</Text><Field label={t("supportRequests.note")} value={note} onChangeText={setNote} /><Button label={t("supportRequests.acknowledge")} onPress={() => void lx.acknowledgeSupportRequest(request.shareId, note).then((r) => r.ok && setRequests((old) => old.filter((item) => item.shareId !== request.shareId)))} /></View>) : <Notice>{t("supportRequests.empty")}</Notice>}</Page>;
}

export function CoLearningLearnerPanel({ sessionId }: { sessionId: string }) {
  const { currentUser, logout } = useApp();
  const t = useTranslations("learningExperience");
  const capability = useLxCapabilities(currentUser?.userId);
  const [invitation, setInvitation] = React.useState<{ invitationId: string; code: string; expiresAt: string } | null>(null);
  const [seconds, setSeconds] = React.useState(0);
  const [active, setActive] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const create = async () => { const result = await lx.createCoLearningInvitation(sessionId); if (result.ok) { setInvitation(result.data); setSeconds(Math.max(0, Math.floor((Date.parse(result.data.expiresAt) - Date.now()) / 1000))); } };
  React.useEffect(() => {
    const poll = () => { if (isLxEnabled(capability, "coLearning")) void lx.getLearnerCoLearningStatus(sessionId).then((r) => setActive(r.ok && r.data.active)); };
    poll();
    const handle = setInterval(poll, 10_000);
    return () => clearInterval(handle);
  }, [sessionId, capability.status]);
  React.useEffect(() => { if (!invitation) return; const handle = setInterval(() => setSeconds(Math.max(0, Math.floor((Date.parse(invitation.expiresAt) - Date.now()) / 1000))), 1000); return () => clearInterval(handle); }, [invitation]);
  if (!isLxEnabled(capability, "coLearning")) return null;
  return <View style={styles.card}><Heading>{t("coLearning.learner.title")}</Heading>{active ? <Notice>{t("coLearning.learner.adultHelping")}</Notice> : null}<Button label={t("coLearning.learner.ask")} onPress={() => void create()} />{invitation ? <View><Text accessibilityLabel={t("coLearning.learner.codeLabel")} style={styles.title}>{invitation.code}</Text><Text style={styles.body}>{t("coLearning.learner.expiresIn", { seconds })}</Text><Button label={t("coLearning.learner.handoff")} onPress={() => void AsyncStorage.setItem(LEARNING_EXPERIENCE_HANDOFF_KEY, JSON.stringify({ segments: ["parent", "co-learning"], query: { invitationId: invitation.invitationId }, fragment: null, source: "internal_link", receivedAt: new Date().toISOString() })).then(logout)} /></View> : null}<Button label={t("coLearning.learner.keepGoing")} onPress={() => void lx.requestCoLearningHelp(sessionId).then((r) => setMessage(r.ok ? t("coLearning.learner.supportedRoute") : t("coLearning.sessionUnavailable")))} />{message ? <Text style={styles.body}>{message}</Text> : null}</View>;
}

export function ClassroomLearnerBanner() {
  const t = useTranslations("learningExperience");
  const { currentUser } = useApp();
  const caps = useLxCapabilities(currentUser?.userId);
  const [state, setState] = React.useState<"paused_by_teacher" | "group" | null>(null);
  React.useEffect(() => { if (!isLxEnabled(caps, "classroom")) return; void lx.getLearnerClassroomSession().then((r) => setState(r.ok && r.data.active && (r.data.state === "paused_by_teacher" || r.data.state === "group") ? r.data.state : null)); }, [caps.status]);
  if (!state) return null;
  return <View accessibilityLabel={t(`classroom.learner${state === "group" ? "Group" : "Paused"}`)} style={styles.notice}><Text style={styles.body}>{t(`classroom.learner${state === "group" ? "Group" : "Paused"}`)}</Text></View>;
}

export function ParentCoLearningJoin() {
  const t = useTranslations("learningExperience");
  const { intent, navigate } = useApp();
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState("");
  const invitationId = intent?.query.invitationId;
  const join = React.useCallback(async (body: { code?: string; invitationId?: string }) => {
    const result = await lx.joinCoLearning(body);
    if (result.ok) navigate("parent-co-learning-session", { intent: navIntent({ canonicalPath: `/parent/co-learning/${result.data.coLearningId}`, role: "parent", screen: "parent-co-learning-session", params: { coLearningId: result.data.coLearningId }, parentDestination: "home" }) });
    else {
      const code = result.error ?? (typeof result.body === "object" && result.body !== null && "error" in result.body ? String(result.body.error) : "joinFailed");
      const known = ["invitation_expired", "not_linked", "wrong_learner", "wrong_tenant", "already_joined"].includes(code);
      setError(t(`coLearning.errors.${known ? code : "joinFailed"}`));
    }
  }, [navigate, t]);
  React.useEffect(() => { if (invitationId) void join({ invitationId }); }, [invitationId, join]);
  return <Page title={t("coLearning.joinTitle")}><Field label={t("coLearning.codeLabel")} value={code} onChangeText={(value) => setCode(value.toUpperCase().slice(0, 6))} autoCapitalize="characters" autoComplete="off" /><Button label={t("coLearning.join")} onPress={() => void join({ code })} primary disabled={code.length !== 6} />{error ? <Notice>{error}</Notice> : null}</Page>;
}

export function ParentCoLearningSession() {
  const t = useTranslations("learningExperience");
  const { intent, navigate } = useApp();
  const id = intent?.params.coLearningId ?? "";
  const [session, setSession] = React.useState<CoLearningSession | null>(null);
  const [coach, setCoach] = React.useState<CoachView | null>(null);
  const [confirmed, setConfirmed] = React.useState(false);
  const [observation, setObservation] = React.useState("");
  const [exposure, setExposure] = React.useState<boolean | "unsure">("unsure");
  const [debrief, setDebrief] = React.useState<Debrief | null>(null);
  const [message, setMessage] = React.useState("");
  const load = React.useCallback(async () => { const s = await lx.getCoLearningSession(id); if (s.ok) setSession(s.data); if (confirmed) { const c = await lx.getCoLearningCoach(id); if (c.ok && c.data.asOf && (!coach || c.data.version >= coach.version)) setCoach(c.data); } }, [id, confirmed, coach]);
  React.useEffect(() => { void load(); if (!confirmed) return; const handle = setInterval(() => void load(), 5000); return () => clearInterval(handle); }, [load, confirmed]);
  const confirm = () => setConfirmed(true);
  const saveObservation = async () => { if (!observation) return; const result = await lx.recordCoLearningObservation(id, { kind: observation, helpGiven: [], answerExposed: exposure }); setMessage(result.ok ? "" : t("coLearning.observationFailed")); };
  const finish = async () => { const result = await lx.endCoLearning(id, session?.version ?? 0); if (result.ok) setDebrief(result.data); else setMessage(t("coLearning.finishFailed")); };
  if (!session) return <Page title={t("coLearning.loading")}><Notice>{t("coLearning.loading")}</Notice></Page>;
  if (!confirmed) return <Page title={t("coLearning.confirmTitle", { name: session.learner.displayName, objective: session.objective.label })}><Button label={t("coLearning.confirm")} onPress={confirm} primary /><Button label={t("coLearning.notMyChild")} onPress={() => void lx.leaveCoLearning(id, "wrong_learner").then((r) => r.ok ? navigate("parent-co-learning") : setMessage(t("coLearning.sessionUnavailable")))} /></Page>;
  return <Page title={t("coLearning.joinTitle")}><View style={styles.card}><Heading>{t("coLearning.goal")}</Heading><Text style={styles.body}>{coach?.goalExplanation}</Text><Heading>{t("coLearning.currentStep")}</Heading><Text style={styles.body}>{coach?.currentStep.label}</Text>{coach?.lessonState === "independent_check" ? <Notice>{t("coLearning.independentCheck")}</Notice> : coach?.cue ? <View><Heading>{t("coLearning.trySaying")}</Heading>{coach.cue.answerBearing ? <Text style={styles.body}>{t("coLearning.answerBearing")}</Text> : null}<Text style={styles.body}>{coach.cue.text}</Text></View> : null}<Heading>{t("coLearning.listenFor")}</Heading>{coach?.listenFor.map((item) => <Text key={item} style={styles.body}>{item}</Text>)}{coach?.options.map((option) => <Button key={option} label={t(`coLearning.option.${option}`)} onPress={() => option === "hand_back" ? void lx.handBackCoLearning(id, session.version) : option === "request_support" ? setMessage(t("coLearning.sessionUnavailable")) : setObservation(option)} />)}<Heading>{t("coLearning.observationTitle")}</Heading>{(["tried_independently", "needed_prompt", "needed_demo", "did_not_try", "other"] as const).map((kind) => <Button key={kind} label={t(`coLearning.observation.${kind}`)} onPress={() => setObservation(kind)} />)}<Text style={styles.body}>{t("coLearning.didTheySeeAnswer")}</Text>{(["true", "false", "unsure"] as const).map((value) => <Button key={value} label={t(`coLearning.exposure.${value}`)} onPress={() => setExposure(value === "unsure" ? "unsure" : value === "true")} />)}<Button label={t("coLearning.saveObservation")} onPress={() => void saveObservation()} /><Button label={t("coLearning.finish")} onPress={() => void finish()} primary />{message ? <Notice>{message}</Notice> : null}{debrief ? <View><Heading>{t("coLearning.debrief.title")}</Heading><Text style={styles.body}>{debrief.demonstrated.join(", ")}</Text><Text style={styles.body}>{debrief.neededSupport.join(", ")}</Text>{debrief.exposure !== "none" ? <Notice>{t("coLearning.debrief.freshQuestion")}</Notice> : null}</View> : null}</View></Page>;
}

export function TeacherTeach() {
  const t = useTranslations("learningExperience");
  const { navigate } = useApp();
  const [classes, setClasses] = React.useState<Array<{ classId: string; name: string }>>([]);
  const [classId, setClassId] = React.useState("");
  const [objectives, setObjectives] = React.useState<Array<{ objectiveId: string; label: string }>>([]);
  const [objectiveId, setObjectiveId] = React.useState("");
  const [learners, setLearners] = React.useState<Array<{ learnerId: string; displayName: string; accessNeeds: string[]; evidence: string; prerequisiteGap: boolean }>>([]);
  const [groupName, setGroupName] = React.useState("");
  const [members, setMembers] = React.useState<string[]>([]);
  React.useEffect(() => { void lx.getTeacherClasses().then((r) => r.ok && setClasses(r.data.classes)); }, []);
  React.useEffect(() => { setObjectiveId(""); setLearners([]); setMembers([]); if (classId) void lx.getClassObjectives(classId).then((r) => r.ok && setObjectives(r.data.objectives)); }, [classId]);
  React.useEffect(() => { if (classId && objectiveId) void lx.getClassPrepare(classId, objectiveId).then((r) => r.ok && setLearners(r.data.learners)); }, [classId, objectiveId]);
  return <Page title={t("classroom.prepareTitle")}><View style={styles.card}><Heading>{t("classroom.chooseClass")}</Heading>{classes.map((item) => <Button key={item.classId} label={item.name} onPress={() => setClassId(item.classId)} />)}<Heading>{t("classroom.chooseObjective")}</Heading>{objectives.map((item) => <Button key={item.objectiveId} label={item.label} onPress={() => setObjectiveId(item.objectiveId)} />)}</View>{learners.map((item) => <View key={item.learnerId} style={styles.card}><Text style={styles.body}>{item.displayName}</Text><Text style={styles.body}>{`${t("classroom.accessNeeds")}: ${item.accessNeeds.join(", ") || t("classroom.none")}`}</Text><Text style={styles.body}>{item.prerequisiteGap ? t("classroom.prerequisiteGap") : t("classroom.noPrerequisiteGap")}</Text><Button label={members.includes(item.learnerId) ? "✓" : item.displayName} onPress={() => setMembers((old) => old.includes(item.learnerId) ? old.filter((m) => m !== item.learnerId) : [...old, item.learnerId])} /></View>)}<View style={styles.card}><Heading>{t("classroom.groups")}</Heading><Text style={styles.body}>{t("classroom.groupNameWarning")}</Text><Field label={t("classroom.groupName")} value={groupName} onChangeText={setGroupName} /><Button label={t("classroom.createGroup")} onPress={() => classId && objectiveId && void lx.createClassGroup(classId, { objectiveId, name: groupName, learnerIds: members })} primary /></View><Button label={t("classroom.startSession")} onPress={() => void lx.createClassSession({ classId, objectiveId, assignmentIds: [] }).then((r) => r.ok && navigate("teacher-teach-live", { intent: navIntent({ canonicalPath: `/teacher/teach/${r.data.sessionId}`, role: "teacher", screen: "teacher-teach-live", params: { sessionId: r.data.sessionId }, parentDestination: "home" }) }))} disabled={!classId || !objectiveId} primary /></Page>;
}

export function TeacherTeachLive() {
  const t = useTranslations("learningExperience");
  const { intent } = useApp();
  const sessionId = intent?.params.sessionId ?? "";
  const [live, setLive] = React.useState<ClassroomLive | null>(null);
  const [message, setMessage] = React.useState("");
  const [helpCount, setHelpCount] = React.useState(0);
  React.useEffect(() => { let lastSeq = -1; const poll = () => void lx.getClassroomLive(sessionId).then((r) => { if (!r.ok || r.data.sessionId !== sessionId || r.data.seq < lastSeq) return; lastSeq = r.data.seq; setLive((old) => { if (old) setHelpCount(Math.max(0, r.data.learners.filter((x) => x.helpRequest).length - old.learners.filter((x) => x.helpRequest).length)); return r.data; }); }); poll(); const handle = setInterval(poll, 5000); return () => clearInterval(handle); }, [sessionId]);
  const command = async (type: string, learnerIds?: string[]) => { if (!live) return; const result = await lx.sendClassroomCommand(sessionId, { type, ...(learnerIds ? { targets: { learnerIds } } : {}), expectedSeq: live.seq }); if (result.ok) setMessage(`${t("classroom.applied", { count: result.data.applied.length })} · ${result.data.skipped.length ? t("classroom.skippedBreak", { count: result.data.skipped.length }) : ""}`); else if (result.kind === "conflict") { setMessage(t("classroom.staleCommand")); void lx.getClassroomLive(sessionId).then((fresh) => fresh.ok && fresh.data.sessionId === sessionId && setLive(fresh.data)); } else setMessage(t("classroom.commandFailed")); };
  return <Page title={t("classroom.liveTitle")}><Text accessibilityLiveRegion="polite" style={styles.body}>{helpCount ? t("classroom.newHelpRequests", { count: helpCount }) : ""}</Text><View style={styles.card}><View style={styles.row}><Button label={t("classroom.pauseAll")} onPress={() => void command("pause_all")} /><Button label={t("classroom.resumeAll")} onPress={() => void command("resume_all")} /><Button label={t("classroom.endSession")} onPress={() => void command("end_session")} /></View>{live?.learners.map((learner) => { const stale = learner.evidenceSignal && Date.now() - Date.parse(learner.evidenceSignal.observedAt) > 120_000; return <View key={learner.learnerId} style={styles.card}><Heading>{learner.displayName}</Heading><Text style={styles.body}>{t(`classroom.attendanceValues.${learner.attendance}`)} · {t(`classroom.connectionValues.${learner.connection}`)}</Text>{learner.personalBreak ? <Text style={styles.body}>{t("classroom.personalBreak")}</Text> : null}{learner.accessIssue ? <Text style={styles.body}>{t("classroom.accessIssue")}</Text> : null}{learner.helpRequest ? <Text style={styles.body}>{t("classroom.helpAsked", { minutes: Math.max(0, Math.floor((Date.now() - Date.parse(learner.helpRequest.requestedAt)) / 60000)) })}</Text> : null}<Text style={styles.body}>{!learner.evidenceSignal ? t("classroom.evidenceUnknown") : stale ? t("classroom.evidenceStale") : t(`classroom.signalValues.${learner.evidenceSignal.kind}`)}</Text><Button label={t("classroom.pauseLearner")} onPress={() => void command("pause_learner", [learner.learnerId])} /><Button label={t("classroom.resumeLearner")} onPress={() => void command("resume_learner", [learner.learnerId])} /></View>; })}{message ? <Notice>{message}</Notice> : null}</View></Page>;
}

export function TeacherTeachReview() {
  const t = useTranslations("learningExperience");
  const { intent } = useApp();
  type ClassroomReview = Extract<Awaited<ReturnType<typeof lx.getClassroomReview>>, { ok: true }>["data"];
  const [review, setReview] = React.useState<ClassroomReview | null>(null);
  React.useEffect(() => { const id = intent?.params.sessionId; if (id) void lx.getClassroomReview(id).then((r) => r.ok && setReview(r.data)); }, [intent?.params.sessionId]);
  return <Page title={t("classroom.reviewTitle")}>{review ? <><Heading>{t("classroom.nextTeaching")}</Heading>{review.nextTeaching.map((item, index) => <Text key={index} style={styles.body}>{item.text}</Text>)}<Heading>{t("classroom.misconceptions")}</Heading>{review.misconceptions.map((item, index) => <Text key={index} style={styles.body}>{item.label}</Text>)}<Heading>{t("classroom.checkIns")}</Heading>{review.checkIns.map((item) => <Text key={item.learnerId} style={styles.body}>{item.displayName}</Text>)}<Heading>{t("classroom.workToReview")}</Heading>{review.workToReview.map((item, index) => <Text key={index} style={styles.body}>{item.projectId ? t("classroom.projectWork") : t("classroom.workItem")}</Text>)}</> : <Notice>{t("classroom.unavailable")}</Notice>}</Page>;
}
