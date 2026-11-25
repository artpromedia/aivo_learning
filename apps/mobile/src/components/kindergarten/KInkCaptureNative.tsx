import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { ScratchPadCanvasNative } from "../ScratchPadCanvasNative";
import type { ScratchPadCanvasSnapshot, ScratchPadTemplate } from "@aivo/scratch-pad";
import type { LearnerWorkArtifactRef } from "@aivo/lesson-shell/client";
import {
  autosaveScratchPad,
  createScratchPadSession,
  getScratchPadSession,
  submitScratchPad,
} from "@/lib/api";
import {
  saveKStepDraft,
  withdrawKStepDraft,
  type KDraftBody,
  type KExtendedAnswerBody,
} from "@/lib/api/k-lessons";
import { C, RADIUS } from "@mobile/theme";
import { EMPTY_WORK, submissionFor, type KResult, type KStep, type KStepResult } from "@/components/learner/kindergarten/kModel";
import { captureDraftForStep, newKAttemptKey, snapshotFromScratchPadDetail } from "@/components/learner/kindergarten/kWorkCapture";

type OpenSession = { sessionId: string; pageId: string; template: ScratchPadTemplate };
type CaptureState = "loading" | "drawing" | "saving" | "confirm" | "error";

export function KInkCaptureNative({
  learnerId,
  sessionId,
  tutorKey,
  step,
  draft,
  onAnswer,
  onComplete,
  onUnsupported,
}: {
  learnerId: string;
  sessionId: string;
  tutorKey: string;
  step: KStep;
  draft: unknown;
  onAnswer: (body: KExtendedAnswerBody) => Promise<KResult<KStepResult>>;
  onComplete: (result: Extract<KResult<KStepResult>, { ok: true }>) => void;
  onUnsupported: () => void;
}) {
  const t = useTranslations("learner.kindergarten.work");
  const initial = React.useMemo(() => captureDraftForStep(draft, step), [draft, step]);
  const [baseRevision, setBaseRevision] = React.useState(initial.baseRevision);
  const [open, setOpen] = React.useState<OpenSession | null>(null);
  const [snapshot, setSnapshot] = React.useState<ScratchPadCanvasSnapshot | null>(null);
  const [canvasSnapshot, setCanvasSnapshot] = React.useState<ScratchPadCanvasSnapshot | undefined>();
  const [artifactRef, setArtifactRef] = React.useState<Extract<LearnerWorkArtifactRef, { kind: "ink" }> | null>(
    initial.artifactRef?.kind === "ink" ? initial.artifactRef : null,
  );
  const [state, setState] = React.useState<CaptureState>("loading");
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const attemptKey = React.useRef<string | null>(null);
  const pendingArtifact = React.useRef<Extract<LearnerWorkArtifactRef, { kind: "ink" }> | null>(null);

  const createSession = React.useCallback(async (initialSnapshot?: ScratchPadCanvasSnapshot) => {
    setState("loading");
    const result = await createScratchPadSession(learnerId, {
      mode: "free_draw",
      prompt: step.prompt,
      lessonId: sessionId,
      lessonSessionId: sessionId,
      tutorKey,
    });
    if (result.status !== "success" || !result.data) {
      setState("error");
      setNotice(t("captureUnavailable"));
      return;
    }
    setOpen({
      sessionId: result.data.session.id,
      pageId: result.data.pageId,
      template: result.data.session.template as ScratchPadTemplate,
    });
    setCanvasSnapshot(initialSnapshot);
    setArtifactRef(null);
    setState("drawing");
    setNotice(null);
  }, [learnerId, sessionId, step.prompt, t, tutorKey]);

  React.useEffect(() => {
    let live = true;
    if (initial.artifactRef?.kind === "ink") {
      setArtifactRef(initial.artifactRef);
      void getScratchPadSession(initial.artifactRef.scratchPadSessionId).then((result) => {
        if (!live) return;
        if (result.status === "success" && result.data) {
          const page = result.data.pages[0];
          setOpen({
            sessionId: result.data.session.id,
            pageId: page?.id ?? "",
            template: result.data.session.template as ScratchPadTemplate,
          });
          const restored = snapshotFromScratchPadDetail(result.data);
          setSnapshot(restored);
          setCanvasSnapshot(restored);
        }
        setState("confirm");
      });
    } else {
      void createSession();
    }
    return () => { live = false; };
  }, [createSession, initial.artifactRef]);

  const saveDraft = async (ref: Extract<LearnerWorkArtifactRef, { kind: "ink" }>) => {
    const result = await saveKStepDraft(sessionId, {
      ...submissionFor(step, EMPTY_WORK),
      responseMode: "ink",
      artifactRef: ref,
      interpretation: { status: "unconfirmed", text: null },
      baseRevision,
    } as KDraftBody);
    if (!result.ok) return false;
    setBaseRevision(result.data.revision);
    setArtifactRef(ref);
    pendingArtifact.current = ref;
    return true;
  };

  const handleCanvasSubmit = async (nextSnapshot: ScratchPadCanvasSnapshot) => {
    if (!open || busy) return;
    setBusy(true);
    setNotice(null);
    setSnapshot(nextSnapshot);
    const result = await submitScratchPad(open.sessionId);
    if (result.status !== "success" || !result.data?.submitted || !result.data.artifactId) {
      setBusy(false);
      setNotice(t("captureUnavailable"));
      setState("error");
      return;
    }
    const ref: Extract<LearnerWorkArtifactRef, { kind: "ink" }> = {
      kind: "ink",
      scratchPadSessionId: open.sessionId,
      artifactId: result.data.artifactId,
      artifactRevision: result.data.artifactRevision,
    };
    pendingArtifact.current = ref;
    if (await saveDraft(ref)) {
      attemptKey.current = newKAttemptKey();
      setState("confirm");
    } else {
      setNotice(t("draftSaveFailed"));
      setState("saving");
    }
    setBusy(false);
  };

  const confirm = async () => {
    const ref = artifactRef ?? pendingArtifact.current;
    if (!ref || busy) return;
    setBusy(true);
    setNotice(null);
    attemptKey.current ??= newKAttemptKey();
    const result = await onAnswer({
      ...submissionFor(step, EMPTY_WORK),
      responseMode: "ink",
      attemptKey: attemptKey.current,
      baseRevision,
      artifactRef: ref,
      interpretation: { status: "confirmed", text: null },
    } as KExtendedAnswerBody);
    setBusy(false);
    if (result.ok) return onComplete(result);
    if (result.error === "work_modality_unsupported") return onUnsupported();
    setNotice(result.error === "invalid_work" ? t("invalidWork") : t("submitFailed"));
  };

  const startOver = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    const result = await withdrawKStepDraft(sessionId, step.stepId, {
      taskId: step.taskId,
      taskVersion: step.taskVersion,
      baseRevision,
    });
    if (!result.ok) {
      setNotice(t("submitFailed"));
      setBusy(false);
      return;
    }
    setBaseRevision(result.data.revision);
    attemptKey.current = null;
    pendingArtifact.current = null;
    setSnapshot(null);
    setBusy(false);
    await createSession();
  };

  const changeIt = async () => {
    if (!busy) await createSession(snapshot ?? undefined);
  };

  const retryDraftSave = async () => {
    const ref = pendingArtifact.current;
    if (!ref || busy) return;
    setBusy(true);
    if (await saveDraft(ref)) {
      attemptKey.current = newKAttemptKey();
      setState("confirm");
      setNotice(null);
    } else {
      setNotice(t("draftSaveFailed"));
    }
    setBusy(false);
  };

  return (
    <View style={{ gap: 10, padding: 12, backgroundColor: C.card, borderRadius: RADIUS.lg }} testID="k-ink-capture">
      {initial.artifactRef?.kind === "ink" ? <Text accessibilityLiveRegion="polite" testID="k-not-handed-in-yet">{t("notHandedInYet")}</Text> : null}
      {state === "loading" ? <Text accessibilityLiveRegion="polite">{t("loadingDrawing")}</Text> : null}
      {open ? (
        <ScratchPadCanvasNative
          key={open.sessionId}
          sessionId={open.sessionId}
          pageId={open.pageId}
          template={open.template}
          initialSnapshot={canvasSnapshot}
          disabled={state !== "drawing" || busy}
          submitLabel={t("submitDrawing")}
          onAutosave={async (payload) => (await autosaveScratchPad(open.sessionId, payload as unknown as Record<string, unknown>)).status === "success"}
          onSubmit={(nextSnapshot) => { void handleCanvasSubmit(nextSnapshot); }}
        />
      ) : null}
      {state === "confirm" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} testID="k-ink-confirm">
          <Action label={t("confirmDrawing")} testID="k-ink-confirm-submit" disabled={busy || !artifactRef} onPress={() => void confirm()} />
          <Action label={t("changeDrawing")} testID="k-ink-change" disabled={busy} onPress={() => void changeIt()} />
          {baseRevision > 0 ? <Action label={t("startOver")} testID="k-ink-start-over" disabled={busy} onPress={() => void startOver()} /> : null}
        </View>
      ) : null}
      {state === "saving" ? <Action label={t("retrySave")} testID="k-ink-retry-draft" disabled={busy} onPress={() => void retryDraftSave()} /> : null}
      {state === "error" ? <Action label={t("retry")} disabled={busy} onPress={() => void createSession()} /> : null}
      {notice ? <Text accessibilityRole="alert" testID="k-ink-notice">{notice}</Text> : null}
    </View>
  );
}

function Action({ label, onPress, disabled = false, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return (
    <ScanTarget label={label} enabled={!disabled} onActivate={onPress}>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} testID={testID} onPress={onPress} style={{ minHeight: 56, justifyContent: "center", paddingHorizontal: 16, borderRadius: RADIUS.lg, backgroundColor: C.primary, opacity: disabled ? 0.55 : 1 }}>
        <Text style={{ color: C.white, fontWeight: "700" }}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );
}
