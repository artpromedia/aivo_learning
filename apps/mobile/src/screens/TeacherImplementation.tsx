import * as React from "react";
import { StatusBadge } from "@mobile/components/mobile-staff-caregiver";
import { AppState, View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { PermissionDenied } from "@mobile/components/StateKit";
import { MobileCard, MobileButton, MobileState } from "@mobile/components/mobile-foundation";
import { IepWritingAssist } from "../components/IepWritingAssist";

import { Icon } from "@mobile/icons";
import {
  acknowledgeResponsibility,
  createObservation,
  getTeacherImplementation,
  getTeacherImplementationLearner,
  isCanonicalNotEnabled,
  raiseImplementationBlocker,
  type AccommodationCardWire,
  type ActiveVersionSummaryWire,
  type AssignedMeasureWire,
  type IepPlanStatus,
  type RaiseBlockerInput,
  type ResponsibilityWire,
  type TeacherImplementationInboxWire,
  type TeacherImplementationLearnerWire,
  type TeacherLearnerImplementationWire,
} from "@mobile/lib/api/iepCanonical";

/**
 * Classroom-teacher implementation surface (design handoff 2026-09, Surface
 * F, mobile 390; red-team P0-05 / P0-08). Native twin of the web
 * /teacher/implementation inbox (F1) and /teacher/implementation/[learnerId]
 * class-context view (F2), composed over the SAME canonical teacher
 * projection (iep-svc `GET /api/iep/teachers/me/implementation[/:id]`)
 * through the same `/api/iep-canonical/*` proxy the web reads use.
 *
 * What it renders: every rostered learner with an ACTIVE or scheduled legal
 * version, this teacher's own responsibilities (current and upcoming),
 * accommodation cards + scheduled what-changed comparison, the measures
 * assigned to this teacher with a keypad-first quick entry (date/setting
 * prefilled, notes optional, three taps to save), the receipt-not-consent
 * acknowledgment, and the "I can't implement this" escalation.
 *
 * What it never renders: drafts, legal deliberation, or any authoring,
 * signing, transition, approval or activation control. They are absent, not
 * disabled, and the server denies them for this persona regardless.
 *
 * The learnerId is CONSUMED from the RouteIntent (params.learnerId) for deep
 * links; an in-app tap on an inbox row selects the same learner view.
 */

const DENIED_CODES = new Set(["IEP_CAPABILITY_REQUIRED", "IEP_SUPPORT_REASON_REQUIRED", "FORBIDDEN", "SVC_403", "UNAUTHORIZED", "SVC_401"]);
const EMPTY_INBOX: TeacherImplementationInboxWire = { generatedAt: "", rosterLearnerCount: 0, learners: [] };
const SETTINGS = ["classroom", "small_group", "testing", "other"] as const;
const REASON_CODES: RaiseBlockerInput["reasonCode"][] = ["scheduling", "staffing", "materials", "training", "conflict", "safety", "other"];
const URGENCIES: RaiseBlockerInput["urgency"][] = ["today", "this_week", "next_review"];
const CONTEXTS: NonNullable<RaiseBlockerInput["contextCode"]>[] = ["classroom", "testing", "transition", "related_service", "other"];

const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString() : "");
const isPending = (r: ResponsibilityWire) => !r.acknowledgedAt && r.state !== "superseded" && r.state !== "reassigned";

function resolveTeacherPlanStatus(
  planStatus: IepPlanStatus | undefined,
  activeVersion: ActiveVersionSummaryWire | null | undefined,
  scheduledVersion: ActiveVersionSummaryWire | null | undefined,
): IepPlanStatus {
  if (planStatus) return planStatus;
  if (activeVersion) return "in_force";
  if (scheduledVersion) return "scheduled_only";
  return "none_in_force";
}

function planStatusMeta(status: IepPlanStatus, t: ReturnType<typeof useTranslations>): { label: string; tone: "ok" | "warn" | "danger" | "info" | "neutral" } {
  switch (status) {
    case "in_force":
      return { label: t("statusInForce"), tone: "ok" };
    case "lapsed":
      return { label: t("statusLapsed"), tone: "danger" };
    case "scheduled_only":
      return { label: t("statusScheduledOnly"), tone: "info" };
    default:
      return { label: t("statusNoActivePlan"), tone: "neutral" };
  }
}

interface AccommodationDiffEntry {
  card: AccommodationCardWire;
  changeKind: "added" | "changed" | "unchanged";
  changes: string[];
}

function normalizeList(items: string[] | undefined): string {
  return [...(items ?? [])].map((x) => x.trim().toLowerCase()).sort().join("|");
}

function diffAccommodations(
  current: AccommodationCardWire[],
  scheduled: AccommodationCardWire[],
  t: ReturnType<typeof useTranslations>,
): { entries: AccommodationDiffEntry[]; removed: AccommodationCardWire[] } {
  const currentByKey = new Map<string, AccommodationCardWire>();
  for (const a of current) {
    currentByKey.set(a.name.trim().toLowerCase(), a);
  }
  const seenKeys = new Set<string>();
  const entries: AccommodationDiffEntry[] = scheduled.map((next) => {
    const key = next.name.trim().toLowerCase();
    seenKeys.add(key);
    const prev = currentByKey.get(key);
    if (!prev) {
      return { card: next, changeKind: "added", changes: [t("addedUpcoming")] };
    }
    const changes: string[] = [];
    if (prev.description.trim() !== next.description.trim()) {
      changes.push(t("detailsUpdated", { before: prev.description, after: next.description }));
    }
    if ((prev.frequency ?? "") !== (next.frequency ?? "")) {
      changes.push(t("frequencyChanged", { before: prev.frequency ?? t("none"), after: next.frequency ?? t("none") }));
    }
    if (normalizeList(prev.settings) !== normalizeList(next.settings)) {
      changes.push(t("whereChanged", { before: prev.settings.join(", ") || t("none"), after: next.settings.join(", ") || t("none") }));
    }
    if (normalizeList(prev.contexts) !== normalizeList(next.contexts)) {
      changes.push(t("whenChanged", { before: prev.contexts.join(", ") || t("none"), after: next.contexts.join(", ") || t("none") }));
    }
    return { card: next, changeKind: changes.length > 0 ? "changed" : "unchanged", changes };
  });
  const removed = current.filter((a) => !seenKeys.has(a.name.trim().toLowerCase()));
  return { entries, removed };
}

function useForegroundRevalidate(reload: () => void) {
  const reloadRef = React.useRef(reload);
  reloadRef.current = reload;
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") reloadRef.current();
    });
    return () => sub.remove();
  }, []);
}

export function TeacherImplementation({ tablet }: { tablet?: boolean }) {
  const intent = useRouteIntent("implementation");
  const { setDetail } = useApp();
  const intentLearnerId = intent?.params.learnerId ?? null;
  const [selected, setSelected] = React.useState<string | null>(intentLearnerId);
  // A NEW intent (a deep link to another learner) re-addresses the screen;
  // re-renders and Back never re-apply a stale one.
  const intentKey = intent ? `${intent.canonicalPath}|${intent.receivedAt}` : "";
  const lastApplied = React.useRef(intentKey);
  React.useEffect(() => {
    if (intentKey && intentKey !== lastApplied.current) {
      lastApplied.current = intentKey;
      setSelected(intentLearnerId);
    }
  }, [intentKey, intentLearnerId]);

  if (selected) {
    return <LearnerView learnerId={selected} tablet={tablet} onBack={() => setSelected(null)} />;
  }
  return (
    <Inbox
      tablet={tablet}
      onOpen={(l) => {
        setDetail({ kind: "learner", id: l.learnerId, title: l.learnerName ?? "" });
        setSelected(l.learnerId);
      }}
    />
  );
}

/* ------------------------------- F1 inbox -------------------------------- */

function Inbox({ tablet, onOpen }: { tablet?: boolean; onOpen: (l: TeacherImplementationLearnerWire) => void }) {
  const t = useTranslations("staffIep.implement.inbox");
  const tNotEnabled = useTranslations("iep.canonical.notEnabled");
  const r = useData<TeacherImplementationInboxWire>(() => getTeacherImplementation(), [], EMPTY_INBOX);
  useForegroundRevalidate(r.reload);

  return (
    <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      <Text style={s.title}>{t("title")}</Text>
      {r.status === "loading" ? <MobileState kind="loading" /> : null}
      {r.status === "error" ? (
        isCanonicalNotEnabled(r.error) ? (
          <MobileState kind="unavailable" title={tNotEnabled("title")} reason={tNotEnabled("body")} />
        ) : r.error && DENIED_CODES.has(r.error.code) ? (
          <PermissionDenied title={t("loadErrorTitle")} body={r.error.message} />
        ) : (
          <MobileState kind="unavailable" onRetry={r.reload} />
        )
      ) : null}
      {r.status === "success" && r.data ? <InboxBody data={r.data} onOpen={onOpen} /> : null}
    </View>
  );
}

function InboxBody({ data, onOpen }: { data: TeacherImplementationInboxWire; onOpen: (l: TeacherImplementationLearnerWire) => void }) {
  const t = useTranslations("staffIep.implement.inbox");
  const ti = useTranslations("mobileAccessAndIep");
  const tName = useTranslations("iep.canonical");
  const learners = data.learners;
  const pendingAcks = learners.reduce((n, l) => n + l.pendingAcknowledgmentCount, 0);
  const measures = learners.reduce((n, l) => n + l.assignedMeasureCount, 0);
  const weekMs = 7 * 24 * 3600_000;
  const meetings = learners.filter((l) => l.upcomingMeeting?.agreedTime && new Date(l.upcomingMeeting.agreedTime).getTime() - Date.now() <= weekMs).length;
  const blockers = learners.reduce((n, l) => n + l.openBlockers.length, 0);

  if (learners.length === 0) {
    return data.rosterLearnerCount === 0 ? (
      <MobileState kind="empty" title={t("noRosterTitle")} reason={t("noRosterBody")} />
    ) : (
      <MobileState kind="empty" title={t("noActiveTitle")} reason={t("noActiveBody")} />
    );
  }

  return (
    <View>
      <Text style={s.sub}>{t("subtitle", { active: learners.length, roster: data.rosterLearnerCount })}</Text>
      <View style={s.kpiRow}>
        <Kpi label={t("kpi.needsAcknowledgment")} value={pendingAcks} warn={pendingAcks > 0} />
        <Kpi label={t("kpi.assignedMeasures")} value={measures} />
        <Kpi label={t("kpi.upcomingMeetings")} value={meetings} />
        <Kpi label={t("kpi.openBlockers")} value={blockers} warn={blockers > 0} />
      </View>

      <Text style={s.sectionHead}>{t("queueTitle")}</Text>
      <Text style={s.sectionSub}>{t("queueSubtitle")}</Text>
      {pendingAcks === 0 && blockers === 0 && meetings === 0 ? (
        <MobileState kind="empty" title={t("allClearTitle")} reason={t("allClearBody")} />
      ) : (
        <View style={{ gap: 10, marginBottom: SPACE.lg }}>
          {learners.map((l) => {
            const name = l.learnerName ?? tName("nameUnavailable");
            const pending = l.responsibilities.filter(isPending);
            const upcomingPending = pending.filter((x) => x.appliesFromScheduledVersion === true);
            const newest = pending.map((x) => x.assignedAt).sort().at(-1) ?? null;
            const versionNum = l.activeVersion?.versionNumber ?? l.scheduledVersion?.versionNumber ?? 0;
            return (
              <React.Fragment key={l.learnerId}>
                {pending.length > 0 ? (
                  <Pressable onPress={() => onOpen(l)} accessibilityRole="button" accessibilityLabel={t("item.acknowledge.cta")}>
                    <MobileCard>
                      <View style={s.rowHead}>
                        <Text style={s.rowTitle}>{t("item.acknowledge.title", { count: pending.length, name })}</Text>
                        <StatusBadge label={t("item.acknowledge.pill")} tone="warn" />
                      </View>
                      <Text style={s.rowSub}>{t("item.acknowledge.detail", { version: versionNum, date: fmtDate(newest) })}</Text>
                      {upcomingPending.length > 0 ? (
                        <Text style={s.scheduledNote} testID={`inbox-upcoming-duty-${l.learnerId}`}>
                          {l.scheduledVersion
                            ? ti("upcomingDutyVersion", { count: upcomingPending.length, version: l.scheduledVersion.versionNumber, date: fmtDate(l.scheduledVersion.effectiveStart) })
                            : ti("upcomingDuty", { count: upcomingPending.length })}
                        </Text>
                      ) : null}
                    </MobileCard>
                  </Pressable>
                ) : null}
                {l.openBlockers.map((b) => (
                  <Pressable key={b.id} onPress={() => onOpen(l)} accessibilityRole="button" accessibilityLabel={t("item.blocker.cta")}>
                    <MobileCard>
                      <View style={s.rowHead}>
                        <Text style={s.rowTitle}>{t(b.state === "responded" ? "item.blocker.answeredTitle" : "item.blocker.openTitle", { name })}</Text>
                        <StatusBadge label={t(b.state === "responded" ? "item.blocker.answeredPill" : "item.blocker.openPill")} tone={b.state === "responded" ? "info" : "danger"} />
                      </View>
                      <Text style={s.mono}>{t("item.blocker.receipt", { id: b.id.slice(0, 8) })}</Text>
                    </MobileCard>
                  </Pressable>
                ))}
                {l.upcomingMeeting?.agreedTime ? (
                  <MobileCard>
                    <View style={s.rowHead}>
                      <Text style={s.rowTitle}>{t("item.meeting.title", { name })}</Text>
                      <StatusBadge label={t("item.meeting.pill")} />
                    </View>
                    <Text style={s.rowSub}>{t("item.meeting.detail", { type: l.upcomingMeeting.meetingType.replace(/_/g, " "), date: new Date(l.upcomingMeeting.agreedTime).toLocaleString() })}</Text>
                  </MobileCard>
                ) : null}
              </React.Fragment>
            );
          })}
        </View>
      )}

      <Text style={s.sectionHead}>{t("learnersTitle")}</Text>
      <Text style={s.sectionSub}>{t("learnersSubtitle")}</Text>
      <View style={{ gap: 10 }}>
        {learners.map((l) => {
          const status = resolveTeacherPlanStatus(l.planStatus, l.activeVersion, l.scheduledVersion);
          const badge = planStatusMeta(status, ti);
          const hasUpcomingDuty = l.responsibilities.some((x) => x.appliesFromScheduledVersion === true);
          return (
            <Pressable key={l.learnerId} onPress={() => onOpen(l)} accessibilityRole="button" accessibilityLabel={t("learnerCard.open")} testID={`inbox-learner-${l.learnerId}`}>
              <MobileCard>
                <View style={s.rowHead}>
                  <Text style={s.rowTitle}>{l.learnerName ?? tName("nameUnavailable")}</Text>
                  <View style={s.badgeGroup}>
                    <StatusBadge label={badge.label} tone={badge.tone} testID={`inbox-plan-status-${l.learnerId}`} />
                    <Icon name="chevron" size={15} color={C.slateMuted} />
                  </View>
                </View>
                {status === "lapsed" && l.activeVersion ? (
                  <Text style={s.lapsedSub}>
                    {l.activeVersion.effectiveEnd
                      ? ti("inboxLapsedEnded", { version: l.activeVersion.versionNumber, date: fmtDate(l.activeVersion.effectiveEnd), hash: l.activeVersion.contentHash8 })
                      : ti("inboxLapsed", { version: l.activeVersion.versionNumber, hash: l.activeVersion.contentHash8 })}
                  </Text>
                ) : status === "scheduled_only" ? (
                  <Text style={s.rowSub}>{ti("inboxNoneInForce")}</Text>
                ) : l.activeVersion ? (
                  <Text style={s.rowSub}>
                    {t("learnerCard.version", { version: l.activeVersion.versionNumber, date: fmtDate(l.activeVersion.effectiveStart) })}
                    {l.activeVersion.contentHash8 ? ti("hashSuffix", { hash: l.activeVersion.contentHash8 }) : ""}
                  </Text>
                ) : null}
                {l.scheduledVersion ? (
                  <Text style={s.scheduledNote} testID={`inbox-scheduled-${l.learnerId}`}>
                    {ti("inboxUpcoming", { version: l.scheduledVersion.versionNumber, date: fmtDate(l.scheduledVersion.effectiveStart), hash: l.scheduledVersion.contentHash8 })}
                  </Text>
                ) : null}
                {hasUpcomingDuty ? (
                  <Text style={s.meta}>{ti("inboxUpcomingResponsibilities")}</Text>
                ) : null}
                <Text style={s.rowSub}>{t("learnerCard.summary", { accommodations: l.accommodationCount, measures: l.assignedMeasureCount })}</Text>
              </MobileCard>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Kpi({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <View style={[s.kpi, warn ? s.kpiWarn : null]} accessibilityRole="text" accessibilityLabel={`${label}: ${value}`}>
      <Text style={[s.kpiValue, warn ? { color: C.warnInk } : null]}>{value}</Text>
      <Text style={s.kpiLabel} numberOfLines={2}>{label}</Text>
    </View>
  );
}

/* ---------------------------- F2 learner view ---------------------------- */

function LearnerView({ learnerId, tablet, onBack }: { learnerId: string; tablet?: boolean; onBack: () => void }) {
  const t = useTranslations("staffIep.implement.learner");
  const ti = useTranslations("mobileAccessAndIep");
  const tName = useTranslations("iep.canonical");
  const tNotEnabled = useTranslations("iep.canonical.notEnabled");
  const app = useApp();
  const authorityUnverified = Boolean(app?.authorityUnverified);
  const r = useData<TeacherLearnerImplementationWire | null>(() => getTeacherImplementationLearner(learnerId), [learnerId], null);
  useForegroundRevalidate(r.reload);

  const back = (
    <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("backToInbox")} style={s.backRow}>
      <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.slateMuted} /></View>
      <Text style={s.backText}>{t("backToInbox")}</Text>
    </Pressable>
  );

  if (r.status === "loading") return <View>{back}<MobileState kind="loading" /></View>;
  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <View>{back}<MobileState kind="unavailable" title={tNotEnabled("title")} reason={tNotEnabled("body")} /></View>;
    if (r.error && DENIED_CODES.has(r.error.code)) return <View>{back}<PermissionDenied title={t("revokedTitle")} body={t("revokedBody")} /></View>;
    return <View>{back}<MobileState kind="unavailable" onRetry={r.reload} /></View>;
  }
  const data = r.data;
  if (!data) return <View>{back}<MobileState kind="unavailable" onRetry={r.reload} /></View>;
  const name = data.learnerName ?? tName("nameUnavailable");
  const scheduled = data.scheduledVersion ?? null;
  if (!data.activeVersion && !scheduled) {
    return (
      <View>
        {back}
        <Text style={s.title}>{name}</Text>
        <MobileState kind="empty" title={t("noActiveTitle")} reason={t("noActiveBody")} />
      </View>
    );
  }

  const version = data.activeVersion;
  const planStatus = resolveTeacherPlanStatus(data.planStatus, version, scheduled);
  const statusBadge = planStatusMeta(planStatus, ti);
  const responsibilities = data.responsibilities ?? [];
  const pending = responsibilities.filter(isPending);
  const accommodations = data.accommodations ?? [];
  const scheduledAccommodations = data.scheduledAccommodations ?? [];
  const hasScheduledAccommodations = scheduledAccommodations.length > 0 || (scheduled !== null && Array.isArray(data.scheduledAccommodations));
  const accDiff = hasScheduledAccommodations ? diffAccommodations(accommodations, scheduledAccommodations, ti) : null;
  const measures = data.measures ?? [];

  return (
    <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      {back}
      <View style={s.rowHead}>
        <Text style={s.title}>{name}</Text>
        <StatusBadge label={statusBadge.label} tone={statusBadge.tone} testID="teacher-impl-plan-status" />
      </View>

      {planStatus === "lapsed" && version ? (
        <View style={s.lapsedBox} testID="teacher-impl-plan-lapsed" accessibilityRole="text">
          <Text style={s.lapsedTitle}>
            {version.effectiveEnd
              ? ti("teacherLapsedEnded", { version: version.versionNumber, date: fmtDate(version.effectiveEnd) })
              : ti("teacherLapsed", { version: version.versionNumber })}
          </Text>
          <Text style={s.body}>
            {data.caseManager
              ? ti("referenceWithManager", { manager: t("caseManager", { name: data.caseManager.name ?? data.caseManager.personId.slice(0, 8) }) })
              : ti("referenceOnly")}
          </Text>
          <Text style={s.mono}>{t("contentHash", { hash: version.contentHash8 })}</Text>
        </View>
      ) : version ? (
        <>
          <Text style={s.sub}>
            {t("versionLine", { version: version.versionNumber, date: fmtDate(version.effectiveStart) })}
            {data.caseManager ? ` · ${t("caseManager", { name: data.caseManager.name ?? data.caseManager.personId.slice(0, 8) })}` : ""}
          </Text>
          <Text style={s.mono}>{t("contentHash", { hash: version.contentHash8 })}</Text>
        </>
      ) : (
        <Text style={s.sub} testID="teacher-impl-scheduled-only-note">
          {data.caseManager
            ? ti("noneInForceWithManager", { manager: t("caseManager", { name: data.caseManager.name ?? data.caseManager.personId.slice(0, 8) }) })
            : ti("noneInForce")}
        </Text>
      )}

      {scheduled ? (
        <MobileCard style={s.scheduledCard} testID="teacher-impl-scheduled-version">
          <View style={s.rowHead}>
            <Text style={s.scheduledTitle}>{ti("upcomingVersion", { version: scheduled.versionNumber })}</Text>
            <StatusBadge label={ti("scheduled")} tone="info" />
          </View>
          <Text style={s.body}>{ti("scheduledEffective", { date: fmtDate(scheduled.effectiveStart) })}</Text>
          <Text style={s.mono}>{t("contentHash", { hash: scheduled.contentHash8 })}</Text>
        </MobileCard>
      ) : null}

      {authorityUnverified ? (
        <MobileCard style={s.unverifiedCard} testID="teacher-impl-authority-unverified">
          <Text style={s.errorText} accessibilityRole="alert">
            {ti("teacherAuthority")}
          </Text>
        </MobileCard>
      ) : null}

      <AcknowledgeBar
        pending={pending}
        scheduledVersion={scheduled}
        authorityUnverified={authorityUnverified}
        onDone={r.reload}
      />

      <Text style={s.sectionHead}>{t("accommodationsHeading")}</Text>
      {accommodations.length === 0 ? (
        <MobileState kind="empty" title={t("noAccommodationsTitle")} reason={t("noAccommodationsBody")} />
      ) : (
        <View style={{ gap: 10, marginBottom: SPACE.lg }}>
          {accommodations.map((a) => (
            <MobileCard key={a.id}>
              <View style={s.rowHead}>
                <Text style={s.rowTitle}>{a.name}</Text>
                {a.responsibilityId ? (
                  a.acknowledgedAt ? (
                    <StatusBadge label={t("acknowledgedOn", { date: fmtDate(a.acknowledgedAt) })} tone="ok" />
                  ) : (
                    <StatusBadge label={t("awaitingAck")} tone="warn" />
                  )
                ) : null}
              </View>
              <Text style={s.body}>{a.description}</Text>
              {a.frequency ? <Text style={s.meta}>{`${t("frequency")}: ${a.frequency}`}</Text> : null}
              {a.settings.length > 0 ? <Text style={s.meta}>{`${t("settings")}: ${a.settings.join(", ")}`}</Text> : null}
              {a.contexts.length > 0 ? <Text style={s.meta}>{`${t("contexts")}: ${a.contexts.join(", ")}`}</Text> : null}
            </MobileCard>
          ))}
        </View>
      )}

      {accDiff ? (
        <View style={{ marginBottom: SPACE.lg }} testID="teacher-impl-scheduled-accommodations">
          <Text style={s.sectionHead}>
            {scheduled
              ? ti("upcomingAccommodationsVersion", { version: scheduled.versionNumber })
              : ti("upcomingAccommodations")}
          </Text>
          <MobileCard style={s.whatChangedCard} testID="teacher-impl-what-changed">
            <Text style={s.scheduledTitle}>{ti("whatChanged")}</Text>
            <Text style={s.meta}>
              {ti("changeCounts", { added: accDiff.entries.filter((e) => e.changeKind === "added").length, updated: accDiff.entries.filter((e) => e.changeKind === "changed").length, removed: accDiff.removed.length })}
            </Text>
            {accDiff.removed.map((rem) => (
              <Text key={rem.id} style={s.removedLine} testID={`scheduled-acc-removed-${rem.id}`}>
                {ti("removedUpcoming", { name: rem.name })}
              </Text>
            ))}
          </MobileCard>
          <View style={{ gap: 10, marginTop: 10 }}>
            {accDiff.entries.map(({ card: a, changeKind, changes }) => (
              <MobileCard key={a.id} testID={`scheduled-acc-${a.id}`}>
                <View style={s.rowHead}>
                  <Text style={s.rowTitle}>{a.name}</Text>
                  <StatusBadge
                    label={ti(changeKind === "added" ? "added" : changeKind === "changed" ? "updated" : "unchanged")}
                    tone={changeKind === "added" ? "info" : changeKind === "changed" ? "warn" : "neutral"}
                  />
                </View>
                <Text style={s.body}>{a.description}</Text>
                {changes.map((line, i) => (
                  <Text key={i} style={s.scheduledNote}>{line}</Text>
                ))}
                {a.frequency ? <Text style={s.meta}>{`${t("frequency")}: ${a.frequency}`}</Text> : null}
                {a.settings.length > 0 ? <Text style={s.meta}>{`${t("settings")}: ${a.settings.join(", ")}`}</Text> : null}
                {a.contexts.length > 0 ? <Text style={s.meta}>{`${t("contexts")}: ${a.contexts.join(", ")}`}</Text> : null}
              </MobileCard>
            ))}
          </View>
        </View>
      ) : null}

      <Text style={s.sectionHead}>{t("measuresHeading")}</Text>
      {measures.length === 0 ? (
        <MobileState kind="empty" title={t("noMeasuresTitle")} reason={t("noMeasuresBody")} />
      ) : (
        <View style={{ gap: 10, marginBottom: SPACE.lg }}>
          {measures.map((m) => (
            <MeasureCard key={m.goalId} measure={m} learnerId={learnerId} onRecorded={r.reload} />
          ))}
        </View>
      )}

      <Text style={s.sectionHead}>{t("blockerHeading")}</Text>
      <Text style={s.sectionSub}>{t("blockerIntro")}</Text>
      {responsibilities.length === 0 ? (
        <Text style={s.meta}>{t("blockerNoDuties")}</Text>
      ) : (
        <BlockerForm
          responsibilities={responsibilities}
          caseManagerName={data.caseManager?.name ?? null}
          authorityUnverified={authorityUnverified}
          onRaised={r.reload}
        />
      )}
      {(data.blockers ?? []).map((b) => (
        <MobileCard key={b.id} style={{ marginTop: 10 }}>
          <Text style={s.rowTitle}>{t(`blockerState.${b.state}`)}</Text>
          <Text style={s.mono}>{b.id.slice(0, 8)}</Text>
          {b.response ? <Text style={s.body}>{b.response}</Text> : null}
        </MobileCard>
      ))}
    </View>
  );
}

/* ------------------------------ Acknowledge ------------------------------ */

function AcknowledgeBar({
  pending,
  scheduledVersion,
  authorityUnverified,
  onDone,
}: {
  pending: ResponsibilityWire[];
  scheduledVersion: ActiveVersionSummaryWire | null;
  authorityUnverified: boolean;
  onDone: () => void;
}) {
  const t = useTranslations("staffIep.implement.learner.acknowledge");
  const ti = useTranslations("mobileAccessAndIep");
  const errorText = useErrorText();
  const tReceipt = useTranslations("iep.canonical.receipt");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipts, setReceipts] = React.useState<{ id: string; at: string | null }[]>([]);

  if (pending.length === 0 && receipts.length === 0) return null;

  const hasUpcoming = pending.some((item) => item.appliesFromScheduledVersion === true);

  const acknowledgeAll = async () => {
    if (authorityUnverified) {
      setError(ti("ackAuthority"));
      return;
    }
    setBusy(true);
    setError(null);
    const done: { id: string; at: string | null }[] = [];
    for (const item of pending) {
      const res = await acknowledgeResponsibility(item.id);
      if (res.status === "success" && res.data) {
        done.push({ id: res.data.receipt.id, at: res.data.receipt.acknowledgedAt ?? res.data.receipt.at });
      } else {
        setError(errorText(res.error, t("failed")));
        break;
      }
    }
    setReceipts((prev) => [...prev, ...done]);
    setBusy(false);
    if (done.length === pending.length) onDone();
  };

  return (
    <MobileCard style={s.ackCard} testID="teacher-impl-ack-bar">
      <Text style={s.ackHead}>{pending.length > 0 ? t("heading", { count: pending.length }) : t("headingDone")}</Text>
      <Text style={s.ackStatement}>{t("statement")}</Text>
      {hasUpcoming ? (
        <Text style={s.scheduledNote} testID="teacher-impl-ack-upcoming-note">
          {scheduledVersion
            ? ti("earlyAckVersion", { version: scheduledVersion.versionNumber, date: fmtDate(scheduledVersion.effectiveStart) })
            : ti("earlyAck")}
        </Text>
      ) : null}
      {pending.map((item) => (
        <Text key={item.id} style={s.ackItem} testID={`ack-item-${item.id}`}>
          {`• ${item.subjectSummary}${item.classContext ? ` (${item.classContext})` : ""}${item.appliesFromScheduledVersion ? ti("upcomingDutySuffix") : ""}`}
        </Text>
      ))}
      {error ? <Text style={s.errorText} accessibilityRole="alert">{error}</Text> : null}
      {pending.length > 0 ? (
        <View style={{ marginTop: 10 }}>
          <MobileButton
            label={busy ? t("working") : t("cta")}
            onPress={() => void acknowledgeAll()}
            disabled={busy || authorityUnverified}
            testID="teacher-impl-ack-submit"
          />
        </View>
      ) : null}
      {receipts.map((rc) => (
        <Text key={rc.id} style={s.receipt} accessibilityRole="text">
          {`${t("receiptLabel")} ${fmtDate(rc.at)} · ${tReceipt("id")} ${rc.id.slice(0, 8)}`}
        </Text>
      ))}
    </MobileCard>
  );
}

/* --------------------------- Observation entry --------------------------- */

interface DraftObservation {
  date: string;
  time: string;
  setting: string;
  value: string;
  /** Collected from the teacher — never defaulted: independent and supported evidence are never merged. */
  channel: "independent" | "supported" | null;
  quality: "high" | "medium" | "low" | null;
  instrument: string;
  support: string;
  sourceEventId: string;
}

const CHANNELS = ["independent", "supported"] as const;
const QUALITIES = ["high", "medium", "low"] as const;

function MeasureCard({ measure, learnerId, onRecorded }: { measure: AssignedMeasureWire; learnerId: string; onRecorded: () => void }) {
  const t = useTranslations("staffIep.implement.learner.observation");
  const errorText = useErrorText();
  const tMeasure = useTranslations("staffIep.implement.learner");
  const tReceipt = useTranslations("iep.canonical.receipt");
  const [draft, setDraft] = React.useState<DraftObservation | null>(null);
  const [sending, setSending] = React.useState(false);
  const [unsent, setUnsent] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<{ id: string; at: string } | null>(null);
  const [review, setReview] = React.useState<string | null>(null);

  const start = () => {
    const now = new Date();
    setDraft({
      date: now.toISOString().slice(0, 10),
      time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
      setting: "classroom",
      value: "",
      channel: null,
      quality: null,
      instrument: "",
      support: "",
      // One stable client key per entry: a retry of the SAME draft re-sends
      // the same sourceEventId, so the server dedupes instead of duplicating.
      sourceEventId: `teacher-obs-${learnerId}-${measure.goalId}-${Date.now()}`,
    });
    setReceipt(null);
    setReview(null);
    setUnsent(null);
  };

  const save = async () => {
    if (!draft) return;
    const raw = Number(draft.value);
    if (!Number.isFinite(raw) || draft.value.trim() === "") {
      setUnsent(t("invalidValue"));
      return;
    }
    if (!draft.channel) { setUnsent(t("chooseChannel")); return; }
    if (!draft.quality) { setUnsent(t("chooseQuality")); return; }
    if (draft.instrument.trim() === "") { setUnsent(t("instrumentRequired")); return; }
    if (draft.channel === "supported" && draft.support.trim() === "") { setUnsent(t("supportRequired")); return; }
    setSending(true);
    setUnsent(null);
    const observedAt = new Date(`${draft.date}T${draft.time}:00`).toISOString();
    const res = await createObservation({
      learnerId,
      goalId: measure.goalId,
      measurementPlanId: measure.measurementPlan?.id ?? undefined,
      sourceKind: "probe",
      instrument: draft.instrument.trim(),
      observerRole: "classroom_teacher",
      setting: draft.setting,
      channel: draft.channel,
      value: { raw },
      quality: draft.quality,
      observedAt,
      sourceEventId: draft.sourceEventId,
      ...(draft.support.trim() ? { supportDetail: draft.support.trim() } : {}),
    } as never);
    setSending(false);
    if (res.status === "success" && res.data) {
      const obs = res.data.observations?.[0];
      // Only a persisted observation id is a receipt; unlinked evidence is
      // held for review and says so instead of claiming it was recorded.
      if (obs?.id) setReceipt({ id: obs.id, at: obs.observedAt ?? observedAt });
      else setReview(t("reviewRequired"));
      setDraft(null);
      onRecorded();
      return;
    }
    // Draft/offline honesty: the entry stays on this device and says so.
    setUnsent(errorText(res.error, t("notSent")));
  };

  return (
    <MobileCard>
      <Text style={s.rowTitle}>{measure.statement}</Text>
      <Text style={s.meta}>
        {measure.measurementPlan
          ? tMeasure("measureMeta", { cadence: `${measure.measurementPlan.cadencePerPeriod}×/${measure.measurementPlan.cadencePeriod}`, version: measure.measurementPlan.planVersion, unit: measure.measurementPlan.unit })
          : tMeasure("measureNoPlan")}
      </Text>
      <Text style={s.meta}>
        {measure.lastObservationByMe
          ? `${tMeasure("lastByMe", { value: measure.lastObservationByMe.valueRaw, date: fmtDate(measure.lastObservationByMe.observedAt) })}${measure.lastObservationByMe.corrected ? ` · ${tMeasure("corrected")}` : ""}`
          : tMeasure("noneByMe")}
      </Text>

      {receipt ? (
        <Text style={s.receipt} accessibilityRole="text" selectable>{`${t("receiptLabel")} ${fmtDate(receipt.at)} · ${tReceipt("id")} ${receipt.id}`}</Text>
      ) : null}
      {review ? <Text style={s.draftText} accessibilityRole="alert">{review}</Text> : null}

      {!draft ? (
        <View style={{ marginTop: 10 }}>
          <MobileButton label={t("cta")} onPress={start} />
        </View>
      ) : (
        <View style={{ marginTop: 10, gap: SPACE.sm }} accessibilityLabel={t("formLabel")}>
          <Text style={s.fieldLabel}>{t("value", { unit: measure.measurementPlan?.unit ?? "" })}</Text>
          <TextInput
            value={draft.value}
            onChangeText={(v) => setDraft({ ...draft, value: v })}
            keyboardType="decimal-pad"
            autoFocus
            editable={!sending}
            accessibilityLabel={t("value", { unit: measure.measurementPlan?.unit ?? "" })}
            style={s.input}
          />
          <Text style={s.fieldLabel}>{t("setting")}</Text>
          <ChipRow options={SETTINGS.map((k) => ({ key: k, label: t(`settings.${k}`) }))} value={draft.setting} onChange={(v) => setDraft({ ...draft, setting: v })} />
          <Text style={s.fieldLabel}>{t("channelLabel")}</Text>
          <ChipRow options={CHANNELS.map((k) => ({ key: k, label: t(`channel_${k}`) }))} value={draft.channel ?? ""} onChange={(v) => setDraft({ ...draft, channel: v as DraftObservation["channel"] })} />
          <Text style={s.fieldLabel}>{draft.channel === "supported" ? t("supportLabelRequired") : t("supportLabel")}</Text>
          <TextInput
            value={draft.support}
            onChangeText={(v) => setDraft({ ...draft, support: v })}
            multiline
            editable={!sending}
            accessibilityLabel={t("supportLabel")}
            style={s.inputMulti}
          />
          <IepWritingAssist
            learnerId={learnerId}
            purpose="classroom_observation"
            recipientLabel="IEP progress evidence record (classroom observation — teacher authored)"
            currentText={draft.support}
            onApplyText={(next) => setDraft((prev) => (prev ? { ...prev, support: next } : prev))}
            testIDPrefix="mobile-teacher-observation-assist"
          />
          <Text style={s.fieldLabel}>{t("instrumentLabel")}</Text>
          <TextInput
            value={draft.instrument}
            onChangeText={(v) => setDraft({ ...draft, instrument: v })}
            editable={!sending}
            accessibilityLabel={t("instrumentLabel")}
            style={s.input}
          />
          <Text style={s.fieldLabel}>{t("qualityLabel")}</Text>
          <ChipRow options={QUALITIES.map((k) => ({ key: k, label: t(`quality_${k}`) }))} value={draft.quality ?? ""} onChange={(v) => setDraft({ ...draft, quality: v as DraftObservation["quality"] })} />
          <Text style={s.meta}>{`${t("date")}: ${draft.date} · ${t("time")}: ${draft.time}`}</Text>
          {unsent ? <Text style={s.draftText} accessibilityRole="alert">{t("draftOnDevice", { reason: unsent })}</Text> : null}
          <View style={{ flexDirection: "row", gap: SPACE.sm, flexWrap: "wrap" }}>
            <MobileButton label={sending ? t("sending") : unsent ? t("retry") : t("save")} onPress={() => void save()} disabled={sending} />
            <MobileButton variant="outline" label={t("cancel")} onPress={() => { setDraft(null); setUnsent(null); }} />
          </View>
          <Text style={s.meta}>{t("correctionsNote")}</Text>
        </View>
      )}
    </MobileCard>
  );
}

/* --------------------------- Blocker escalation -------------------------- */

function BlockerForm({
  responsibilities,
  caseManagerName,
  authorityUnverified,
  onRaised,
}: {
  responsibilities: ResponsibilityWire[];
  caseManagerName: string | null;
  authorityUnverified: boolean;
  onRaised: () => void;
}) {
  const t = useTranslations("staffIep.implement.learner.blocker");
  const ti = useTranslations("mobileAccessAndIep");
  const errorText = useErrorText();
  const tReceipt = useTranslations("iep.canonical.receipt");
  const live = responsibilities.filter((x) => x.state !== "superseded" && x.state !== "reassigned");
  const [open, setOpen] = React.useState(false);
  const [responsibilityId, setResponsibilityId] = React.useState(live[0]?.id ?? "");
  const [reasonCode, setReasonCode] = React.useState<RaiseBlockerInput["reasonCode"]>("scheduling");
  const [urgency, setUrgency] = React.useState<RaiseBlockerInput["urgency"]>("this_week");
  const [contextCode, setContextCode] = React.useState<NonNullable<RaiseBlockerInput["contextCode"]>>("classroom");
  const [reason, setReason] = React.useState("");
  const [mitigation, setMitigation] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<{ id: string; at: string; statement: string } | null>(null);
  const idemKey = React.useRef(`blk-${Date.now()}`);

  if (live.length === 0) return null;

  const submit = async () => {
    if (authorityUnverified) {
      setError(ti("blockerAuthority"));
      return;
    }
    if (!reason.trim()) {
      setError(t("reasonRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    const res = await raiseImplementationBlocker(responsibilityId, {
      reasonCode,
      reason: reason.trim(),
      urgency,
      contextCode,
      ...(mitigation.trim() ? { temporaryMitigation: mitigation.trim() } : {}),
      idempotencyKey: idemKey.current,
    });
    setBusy(false);
    if (res.status === "success" && res.data) {
      setReceipt({ id: res.data.receipt.id, at: res.data.receipt.at, statement: res.data.receipt.statement });
      setOpen(false);
      setReason("");
      setMitigation("");
      idemKey.current = `blk-${Date.now()}`;
      onRaised();
      return;
    }
    setError(errorText(res.error, t("failed")));
  };

  return (
    <View style={{ gap: SPACE.sm }}>
      {receipt ? (
        <MobileCard style={s.successCard}>
          <Text style={s.body}>{caseManagerName ? t("confirmationNamed", { name: caseManagerName }) : receipt.statement}</Text>
          <Text style={s.receipt}>{`${t("receiptLabel")} ${fmtDate(receipt.at)} · ${tReceipt("id")} ${receipt.id.slice(0, 8)}`}</Text>
        </MobileCard>
      ) : null}
      {!open ? (
        <MobileButton variant="outline" label={t("trigger")} onPress={() => setOpen(true)} testID="teacher-impl-blocker-open" />
      ) : (
        <MobileCard style={{ gap: SPACE.sm }}>
          <Text style={s.fieldLabel}>{t("which")}</Text>
          <ChipRow
            options={live.map((x) => ({
              key: x.id,
              label: x.appliesFromScheduledVersion ? ti("upcomingDutyLabel", { subject: x.subjectSummary }) : x.subjectSummary,
            }))}
            value={responsibilityId}
            onChange={setResponsibilityId}
          />
          <Text style={s.fieldLabel}>{t("reasonCode")}</Text>
          <ChipRow options={REASON_CODES.map((k) => ({ key: k, label: t(`reasons.${k}`) }))} value={reasonCode} onChange={(v) => setReasonCode(v as RaiseBlockerInput["reasonCode"])} />
          <Text style={s.fieldLabel}>{t("urgency")}</Text>
          <ChipRow options={URGENCIES.map((k) => ({ key: k, label: t(`urgencies.${k}`) }))} value={urgency} onChange={(v) => setUrgency(v as RaiseBlockerInput["urgency"])} />
          <Text style={s.fieldLabel}>{t("context")}</Text>
          <ChipRow options={CONTEXTS.map((k) => ({ key: k, label: t(`contexts.${k}`) }))} value={contextCode} onChange={(v) => setContextCode(v as NonNullable<RaiseBlockerInput["contextCode"]>)} />
          <Text style={s.fieldLabel}>{t("reason")}</Text>
          <TextInput value={reason} onChangeText={setReason} multiline editable={!busy} accessibilityLabel={t("reason")} style={s.inputMulti} />
          <Text style={s.fieldLabel}>{t("mitigation")}</Text>
          <TextInput value={mitigation} onChangeText={setMitigation} multiline editable={!busy} accessibilityLabel={t("mitigation")} style={s.inputMulti} />
          {error ? <Text style={s.errorText} accessibilityRole="alert">{error}</Text> : null}
          <View style={{ flexDirection: "row", gap: SPACE.sm, flexWrap: "wrap" }}>
            <MobileButton
              label={busy ? t("sending") : t("submit")}
              onPress={() => void submit()}
              disabled={busy || authorityUnverified}
              testID="teacher-impl-blocker-submit"
            />
            <MobileButton variant="outline" label={t("cancel")} onPress={() => setOpen(false)} />
          </View>
        </MobileCard>
      )}
    </View>
  );
}

/* -------------------------------- Chips ---------------------------------- */

function ChipRow({ options, value, onChange }: { options: { key: string; label: string }[]; value: string; onChange: (key: string) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }} accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            style={[s.chip, selected ? s.chipOn : null]}
          >
            <Text style={[s.chipText, selected ? s.chipTextOn : null]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontFamily: FONT.adultRegular, fontSize: 14, color: C.muted, marginBottom: 6 },
  mono: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.slateMuted, marginBottom: 10 },
  sectionHead: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, marginTop: 14, marginBottom: SPACE.xs },
  sectionSub: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginBottom: SPACE.sm },
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, marginBottom: 6 },
  kpi: { flexGrow: 1, flexBasis: "45%", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: SPACE.md },
  kpiWarn: { borderColor: C.warnInk, backgroundColor: C.warnWash },
  kpiValue: { fontFamily: FONT.heading, fontSize: 22, color: C.ink },
  kpiLabel: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted },
  rowHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm },
  badgeGroup: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowTitle: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, flexShrink: 1 },
  rowSub: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.ink2, marginTop: 2 },
  lapsedSub: { fontFamily: FONT.adultBold, fontSize: 12, color: C.dangerInk, marginTop: 2 },
  lapsedBox: { borderWidth: 1, borderColor: C.dangerInk, backgroundColor: C.dangerWashWarm, borderRadius: RADIUS.md, padding: SPACE.md, marginBottom: SPACE.sm, gap: 4 },
  lapsedTitle: { fontFamily: FONT.adultBold, fontSize: 14, color: C.dangerInk },
  scheduledNote: { fontFamily: FONT.adultBold, fontSize: 12, color: C.infoInkSky, marginTop: 4 },
  scheduledCard: { backgroundColor: C.infoWashSky, borderColor: C.infoInkSky, marginBottom: SPACE.sm },
  scheduledTitle: { fontFamily: FONT.adultBold, fontSize: 14, color: C.infoInkSky },
  whatChangedCard: { backgroundColor: C.card, borderColor: C.infoInkSky },
  removedLine: { fontFamily: FONT.adultBold, fontSize: 12, color: C.dangerInk, marginTop: 4 },
  unverifiedCard: { backgroundColor: C.dangerWashWarm, borderColor: C.dangerInk, marginBottom: SPACE.sm },
  body: { fontFamily: FONT.adultRegular, fontSize: 14, color: C.ink2, marginTop: SPACE.xs, lineHeight: 18 },
  meta: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginTop: 2 },
  ackCard: { backgroundColor: C.warnWash, borderColor: C.warnInk, marginTop: 6, marginBottom: SPACE.xs },
  ackHead: { fontFamily: FONT.adultBold, fontSize: 14, color: C.warnInk },
  ackStatement: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.ink2, marginTop: SPACE.xs, lineHeight: 18 },
  ackItem: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.ink, marginTop: SPACE.xs },
  receipt: { fontFamily: FONT.adultBold, fontSize: 12, color: C.successInkDeep, marginTop: SPACE.sm },
  successCard: { backgroundColor: C.successWash, borderColor: C.successBorder },
  errorText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.dangerInk, marginTop: 6 },
  draftText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.warnInk },
  fieldLabel: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, marginTop: SPACE.xs },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, fontFamily: FONT.adultBold, fontSize: 18, color: C.ink, backgroundColor: C.card },
  inputMulti: { minHeight: 64, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, fontFamily: FONT.adultRegular, fontSize: 14, color: C.ink, backgroundColor: C.card, textAlignVertical: "top" },
  chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  chipText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2 },
  chipTextOn: { color: C.primary },
  backRow: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, marginBottom: SPACE.xs },
  backText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.slateMuted },
});
