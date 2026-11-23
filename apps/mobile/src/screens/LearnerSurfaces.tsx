import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { DataState } from "@mobile/components/StateKit";
import { BackToHome } from "@mobile/components/LearnerBits";
import { Card, Tag } from "@mobile/components/ui";
import type { LearnerSurfacesData, WorkSurfaceKind, ScratchPadCreateResult } from "@/lib/contracts/types";
import { ScratchPadCanvasNative } from "@mobile/components/ScratchPadCanvasNative";
import type { ScratchPadAutosavePayload, ScratchPadTemplate } from "@aivo/scratch-pad";

const SURFACES: { id: WorkSurfaceKind; label: string }[] = [
  { id: "ink", label: "ink" },
  { id: "geometry", label: "geometry" },
  { id: "math", label: "math" },
  { id: "scratchpad", label: "scratchpad" },
];

export function LearnerSurfaces({ tablet }: { tablet?: boolean }) {
  const {  } = useApp();
  const t = useTranslations("mobile.pages.learnerSurfaces");
  const errorText = useErrorText();
  const learnerId = useSessionUserId();
  const r = useData<LearnerSurfacesData | null>(() => api.getLearnerSurfaces(learnerId), [learnerId], null);
  const [surface, setSurface] = React.useState<WorkSurfaceKind>("ink");
  const [draft, setDraft] = React.useState("");
  const [selectedTick, setSelectedTick] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<string | null>(null);

  const capture = async (payload: Record<string, unknown>) => {
    // B12: a math answer is bound to the attempt the task came with and scored by
    // learning-svc (the verdict never carries the key); a retried send replays under
    // the same Idempotency-Key. Ink / geometry are captured, never scored.
    if (surface === "math") {
      const data = r.data;
      if (!data || data.state !== "ready") {
        setBanner(t("mathUnavailable"));
        return;
      }
      const response = { tickLabel: typeof payload.tickLabel === "string" ? payload.tickLabel : undefined, expr: typeof payload.expr === "string" && payload.expr ? payload.expr : undefined };
      const key = `math-surface:${data.attemptId}:${response.tickLabel ?? response.expr ?? ""}`;
      const res = await api.answerMathSurface(data.attemptId, { taskId: data.task.taskId, taskVersion: data.taskVersion }, response, key);
      if (res.status === "success" && res.data) {
        setBanner(`${res.data.description}${res.data.verdict === "correct" ? t("correct") : t("tryAgain")}`);
        setDraft("");
      } else {
        setBanner(errorText(res.error, t("saveFailed")));
        if (res.error?.code === "stale_task_version" || res.error?.code === "attempt_already_answered") r.reload();
      }
      return;
    }
    const res = await api.captureSurface(learnerId, surface, payload);
    if (res.status === "success" && res.data) {
      setBanner(res.data.description);
      setDraft("");
    } else {
      setBanner(errorText(res.error, t("saveFailed")));
    }
  };

  return (
    <View>
      <BackToHome />
      <Text style={[s.title, tablet && { fontSize: 28 }]}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}
      <View style={s.tabs}>
        {SURFACES.map((m) => (
          <Pressable key={m.id} onPress={() => setSurface(m.id)} accessibilityRole="button" style={[s.tab, surface === m.id && s.tabOn]}>
            <Text style={[s.tabText, surface === m.id && s.tabTextOn]}>{t(m.label)}</Text>
          </Pressable>
        ))}
      </View>
      <DataState<LearnerSurfacesData | null> r={r} isEmpty={(d) => !d}>
        {(data) => (
          <View style={tablet ? s.twoCol : undefined}>
            <Card style={tablet ? { flex: 1.3 } : undefined}>
              <Text style={s.cardTitle}>{t("captureTitle", { surface: t(SURFACES.find((m) => m.id === surface)?.label ?? "ink") })}</Text>
              <Text style={s.cardSub}>{t("savedThrough", { learnerId })}</Text>
              {surface === "scratchpad" ? (
                <MobileScratchPad learnerId={learnerId} onBanner={setBanner} />
              ) : surface === "math" && data!.state !== "ready" ? (
                <View accessibilityLiveRegion="polite" testID="math-surface-unavailable">
                  <Text style={s.label}>{t("numberLine")}</Text>
                  <Text style={s.note}>{t("mathUnavailable")}</Text>
                </View>
              ) : surface === "math" && data!.state === "ready" ? (
                <View>
                  <Text style={s.label}>{t("numberLine")}</Text>
                  <Text style={s.note}>{data!.problem}</Text>
                  <View style={s.tickRow}>
                    {data!.ticks.map((tick) => (
                      <Pressable key={tick} onPress={() => { setSelectedTick(tick); void capture({ tickLabel: tick }); }} style={[s.tick, selectedTick === tick && s.tickOn]}>
                        <Text style={[s.tickText, selectedTick === tick && s.tickTextOn]}>{tick}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={[s.label, { marginTop: 14 }]}>{t("expression")}</Text>
                  <TextInput value={draft} onChangeText={setDraft} style={s.input} placeholder="1/2 + 1/4" placeholderTextColor={C.muted} />
                </View>
              ) : (
                <View>
                  <Text style={s.label}>{t("describeWork")}</Text>
                  <TextInput value={draft} onChangeText={setDraft} style={[s.input, s.multiline]} placeholder={t("describePlaceholder")} placeholderTextColor={C.muted} multiline />
                </View>
              )}
              <Pressable
                onPress={() => void capture(surface === "math" ? { expr: draft.trim(), tickLabel: selectedTick } : { text: draft.trim(), chars: draft.trim().length })}
                disabled={!draft.trim() && surface !== "math"}
                accessibilityRole="button"
                style={[s.save, (!draft.trim() && surface !== "math") && { opacity: 0.45 }]}
              >
                <Text style={s.saveText}>{t("saveWork")}</Text>
              </Pressable>
            </Card>

            <Card style={tablet ? { flex: 1 } : { marginTop: 14 }}>
              <Text style={s.cardTitle}>{t("inputMethods")}</Text>
              <Text style={s.cardSub}>{t("methodsEnabled")}</Text>
              <View style={s.methodWrap}>
                {data!.inputMethods.map((method) => (
                  <Tag key={method.label} label={`${method.icon} ${method.label}`} tone="info" />
                ))}
              </View>
              <Text style={s.note}>{t("note")}</Text>
            </Card>
          </View>
        )}
      </DataState>
    </View>
  );
}

/**
 * Durable drawing scratch pad (create session -> draw -> autosave -> submit).
 * Autosave retries with the same seq while offline; the server ledger makes
 * replays no-ops, so reconnect syncs without duplicating strokes.
 */
function MobileScratchPad({ learnerId, onBanner }: { learnerId: string; onBanner: (m: string) => void }) {
  const t = useTranslations("mobile.pages.learnerSurfaces");
  const td02 = useTranslations("redteamD02.scratchPad");
  const errorText = useErrorText();
  const [open, setOpen] = React.useState<ScratchPadCreateResult | null>(null);
  const [phase, setPhase] = React.useState<"idle" | "opening" | "drawing" | "submitting" | "submitted" | "error">("idle");
  const [submitFailed, setSubmitFailed] = React.useState(false);

  const start = async () => {
    setPhase("opening");
    const res = await api.createScratchPadSession(learnerId, { mode: "free_draw", prompt: "Free drawing" });
    if (res.status === "success" && res.data) {
      setOpen(res.data);
      setPhase("drawing");
    } else {
      setPhase("error");
      onBanner(errorText(res.error, t("scratchOpenFailed")));
    }
  };

  const autosave = async (payload: ScratchPadAutosavePayload): Promise<boolean> => {
    if (!open) return true;
    const res = await api.autosaveScratchPad(open.session.id, payload as unknown as Record<string, unknown>);
    return res.status === "success";
  };

  const submit = async () => {
    if (!open) return;
    setSubmitFailed(false);
    setPhase("submitting");
    try {
      const res = await api.submitScratchPad(open.session.id);
      if (res.status === "success" && res.data?.submitted) {
        setPhase("submitted");
        onBanner(
          res.data.recognition?.confidenceBand === "recognized"
            ? res.data.description ?? t("scratchSaved")
            : td02("notChecked"),
        );
      } else {
        setPhase("drawing");
        setSubmitFailed(true);
      }
    } catch {
      setPhase("drawing");
      setSubmitFailed(true);
    }
  };

  if (phase === "idle" || phase === "error") {
    return (
      <Pressable accessibilityRole="button" onPress={() => void start()} style={s.save}>
        <Text style={s.saveText}>{t("openScratchPad")}</Text>
      </Pressable>
    );
  }
  if (phase === "opening" || !open) {
    return <Text style={s.note}>{t("openingScratchPad")}</Text>;
  }
  return (
    <View>
      {submitFailed ? (
        <View testID="d02-native-scratch-submit-failed" accessibilityRole="alert" accessibilityLiveRegion="assertive">
          <Text>{td02("submitFailed")}</Text>
          <Pressable accessibilityRole="button" onPress={() => void submit()}>
            <Text>{td02("tryAgain")}</Text>
          </Pressable>
        </View>
      ) : null}
      <ScratchPadCanvasNative
        sessionId={open.session.id}
        pageId={open.pageId}
        template={open.session.template as ScratchPadTemplate}
        disabled={phase === "submitting" || phase === "submitted"}
        onAutosave={autosave}
        onSubmit={() => void submit()}
      />
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 24, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 3, marginBottom: 14, lineHeight: 19 },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  tab: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: C.card },
  tabOn: { backgroundColor: C.primary, borderColor: C.primary },
  tabText: { color: C.muted, fontWeight: "800", fontSize: 13 },
  tabTextOn: { color: C.white },
  twoCol: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  cardTitle: { fontFamily: FONT.headingMd, fontSize: 18, color: C.ink },
  cardSub: { fontSize: 12.5, color: C.muted, marginTop: 2, marginBottom: 14, lineHeight: 18 },
  label: { fontWeight: "800", fontSize: 13, color: C.ink2, marginBottom: 8 },
  tickRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tick: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 10, backgroundColor: C.card },
  tickOn: { backgroundColor: C.teal, borderColor: C.teal },
  tickText: { color: C.ink, fontWeight: "800" },
  tickTextOn: { color: C.white },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, minHeight: 48, fontSize: 14.5, color: C.ink, fontWeight: "600" },
  multiline: { minHeight: 110, paddingTop: 12, textAlignVertical: "top" },
  save: { marginTop: 14, borderRadius: RADIUS.md, backgroundColor: C.primary, padding: 14, alignItems: "center" },
  saveText: { color: C.white, fontWeight: "800", fontSize: 14 },
  methodWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  note: { marginTop: 14, color: C.muted, fontSize: 12.5, lineHeight: 18, fontWeight: "600" },
});
