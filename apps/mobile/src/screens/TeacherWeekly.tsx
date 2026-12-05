import * as React from "react";
import { View, Pressable, StyleSheet, Platform, Share, AppState } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, TARGET, SPACE } from "@mobile/theme";
import { createWeeklyPlan, correctWeeklyPlan, getLearningContexts, listWeeklyPlans, resolveWeeklyPlanConflict, withdrawWeeklyPlan, type LearningContext, type WeeklyPlan } from "@/lib/api/weekly-plans";
import { getClassSyncOverview, type ClassSyncOverviewData } from "@/lib/api/class-sync";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";

import { MobileField, MobileState } from "@mobile/components/mobile-foundation";

/**
 * Teacher Weekly Learning (D03/D07 mobile parity, 2026-09-17 handoff) —
 * replaces the course-summary-only TeacherClassroomSync screen at the
 * "classroom-sync" destination.
 *
 * Phone scope: relationship-based context chips, the planned class-focus
 * card for LMS-mapped classes (planned ≠ evidenced-taught), the needs-a-look
 * count, and the typed weekly-plan quick add with its durable states
 * (processing / needs one answer / ready / active / pick one). The full
 * syllabus-link flow and the corrections inbox stay web surfaces, reached by
 * a WORKING handoff that carries the class context — never a dead
 * instruction — and the screen refreshes when the app returns to the
 * foreground after it.
 */

/** Web origin for the handoff (same env contract as clerkErrors.webSignupUrl). */
const webOrigin = () =>
  (process.env.EXPO_PUBLIC_WEB_ORIGIN || "https://app.aivolearning.com").replace(/\/+$/, "");

export function TeacherWeekly({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("teacher.weekly");
  const contexts = useData<LearningContext[]>(() => getLearningContexts(), [], []);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const list = contexts.data ?? [];
  // Same policy as the web page: an explicit pick wins, else the first
  // context — nothing writes until the teacher acts inside a visible context.
  const active = list.find((c) => c.id === selectedId) ?? list[0] ?? null;

  const plans = useData<WeeklyPlan[]>(
    () =>
      active
        ? listWeeklyPlans(active.kind === "learner" ? "LEARNER" : "CLASSROOM", active.id)
        : Promise.resolve({ status: "success" as const, data: [] }),
    [active?.id],
    [],
  );
  // The class-sync overview exists only for real classes; learner contexts
  // are the direct operating mode and never fetch it.
  const overview = useData<ClassSyncOverviewData | null>(
    () =>
      active && active.kind === "classroom"
        ? getClassSyncOverview(active.id)
        : Promise.resolve({ status: "success" as const, data: null }),
    [active?.id, active?.kind],
    null,
  );

  // Working web handoff: refresh both reads when the app comes back to the
  // foreground after opening the web surface, so a syllabus linked or a
  // correction made there shows up here without a manual reload.
  const wentToWeb = React.useRef(false);
  const reloadRef = React.useRef<() => void>(() => {});
  reloadRef.current = () => {
    plans.reload();
    overview.reload();
  };
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && wentToWeb.current) {
        wentToWeb.current = false;
        reloadRef.current();
      }
    });
    return () => sub.remove();
  }, []);

  const [handoffFailedUrl, setHandoffFailedUrl] = React.useState<string | null>(null);
  const openOnWeb = (path: string) => {
    const url = `${webOrigin()}${path}`;
    setHandoffFailedUrl(null);
    void (async () => {
      let options: WebBrowser.WebBrowserOpenOptions | undefined;
      if (Platform.OS === "android") {
        if (typeof WebBrowser.getCustomTabsSupportingBrowsersAsync !== "function") {
          throw new Error("no_custom_tabs_browser");
        }
        const browsers = await WebBrowser.getCustomTabsSupportingBrowsersAsync();
        const browserPackage =
          browsers?.preferredBrowserPackage ||
          browsers?.defaultBrowserPackage ||
          browsers?.browserPackages?.[0];
        if (!browserPackage) {
          throw new Error("no_custom_tabs_browser");
        }
        options = { browserPackage };
      }
      wentToWeb.current = true;
      await (options ? WebBrowser.openBrowserAsync(url, options) : WebBrowser.openBrowserAsync(url));
    })().catch(() => {
      wentToWeb.current = false;
      setHandoffFailedUrl(url);
    });
  };
  const openClassSyncOnWeb = (classId: string) =>
    openOnWeb(`/teacher/classroom-sync?classId=${encodeURIComponent(classId)}`);

  return (
    <View testID="weekly-root" style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("lead")}</Text>

      {contexts.status === "loading" ? <MobileState kind="loading" /> : null}
      {contexts.status === "error" ? <MobileState kind="unavailable" onRetry={contexts.reload} /> : null}
      {contexts.status === "success" && list.length === 0 ? (
        <View style={[s.card]}>
          <Text style={s.cardHead}>{t("noContextsTitle")}</Text>
          <Text style={s.cardBody}>{t("noContextsBody")}</Text>
        </View>
      ) : null}

      {contexts.status === "success" && list.length > 0 ? (
        <>
          {/* Context chips — who this week's plan is for. */}
          <Text style={s.sectionLabel}>{t("contexts.label")}</Text>
          <View style={s.chipRow} accessibilityRole="tablist">
            {list.map((context) => {
              const isActive = active?.id === context.id;
              return (
                <Pressable
                  testID={`weekly-context-${context.id}`}
                  key={context.id}
                  onPress={() => {
                    setSelectedId(context.id);
                    setHandoffFailedUrl(null);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isActive }}
                  style={[s.chip, isActive && s.chipActive]}
                >
                  <Text style={[s.chipText, isActive && s.chipTextActive]} numberOfLines={1}>
                    {context.name}
                  </Text>
                  <Text style={[s.chipBadge, isActive && s.chipTextActive]}>
                    {context.setting === "direct" ? t("contexts.badgeDirect") : t("contexts.badgeSchool")}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {active ? (
            <View style={{ gap: 12 }}>
              {active.kind === "classroom" ? (
                <ClassFocusCard
                  overview={overview}
                  onOpenWeb={() => openClassSyncOnWeb(active.id)}
                  handoffFailedUrl={handoffFailedUrl}
                />
              ) : null}

              {/* key= remounts the composer on context switch: a draft NEVER
                  carries to another child or class. */}
              <QuickAdd key={active.id} context={active} onSaved={() => plans.reload()} />

              <Text style={s.sectionLabel}>{t("listTitle")}</Text>
              {plans.status === "loading" ? <MobileState kind="loading" /> : null}
              {plans.status === "error" ? <MobileState kind="unavailable" onRetry={plans.reload} /> : null}
              {plans.status === "success" && (plans.data ?? []).length === 0 ? (
                <Text style={s.emptyNote}>{t("list.emptyContinues")}</Text>
              ) : null}
              {plans.status === "success"
                ? (plans.data ?? []).map((plan) => (
                    <PlanRow key={plan.id} plan={plan} plans={plans.data ?? []} onChanged={() => plans.reload()} />
                  ))
                : null}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/**
 * The planned class focus + needs-a-look card for an LMS-mapped class. A
 * failed overview read degrades to a quiet honest line — direct weekly plans
 * keep working without it, so it must not block the composer below.
 */
function ClassFocusCard({
  overview,
  onOpenWeb,
  handoffFailedUrl,
}: {
  overview: { status: "loading" | "error" | "success"; data?: ClassSyncOverviewData | null; reload: () => void };
  onOpenWeb: () => void;
  handoffFailedUrl: string | null;
}) {
  const tcs = useTranslations("teacher.classSync");
  const tm = useTranslations("mobile.pages.teacherWeekly");
  const twh = useTranslations("mobile.pages.webHandoff");
  const [shareFailed, setShareFailed] = React.useState(false);

  React.useEffect(() => {
    setShareFailed(false);
  }, [handoffFailedUrl]);

  if (overview.status === "loading") return <MobileState kind="loading" />;
  if (overview.status === "error") {
    return <Text style={s.degraded}>◌ {tm("overviewUnavailable")}</Text>;
  }
  const data = overview.data;
  if (!data) return null;

  const provider = data.provider;
  const freshness =
    provider === "none"
      ? tcs("header.noProvider")
      : provider.freshness === "fresh"
        ? `● ${tcs("header.fresh")}`
        : provider.freshness === "stale"
          ? tcs("header.stale")
          : `○ ${tcs("header.never")}`;

  return (
    <View testID="class-sync-card" style={[s.card]}>
      <View style={s.cardTopRow}>
        <Text style={s.cardHead}>{tcs("focus.title")}</Text>
        <Text testID={`class-sync-freshness-${provider === "none" ? "never" : provider.freshness}`} style={s.freshness}>{freshness}</Text>
      </View>
      {data.focus ? (
        <>
          <Text style={s.focusUnit}>{data.focus.unitTitle}</Text>
          {data.focus.objectiveText ? <Text style={s.cardBody}>{data.focus.objectiveText}</Text> : null}
          {/* Planned, never evidence of teaching (design invariant). */}
          <Text style={s.plannedNote}>
            ○ {tcs("focus.scheduled", { week: data.focus.week })} · {tcs("focus.notEvidenced")}
          </Text>
        </>
      ) : data.syllabus ? (
        <Text style={s.cardBody}>{tcs("focus.empty")}</Text>
      ) : (
        <Text style={s.cardBody}>{tcs("header.noSyllabusYet")}</Text>
      )}

      {data.counts.needsLook > 0 ? (
        <Text style={s.needsLook}>{tm("needsLookCount", { count: data.counts.needsLook })}</Text>
      ) : null}

      {/* WORKING handoff — carries the class context into the web surface. */}
      <Pressable
        testID="class-sync-open-web"
        onPress={onOpenWeb}
        accessibilityRole="link"
        accessibilityLabel={handoffFailedUrl ? twh("retry") : tm("openOnWeb")}
        style={{ minHeight: TARGET.min, justifyContent: "center" }}
      >
        <Text style={s.link}>{handoffFailedUrl ? twh("retry") : `${tm("openOnWeb")} ↗`}</Text>
      </Pressable>
      {handoffFailedUrl ? (
        <View style={{ gap: 6, marginTop: 4 }} testID="class-sync-handoff-failed">
          <Text accessibilityRole="alert" style={s.errorText}>
            {shareFailed ? twh("shareFailed") : twh("launchFailed")}
          </Text>
          <Text selectable style={s.cardBody}>
            {handoffFailedUrl}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setShareFailed(false);
              void Share.share({ message: handoffFailedUrl }).catch(() => setShareFailed(true));
            }}
            style={s.ghostBtn}
          >
            <Text style={s.ghostBtnText}>{twh("shareLink")}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** Typed quick add: goals for the week, saved straight to active — no approval. */
function QuickAdd({ context, onSaved }: { context: LearningContext; onSaved: () => void }) {
  const t = useTranslations("teacher.weekly");
  const tm = useTranslations("mobile.pages.teacherWeekly");
  const [subject, setSubject] = React.useState(context.subject ?? "");
  const [objectives, setObjectives] = React.useState("");
  const [weekOf, setWeekOf] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  const lines = objectives
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const canSave = !busy && subject.trim().length > 0 && lines.length > 0;

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    setFailed(false);
    const res = await createWeeklyPlan({
      contextType: context.kind === "learner" ? "LEARNER" : "CLASSROOM",
      contextId: context.id,
      subject: subject.trim(),
      objectives: lines,
      ...(weekOf.trim() ? { weekOf: weekOf.trim() } : {}),
    });
    setBusy(false);
    if (res.status === "success" && res.data) {
      setObjectives("");
      onSaved();
    } else {
      setFailed(true);
    }
  };

  return (
    <View style={[s.card]}>
      <Text style={s.cardHead}>{t("compose.title", { name: context.name })}</Text>
      <Text style={s.cardBody}>{t("compose.lead")}</Text>
      <MobileField
        label={t("compose.subject")}
        value={subject}
        onChangeText={setSubject}
        style={s.input}
        accessibilityLabel={t("compose.subject")}
      />
      <MobileField
        label={t("compose.weekOf")}
        hint={t("compose.weekOfHint")}
        value={weekOf}
        onChangeText={setWeekOf}
        placeholder={tm("weekOfFormat")}
        placeholderTextColor={C.muted}
        autoCapitalize="none"
        style={s.input}
        accessibilityLabel={t("compose.weekOf")}
      />
      <MobileField
        label={t("compose.objectives")}
        value={objectives}
        onChangeText={setObjectives}
        multiline
        numberOfLines={4}
        placeholder={t("compose.objectivesPlaceholder")}
        placeholderTextColor={C.muted}
        style={[s.input, s.inputMultiline]}
        accessibilityLabel={t("compose.objectives")}
      />
      {failed ? <Text style={s.errorText}>{t("compose.failed")}</Text> : null}
      <Pressable
        onPress={() => void save()}
        disabled={!canSave}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave }}
        style={[s.primaryBtn, !canSave && s.primaryBtnDisabled]}
      >
        <Text style={s.primaryBtnText}>{busy ? t("compose.saving") : t("compose.save")}</Text>
      </Pressable>
      <Text style={s.footNote}>{t("compose.noApproval")}</Text>
    </View>
  );
}

/**
 * One plan with its durable state. `needs_correction` (week missing) is
 * answerable in place; `conflict` resolves ONLY by an explicit pick — the
 * newer plan never silently wins.
 */
function PlanRow({ plan, plans, onChanged }: { plan: WeeklyPlan; plans: WeeklyPlan[]; onChanged: () => void }) {
  const t = useTranslations("teacher.weekly");
  const tm = useTranslations("mobile.pages.teacherWeekly");
  const [weekOf, setWeekOf] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [armWithdraw, setArmWithdraw] = React.useState(false);

  const act = async (run: () => Promise<{ status: string }>) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const res = await run();
    setBusy(false);
    if (res.status === "success") onChanged();
    else setFailed(true);
  };

  const missingWeek =
    plan.state === "NEEDS_CORRECTION" && (plan.needsCorrection.missing ?? []).includes("weekOf");
  const canWithdraw = plan.status === "ready" || plan.status === "active" || plan.status === "scheduled";
  const existing = plans.find((candidate) => candidate.id === plan.conflictWithId) ?? null;
  const resolveConflict = (keep: "this" | "existing") => {
    if (!existing) return;
    void act(() =>
      resolveWeeklyPlanConflict(plan.id, keep, {
        otherPlanId: existing.id,
        expectedRevisions: { [plan.id]: plan.revision, [existing.id]: existing.revision },
      }),
    );
  };

  return (
    <View style={[s.card]}>
      <View style={s.cardTopRow}>
        <Text style={s.planSubject} numberOfLines={1}>
          {plan.subject}
        </Text>
        <Text style={s.statusChip}>
          {t(`status.${plan.status}`)}
        </Text>
      </View>
      {plan.weekStart && plan.weekEnd ? (
        <Text style={s.cardBody}>{t("list.weekRange", { start: plan.weekStart, end: plan.weekEnd })}</Text>
      ) : null}
      {plan.objectives.slice(0, 3).map((objective) => (
        <Text key={objective.orderIndex} style={s.objective} numberOfLines={1}>
          · {objective.text}
        </Text>
      ))}

      {missingWeek ? (
        <>
          <Text style={s.cardBody}>{t("list.missingWeek")}</Text>
          <MobileField
            label={t("list.missingWeekLabel")}
            value={weekOf}
            onChangeText={setWeekOf}
            placeholder={tm("weekOfFormat")}
            placeholderTextColor={C.muted}
            autoCapitalize="none"
            style={s.input}
            accessibilityLabel={t("list.missingWeekLabel")}
          />
          <Pressable
            onPress={() => void act(() => correctWeeklyPlan(plan.id, { weekOf: weekOf.trim() }))}
            disabled={busy || weekOf.trim().length === 0}
            accessibilityRole="button"
            style={[s.primaryBtn, (busy || weekOf.trim().length === 0) && s.primaryBtnDisabled]}
          >
            <Text style={s.primaryBtnText}>{t("list.saveWeek")}</Text>
          </Pressable>
        </>
      ) : null}

      {plan.state === "CONFLICT" ? (
        <>
          <Text style={s.cardBody}>{t("conflict.lead")}</Text>
          <View style={s.btnRow}>
            <Pressable
              onPress={() => resolveConflict("this")}
              disabled={busy || !existing}
              accessibilityState={{ disabled: busy || !existing }}
              accessibilityRole="button"
              style={[s.primaryBtnSmall, (busy || !existing) && s.primaryBtnDisabled]}
            >
              <Text style={s.primaryBtnText}>{t("conflict.keepNew")}</Text>
            </Pressable>
            <Pressable
              onPress={() => resolveConflict("existing")}
              disabled={busy || !existing}
              accessibilityState={{ disabled: busy || !existing }}
              accessibilityRole="button"
              style={[s.ghostBtn, (busy || !existing) && s.primaryBtnDisabled]}
            >
              <Text style={s.ghostBtnText}>{t("conflict.keepExisting")}</Text>
            </Pressable>
          </View>
        </>
      ) : null}

      {canWithdraw ? (
        armWithdraw ? (
          <View style={{ marginTop: SPACE.xs, gap: SPACE.xs }}>
            <Text style={s.sub}>{t("list.confirmWithdraw")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
              <Pressable
                onPress={() => {
                  setArmWithdraw(false);
                  void act(() => withdrawWeeklyPlan(plan.id));
                }}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={t("list.confirmWithdrawBtn")}
                style={[s.primaryBtnSmall, busy && s.primaryBtnDisabled]}
              >
                <Text style={s.primaryBtnText}>{t("list.confirmWithdrawBtn")}</Text>
              </Pressable>
              <Pressable
                onPress={() => setArmWithdraw(false)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={t("list.cancel")}
                style={s.ghostBtn}
              >
                <Text style={s.ghostBtnText}>{t("list.cancel")}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={() => setArmWithdraw(true)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t("list.withdraw")}
            style={{ minHeight: TARGET.min, justifyContent: "center" }}
          >
            <Text style={s.withdraw}>{t("list.withdraw")}</Text>
          </Pressable>
        )
      ) : null}

      {failed ? <Text style={s.errorText}>{t("list.failed")}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginBottom: 12 },
  sectionLabel: {
    fontFamily: FONT.adultBold, fontSize: 12, letterSpacing: 0.6,
    color: C.muted, marginBottom: SPACE.xs, marginTop: 4,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: C.border,
    backgroundColor: C.card, borderRadius: RADIUS.chip, paddingHorizontal: 13, minHeight: TARGET.min,
    maxWidth: "100%",
  },
  chipActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  chipText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, flexShrink: 1 },
  chipTextActive: { color: C.primary },
  chipBadge: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.panel, padding: SPACE.md },
  cardTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardHead: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, flexShrink: 1 },
  cardBody: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginTop: 4 },
  freshness: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted },
  focusUnit: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, marginTop: SPACE.xs },
  plannedNote: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginTop: SPACE.xs },
  needsLook: {
    fontFamily: FONT.adultBold, fontSize: 12, color: C.warnInk, backgroundColor: C.warnWash,
    borderRadius: RADIUS.md, paddingHorizontal: SPACE.sm, paddingVertical: 8, marginTop: SPACE.sm, overflow: "hidden",
  },
  degraded: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted },
  link: { fontFamily: FONT.adultBold, fontSize: 12, color: C.primary },
  fieldLabel: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2, marginTop: SPACE.sm, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12,
    minHeight: TARGET.min, fontFamily: FONT.adultRegular, fontSize: 14, color: C.ink,
    backgroundColor: C.card,
  },
  inputMultiline: { minHeight: 96, textAlignVertical: "top", paddingTop: SPACE.sm },
  primaryBtn: {
    backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: TARGET.min,
    alignItems: "center", justifyContent: "center", marginTop: 12,
  },
  primaryBtnSmall: {
    backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: TARGET.min,
    alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.md, flexShrink: 1,
  },
  primaryBtnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: C.white, fontFamily: FONT.adultBold, fontSize: 14 },
  ghostBtn: {
    borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, minHeight: TARGET.min,
    alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.md, flexShrink: 1,
  },
  ghostBtnText: { color: C.ink, fontFamily: FONT.adultBold, fontSize: 14 },
  btnRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: SPACE.sm },
  footNote: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginTop: SPACE.sm },
  emptyNote: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted },
  planSubject: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, flexShrink: 1 },
  statusChip: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2 },
  objective: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.ink2, marginTop: 3 },
  withdraw: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, textDecorationLine: "underline" },
  errorText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.dangerInk, marginTop: 8 },
});
