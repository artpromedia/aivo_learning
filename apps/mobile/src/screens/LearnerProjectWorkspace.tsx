import * as React from "react";
import { View } from "react-native";
import { Text } from "../components/ApprovedType";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useLocale, useTranslations } from "@mobile/i18n";
import { MEDIA_STATUSES, type MediaStatus } from "@aivo/aivo-intelligence-contracts";
import { currentDurableAccount } from "@mobile/lib/offline";
import {
  addPortfolioEntry,
  completeMilestone,
  completeProject,
  decideSuggestion,
  getProject,
  requestTutorFeedback,
  resolveArtifactConflict,
  saveArtifactRevision,
  saveReflection,
  uploadProjectPhoto,
} from "@mobile/lib/learning-experience/api";
import { newIdempotencyKey } from "@mobile/lib/learning-experience/transport";
import type { Project } from "@mobile/lib/learning-experience/types";
import { Button, Field, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/mobile-learner-auth-b/lx";
import { MobileState } from "@mobile/components/mobile-foundation";
import { GoalReportNative } from "@mobile/components/CrossDomainNative";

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

/** One project's workspace (web /learner/projects/[projectId]). */
export function LearnerProjectWorkspace({ tablet = false }: { tablet?: boolean }) {
  const t = useTranslations("learningExperience");
  // Revision times in the app's language, not the device default (design sweep B7).
  const { locale } = useLocale();
  // A photo state outside the contract never becomes a key path (design sweep A3).
  const photoStateMessage = (state: string) => (MEDIA_STATUSES as readonly string[]).includes(state) || state === "processing"
    ? t(`projects.photoStates.${state as MediaStatus | "processing"}`)
    : t("projects.photoUploadUnavailable");
  const { intent } = useApp();
  const projectId = intent?.params.projectId ?? "";
  // Fail closed: the session hook throws outside an authenticated session, so
  // reflections and portfolio entries are never written under an empty id.
  const learnerId = useSessionUserId();
  const accountId = currentDurableAccount() ?? learnerId;
  const [project, setProject] = React.useState<Project | null>(null);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [text, setText] = React.useState("");
  const [reflection, setReflection] = React.useState("");
  const [altText, setAltText] = React.useState("");
  const [photoUri, setPhotoUri] = React.useState<string | null>(null);
  const [photoMime, setPhotoMime] = React.useState<string | null>(null);
  const [conflict, setConflict] = React.useState<ProjectConflict | null>(null);
  // RT-05: a stored draft that differs from the saved revision waits for the child to choose.
  const [draftChoice, setDraftChoice] = React.useState<string | null>(null);
  const savedText = React.useRef("");
  const [message, setMessage] = React.useState("");
  const [portfolioMessage, setPortfolioMessage] = React.useState("");
  const artifact = project?.artifacts[0];
  const editKey = React.useRef(newIdempotencyKey());
  const reload = React.useCallback(async () => { if (!projectId) return; const result = await getProject(projectId); setLoadFailed(!result.ok); if (result.ok) { setProject(result.data); const initial = result.data.artifacts[0]?.revisions.find((r) => r.revisionId === result.data.artifacts[0]?.currentRevisionId)?.content; if (initial?.kind === "text") { savedText.current = initial.text; setText(initial.text); } } }, [projectId]);
  React.useEffect(() => { void reload(); }, [reload]);
  React.useEffect(() => {
    if (!accountId || !projectId || !artifact) return;
    const key = `lx:draft:${accountId}:${projectId}:${artifact.artifactId}`;
    let active = true;
    void AsyncStorage.getItem(key).then((draft) => { if (active && draft !== null && draft !== savedText.current) setDraftChoice(draft); });
    return () => { active = false; };
  }, [accountId, projectId, artifact?.artifactId]);
  const saveDraft = (value: string) => { setText(value); if (accountId && projectId && artifact) void AsyncStorage.setItem(`lx:draft:${accountId}:${projectId}:${artifact.artifactId}`, value); };
  if (!project) return <Page title={t("projects.openingProject")}>{loadFailed || !projectId
    ? <MobileState kind="unavailable" reason={t("shared.unavailable.body")} onRetry={projectId ? () => void reload() : undefined} testID="learner-project-unavailable" />
    : <MobileState kind="loading" testID="learner-project-loading" />}</Page>;
  const revisionId = artifact?.currentRevisionId ?? "";
  const save = async () => {
    if (!artifact || !revisionId || draftChoice !== null) return;
    if (text === savedText.current) { setMessage(t("projects.nothingToSave")); return; }
    if (!text.trim() && savedText.current.trim()) { setMessage(t("projects.emptyNotSaved")); return; }
    const result = await saveArtifactRevision(projectId, artifact.artifactId, { baseRevisionId: revisionId, content: { kind: "text", text }, clientEditId: editKey.current });
    if (result.ok) { await AsyncStorage.removeItem(`lx:draft:${accountId}:${projectId}:${artifact.artifactId}`); editKey.current = newIdempotencyKey(); setConflict(null); setMessage(t("projects.revisionSaved")); await reload(); }
    else if (result.kind === "conflict") setConflict(conflictText(result.body, text, t("projects.differentWorkKind")));
    else setMessage(t("projects.revisionSaveFailed"));
  };
  const resolveConflict = async (keepRevisionId: string, discardRevisionId?: string, mergedText?: string) => {
    if (!artifact) return;
    const result = await resolveArtifactConflict(projectId, artifact.artifactId, {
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
      const saved = await saveReflection({ learnerId, workRef: { kind: "project", id: project.projectId }, tried: reflection, mode: "text", skipped: false });
      if (!saved.ok) { setMessage(t("projects.finishFailed")); return; }
    }
    const done = await completeProject(project.projectId, project.version);
    if (done.ok) setMessage(t("projects.finishSucceeded"));
    else if (done.kind === "conflict") { await reload(); setMessage(t("projects.finishConflict")); }
    else setMessage(t("projects.finishFailed"));
  };
  const addToPortfolio = async () => {
    if (!artifact || !revisionId) return;
    const result = await addPortfolioEntry({
      learnerId,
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
    <View style={styles.column}><View style={styles.card}><Heading>{t("projects.yourWork")}</Heading>{artifact && draftChoice !== null ? <View testID="project-draft-choice"><Notice>{t("projects.draftChoiceTitle")}</Notice><Button label={t("projects.keepDraft")} primary onPress={() => { setText(draftChoice); setDraftChoice(null); }} /><Button label={t("projects.useSaved")} onPress={() => { setText(savedText.current); setDraftChoice(null); void AsyncStorage.removeItem(`lx:draft:${accountId}:${projectId}:${artifact.artifactId}`); }} /></View> : artifact ? <Field label={t("projects.artifactTextLabel", { title: artifact.title })} value={text} onChangeText={saveDraft} multiline /> : <Notice>{t("projects.differentWorkKind")}</Notice>}<Button label={t("projects.saveVersion")} onPress={() => void save()} primary />{message ? <Notice>{message}</Notice> : null}
      {conflict ? <View style={styles.card}><Heading>{t("projects.versionConflict")}</Heading><View style={tablet ? styles.row : styles.column}><Notice>{`${t("projects.yourVersion")}: ${conflict.mine}`}</Notice><Notice>{`${t("projects.otherVersion")}: ${conflict.theirs}`}</Notice></View><Button label={t("projects.keepMine")} onPress={() => void resolveConflict(conflict.mineRevisionId, conflict.theirsRevisionId)} /><Button label={t("projects.keepOther")} onPress={() => void resolveConflict(conflict.theirsRevisionId, conflict.mineRevisionId)} /><Button label={t("projects.putBothTogether")} onPress={() => void resolveConflict(conflict.theirsRevisionId, undefined, `${conflict.theirs}\n\n${conflict.mine}`)} /></View> : null}
      <Field label={t("projects.photoDescriptionRequired")} value={altText} onChangeText={setAltText} /><Button label={t("projects.addPhoto")} onPress={() => void capture()} disabled={!altText.trim()} />{photoUri ? <Button label={t("projects.choosePhoto")} onPress={() => void uploadProjectPhoto(projectId, photoUri, altText, photoMime ?? undefined).then((r) => setMessage(r.ok ? photoStateMessage(r.data.state) : t("projects.photoUploadUnavailable")))} /> : null}
    </View></View>
    <View style={styles.column}><View style={styles.card}><Heading>{t("projects.versionHistory")}</Heading>{artifact?.revisions.map((revision) => <View key={revision.revisionId} style={styles.notice}><Text style={styles.body}>{new Date(revision.createdAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}</Text>{revision.content.kind === "text" ? <Text style={styles.body}>{revision.content.text}</Text> : null}<View style={styles.row}>{revision.contributions.map((contribution, index) => <Text key={`${revision.revisionId}-${index}`} style={styles.body}>{t(`projects.contributions.${contribution.kind === "learner_authored" ? "me" : contribution.kind === "adult_suggestion_accepted" || contribution.kind === "adult_entered_for_learner" || contribution.kind === "adult_scribed_learner_words" ? "adultHelped" : "acceptedTutorIdea"}`)}</Text>)}</View></View>)}</View><View style={styles.card}><Heading>{t("projects.feedback")}</Heading>{project.feedback.length ? project.feedback.map((item) => <Notice key={item.feedbackId}>{`${item.text}${item.revisionId !== revisionId ? ` — ${t("projects.earlierVersion")}` : ""}`}</Notice>) : <Text style={styles.body}>{t("projects.noFeedback")}</Text>}<Button label={t("projects.askTutorFeedback")} onPress={() => void requestTutorFeedback(projectId, revisionId).then((r) => setMessage(r.ok ? t("projects.feedbackRequestSent") : t("projects.feedbackRequestFailed")))} /></View>
      <View style={styles.card}><Heading>{t("projects.tutorIdeas")}</Heading>{project.suggestions.filter((s) => s.state === "proposed").map((suggestion) => <View key={suggestion.suggestionId}><Text style={styles.body}>{suggestion.text}</Text><Button label={t("projects.accept")} onPress={() => void decideSuggestion(projectId, suggestion.suggestionId, "accept").then((r) => { if (r.ok) void reload(); })} /><Button label={t("projects.notNow")} onPress={() => void decideSuggestion(projectId, suggestion.suggestionId, "reject").then((r) => { if (r.ok) void reload(); })} /></View>)}</View>
      <GoalReportNative projectId={projectId} />
      <View style={styles.card}><Heading>{t("projects.milestones")}</Heading>{project.milestones.map((milestone) => <Button key={milestone.milestoneId} label={`${milestone.label} — ${milestone.state === "done" ? t("projects.done") : t("projects.markDone")}`} onPress={() => void completeMilestone(projectId, milestone.milestoneId, project.version).then((r) => { if (r.ok) void reload(); })} />)}<Heading>{t("projects.finishReflection")}</Heading><Field label={t("reflection.tried")} value={reflection} onChangeText={setReflection} multiline /><Button label={t("projects.finishProject")} primary onPress={() => void finish(false)} /><Button label={t("reflection.skip")} onPress={() => void finish(true)} /><Button label={t("projects.addToPortfolio")} onPress={() => void addToPortfolio()} />{portfolioMessage ? <Notice>{portfolioMessage}</Notice> : null}</View>
    </View></View></Page>;
}
