import * as React from "react";
import { Pressable, Text, View } from "react-native";
import type { LessonSequence } from "@aivo/studio-slices/native";
import { createServedPorts } from "@aivo/studio-slices/core";
import { createLessonStudioApi, type StudioPrepareRequest } from "@mobile/lib/studioSlices/api";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { StudioSliceNativeSequence } from "./StudioSliceNative";

export function StudioSequence() {
  const { currentUser, goBack, navigate, role } = useApp();
  const intent = useRouteIntent("studio");
  const occurrenceId = intent?.params.occurrenceId ?? "";
  const assignmentId = intent?.query.assignmentId;
  const expectedGenerationId = intent?.query.expectedGenerationId;
  const scope = JSON.stringify([currentUser?.userId, currentUser?.tenantId, occurrenceId, assignmentId]);
  const api = React.useMemo(() => createLessonStudioApi(), [scope]);
  const [attempt, setAttempt] = React.useState(0);
  const [sequence, setSequence] = React.useState<LessonSequence | null>(null);
  const [retryable, setRetryable] = React.useState(false);
  const ports = React.useMemo(() => createServedPorts(api, () => setAttempt((n) => n + 1)), [api]);
  React.useEffect(() => {
    if (!currentUser || role !== "learner" || !occurrenceId) return;
    const controller = new AbortController();
    setSequence(null);
    setRetryable(false);
    const request: StudioPrepareRequest = assignmentId
      ? { learnerId: currentUser.userId, assignmentId, occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) }
      : { learnerId: currentUser.userId, taskOccurrenceId: occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) };
    void api.prepare(request, controller.signal).then((document) => {
      if (!controller.signal.aborted) setSequence(document.sequence);
    }).catch((error) => {
      if (!controller.signal.aborted) setRetryable((error as { state?: { retryable?: boolean } })?.state?.retryable === true);
    });
    return () => controller.abort();
  }, [api, attempt, assignmentId, currentUser, expectedGenerationId, occurrenceId, role]);
  React.useEffect(() => () => api.dispose(), [api]);
  const back = () => { if (!goBack()) navigate("home"); };
  if (!currentUser || role !== "learner") return <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
    <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: "700" }}>Let&apos;s get this ready</Text>
    <Text>Your work is saved. Try again, or go back to Today.</Text>
    <Pressable accessibilityRole="button" onPress={back}><Text>Back to Today</Text></Pressable>
  </View>;
  if (sequence) return <StudioSliceNativeSequence key={`${scope}:${attempt}`} sequence={sequence} host={ports.host} ports={ports.ports} journey={ports.journey} onBack={back} backLabel="Back to Today" />;
  return <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
    <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: "700" }}>{retryable || !occurrenceId ? "Let's get this ready" : "Getting your materials…"}</Text>
    {(retryable || !occurrenceId) && <Text>Your work is saved. Try again, or go back to Today.</Text>}
    {retryable && <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)}><Text>Try again</Text></Pressable>}
    <Pressable accessibilityRole="button" onPress={back}><Text>Back to Today</Text></Pressable>
  </View>;
}
