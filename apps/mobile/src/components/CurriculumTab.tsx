import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { CurriculumHub, CurriculumHubSubject, CurriculumRequest } from "@mobile/shared";
import type { ResolvedEducationContextWire } from "@/lib/api";
import { useData } from "@mobile/useData";
import { HolidayPlanCard } from "@mobile/components/HolidayPlanCard";
import { HolidayAssistantSection } from "@mobile/components/HolidayAssistantSection";
import { useTranslations } from "@mobile/i18n";
import { CurriculumEffectiveSources } from "@mobile/components/CurriculumEffectiveSources";
import { CurriculumWeeklyPlans } from "@mobile/components/CurriculumWeeklyPlans";
// The SAME display boundary the web Curriculum hub uses — one set of typed
// code→message mappings, so the two surfaces cannot drift into disagreeing
// about what a backend status means.
import {
  changeTypeDisplay,
  degradationReasonDisplay,
  requestStatusDisplay,
  sourceStatusDisplay,
  sourceTypeDisplay,
  versionStatusDisplay,
} from "@/lib/curriculum/display";
import { DataState, EmptyState, FieldError, RateLimited } from "@mobile/components/StateKit";
import { Card, GradientButton } from "@mobile/components/ui";

/**
 * Parent Curriculum hub tab (GEN-ED Curriculum Alignment, ADR 0013) — mobile
 * parity with web /parent/learners/[learnerId]/curriculum. Same composite
 * family-svc read (api.getCurriculumHub) + the request lifecycle list
 * (api.listCurriculumRequests). Every state string is computed server-side
 * from persisted conditions; this tab never invents a "connected" claim, and
 * STANDARDS_ALIGNED always carries the pacing disclaimer (design invariant).
 * All copy comes from the SAME parent.curriculum.* catalog keys as web.
 */

/** 10-state truth model → dot+text chip styling (never color-only). */
const STATE_STYLE: Record<string, { bg: string; ink: string; dot: string }> = {
  DISTRICT_CONNECTED: { bg: C.successWash, ink: C.successInkDeep, dot: C.successAccent },
  CLASSROOM_CONNECTED: { bg: C.tealWash, ink: C.teal, dot: C.tealDot },
  STANDARDS_ALIGNED: { bg: C.infoWash, ink: C.infoInk, dot: C.infoAccent },
  TEACHER_REQUESTED: { bg: C.warnWash, ink: C.warnInk, dot: C.warnAccent },
  TEACHER_WORKING: { bg: C.warnWash, ink: C.warnInk, dot: C.warnAccent },
  NEEDS_REVIEW: { bg: C.warnWash, ink: C.warnInk, dot: C.warnAccent },
  SCHEDULED: { bg: C.primaryWash, ink: C.primary, dot: C.primary },
  STALE_OR_EXPIRED: { bg: C.dangerWash, ink: C.dangerInk, dot: C.dangerAccent },
  NO_MATCH: { bg: C.slateSurface, ink: C.slateInk2, dot: C.slateMuted },
  FALLBACK: { bg: C.slateSurface, ink: C.slateInk2, dot: C.slateMuted },
};
const NEUTRAL_STYLE = { bg: C.slateSurface, ink: C.slateInk2, dot: C.slateMuted };

/** Canonical subject key → parent.adaptationExplainability label key (web useSubjectLabel parity). */
const SUBJECT_LABEL_KEY: Record<string, string> = {
  math: "subjectMath",
  reading: "subjectReading",
  writing: "subjectWriting",
  science: "subjectScience",
  social_studies: "subjectSocialStudies",
  "social-studies": "subjectSocialStudies",
  coding: "subjectCoding",
  geography: "subjectGeography",
  music: "subjectMusic",
  art: "subjectArt",
  speech: "subjectSpeech",
};

const OPEN_REQUEST_STATUSES: ReadonlySet<string> = new Set([
  "SENT", "DELIVERED", "ACCEPTED", "IN_PROGRESS", "NEEDS_REVIEW",
]);


const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fmtDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

function StateBadge({ state, label }: { state: string; label: string }) {
  const st = STATE_STYLE[state] ?? NEUTRAL_STYLE;
  return (
    <View style={[s.badge, { backgroundColor: st.bg }]} accessibilityRole="text">
      <View style={[s.badgeDot, { backgroundColor: st.dot }]} />
      <Text style={[s.badgeText, { color: st.ink }]}>{label}</Text>
    </View>
  );
}

export function CurriculumTab({ learnerId, name }: { learnerId: string; name: string }) {
  const t = useTranslations("parent.curriculum");
  const ts = useTranslations("parent.adaptationExplainability");
  const tc = useTranslations("common");
  const tm = useTranslations("mobile.pages.learnerDetail");

  const hub = useData<CurriculumHub | null>(() => api.getCurriculumHub(learnerId), [learnerId], null);
  const requests = useData<CurriculumRequest[]>(() => api.listCurriculumRequests(learnerId), [learnerId], []);
  // CTX: the SAME canonical resolved-context read the web hub performs
  // (family-svc education-context). Renders the finish-setup note when facts
  // are missing; the editor itself is a web write flow (honest hint below).
  const eduCtx = useData<ResolvedEducationContextWire | null>(
    () => api.getEducationContext(learnerId),
    [learnerId],
    null,
  );
  const tEduFacts = useTranslations("assistant.shared.educationContext.facts");
  const EDU_FACTS: ReadonlySet<string> = React.useMemo(
    () =>
      new Set([
        "schooling_mode", "affiliation", "subject_sources",
        "academic_year", "curriculum_framework", "schedule_rhythm",
      ]),
    [],
  );

  const [banner, setBanner] = React.useState<{ text: string; warn?: boolean } | null>(null);
  const [rowBusy, setRowBusy] = React.useState<string | null>(null);
  /** Two-tap cancel confirmation (mobile pattern — mirrors web's ConfirmDialog). */
  const [cancelTarget, setCancelTarget] = React.useState<string | null>(null);
  const [composerSubject, setComposerSubject] = React.useState<string | null>(null);
  // 5d/5e: the weekly-plan section opens itself only when a plan is waiting
  // on the adult (null = no explicit choice yet); a write there re-reads
  // the "this week" cards so they show the server's resolved view again.
  const [weeklyOpen, setWeeklyOpen] = React.useState<boolean | null>(null);
  const [weeklyAddSubject, setWeeklyAddSubject] = React.useState<string | null>(null);
  const reloadEffectiveSources = React.useRef<(() => void) | null>(null);

  const subjectLabel = (subject: string) => {
    const key = SUBJECT_LABEL_KEY[subject];
    return key ? ts(key) : subject.replace(/_/g, " ");
  };

  const reloadAll = () => {
    hub.reload();
    requests.reload();
  };

  const resend = async (requestId: string) => {
    if (rowBusy) return;
    setRowBusy(requestId);
    const res = await api.resendCurriculumRequest(requestId);
    setRowBusy(null);
    if (res.status === "success" && res.data?.request) {
      if (res.data.emailDelivery?.status === "failed") {
        // Saved but not delivered — never claim the email went out.
        setBanner({ text: t("composer.deliveryFailed"), warn: true });
      } else {
        setBanner({ text: t("requestResentToast", { date: fmtDate(res.data.request.expiresAt) }) });
      }
      reloadAll();
    } else {
      setBanner({ text: tc("states.errorToast"), warn: true });
    }
  };

  const cancel = async (requestId: string) => {
    if (rowBusy) return;
    setRowBusy(requestId);
    const res = await api.cancelCurriculumRequest(requestId);
    setRowBusy(null);
    setCancelTarget(null);
    if (res.status === "success" && res.data) {
      setBanner({ text: t("requestCancelledToast") });
      reloadAll();
    } else {
      setBanner({ text: tc("states.errorToast"), warn: true });
    }
  };

  return (
    <DataState<CurriculumHub | null> r={hub} isEmpty={(d) => !d}>
      {(data) => {
        const aff = data!.affiliation;
        const readOnly = data!.readOnly;
        const requestRows = requests.data ?? [];
        const anyResolverDown = data!.subjects.some((row) => row.resolverUnavailable);
        const noSchool = !aff.confirmed && !aff.schoolingMode && !aff.districtName && !aff.externalSchool;
        const showEmpty = noSchool && requestRows.length === 0;
        const fullRequestFor = (id: string | undefined | null) =>
          id ? requestRows.find((r) => r.id === id) ?? null : null;
        const orphanRequests = requestRows.filter(
          (r) => OPEN_REQUEST_STATUSES.has(r.status) && !data!.subjects.some((row) => row.request?.id === r.id),
        );
        const schoolName =
          aff.districtName ||
          (typeof (aff.externalSchool as Record<string, unknown> | null)?.name === "string"
            ? ((aff.externalSchool as Record<string, unknown>).name as string)
            : null);

        const effectiveSources = (
          <CurriculumEffectiveSources
            learnerId={learnerId}
            name={name}
            hubReadOnly={readOnly}
            subjectLabel={subjectLabel}
            reloadRef={reloadEffectiveSources}
            onAddPlan={(subject) => {
              setWeeklyAddSubject(subject);
              setWeeklyOpen(true);
            }}
            onReviewPlans={() => setWeeklyOpen(true)}
          />
        );
        const weeklyPlans = (
          <CurriculumWeeklyPlans
            learnerId={learnerId}
            name={name}
            hubReadOnly={readOnly}
            subjects={data!.subjects.map((row) => row.subject)}
            subjectLabel={subjectLabel}
            open={weeklyOpen}
            onOpenChange={setWeeklyOpen}
            addSubject={weeklyAddSubject}
            onAddSubjectChange={setWeeklyAddSubject}
            onChanged={() => reloadEffectiveSources.current?.()}
          />
        );

        if (showEmpty) {
          return (
            <View style={{ gap: 14 }}>
              <EmptyState title={t("empty.title")} body={t("empty.body", { name })} />
              {/* The school-connection form is a web-only write flow — say so
                  honestly instead of a dead CTA. */}
              <Text style={s.hint}>{tm("curriculumConnectHint")}</Text>
              {readOnly ? <Text style={s.hint}>{t("readOnly", { name })}</Text> : null}
              {/* 5d/5e: a family with no school connection is exactly who
                  teaches from a weekly plan — the server-resolved view and
                  the plans still render here. */}
              {effectiveSources}
              {weeklyPlans}
            </View>
          );
        }

        return (
          <View style={{ gap: 14 }}>
            {/* Syllabus-sync S4/S5: the live holiday plan (absent when the
                flag is off, no plan exists, or the read fails — calm hub). */}
            <HolidayPlanCard learnerId={learnerId} />
            {/* Planning assistant (WS14): collapsed opt-in entry; a 409
                feature_disabled answer renders the labeled disabled state. */}
            <HolidayAssistantSection learnerId={learnerId} />
            {banner ? (
              <View style={[s.banner, banner.warn && s.bannerWarn]} accessibilityLiveRegion="polite">
                <Text style={[s.bannerText, banner.warn && s.bannerWarnText]}>{banner.text}</Text>
              </View>
            ) : null}

            {/* honest degradation banner: resolver unreachable → stale status */}
            {anyResolverDown ? (
              <View style={[s.banner, s.bannerWarn]} accessibilityRole="alert">
                <Text style={[s.bannerText, s.bannerWarnText]}>{t("resolverDown")}</Text>
              </View>
            ) : null}
            {readOnly ? <Text style={s.hint}>{t("readOnly", { name })}</Text> : null}

            {/* ---- CTX finish-setup note (web context-setup-card parity):
                    ONLY the missing facts, never a re-ask of confirmed ones.
                    The canonical editor is a web write flow — the hint says
                    so honestly instead of a dead CTA. ---- */}
            {!readOnly && eduCtx.data && !eduCtx.data.complete ? (
              <View style={[s.banner, s.bannerWarn]} accessibilityRole="text" testID="context-setup-card">
                <Text style={[s.bannerText, s.bannerWarnText, { fontFamily: FONT.adultBold }]}>
                  {t("contextSetup.title")}
                </Text>
                <Text style={[s.bannerText, s.bannerWarnText]}>
                  {t("contextSetup.body", {
                    facts: eduCtx.data.missing
                      .map((f) => (EDU_FACTS.has(f) ? tEduFacts(f) : f.replace(/_/g, " ")))
                      .join(", "),
                  })}
                </Text>
                <Text style={s.hint}>{tm("curriculumChangeSchoolHint")}</Text>
              </View>
            ) : null}

            {/* ---- affiliation header ---- */}
            <Card>
              <Text style={s.cardHead}>{t("title")}</Text>
              <Text style={s.cardSub}>{t("subtitle", { name })}</Text>
              <View style={s.affRow}>
                <Text style={s.affSchool} numberOfLines={2}>{schoolName ?? "—"}</Text>
                {aff.academicYear ? <Text style={s.affYear}>{aff.academicYear}</Text> : null}
              </View>
              <View style={{ marginTop: 8, alignSelf: "flex-start" }}>
                {aff.confirmed && aff.parentConfirmedAt ? (
                  <StateBadge state="DISTRICT_CONNECTED" label={t("verifiedLabel", { date: fmtDate(aff.parentConfirmedAt) })} />
                ) : (
                  <StateBadge state="NO_MATCH" label={t("notVerified")} />
                )}
              </View>
              {!readOnly ? <Text style={s.hint}>{tm("curriculumChangeSchoolHint")}</Text> : null}
            </Card>

            {/* ---- per-subject truth rows ---- */}
            {/* ---- 5d: this week per subject (server-resolved effective sources) ---- */}
            {effectiveSources}

            {data!.subjects.map((row) => (
              <SubjectCard
                key={row.subject}
                row={row}
                label={subjectLabel(row.subject)}
                learnerName={name}
                districtName={aff.districtName}
                fullRequest={fullRequestFor(row.request?.id)}
                readOnly={readOnly}
                rowBusy={rowBusy}
                cancelTarget={cancelTarget}
                onResend={resend}
                onCancelArm={setCancelTarget}
                onCancel={cancel}
                onCompose={() => setComposerSubject(row.subject)}
              />
            ))}

            {/* ---- 5e: weekly plans (recovery, conflict, read-only facts) ---- */}
            {weeklyPlans}

            {/* Open requests that no longer map to a hub subject row — still
                surfaced so nothing silently disappears (web parity). */}
            {orphanRequests.map((r) => (
              <Card key={r.id}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Text style={s.subjName}>{subjectLabel(r.subject)}</Text>
                  <StateBadge
                    state="TEACHER_REQUESTED"
                    label={
                      requestStatusDisplay(r.status).known
                        ? t(requestStatusDisplay(r.status).messageKey!)
                        : t("requestStatus.unknown")
                    }
                  />
                </View>
                {r.expiresAt ? <Text style={s.metaLine}>{t("requestExpires", { date: fmtDate(r.expiresAt) })}</Text> : null}
              </Card>
            ))}

            {/* ---- request composer ---- */}
            {!readOnly ? (
              composerSubject ? (
                <Composer
                  learnerId={learnerId}
                  name={name}
                  subjects={data!.subjects.map((row) => row.subject)}
                  initialSubject={composerSubject}
                  academicYear={aff.academicYear}
                  subjectLabel={subjectLabel}
                  onClose={() => setComposerSubject(null)}
                  onDone={(text, warn) => {
                    setComposerSubject(null);
                    setBanner({ text, warn });
                    reloadAll();
                  }}
                />
              ) : (
                <GradientButton label={t("requestCta")} onPress={() => setComposerSubject(data!.subjects[0]?.subject ?? "math")} />
              )
            ) : null}

            {/* ---- curriculum version history ---- */}
            {data!.versions.length > 0 ? (
              <Card>
                <Text style={s.cardHead}>{t("history")}</Text>
                {data!.versions.map((v, i) => (
                  <View key={v.id} style={[s.histRow, i > 0 && s.divider]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <Text style={s.histTitle}>{v.title}</Text>
                      <Text style={s.metaLine} accessibilityLabel={undefined}>
                        {subjectLabel(v.subject)} · {t("versionLabel", { number: v.versionNumber })} ·{" "}
                        {versionStatusDisplay(v.status).known
                          ? t(versionStatusDisplay(v.status).messageKey!)
                          : t("versionStatus.unknown")}
                      </Text>
                    </View>
                    {v.publishedAt ? <Text style={s.metaLine}>{fmtDate(v.publishedAt)}</Text> : null}
                    {v.changeSummary ? <Text style={s.objText}>{v.changeSummary}</Text> : null}
                  </View>
                ))}
              </Card>
            ) : null}

            {/* ---- school changes (affiliation history) ---- */}
            {data!.affiliationHistory.length > 0 ? (
              <Card>
                <Text style={s.cardHead}>{t("affiliationHistory")}</Text>
                {data!.affiliationHistory.map((h, i) => (
                  <View key={h.id} style={[s.histRow, i > 0 && s.divider]}>
                    <Text style={s.histTitle}>
                      {changeTypeDisplay(h.changeType).known
                        ? t(changeTypeDisplay(h.changeType).messageKey!)
                        : t("changeType.unknown")}
                    </Text>
                    <Text style={s.metaLine}>{fmtDate(h.at)}</Text>
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        );
      }}
    </DataState>
  );
}

function SubjectCard({
  row,
  label,
  learnerName,
  districtName,
  fullRequest,
  readOnly,
  rowBusy,
  cancelTarget,
  onResend,
  onCancelArm,
  onCancel,
  onCompose,
}: {
  row: CurriculumHubSubject;
  label: string;
  /** The learner's first name — degradation copy is written about a person. */
  learnerName: string;
  districtName: string | null;
  fullRequest: CurriculumRequest | null;
  readOnly: boolean;
  rowBusy: string | null;
  cancelTarget: string | null;
  onResend: (id: string) => void;
  onCancelArm: (id: string | null) => void;
  onCancel: (id: string) => void;
  onCompose: () => void;
}) {
  const t = useTranslations("parent.curriculum");
  const teacherName = row.request?.teacherEmail ?? row.source?.authority ?? null;
  const upcomingDate = row.upcoming[0]?.effectiveFrom ?? null;
  const known = Object.prototype.hasOwnProperty.call(STATE_STYLE, row.state);
  // An unrecognised server state is reported AS unrecognised, in the reader's
  // language. It used to render verbatim, so a state this build does not know
  // about put a raw enum in a parent's badge — web parity, same fix.
  const stateLabel = known
    ? t(`states.${row.state}`, {
        district: districtName ?? row.source?.authority ?? "—",
        teacherOrClass: teacherName ?? "—",
        framework: row.framework ?? "—",
        teacher: teacherName ?? "—",
        date: upcomingDate ? fmtDate(upcomingDate) : "—",
      })
    : t("states.unknown");
  const sourceType = sourceTypeDisplay(row.source?.type);
  const sourceStatus = sourceStatusDisplay(row.source?.status);
  const busy = row.request != null && rowBusy === row.request.id;
  const request = row.request;

  return (
    <Card>
      <Text style={s.subjName}>{label}</Text>
      <View style={{ marginTop: 8, alignSelf: "flex-start" }}>
        <StateBadge state={row.state} label={stateLabel} />
      </View>
      {/* Design invariant: a standards match must never read as a school connection. */}
      {row.state === "STANDARDS_ALIGNED" ? (
        <Text style={s.disclaimer}>{t("states.STANDARDS_ALIGNED_disclaimer")}</Text>
      ) : null}
      {row.degradationReason ? (
        <Text style={s.metaLine}>
          {degradationReasonDisplay(row.degradationReason).known
            ? t(degradationReasonDisplay(row.degradationReason).messageKey!, { name: learnerName })
            : t("degradationReason.unknown")}
        </Text>
      ) : null}
      {upcomingDate && row.state !== "SCHEDULED" ? (
        <Text style={s.upcoming}>{t("upcoming", { date: fmtDate(upcomingDate) })}</Text>
      ) : null}

      {row.nowLearning?.unit ? (
        <View style={{ marginTop: 10 }}>
          <Text style={s.sectionLabel}>{t("nowLearning")}</Text>
          <Text style={s.unitTitle}>{row.nowLearning.unit}</Text>
          {row.nowLearning.objectives.slice(0, 3).map((o) => (
            <Text key={o.id} style={s.objText}>• {o.text}</Text>
          ))}
        </View>
      ) : null}

      <View style={{ marginTop: 10 }}>
        <Text style={s.sectionLabel}>{t("sourceLabel")}</Text>
        <Text style={s.sourceText}>
          {row.source
            ? sourceType.known
              ? t(sourceType.messageKey!)
              : t("sources.unknown")
            : "—"}
          {row.source?.status
            ? ` · ${sourceStatus.known ? t(sourceStatus.messageKey!) : t("sourceStatus.unknown")}`
            : ""}
        </Text>
      </View>

      {request ? (
        <View style={s.requestBox}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <StateBadge
              state="TEACHER_REQUESTED"
              label={(() => {
                const status = requestStatusDisplay(fullRequest?.status ?? request.status);
                return status.known ? t(status.messageKey!) : t("requestStatus.unknown");
              })()}
            />
            {request.expiresAt ? (
              <Text style={s.metaLine}>{t("requestExpires", { date: fmtDate(request.expiresAt) })}</Text>
            ) : null}
          </View>
          {!readOnly ? (
            <View style={{ flexDirection: "row", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => onResend(request.id)}
                style={[s.smallBtn, busy && s.btnDisabled]}
              >
                <Text style={s.smallBtnText}>{t("resendRequest")}</Text>
              </Pressable>
              {cancelTarget === request.id ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => onCancel(request.id)}
                  style={[s.smallBtn, s.smallBtnDanger, busy && s.btnDisabled]}
                >
                  <Text style={s.smallBtnDangerText}>{t("cancelRequest")}</Text>
                </Pressable>
              ) : (
                <Pressable accessibilityRole="button" onPress={() => onCancelArm(request.id)} style={s.smallBtnGhost}>
                  <Text style={s.smallBtnGhostText}>{t("cancelRequest")}</Text>
                </Pressable>
              )}
            </View>
          ) : null}
        </View>
      ) : !readOnly ? (
        <Pressable accessibilityRole="button" onPress={onCompose} style={{ marginTop: 10 }}>
          <Text style={s.linkText}>{t("requestCta")}</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

/** "Ask a teacher for the class plan" — inline composer (web modal parity).
 *  Honesty rules mirrored: success only claims what persisted; a saved-but-
 *  undelivered request shows the delivery warning instead of celebrating. */
function Composer({
  learnerId,
  name,
  subjects,
  initialSubject,
  academicYear,
  subjectLabel,
  onClose,
  onDone,
}: {
  learnerId: string;
  name: string;
  subjects: string[];
  initialSubject: string;
  academicYear: string | null;
  subjectLabel: (subject: string) => string;
  onClose: () => void;
  onDone: (bannerText: string, warn?: boolean) => void;
}) {
  const t = useTranslations("parent.curriculum");
  const tc = useTranslations("common");
  const [subject, setSubject] = React.useState(initialSubject);
  const [email, setEmail] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<null | "generic" | "seatLimit" | "rateLimited">(null);

  const targetEmail = email.trim().toLowerCase();
  const canSend = !!subject && EMAIL_RE.test(targetEmail) && !sending;

  const submit = async () => {
    if (!canSend) return;
    setSending(true);
    setError(null);
    const res = await api.createCurriculumRequest(learnerId, {
      subject,
      teacherEmail: targetEmail,
      ...(academicYear ? { academicYear } : {}),
      ...(message.trim() ? { message: message.trim() } : {}),
    });
    setSending(false);
    if (res.status === "success" && res.data?.request) {
      if (res.data.emailDelivery?.status === "failed") {
        // Persisted, but the email did NOT go out — warn, never celebrate.
        onDone(t("composer.deliveryFailed"), true);
        return;
      }
      if (res.data.idempotent) {
        onDone(t("composer.duplicate"));
        return;
      }
      onDone(
        t("requestSentToast", {
          teacher: res.data.request.teacherEmail ?? targetEmail,
          date: fmtDate(res.data.request.expiresAt),
        }),
      );
      return;
    }
    const code = res.status === "error" ? res.error?.code : null;
    const details = res.status === "error" ? res.error?.details : undefined;
    if (code === "SVC_409" && details && "entitlement" in details) setError("seatLimit");
    else if (code === "SVC_429") setError("rateLimited");
    else setError("generic");
  };

  return (
    <Card>
      <Text style={s.cardHead}>{t("composer.title")}</Text>
      <Text style={s.cardSub}>{t("composer.subtitle", { name })}</Text>

      <Text style={s.fieldLabel}>{t("composer.subjectLabel")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {subjects.map((sub) => (
          <Pressable
            key={sub}
            accessibilityRole="button"
            accessibilityState={{ selected: subject === sub }}
            onPress={() => setSubject(sub)}
            style={[s.chip, subject === sub && s.chipActive]}
          >
            <Text style={[s.chipText, subject === sub && s.chipTextActive]}>{subjectLabel(sub)}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={s.fieldLabel}>{t("composer.emailLabel")}</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        editable={!sending}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholderTextColor={C.muted}
        style={s.input}
      />

      <Text style={s.fieldLabel}>{t("composer.messageLabel")}</Text>
      <TextInput
        value={message}
        onChangeText={setMessage}
        editable={!sending}
        multiline
        placeholder={t("composer.messagePlaceholder")}
        placeholderTextColor={C.muted}
        style={[s.input, s.multiline]}
      />

      {/* Seat-limit / rate-limit / generic failures — surfaced honestly. */}
      {error === "seatLimit" ? (
        <View style={[s.banner, s.bannerWarn, { marginTop: 12 }]} accessibilityRole="alert">
          <Text style={[s.bannerText, s.bannerWarnText]}>{t("composer.seatLimit")}</Text>
        </View>
      ) : null}
      {error === "rateLimited" ? <View style={{ marginTop: 12 }}><RateLimited seconds={60} /></View> : null}
      {error === "generic" ? <FieldError>{tc("states.errorBody")}</FieldError> : null}

      <View style={{ marginTop: 14, opacity: canSend ? 1 : 0.5 }}>
        <GradientButton label={sending ? tc("states.loading") : t("composer.send")} onPress={submit} />
      </View>
      <Pressable accessibilityRole="button" onPress={onClose} disabled={sending}>
        <Text style={s.cancelLink}>{tc("actions.cancel")}</Text>
      </Pressable>
    </Card>
  );
}

const s = StyleSheet.create({
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink, marginBottom: 4 },
  cardSub: { fontSize: 13, color: C.muted, marginBottom: 6, lineHeight: 19, fontFamily: FONT.adultRegular },
  hint: { fontSize: 12.5, color: C.muted, lineHeight: 18, fontFamily: FONT.adultRegular, marginTop: 8 },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11 },
  bannerText: { color: C.successInkDeep, fontFamily: FONT.adultBold, fontSize: 13, lineHeight: 18 },
  bannerWarn: { backgroundColor: C.warnWash, borderColor: C.warnBorderSand },
  bannerWarnText: { color: C.warnInk },
  affRow: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 4 },
  affSchool: { fontFamily: FONT.adultExtraBold, fontSize: 15, color: C.ink, flexShrink: 1 },
  affYear: { fontFamily: FONT.adultBold, fontSize: 13, color: C.muted },
  badge: { flexDirection: "row", alignItems: "center", gap: 7, borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 6, alignSelf: "flex-start" },
  badgeDot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontFamily: FONT.adultExtraBold, fontSize: 12, flexShrink: 1 },
  subjName: { fontFamily: FONT.adultExtraBold, fontSize: 15, color: C.ink },
  disclaimer: { fontSize: 12, color: C.muted, marginTop: 6, fontFamily: FONT.adult },
  metaLine: { fontSize: 12, color: C.muted, marginTop: 6, fontFamily: FONT.adult },
  upcoming: { fontSize: 12, color: C.primaryDark, marginTop: 6, fontFamily: FONT.adultBold },
  sectionLabel: { fontSize: 11, color: C.muted, fontFamily: FONT.adultExtraBold, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 3 },
  unitTitle: { fontSize: 13.5, color: C.ink, fontFamily: FONT.adultBold },
  objText: { fontSize: 12.5, color: C.ink2, fontFamily: FONT.adult, marginTop: 3, lineHeight: 17 },
  sourceText: { fontSize: 13, color: C.ink2, fontFamily: FONT.adultBold },
  requestBox: { marginTop: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 12 },
  smallBtn: { borderRadius: RADIUS.md, backgroundColor: C.primary, paddingHorizontal: 14, paddingVertical: 9 },
  smallBtnText: { color: C.white, fontFamily: FONT.adultExtraBold, fontSize: 12.5 },
  smallBtnGhost: { borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 9 },
  smallBtnGhostText: { color: C.ink2, fontFamily: FONT.adultExtraBold, fontSize: 12.5 },
  smallBtnDanger: { backgroundColor: C.dangerInk },
  smallBtnDangerText: { color: C.white, fontFamily: FONT.adultExtraBold, fontSize: 12.5 },
  btnDisabled: { opacity: 0.55 },
  linkText: { color: C.primary, fontFamily: FONT.adultExtraBold, fontSize: 13 },
  fieldLabel: { fontFamily: FONT.adultExtraBold, fontSize: 13, color: C.ink2, marginTop: 12, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 46, fontSize: 14.5, color: C.ink, fontFamily: FONT.adultBold },
  multiline: { height: 96, paddingTop: 12, textAlignVertical: "top" },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 8 },
  chipActive: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { fontFamily: FONT.adultExtraBold, fontSize: 12.5, color: C.ink2 },
  chipTextActive: { color: C.white },
  cancelLink: { textAlign: "center", fontFamily: FONT.adultExtraBold, fontSize: 13, color: C.muted, paddingVertical: 12 },
  histRow: { paddingVertical: 9 },
  histTitle: { fontFamily: FONT.adultExtraBold, fontSize: 13.5, color: C.ink },
  divider: { borderTopWidth: 1, borderTopColor: C.divider },
});
