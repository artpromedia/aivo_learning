import * as React from "react";
import { View, Modal, ActivityIndicator, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import Svg, { Path } from "react-native-svg";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import type { BaselineReadiness as BaselineReadinessProjection, BaselineReadinessEntry, BaselineReadinessSnapshot } from "@/lib/api";
import { useApp, useLearnerApiId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";

import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { RequirementChip, EvidenceStateBadge, ReadinessBanner, GuardianConsentCard } from "@mobile/components/ReadinessKit";
import { ParentPressable as Pressable, ParentResultBoundary, ParentResultPanel, ParentCard } from "@mobile/components/mobile-parent";
import { blockerKeyFor, gateRowActionsFor, gateVisualFor, hasGuardianConsentBlocker, type GateVisual } from "@/lib/readiness/model";

/**
 * Baseline Readiness Center (board 1d) — mobile twin of web
 * /parent/learners/[learnerId]/readiness. Everything renders from the
 * CANONICAL readiness projection (assessment-svc baseline-readiness-2.0 via
 * the shared api layer): the 5-state banner, one gate row per requirement
 * with remind / waive / reinstate, the optional section, and the persisted
 * snapshot history. The screen never computes its own readiness — mutations
 * apply only after the server hands back fresh canonical readiness (no
 * optimistic success). Parent-role surface: App.tsx routes it for the parent
 * shell only, and it lives only in the parent route-parity table, so a child
 * session can never reach it.
 */

// Lucide glyph paths (check, refresh-cw, x, clock, minus) drawn inline; decorative only.
const VISUAL_META: Record<GateVisual, { path: string; bg: string; ink: string }> = {
  done: { path: "M20 6 9 17l-5-5", bg: C.successWash, ink: C.successInkGreen },
  syncing: {
    path: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5",
    bg: C.warnWashAmber,
    ink: C.warnInk,
  },
  attention: { path: "M18 6 6 18M6 6l12 12", bg: C.dangerWash, ink: C.dangerInk },
  waiting: { path: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2", bg: C.slateSurface, ink: C.muted },
  waived: { path: "M5 12h14", bg: C.slateSurface, ink: C.muted },
};

const WAIVE_REASONS = ["reasonUnavailable", "reasonEnough", "reasonOther"] as const;

type Busy = { requirementId: string; action: "remind" | "waive" | "reinstate" } | null;

export function BaselineReadiness({ tablet }: { tablet?: boolean }) {
  const { detail, setScreen, navigate, goBack, canGoBack } = useApp();
  const learnerApiId = useLearnerApiId();
  const t = useTranslations("parent.readiness");
  const errorText = useErrorText();
  const tm = useTranslations("mobile.pages.readiness");
  const tr = useTranslations("team.roles");
  const tc = useTranslations("common");

  // Learner in context, else the guardian's ACTIVE learner (CareTeam pattern);
  // with neither, ask rather than load anyone's data.
  const id = detail?.id ?? learnerApiId ?? "";
  const learner = useData<Learner | undefined>(
    () => (id ? api.getLearner(id) : Promise.resolve({ status: "success" as const, data: undefined })),
    [id],
    undefined,
  );
  const name = learner.data?.firstName ?? detail?.title?.split(" ")[0] ?? tc("aLearner");

  const r = useData<BaselineReadinessProjection | null>(
    () => (id ? api.getBaselineReadiness(id) : present<BaselineReadinessProjection | null>(null)),
    [id],
    null,
  );
  // Mutations hand back fresh canonical readiness — keep the freshest copy.
  const [override, setOverride] = React.useState<BaselineReadinessProjection | null>(null);
  const readiness = override ?? r.data ?? null;

  const [busy, setBusy] = React.useState<Busy>(null);
  const [reminded, setReminded] = React.useState<Set<string>>(new Set());
  const [rowError, setRowError] = React.useState<Record<string, string>>({});
  const [waiving, setWaiving] = React.useState<BaselineReadinessEntry | null>(null);
  const [waiveReason, setWaiveReason] = React.useState<(typeof WAIVE_REASONS)[number]>("reasonUnavailable");
  const [waiveNote, setWaiveNote] = React.useState("");
  const [waiveError, setWaiveError] = React.useState<string | null>(null);

  const refresh = React.useCallback(
    (next?: BaselineReadinessProjection) => {
      if (next) {
        setOverride(next);
        return;
      }
      setOverride(null);
      r.reload();
    },
    [r],
  );

  const remind = async (entry: BaselineReadinessEntry) => {
    const reqId = entry.requirementId;
    if (!reqId || busy) return;
    setBusy({ requirementId: reqId, action: "remind" });
    setRowError((e) => ({ ...e, [reqId]: "" }));
    const res = await api.remindBaselineContributor(id, reqId);
    setBusy(null);
    if (res.status !== "success" || res.data?.partial) {
      setRowError((e) => ({ ...e, [reqId]: t("actionFailed") }));
      return;
    }
    setReminded((set) => new Set(set).add(reqId));
  };

  const confirmWaive = async () => {
    const reqId = waiving?.requirementId;
    if (!reqId || busy) return;
    setWaiveError(null);
    setBusy({ requirementId: reqId, action: "waive" });
    const reason = waiveNote.trim() ? `${t(`waiveSheet.${waiveReason}`)} — ${waiveNote.trim()}` : t(`waiveSheet.${waiveReason}`);
    const res = await api.waiveBaselineRequirement(id, reqId, reason);
    setBusy(null);
    if (res.status !== "success" || !res.data?.readiness) {
      setWaiveError(res.status === "error" ? errorText(res.error, t("actionFailed")) : t("actionFailed"));
      return;
    }
    setWaiving(null);
    setWaiveNote("");
    refresh(res.data.readiness);
  };

  const reinstate = async (entry: BaselineReadinessEntry) => {
    const reqId = entry.requirementId;
    if (!reqId || busy) return;
    setBusy({ requirementId: reqId, action: "reinstate" });
    setRowError((e) => ({ ...e, [reqId]: "" }));
    const res = await api.reinstateBaselineRequirement(id, reqId);
    setBusy(null);
    if (res.status !== "success" || !res.data?.readiness) {
      setRowError((e) => ({ ...e, [reqId]: t("actionFailed") }));
      return;
    }
    refresh(res.data.readiness);
  };

  // Honest guard: reached without a learner in context.
  if (!id) {
    return (
      <View>
        <Text style={s.title}>{tm("pickLearnerTitle")}</Text>
        <Text style={s.guardBody}>{tm("pickLearnerBody")}</Text>
        <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={s.guardBtn}>
          <Text style={s.guardBtnText}>{tm("backHome")}</Text>
        </Pressable>
      </View>
    );
  }

  const renderRow = (entry: BaselineReadinessEntry, required: boolean, index: number) => {
    const visual = gateVisualFor(entry);
    const meta = VISUAL_META[visual];
    const actions = gateRowActionsFor(entry);
    const reqId = entry.requirementId ?? `derived-${index}`;
    const isBusy = (action: NonNullable<Busy>["action"]) =>
      busy?.requirementId === entry.requirementId && busy.action === action;
    const memberLine = entry.member
      ? entry.member.displayName
      : entry.evidenceType === "iep_document" ||
          entry.evidenceType === "support_plan" ||
          entry.evidenceType === "other_authorized_evidence"
        ? t("gates.documentRow")
        : t("gates.unnamedMember");
    const roleLine = entry.member
      ? `${safeRole(tr, entry.member.role)}${entry.member.discipline ? ` · ${entry.member.discipline}` : ""}`
      : null;
    return (
      <ParentCard key={reqId} style={visual === "attention" ? { borderColor: C.dangerBorderSoft } : undefined}>
        <View style={{ flexDirection: "row", gap: 11 }}>
          <View style={[s.gateIcon, { backgroundColor: meta.bg }]}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                <Path d={meta.path} stroke={meta.ink} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text style={s.memberName} numberOfLines={2}>{memberLine}</Text>
            {roleLine ? <Text style={s.memberRole} numberOfLines={1}>{roleLine}</Text> : null}
            <RequirementChip entry={entry} required={required} />
            <EvidenceStateBadge entry={entry} />
            {entry.requirementId && rowError[entry.requirementId] ? (
              <Text style={s.rowError} accessibilityLiveRegion="polite">{rowError[entry.requirementId]}</Text>
            ) : null}
          </View>
        </View>
        {(actions.remind || actions.waive || actions.reinstate) && (
          <View style={s.actions}>
            {actions.remind ? (
              entry.requirementId && reminded.has(entry.requirementId) ? (
                <View style={[s.actionBtn, s.actionDone]} accessibilityRole="text">
                  <Icon name="check" size={13} color={C.teal} strokeWidth={2.6} />
                  <Text style={[s.actionText, { color: C.teal }]}>{t("actions.reminded")}</Text>
                </View>
              ) : (
                <Pressable
                  onPress={() => void remind(entry)}
                  disabled={Boolean(busy)}
                  accessibilityRole="button"
                  style={[s.actionBtn, busy && s.actionDisabled]}
                >
                  <Icon name="mail" size={13} color={C.ink2} />
                  <Text style={s.actionText}>{isBusy("remind") ? t("actions.working") : t("actions.remind")}</Text>
                </Pressable>
              )
            ) : null}
            {actions.waive ? (
              <Pressable
                onPress={() => {
                  setWaiveError(null);
                  setWaiveReason("reasonUnavailable");
                  setWaiveNote("");
                  setWaiving(entry);
                }}
                disabled={Boolean(busy)}
                accessibilityRole="button"
                style={[s.actionBtn, busy && s.actionDisabled]}
              >
                <Text style={s.actionText}>{t("actions.waive")}</Text>
              </Pressable>
            ) : null}
            {actions.reinstate ? (
              <Pressable
                onPress={() => void reinstate(entry)}
                disabled={Boolean(busy)}
                accessibilityRole="button"
                style={[s.actionBtn, busy && s.actionDisabled]}
              >
                <Text style={s.actionText}>{isBusy("reinstate") ? t("actions.working") : t("actions.reinstate")}</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </ParentCard>
    );
  };

  return (
    <View testID="readiness-root">
      <Pressable
        onPress={() => { if (!goBack()) setScreen("home"); }}
        style={s.back}
        accessibilityRole="button"
      >
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>{canGoBack ? tm("backTo", { name }) : tm("backHome")}</Text>
      </Pressable>

      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle", { learner: name })}</Text>

      <ParentResultBoundary<BaselineReadinessProjection | null> result={r} isEmpty={(d) => !override && d == null}>
        {() =>
          readiness ? (
            <View style={{ gap: 14 }}>
              <View
                testID={
                  readiness.canStart && (readiness.status === "ready" || readiness.status === "ready_optional_pending")
                    ? "readiness-ready"
                    : `readiness-missing-${readiness.required[0]?.member?.role ?? "contributor"}`
                }
              >
              <ReadinessBanner
                readiness={readiness}
                learnerName={name}
                testID="readiness-handoff-cta"
                onStartBaseline={() =>
                  navigate("onboarding", { detail: { kind: "learner", id, title: detail?.title ?? name } })
                }
              />
              </View>
              {hasGuardianConsentBlocker(readiness) ? (
                <GuardianConsentCard
                  learnerName={name}
                  onGiveConsent={() =>
                    navigate("onboarding", {
                      detail: { kind: "learner", id, title: detail?.title ?? name, startAt: "consent" },
                    })
                  }
                />
              ) : null}
              <Text style={s.asOf}>
                {t("asOf", {
                  time: new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
                    new Date(readiness.evaluatedAt),
                  ),
                })}
              </Text>

              <View style={tablet ? { flexDirection: "row", gap: 18, alignItems: "flex-start" } : undefined}>
                <View style={tablet ? { flex: 1, minWidth: 0 } : undefined}>
                  <Text style={s.sectionHead}>{t("gates.requiredTitle")}</Text>
                  {readiness.required.length === 0 ? (
                    <Text style={s.emptyRequired}>{t("gates.emptyRequired")}</Text>
                  ) : (
                    <View style={{ gap: 10, marginTop: 8 }}>
                      {readiness.required.map((entry, i) => renderRow(entry, true, i))}
                    </View>
                  )}
                </View>
                <View style={tablet ? { flex: 1, minWidth: 0 } : undefined}>
                  {readiness.optional.length > 0 ? (
                    <>
                      <Text style={[s.sectionHead, !tablet && { marginTop: 18 }]}>{t("gates.optionalTitle")}</Text>
                      <Text style={s.optionalNote}>{t("gates.optionalNeverBlocks", { learner: name })}</Text>
                      <View style={{ gap: 10, marginTop: 8 }}>
                        {readiness.optional.map((entry, i) => renderRow(entry, false, i))}
                      </View>
                    </>
                  ) : null}
                </View>
              </View>

              <Pressable
                onPress={() => navigate("care-team", { detail: { kind: "learner", id, title: detail?.title ?? name } })}
                accessibilityRole="button"
                style={s.teamLink}
              >
                <Icon name="learners" size={15} color={C.actionBg} />
                <Text style={s.teamLinkText}>{tm("openCareTeam")}</Text>
              </Pressable>

              <ReadinessHistory learnerId={id} />
            </View>
          ) : (
            <></>
          )
        }
      </ParentResultBoundary>

      {/* Waive sheet — reason picker + optional note; server-confirmed only. */}
      <Modal visible={waiving !== null} transparent animationType="fade" onRequestClose={() => setWaiving(null)}>
        <Pressable style={s.sheetBackdrop} onPress={() => setWaiving(null)}>
          {/* Taps inside the sheet must not fall through to the dismissing
              backdrop — stopPropagation is the intent, not a click target. */}
          <Pressable style={s.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={s.sheetTitle}>{t("waiveSheet.title")}</Text>
            {waiving?.member?.displayName ? <Text style={s.sheetMember}>{waiving.member.displayName}</Text> : null}
            <Text style={s.sheetLabel}>{t("waiveSheet.reasonLabel")}</Text>
            <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={tm("waiveReasonA11y")}>
              {WAIVE_REASONS.map((reasonKey) => (
                <Pressable
                  key={reasonKey}
                  onPress={() => setWaiveReason(reasonKey)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: waiveReason === reasonKey }}
                  style={[s.reason, waiveReason === reasonKey && s.reasonActive]}
                >
                  <Text style={[s.reasonText, waiveReason === reasonKey && { color: C.actionFg }]}>
                    {t(`waiveSheet.${reasonKey}`)}
                  </Text>
                  {waiveReason === reasonKey ? <Icon name="check" size={15} color={C.actionFg} strokeWidth={2.6} /> : null}
                </Pressable>
              ))}
            </View>
            <Text style={s.sheetLabel}>{t("waiveSheet.noteLabel")}</Text>
            <TextInput
              value={waiveNote}
              onChangeText={setWaiveNote}
              maxLength={300}
              multiline
              style={s.noteInput}
            />
            <View style={s.consequence}>
              <Text style={s.consequenceText}>{t("waiveSheet.consequence", { learner: name })}</Text>
              <Text style={s.reversibleText}>{t("waiveSheet.reversible")}</Text>
            </View>
            {waiveError ? (
              <Text style={s.rowError} accessibilityLiveRegion="polite">{waiveError}</Text>
            ) : null}
            <View style={s.sheetActions}>
              <Pressable onPress={() => setWaiving(null)} accessibilityRole="button" style={s.sheetCancel}>
                <Text style={s.sheetCancelText}>{t("waiveSheet.cancel")}</Text>
              </Pressable>
              <Pressable
                onPress={() => void confirmWaive()}
                disabled={busy?.action === "waive"}
                accessibilityRole="button"
                style={[s.sheetConfirm, busy?.action === "waive" && s.actionDisabled]}
              >
                <Text style={s.sheetConfirmText}>
                  {busy?.action === "waive" ? t("actions.working") : t("waiveSheet.confirm")}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/**
 * Requirement & evidence history (board 1d): the persisted readiness-snapshot
 * timeline — immutable server records, loaded on demand, never derived locally.
 */
function ReadinessHistory({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.readiness.history");
  const tb = useTranslations("parent.readiness.blockers");
  const tm = useTranslations("mobile.pages.readiness");
  const [open, setOpen] = React.useState(false);
  const [state, setState] = React.useState<
    { kind: "idle" } | { kind: "loading" } | { kind: "error"; code?: string | number } | { kind: "ready"; snapshots: BaselineReadinessSnapshot[] }
  >({ kind: "idle" });

  const load = React.useCallback(async () => {
    setState({ kind: "loading" });
    const res = await api.getBaselineReadinessHistory(learnerId);
    if (res.status === "success" && res.data) {
      setState({ kind: "ready", snapshots: res.data.snapshots });
    } else {
      setState({ kind: "error", code: res.status === "error" ? res.error?.code : undefined });
    }
  }, [learnerId]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && state.kind === "idle") void load();
  };

  return (
    <View style={{ marginTop: 6 }}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={s.historyBtn}>
        <Icon name="sessions" size={15} color={C.ink2} />
        <Text style={s.historyBtnText}>{open ? t("hide") : t("show")}</Text>
      </Pressable>
      {open ? (
        <View style={{ marginTop: 10, gap: 10 }}>
          <Text style={s.sectionHead}>{t("title")}</Text>
          {state.kind === "loading" ? <ActivityIndicator color={C.actionBg} /> : null}
          {state.kind === "error" ? (
            <ParentResultPanel
              kind={["401", "SVC_401"].includes(String(state.code ?? "").toUpperCase()) ? "error" : "unavailable"}
              onRetry={() => void load()}
            />
          ) : null}
          {state.kind === "ready" && state.snapshots.length === 0 ? (
            <Text style={s.optionalNote}>{t("empty")}</Text>
          ) : null}
          {state.kind === "ready"
            ? state.snapshots.map((snap) => (
                <ParentCard key={snap.id}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <Text style={s.historyDate}>
                      {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
                        new Date(snap.createdAt),
                      )}
                    </Text>
                    <View style={s.historyPill}>
                      <Text style={s.historyPillText}>{t("policyVersion", { version: snap.requirementSetVersion })}</Text>
                    </View>
                    <Verdict ok={snap.canStart} yes={t("canStartYes")} no={t("canStartNo")} />
                    <Verdict ok={snap.canFinalize} yes={t("canFinalizeYes")} no={t("canFinalizeNo")} />
                  </View>
                  {Array.isArray(snap.blockers) && snap.blockers.length > 0 ? (
                    <View style={{ marginTop: 8, gap: 3 }}>
                      <Text style={s.historyBlockersIntro}>{tm("historyBlockersIntro")}</Text>
                      {snap.blockers.map((blocker, i) => (
                        <Text key={`${blocker.code}-${i}`} style={s.historyBlocker}>
                          · {tb(blockerKeyFor(blocker.code))}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </ParentCard>
              ))
            : null}
        </View>
      ) : null}
    </View>
  );
}

function Verdict({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return (
    <View style={[s.verdict, { backgroundColor: ok ? C.successWash : C.warnWashAmber, flexDirection: "row", alignItems: "center", gap: 4 }]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
          <Path d={ok ? VISUAL_META.done.path : VISUAL_META.waived.path} stroke={ok ? C.successInkGreen : C.warnInk} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <Text style={[s.verdictText, { color: ok ? C.successInkGreen : C.warnInk }]}>{ok ? yes : no}</Text>
    </View>
  );
}

/** team.roles only covers teacher/caregiver/therapist — anything else renders raw. */
function safeRole(tr: (key: string) => string, role: string): string {
  if (role === "teacher" || role === "caregiver" || role === "therapist") return tr(role);
  return role;
}

const s = StyleSheet.create({
  back: { minHeight: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 },
  backText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.muted },
  title: { fontFamily: FONT.heading, fontSize: 28, lineHeight: 34, color: C.ink },
  sub: { fontSize: 16, color: C.ink2, marginTop: 4, marginBottom: 18, lineHeight: 24, fontFamily: FONT.adultRegular },
  guardBody: { marginTop: 6, color: C.muted, fontFamily: FONT.adultRegular },
  guardBtn: { marginTop: 14, alignSelf: "flex-start", borderRadius: RADIUS.action, backgroundColor: C.actionBg, minHeight: 44, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10 },
  guardBtnText: { color: C.actionFg, fontFamily: FONT.adultExtraBold },
  asOf: { fontSize: 12, fontFamily: FONT.adultBold, color: C.muted },
  sectionHead: { fontFamily: FONT.heading, fontSize: 18, color: C.ink },
  emptyRequired: { marginTop: 8, borderWidth: 1, borderStyle: "dashed", borderColor: C.border, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 16, fontSize: 14, color: C.muted, fontFamily: FONT.adultRegular },
  optionalNote: { fontSize: 12, fontFamily: FONT.adultBold, color: C.muted, marginTop: 2 },
  gateIcon: { width: 36, height: 36, borderRadius: RADIUS.row, alignItems: "center", justifyContent: "center" },
  memberName: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  memberRole: { fontSize: 12, color: C.muted },
  rowError: { fontSize: 12, fontFamily: FONT.adultBold, color: C.dangerInk, marginTop: 3 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 12 },
  actionBtn: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: C.strokeStrong, backgroundColor: C.card, borderRadius: RADIUS.action, paddingHorizontal: 12, paddingVertical: 8 },
  actionDone: { borderColor: C.successBorder, backgroundColor: C.successWash },
  actionDisabled: { opacity: 0.6 },
  actionText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink2 },
  teamLink: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", borderWidth: 1, borderColor: C.primaryBorderSoft, backgroundColor: C.primaryWash2, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 10 },
  teamLinkText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.actionBg },
  historyBtn: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 10 },
  historyBtnText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink2 },
  historyError: { paddingVertical: 4 },
  historyDate: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.ink },
  historyPill: { backgroundColor: C.slateSurface, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  historyPillText: { fontSize: 12, fontFamily: FONT.adultBold, color: C.muted },
  historyBlockersIntro: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.ink2 },
  historyBlocker: { fontSize: 12, fontFamily: FONT.adultBold, color: C.muted },
  verdict: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  verdictText: { fontSize: 12, fontFamily: FONT.adultExtraBold },
  sheetBackdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.42)", justifyContent: "center", padding: 18 },
  sheet: { backgroundColor: C.card, borderRadius: 12, padding: 20, maxWidth: 480, width: "100%", alignSelf: "center" },
  sheetTitle: { fontFamily: FONT.heading,  fontSize: 18, color: C.ink },
  sheetMember: { marginTop: 3, fontSize: 14, fontFamily: FONT.adultBold, color: C.ink2 },
  sheetLabel: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink2, marginTop: 14, marginBottom: 8 },
  reason: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderWidth: 1.5, borderColor: C.border, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 11 },
  reasonActive: { borderColor: C.actionBg, backgroundColor: C.actionBg },
  reasonText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, flexShrink: 1 },
  noteInput: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, minHeight: 64, fontSize: 14, color: C.ink, textAlignVertical: "top" },
  consequence: { marginTop: 14, borderWidth: 1, borderColor: C.warnBorderTan, backgroundColor: C.warnWashAmber, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 10 },
  consequenceText: { fontSize: 12, fontFamily: FONT.adultBold, color: C.warnInkDeep, lineHeight: 18 },
  reversibleText: { marginTop: 4, fontSize: 12, fontFamily: FONT.adultBold, color: C.warnInk },
  sheetActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 16 },
  sheetCancel: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.action, paddingHorizontal: 16, paddingVertical: 10 },
  sheetCancelText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink2 },
  sheetConfirm: { borderRadius: RADIUS.action, backgroundColor: C.actionBg, minHeight: 44, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10 },
  sheetConfirmText: { color: C.actionFg, fontFamily: FONT.adultExtraBold, fontSize: 14 },
});
