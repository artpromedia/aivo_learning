/**
 * Native twins of the web cross-domain adult controls panel and the
 * coordinated-unit goal report (same learning-svc routes, same copy).
 *
 *   CrossDomainControlsNative — whether this learner's other-subject evidence
 *     may shape their lessons right now and why, the decisions on file (kept
 *     as history) and the declines an adult can make: everything, one
 *     presentation support, or one reviewed bridge. No source answers, no
 *     diagnosis.
 *   GoalReportNative — one honest status per goal of a project, assigned
 *     goals first; a finished project never reads as "all goals met".
 */
import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import {
  declineCrossDomain,
  getCrossDomain,
  getProjectGoalReport,
  withdrawCrossDomainDecline,
  type CrossDomainView,
  type GoalReport,
} from "@mobile/lib/learning-experience/cross-domain";

const KNOWN_SUPPORTS = new Set(["read_aloud", "chunking"]);

export function CrossDomainControlsNative({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const t = useTranslations("parent.crossDomain");
  const [view, setView] = React.useState<CrossDomainView | null>(null);
  const [state, setState] = React.useState<"loading" | "ready" | "unavailable">("loading");
  const [notice, setNotice] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    const r = await getCrossDomain(learnerId);
    if (r.ok) {
      setView(r.data);
      setState("ready");
    } else setState("unavailable");
  }, [learnerId]);
  React.useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<{ ok: boolean }>) => {
    setBusy(true);
    const r = await fn();
    setNotice(r.ok ? t("saved") : t("failed"));
    await load();
    setBusy(false);
  };

  if (state === "loading") return null;
  if (state === "unavailable" || !view)
    return (
      <Text style={st.muted} testID="cross-domain-unavailable">
        {t("unavailable")}
      </Text>
    );

  const supportName = (s: string | null) => (s && KNOWN_SUPPORTS.has(s) ? t(`supports.${s}`) : String(s));
  const active = view.controls.filter((c) => !c.revokedAt);
  const declinedSupports = new Set(active.filter((c) => c.scope === "support").map((c) => c.target));
  const declinedRelations = new Set(active.filter((c) => c.scope === "relation").map((c) => c.target));
  const allOff = active.some((c) => c.scope === "all");
  const label = (c: CrossDomainView["controls"][number]) =>
    c.scope === "all"
      ? t("allScope")
      : c.scope === "support"
        ? t("declineSupport", { support: supportName(c.target) })
        : (view.offerable.relations.find((r) => r.id === c.target)?.title ?? String(c.target));
  const Btn = ({ testID, text, onPress }: { testID: string; text: string; onPress: () => void }) => (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onPress} style={[st.btn, busy && st.disabled]}>
      <Text style={st.btnText}>{text}</Text>
    </Pressable>
  );

  return (
    <View style={st.card} testID="cross-domain-panel">
      <Text style={st.title} accessibilityRole="header">{t("title")}</Text>
      <Text style={st.muted}>{t("intro")}</Text>
      <Text style={st.state} testID="cross-domain-state">
        {view.permitted ? t("stateOn", { learner: learnerName }) : t("stateOff", { learner: learnerName })} — {t(`reasons.${view.reason}`)}
      </Text>
      <View style={st.row}>
        {!allOff ? <Btn testID="cross-domain-turn-off" text={t("turnOff")} onPress={() => void act(() => declineCrossDomain(learnerId, { scope: "all" }))} /> : null}
        {view.offerable.presentationSupports
          .filter((s) => !declinedSupports.has(s))
          .map((s) => (
            <Btn key={s} testID={`cross-domain-decline-${s}`} text={t("declineSupport", { support: supportName(s) })} onPress={() => void act(() => declineCrossDomain(learnerId, { scope: "support", target: s }))} />
          ))}
        {view.offerable.relations
          .filter((r) => !declinedRelations.has(r.id))
          .map((r) => (
            <Btn key={r.id} testID={`cross-domain-decline-${r.id}`} text={`${t("declineBridge")}: ${r.title ?? r.id}`} onPress={() => void act(() => declineCrossDomain(learnerId, { scope: "relation", target: r.id }))} />
          ))}
      </View>
      <Text style={st.subhead} accessibilityRole="header">{t("decisions")}</Text>
      {view.controls.length === 0 ? (
        <Text style={st.muted}>{t("none")}</Text>
      ) : (
        view.controls.map((c) => (
          <View key={c.id} style={st.decision} testID={`cross-domain-decision-${c.id}`}>
            <Text style={[st.body, c.revokedAt ? st.revoked : null]}>
              {label(c)} · {t("decidedBy", { who: c.decidedBy })}
            </Text>
            {!c.revokedAt ? <Btn testID={`cross-domain-withdraw-${c.id}`} text={t("withdraw")} onPress={() => void act(() => withdrawCrossDomainDecline(learnerId, c.id))} /> : null}
          </View>
        ))
      )}
      <View accessibilityLiveRegion="polite">
        {notice ? (
          <Text style={st.muted} testID="cross-domain-notice">
            {notice}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function GoalReportNative({ projectId }: { projectId: string }) {
  const t = useTranslations("learningExperience.projects.goalReport");
  const [report, setReport] = React.useState<GoalReport | null>(null);
  React.useEffect(() => {
    let live = true;
    void getProjectGoalReport(projectId).then((r) => {
      if (live && r.ok) setReport(r.data);
    });
    return () => {
      live = false;
    };
  }, [projectId]);
  if (!report || report.goals.length === 0) return null;
  return (
    <View style={st.card} testID="goal-report">
      <Text style={st.title} accessibilityRole="header">{t("title")}</Text>
      {report.goals.map((g) => (
        <View key={g.ref} style={st.decision} testID={`goal-${g.ref}`} accessibilityLabel={`${g.label}: ${t(`statuses.${g.status}`)}`}>
          <View style={st.goalHead}>
            <Text style={[st.body, st.strong]}>{g.label}</Text>
            <Text style={[st.body, st.strong]}>{t(`statuses.${g.status}`)}</Text>
          </View>
          <Text style={st.small}>
            {t(g.role === "assigned" ? "assigned" : "project")}
            {g.notEligible.length ? ` · ${t("notCounted", { count: g.notEligible.length })}` : ""}
          </Text>
        </View>
      ))}
      <Text style={st.muted}>{t("note")}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 16, marginBottom: 14, gap: 8 },
  title: { fontSize: 17, fontWeight: "800", color: C.ink, fontFamily: FONT.body },
  subhead: { fontSize: 15, fontWeight: "800", color: C.ink, marginTop: 6 },
  state: { fontSize: 15, fontWeight: "700", color: C.ink },
  body: { fontSize: 14.5, color: C.ink2, fontFamily: FONT.body, lineHeight: 20, flexShrink: 1 },
  strong: { fontWeight: "800", color: C.ink },
  small: { fontSize: 12.5, color: C.muted },
  muted: { fontSize: 13.5, color: C.muted, lineHeight: 19 },
  revoked: { color: C.muted, textDecorationLine: "line-through" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btn: { minHeight: 44, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12, justifyContent: "center", backgroundColor: C.card },
  btnText: { fontSize: 13.5, fontWeight: "800", color: C.ink },
  disabled: { opacity: 0.6 },
  decision: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, gap: 6 },
  goalHead: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },
});
