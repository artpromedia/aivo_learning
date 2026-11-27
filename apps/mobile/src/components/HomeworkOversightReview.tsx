import * as React from "react";
import { Image, View } from "react-native";
import { Text } from "@mobile/components/ApprovedType";
import { ParentPressable as Pressable } from "@mobile/components/mobile-parent";
import { api, useResult } from "@mobile/shared";
import { useLocale } from "@mobile/i18n";
import { getHomeworkOversight, setHomeworkTeacherSharing, homeworkBalanceLabel, homeworkPhotoUri, homeworkReviewLabels } from "@/lib/api/homework-oversight";

function WorksheetPhoto({ assignmentId }: { assignmentId: string }) {
  const { locale } = useLocale();
  const labels = homeworkReviewLabels(locale);
  const result = useResult(() => api.getHomeworkArtifact(assignmentId), [assignmentId]);
  if (result.status === "loading") return <Text>{labels.loading}</Text>;
  const uri = homeworkPhotoUri(result.data);
  if (!uri) return <View><Text accessibilityRole="alert">{labels.imageError}</Text><Pressable accessibilityRole="button" onPress={result.reload}><Text>{labels.retry}</Text></Pressable></View>;
  return <Image source={{ uri }} accessible accessibilityLabel={labels.photo} resizeMode="contain" style={{ width: "100%", height: 240 }} />;
}

function Review({ assignmentId }: { assignmentId: string }) {
  const { locale } = useLocale();
  const labels = homeworkReviewLabels(locale);
  const result = useResult(() => getHomeworkOversight(assignmentId), [assignmentId]);
  const [openPhoto, setOpenPhoto] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);
  async function changeSharing(shared: boolean) {
    setSaving(true);
    setSaveFailed(false);
    try {
      const change = await setHomeworkTeacherSharing(assignmentId, shared);
      if (change.status === "success") result.reload();
      else setSaveFailed(true);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }
  if (result.status === "loading") return <Text>{labels.loading}</Text>;
  if (result.status === "error" || !result.data) return <View><Text accessibilityRole="alert">{labels.failure}</Text><Pressable accessibilityRole="button" onPress={result.reload}><Text>{labels.retry}</Text></Pressable></View>;
  const data = result.data;
  return <View style={{ gap: 8 }}>
    <Text>{labels.uploaded} · {new Date(data.createdAt).toLocaleDateString(locale)}</Text>
    <Text accessibilityRole="header">{labels.problems}</Text>
    {data.problems.length ? data.problems.map((p, i) => <Text key={i}>{i + 1}. {p}</Text>) : <Text>{labels.noProblems}</Text>}
    {data.hasPhoto && <Pressable accessibilityRole="button" accessibilityState={{ expanded: openPhoto }} onPress={() => setOpenPhoto(!openPhoto)}><Text>{labels.photo}</Text></Pressable>}
    {openPhoto && <WorksheetPhoto assignmentId={assignmentId} />}
    <Text accessibilityRole="header">{labels.help}</Text>
    {!data.sessions.length && <Text>{labels.noSessions}</Text>}
    {data.sessions.map((session) => <View key={session.id} style={{ gap: 4 }}>
      <Text>{new Date(session.startedAt).toLocaleDateString(locale)}</Text>
      {session.hints.length ? session.hints.map((hint, i) => <Text key={i}>{hint.item && `${hint.item}. `}{hint.text}</Text>) : <Text>{labels.noHints}</Text>}
      <Text>{session.solutionReveals > 0 ? labels.shown : labels.withheld}</Text>
    </View>)}
    {data.balance && <Pressable accessibilityRole="button" disabled={saving || result.isFetching} onPress={() => void changeSharing(!data.sharedWithTeachers)} style={{ minHeight: 44, justifyContent: "center" }}><Text>{data.sharedWithTeachers ? labels.revoke : labels.share}</Text></Pressable>}
    {saveFailed && <Text accessibilityRole="alert">{labels.shareFailed}</Text>}
    {data.balance && <Text>{labels.minutes} · {homeworkBalanceLabel(data.balance, locale)}</Text>}
  </View>;
}

export function HomeworkReviewButton({ assignmentId }: { assignmentId: string }) {
  const { locale } = useLocale();
  const [open, setOpen] = React.useState(false);
  return <View style={{ gap: 8 }}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 44, justifyContent: "center" }}><Text>{homeworkReviewLabels(locale).title}</Text></Pressable>{open && <Review key={assignmentId} assignmentId={assignmentId} />}</View>;
}
