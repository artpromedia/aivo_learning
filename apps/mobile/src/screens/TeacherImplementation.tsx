import * as React from "react";
import { StatusBadge } from "@mobile/components/mobile-staff-caregiver";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { PermissionDenied } from "@mobile/components/StateKit";
import { MobileCard, MobileButton, MobileState } from "@mobile/components/mobile-foundation";

import { Icon } from "@mobile/icons";
import { acknowledgeResponsibility, createObservation, getTeacherImplementation, getTeacherImplementationLearner, isCanonicalNotEnabled, raiseImplementationBlocker, type AssignedMeasureWire, type RaiseBlockerInput, type ResponsibilityWire, type TeacherImplementationInboxWire, type TeacherImplementationLearnerWire, type TeacherLearnerImplementationWire } from "@mobile/lib/api/iepCanonical";

/**
 * Classroom-teacher implementation surface (design handoff 2026-09, Surface
 * F, mobile 390; red-team P0-05 / P0-08). Native twin of the web
 * /teacher/implementation inbox (F1) and /teacher/implementation/[learnerId]
 * class-context view (F2), composed over the SAME canonical teacher
 * projection (iep-svc `GET /api/iep/teachers/me/implementation[/:id]`)
 * through the same `/api/iep-canonical/*` proxy the web reads use.
 *
 * What it renders: every rostered learner with an ACTIVE legal version, this
 * teacher's own responsibilities, accommodation cards, the measures assigned
 * to this teacher with a keypad-first quick entry (date/setting prefilled,
 * notes optional, three taps to save), the receipt-not-consent
 * acknowledgment, and the "I can't implement this" escalation.
 *
 * What it never renders: drafts, legal deliberation, or any authoring,
 * signing, transition, approval or activation control. They are absent, not
 * disabled, and the server denies them for this persona regardless.
 *
 * The learnerId is CONSUMED from the RouteIntent (params.learnerId) for deep
 * links; an in-app tap on an inbox row selects the same learner view.
 */

const DENIED_CODES = new Set(["IEP_CAPABILITY_REQUIRED", "IEP_SUPPORT_REASON_REQUIRED", "FORBIDDEN", "SVC_403"]);
const EMPTY_INBOX: TeacherImplementationInboxWire = { generatedAt: "", rosterLearnerCount: 0, learners: [] };
const SETTINGS = ["classroom", "small_group", "testing", "other"] as const;
const REASON_CODES: RaiseBlockerInput["reasonCode"][] = ["scheduling", "staffing", "materials", "training", "conflict", "safety", "other"];
const URGENCIES: RaiseBlockerInput["urgency"][] = ["today", "this_week", "next_review"];
const CONTEXTS: NonNullable<RaiseBlockerInput["contextCode"]>[] = ["classroom", "testing", "transition", "related_service", "other"];

const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString() : "");
const isPending = (r: ResponsibilityWire) => !r.acknowledgedAt && r.state !== "superseded" && r.state !== "reassigned";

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

  return (
    <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      <Text style={s.title}>{t("title")}</Text>
      {r.status === "loading" ? <MobileState kind="loading" /> : null}
      {r.status === "error" ? (
        isCanonicalNotEnabled(r.error) ? (
          <MobileState kind="unavailable" title={tNotEnabled("title")} reason={tNotEnabled("body")} />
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
            const newest = pending.map((x) => x.assignedAt).sort().at(-1) ?? null;
            return (
              <React.Fragment key={l.learnerId}>
                {pending.length > 0 ? (
                  <Pressable onPress={() => onOpen(l)} accessibilityRole="button" accessibilityLabel={t("item.acknowledge.cta")}>
                    <MobileCard>
                      <View style={s.rowHead}>
                        <Text style={s.rowTitle}>{t("item.acknowledge.title", { count: pending.length, name })}</Text>
                        <StatusBadge label={t("item.acknowledge.pill")} tone="warn" />
                      </View>
                      <Text style={s.rowSub}>{t("item.acknowledge.detail", { version: l.activeVersion.versionNumber, date: fmtDate(newest) })}</Text>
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
        {learners.map((l) => (
          <Pressable key={l.learnerId} onPress={() => onOpen(l)} accessibilityRole="button" accessibilityLabel={t("learnerCard.open")}>
            <MobileCard>
              <View style={s.rowHead}>
                <Text style={s.rowTitle}>{l.learnerName ?? tName("nameUnavailable")}</Text>
                <Icon name="chevron" size={15} color={C.slateMuted} />
              </View>
              <Text style={s.rowSub}>{t("learnerCard.version", { version: l.activeVersion.versionNumber, date: fmtDate(l.activeVersion.effectiveStart) })}</Text>
              <Text style={s.rowSub}>{t("learnerCard.summary", { accommodations: l.accommodationCount, measures: l.assignedMeasureCount })}</Text>
            </MobileCard>
          </Pressable>
        ))}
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
  const tName = useTranslations("iep.canonical");
  const tNotEnabled = useTranslations("iep.canonical.notEnabled");
  const r = useData<TeacherLearnerImplementationWire | null>(() => getTeacherImplementationLearner(learnerId), [learnerId], null);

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
  if (data.state !== "active" || !data.activeVersion) {
    return (
      <View>
        {back}
        <Text style={s.title}>{name}</Text>
        <MobileState kind="empty" title={t("noActiveTitle")} reason={t("noActiveBody")} />
      </View>
    );
  }

  const version = data.activeVersion;
  const responsibilities = data.responsibilities ?? [];
  const pending = responsibilities.filter(isPending);
  const accommodations = data.accommodations ?? [];
  const measures = data.measures ?? [];

  return (
    <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      {back}
      <Text style={s.title}>{name}</Text>
      <Text style={s.sub}>
        {t("versionLine", { version: version.versionNumber, date: fmtDate(version.effectiveStart) })}
        {data.caseManager ? ` · ${t("caseManager", { name: data.caseManager.name ?? data.caseManager.personId.slice(0, 8) })}` : ""}
      </Text>
      <Text style={s.mono}>{t("contentHash", { hash: version.contentHash8 })}</Text>

      <AcknowledgeBar pending={pending} onDone={r.reload} />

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
        <BlockerForm responsibilities={responsibilities} caseManagerName={data.caseManager?.name ?? null} onRaised={r.reload} />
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

function AcknowledgeBar({ pending, onDone }: { pending: ResponsibilityWire[]; onDone: () => void }) {
  const t = useTranslations("staffIep.implement.learner.acknowledge");
  const errorText = useErrorText();
  const tReceipt = useTranslations("iep.canonical.receipt");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipts, setReceipts] = React.useState<{ id: string; at: string | null }[]>([]);

  if (pending.length === 0 && receipts.length === 0) return null;

  const acknowledgeAll = async () => {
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
    <MobileCard style={s.ackCard}>
      <Text style={s.ackHead}>{pending.length > 0 ? t("heading", { count: pending.length }) : t("headingDone")}</Text>
      <Text style={s.ackStatement}>{t("statement")}</Text>
      {pending.map((item) => (
        <Text key={item.id} style={s.ackItem}>{`• ${item.subjectSummary}${item.classContext ? ` (${item.classContext})` : ""}`}</Text>
      ))}
      {error ? <Text style={s.errorText} accessibilityRole="alert">{error}</Text> : null}
      {pending.length > 0 ? (
        <View style={{ marginTop: 10 }}>
          <MobileButton label={busy ? t("working") : t("cta")} onPress={() => void acknowledgeAll()} disabled={busy} />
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
      instrument: measure.measurementPlan ? `plan-v${measure.measurementPlan.planVersion}` : "",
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

function BlockerForm({ responsibilities, caseManagerName, onRaised }: { responsibilities: ResponsibilityWire[]; caseManagerName: string | null; onRaised: () => void }) {
  const t = useTranslations("staffIep.implement.learner.blocker");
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
        <MobileButton variant="outline" label={t("trigger")} onPress={() => setOpen(true)} />
      ) : (
        <MobileCard style={{ gap: SPACE.sm }}>
          <Text style={s.fieldLabel}>{t("which")}</Text>
          <ChipRow options={live.map((x) => ({ key: x.id, label: x.subjectSummary }))} value={responsibilityId} onChange={setResponsibilityId} />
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
            <MobileButton label={busy ? t("sending") : t("submit")} onPress={() => void submit()} disabled={busy} />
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
  rowTitle: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, flexShrink: 1 },
  rowSub: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.ink2, marginTop: 2 },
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
