import * as React from "react";
import { View, ScrollView, StyleSheet, Modal, AppState } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { BrainProfile, Learner, MasteryMap } from "@mobile/shared";
import type { ReadinessReport } from "@/lib/brain-clone";
import { profileToDecisions, type ConfidenceLevel, type Decision } from "@/lib/brain-clone";
import type { BrainProfileChangeRecord } from "@/lib/brain-clone/changes";
import { stateLineSegments, formatStateDate } from "@/components/brain-clone/BrainProfileStateLine";
import type { BrainCloneState } from "@/lib/api";
import {
  correctionsForField,
  correctionsUnderReview,
  getBrainProfileCorrections,
  submitBrainProfileCorrection,
  type BrainCorrectionsRead,
  type BrainProfileCorrection,
} from "@/lib/api/brain-corrections";
import { listProfileRevisions, type ProfileRevisionSummary } from "@/lib/api/profile-revisions";
import { getProgressToGradeLevel, type ProgressToGradeLevel } from "@/lib/api/adaptive-learning";
import { useApp, useLearnerApiId, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { normalizeSubjectId } from "@/lib/subjects/canonical";
import { EmptyState, OfflineBanner, SyncPendingBadge } from "@mobile/components/StateKit";
import { Tag } from "@mobile/components/ui";
import { ParentPressable as Pressable, ParentResultPanel, resultState, type ParentResult, ParentCard } from "@mobile/components/mobile-parent";
import { MobileConnectionBanner } from "@mobile/components/mobile-foundation";
import { AdaptiveDomainSection } from "@mobile/components/AdaptiveDomain";
import {
  CORRECTABLE_FIELD_LABEL_KEYS,
  FIELD_DECISION_IDS,
  classifyCorrectionSubmit,
  isCorrectableField,
  latestChangeDateForField,
  revisionStatusToken,
  subjectLabelKey,
  type CorrectableFieldPath,
} from "@mobile/lib/brainProfileControl";
import { brainCorrectionOutbox, flushBrainCorrections, startOutboxAutoFlush } from "@mobile/lib/offline";
import type { QueuedBrainCorrection, BrainCorrectionDeadLetter } from "@mobile/lib/brainCorrectionOutbox";
import { RejectedQueuedWriteBanner, AccessEndedGate, RoleLensBadge, FieldCapabilityList, useBrainLens } from "@mobile/components/brainLens";
import { DirArrow } from "@mobile/components/DirArrow";

/**
 * ParentBrainProfile — the mobile Virtual Brain Control Center (design
 * AIVO-TR-004; the mobile twin of the web /parent/learners/[learnerId]/
 * brain-profile page). Mirrors that page's JOURNEY: the real state line
 * (approved revision · recorded approval · corrections under review), the
 * governed profile rows with source/provenance chips, independent vs
 * supported mastery as SEPARATE labeled values (never blended), the compact
 * revision timeline, and the field-level correction flow.
 *
 * THE INVARIANT this screen preserves: a correction is a REVIEW REQUEST. It
 * never edits the governed profile — a submitted correction renders on its
 * field as "under review" (or, when the write never reached the server, as a
 * device-pending queued entry that will sync), NEVER as the new value.
 *
 * Honest states: loading, empty (no learner in context), error with retry,
 * permission denial (the same fail-closed answer the web page's reads give),
 * and offline — a correction submitted offline is queued in the durable
 * BrainCorrectionOutbox (src/lib/brainCorrectionOutbox.ts) and replayed by
 * the armed foreground auto-flush, which is exactly what the copy promises.
 */

/** lib/brain-clone confidence levels → mobile.pages.brainCloneWatch keys. */
const CONF_LABEL: Record<ConfidenceLevel, string> = {
  high: "confHigh",
  medium: "confMedium",
  low: "confLow",
  needs_more_evidence: "confNeedsMore",
};

function dateOf(iso: string | null | undefined): string {
  return iso ? formatStateDate(iso) : "";
}

/** Source/provenance chips + text-label confidence for one profile row. */
function ProvenanceChips({ decision, changedAt }: { decision: Decision | null; changedAt: string | null }) {
  const tb = useTranslations("mobile.pages.brainCloneWatch");
  if (!decision) {
    // No decision on file for this field — no source claim is rendered.
    return changedAt ? (
      <View style={st.chipRow}>
        <Text style={st.chipDate}>{dateOf(changedAt)}</Text>
      </View>
    ) : null;
  }
  return (
    <View style={st.chipRow}>
      {decision.provenance.sources.map((src, i) => (
        <View
          key={`${src.source}_${i}`}
          style={[st.chip, src.source === "system_inference" ? st.chipInfer : st.chipSrc]}
        >
          <Text style={[st.chipText, src.source === "system_inference" ? st.chipTextInfer : st.chipTextSrc]}>
            {src.label}
          </Text>
        </View>
      ))}
      <View style={[st.chip, decision.provenance.needsMoreEvidence ? st.chipWarn : st.chipConf]}>
        <Text style={[st.chipText, decision.provenance.needsMoreEvidence ? st.chipTextWarn : st.chipTextConf]}>
          {tb(CONF_LABEL[decision.provenance.confidence])}
        </Text>
      </View>
      {/* Date = the newest RECORDED change touching this field; absent = no date. */}
      {changedAt ? <Text style={st.chipDate}>{dateOf(changedAt)}</Text> : null}
    </View>
  );
}

/** One pending SERVER correction on its field — sourced, under review, never the value. */
function CorrectionRow({ correction }: { correction: BrainProfileCorrection }) {
  const t = useTranslations("parent.learnerProfile.brain");
  return (
    <View style={st.pending}>
      <Text style={st.pendingLabel}>
        {correction.submittedByYou ? t("correction.yoursUnderReview") : t("correction.teamUnderReview")}
      </Text>
      {correction.correctedValue ? <Text style={st.pendingValue}>{correction.correctedValue}</Text> : null}
      {correction.note ? <Text style={st.pendingNote}>{correction.note}</Text> : null}
    </View>
  );
}

/** One DEVICE-QUEUED correction on its field — saved locally, will sync; not under review yet. */
function QueuedRow({ entry }: { entry: QueuedBrainCorrection }) {
  return (
    <View style={st.queued}>
      <SyncPendingBadge />
      <Text style={st.pendingValue}>{entry.correctedValue}</Text>
    </View>
  );
}

interface FieldRowModel {
  path: CorrectableFieldPath;
  label: string;
  value: string;
}

function OptionalReadState<T>({ result }: { result: ParentResult<T> }) {
  if (result.status !== "error") return null;
  const state = resultState(result);
  const code = String(result.error?.code ?? "").toUpperCase();
  const expiredSession = ["401", "SVC_401"].includes(code);
  const kind = state.kind === "error" && !expiredSession ? "unavailable" : state.kind ?? "unavailable";
  return (
    <View>
      {state.connection
        ? <MobileConnectionBanner {...state.connection} />
        : <ParentResultPanel kind={kind} onRetry={state.onRetry} />}
    </View>
  );
}

export function ParentBrainProfile({ tablet }: { tablet?: boolean }) {
  void tablet;
  const t = useTranslations("parent.learnerProfile.brain");
  const tr = useTranslations("parent.adaptationExplainability");
  const tm = useTranslations("common.mastery");
  const mobileParent = useTranslations("mobileParent");
  const foundation = useTranslations("mobileFoundation");
  const ts = useTranslations("tutors.subjects");
  const tc = useTranslations("common");
  const tb = useTranslations("mobile.pages.brainCloneWatch");
  const tst = useTranslations("mobile.states");
  const ti = useTranslations("mobile.pages.brainInsights");
  const tv = useTranslations("teacher.curriculum.versions");
  const { detail, setScreen } = useApp();
  const learnerApiId = useLearnerApiId();

  // Deep-link contract (ADR 0021): a routed intent carries the learner and the
  // optional ?change highlight; plain in-app entry falls back to the detail
  // context, then the guardian's active learner.
  const intent = useRouteIntent("brain-profile");
  const learnerId = intent?.params.learnerId ?? (detail?.kind === "learner" ? detail.id : (learnerApiId ?? ""));
  const highlightChangeId = intent?.query.change ?? null;

  const learner = useData<Learner | undefined>(
    () => (learnerId ? api.getLearner(learnerId) : Promise.resolve({ status: "success" as const, data: undefined })),
    [learnerId],
    undefined,
  );
  const brain = useData<BrainProfile>(() => api.getBrainProfile(learnerId), [learnerId], undefined as never);
  const mastery = useData<MasteryMap>(() => api.getMasteryMap(learnerId), [learnerId], undefined as never);
  const readiness = useData<ReadinessReport | null>(() => api.getBrainCloneReadiness(learnerId), [learnerId], null);
  const cloneState = useData<BrainCloneState | null>(() => api.getBrainCloneState(learnerId), [learnerId], null);
  const changes = useData<BrainProfileChangeRecord[]>(() => api.listBrainProfileChanges(learnerId), [learnerId], []);
  // Parent corrections + the state line's real inputs. Until family-svc is
  // reachable this errors and the rows render read-only — never a fabricated
  // empty review queue (same contract as the web page).
  const corrections = useData<BrainCorrectionsRead | null>(
    () => getBrainProfileCorrections(learnerId),
    [learnerId],
    null,
  );
  const revisions = useData<ProfileRevisionSummary[]>(() => listProfileRevisions(learnerId), [learnerId], []);
  const progress = useData<ProgressToGradeLevel | null>(() => getProgressToGradeLevel(learnerId), [learnerId], null);
  // D04: the server role lens — identity badge + what-this-role-sees and the
  // access_revoked full gate (purges learner caches, never renders the profile).
  const lens = useBrainLens(learnerId);

  // Device-queued corrections (durable outbox) for THIS learner. The armed
  // foreground auto-flush is what makes the "will sync" promise true.
  const [allQueuedRows, setQueuedRows] = React.useState<QueuedBrainCorrection[]>([]);
  const queuedRows = allQueuedRows.filter((row) => row.learnerId === learnerId);
  const [rejectedRows, setRejectedRows] = React.useState<BrainCorrectionDeadLetter[]>([]);
  const refreshQueued = React.useCallback(() => {
    if (!learnerId) return;
    void brainCorrectionOutbox.pendingForLearner(learnerId).then(setQueuedRows).catch(() => {});
    void brainCorrectionOutbox.deadLetters().then(setRejectedRows).catch(() => {});
  }, [learnerId]);
  React.useEffect(() => {
    startOutboxAutoFlush();
    refreshQueued();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshQueued();
    });
    return () => sub.remove();
  }, [refreshQueued]);
  const syncNow = React.useCallback(() => {
    void flushBrainCorrections().then(() => {
      refreshQueued();
      corrections.reload();
    });
  }, [refreshQueued, corrections]);

  // Correction sheet state (bottom-sheet Modal, same pattern as the app's
  // other sheets). A submission is a review request — see the invariant above.
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [sheetField, setSheetField] = React.useState<(FieldRowModel & {
    learnerId: string;
    brainProfileId: string;
    profileRevision: number;
  }) | null>(null);
  const [corrected, setCorrected] = React.useState("");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [problem, setProblem] = React.useState<null | "required" | "error">(null);

  if (!learnerId) {
    return <EmptyState title={ti("pickTitle")} body={ti("pickBody")} />;
  }
  if (brain.status === "loading" || mastery.status === "loading") return <ParentResultPanel kind="loading" />;
  if (learner.status === "error") {
    const state = resultState(learner);
    return <ParentResultPanel kind={state.kind ?? "error"} onRetry={state.onRetry ?? learner.reload} connection={state.connection} />;
  }
  if (brain.status === "error" || !brain.data || !mastery.data) {
    const state = brain.status === "error" ? resultState(brain) : resultState(mastery);
    return <ParentResultPanel kind={state.kind ?? "unavailable"} onRetry={() => { brain.reload(); mastery.reload(); }} connection={state.connection} />;
  }
  const b = brain.data;
  const name = learner.data?.firstName ?? tc("aLearner");

  // Real state-line inputs (never guessed): readiness status wins, profile
  // status is the fallback — the same derivation as the web page.
  const cloneStatus =
    readiness.data?.status ??
    (b.status === "approved" ? "approved" : b.status === "pending_review" ? "review_required" : "ready_to_build");
  const hasIep = readiness.data?.sources.some((s) => s.type === "iep_document" && s.status === "complete") ?? false;
  const completeSources = readiness.data?.sources.filter((s) => s.status === "complete").map((s) => s.type);
  const decisions = profileToDecisions(b, { hasIep, completeSources });
  const decisionFor = (path: CorrectableFieldPath): Decision | null => {
    const id = FIELD_DECISION_IDS[path];
    return id ? (decisions.find((d) => d.id === id) ?? null) : null;
  };

  const correctionRead = corrections.data?.learnerId === learnerId ? corrections.data : null;
  const correctionAnchor = correctionRead?.profile;
  const correctionRows = correctionRead?.corrections ?? [];
  const pendingCorrections = correctionsUnderReview(correctionRows);
  // The write path is offered only when the corrections read was actually served.
  const correctionsServed = corrections.status === "success" && !!correctionAnchor?.brainProfileId &&
    Number.isInteger(correctionAnchor.revision) && correctionAnchor.revision > 0;
  const approvedAt = correctionRead?.approval?.approvedAt ?? "";
  const stateRevision = correctionRead
    ? corrections.data?.profile?.revision ?? cloneState.data?.version
    : cloneState.data?.version;

  const stateLine = stateLineSegments(
    {
      status: cloneStatus,
      revision: stateRevision,
      approval: correctionRead?.approval
        ? {
            approvedByYou: correctionRead.approval.approvedByYou,
            approvedAt: correctionRead.approval.approvedAt,
          }
        : null,
      correctionsUnderReview: pendingCorrections.length,
    },
    {
      approved: t("state.approved"),
      awaitingReview: t("state.awaitingReview"),
      inProgress: t("state.inProgress"),
      revision: stateRevision == null
        ? mobileParent("common.unavailable")
        : t("state.revision", { n: stateRevision }),
      approvedByYou: t("state.approvedByYou", { date: formatStateDate(approvedAt) }),
      approvedOn: t("state.approvedOn", { date: formatStateDate(approvedAt) }),
      corrections: t("state.corrections", { n: pendingCorrections.length }),
    },
  );

  /** Display value per correctable field — the SAME strings the web rows show. */
  const fieldValue = (path: CorrectableFieldPath): string => {
    switch (path) {
      case "sensory.pattern": return b.sensory.pattern;
      case "sensory.sensitivities": return b.sensory.sensitivities.join(", ");
      case "attention.focusWindowMin": return t("minutes", { count: b.attention.focusWindowMin });
      case "attention.breakStyle": return b.attention.breakStyle;
      case "attention.movementHelps": return b.attention.movementHelps ? t("yes") : t("no");
      case "comfort.reading": return tm(b.comfort.reading);
      case "comfort.math": return tm(b.comfort.math);
      case "modalities": return b.modalities.join(", ");
      case "supports": return b.supports.join(", ");
      case "motivators": return b.motivators.join(", ");
      case "tutorPersona": return b.tutorPersona;
    }
  };
  const rowModel = (path: CorrectableFieldPath): FieldRowModel => ({
    path,
    label: t(CORRECTABLE_FIELD_LABEL_KEYS[path]),
    value: fieldValue(path),
  });

  const currentSheet = correctionsServed && !!sheetField && sheetField.learnerId === learnerId &&
    sheetField.brainProfileId === correctionAnchor?.brainProfileId &&
    sheetField.profileRevision === correctionAnchor?.revision;
  const openSheetFor = (row: FieldRowModel) => {
    if (!correctionsServed || !correctionAnchor) return;
    setSheetField({
      ...row,
      learnerId,
      brainProfileId: correctionAnchor.brainProfileId,
      profileRevision: correctionAnchor.revision,
    });
    setCorrected("");
    setNote("");
    setProblem(null);
    setSheetOpen(true);
  };
  const closeSheet = () => {
    if (!saving) setSheetOpen(false);
  };

  const sendCorrection = async () => {
    if (!currentSheet || !sheetField || saving) return;
    const value = corrected.trim();
    if (!value) {
      setProblem("required");
      return;
    }
    setSaving(true);
    setProblem(null);
    const draft = {
      brainProfileId: sheetField.brainProfileId,
      profileRevision: sheetField.profileRevision,
      fieldPath: sheetField.path,
      correctedValue: value,
      originalValue: sheetField.value,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    const res = await submitBrainProfileCorrection(learnerId, { ...draft });
    const outcome = classifyCorrectionSubmit(res);
    setSaving(false);
    if (outcome.kind === "recorded") {
      // Server-recorded review request: the field shows it as under review.
      setSheetOpen(false);
      corrections.reload();
      return;
    }
    if (outcome.kind === "offline") {
      // The write never reached the server: queue durably and show the entry
      // as device-pending ("will sync") — the armed auto-flush replays it.
      await brainCorrectionOutbox.enqueue({ learnerId, ...draft });
      setSheetOpen(false);
      refreshQueued();
      return;
    }
    setProblem("error");
  };

  /** One correctable profile row: label · value · provenance · pending states. */
  const FieldRow = ({ path }: { path: CorrectableFieldPath }) => {
    const row = rowModel(path);
    const queuedForField = queuedRows.filter((q) => q.fieldPath === path);
    return (
      <View style={st.fieldRow}>
        <View style={st.fieldHead}>
          <Text style={st.fieldLabel}>{row.label}</Text>
          <Text style={st.fieldValue}>{row.value}</Text>
        </View>
        <ProvenanceChips
          decision={decisionFor(path)}
          changedAt={latestChangeDateForField(changes.data ?? [], path)}
        />
        {correctionsForField(correctionRows, path).map((corr) => (
          <CorrectionRow key={corr.id} correction={corr} />
        ))}
        {queuedForField.map((q) => (
          <QueuedRow key={`${q.learnerId}_${q.fieldPath}`} entry={q} />
        ))}
        {correctionsServed ? (
          <Pressable onPress={() => openSheetFor(row)} accessibilityRole="button" style={st.suggest}>
            <Text style={st.suggestText}>{t("correction.suggest")}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const Section = ({ titleText, paths }: { titleText: string; paths: CorrectableFieldPath[] }) => (
    <ParentCard style={st.section}>
      <Text style={st.sectionTitle}>{titleText}</Text>
      {paths.map((p) => (
        <FieldRow key={p} path={p} />
      ))}
    </ParentCard>
  );

  const progressSubjects = Object.values(progress.data?.subjects ?? {});
  const revisionRows = revisions.data ?? [];
  const changeRows = changes.data ?? [];
  const lensRevoked = lens.status === "error" && (lens.error as { code?: string } | undefined)?.code === "access_revoked";
  if (lensRevoked) {
    return <AccessEndedGate learnerId={learnerId} learnerName={name} endedAt={null} />;
  }

  return (
    <ScrollView contentContainerStyle={st.scroll}>
      <Pressable onPress={() => setScreen("brain")} accessibilityRole="button" style={st.back}>
        <Text style={st.backText}><DirArrow dir="back" variant="chevron" />{" "}{tb("back")}</Text>
      </Pressable>

      <View style={st.header}>
        <Text style={st.title}>{t("learningProfile")}</Text>
        {/* Parent-lens state line: every segment is REAL or absent. */}
        <Text style={st.stateLine}>{stateLine.join(" · ")}</Text>
        {stateRevision == null ? (
          <Text style={st.explainer}>
            {mobileParent("common.unavailable")} — {foundation("unavailableBody")}
          </Text>
        ) : null}
        {lens.status === "success" && lens.data ? <RoleLensBadge lens={lens.data} /> : null}
      </View>
      <OptionalReadState result={readiness} />
      <OptionalReadState result={cloneState} />
      <OptionalReadState result={changes} />
      <OptionalReadState result={corrections} />
      <OptionalReadState result={revisions} />
      <OptionalReadState result={progress} />
      <OptionalReadState result={lens} />
      {lens.status === "success" && lens.data ? <FieldCapabilityList lens={lens.data} /> : null}

      {/* Offline queue (durable): the promise below is armed above. */}
      {queuedRows.length > 0 ? <OfflineBanner queued={queuedRows.length} onSyncNow={syncNow} /> : null}
      {/* P3: a queued correction the server re-authorized as denied (409)
          dead-letters — keep the device copy or discard it, never pretend. */}
      {rejectedRows.filter((d) => d.learnerId === learnerId).map((d, i) => (
        <RejectedQueuedWriteBanner
          key={`${d.learnerId}-${d.fieldPath}-${d.queuedAt}-${i}`}
          learnerName={name}
          date={new Date(d.queuedAt).toLocaleDateString()}
          failureMessage={d.error === "reauthorization_failed" ? undefined : t("correction.error")}
          onKeep={() => setRejectedRows((rows) => rows.filter((row) => row !== d))}
          onDiscard={() => void brainCorrectionOutbox.discardDeadLetter(d.fieldPath, learnerId, d.queuedAt).then(refreshQueued).catch(() => {})}
        />
      ))}

      {/* The invariant, stated to the parent, whenever the write path is live. */}
      {correctionsServed ? <Text style={st.explainer}>{t("correction.reviewExplainer", { name })}</Text> : null}

      {/* WS8 design D: per-domain evidence, target status and estimate — stored truth only. */}
      <AdaptiveDomainSection learnerId={learnerId} initialOpen={intent?.params.domain ?? null} />

      <Section titleText={t("sensory")} paths={["sensory.pattern", "sensory.sensitivities"]} />
      <Section
        titleText={t("attention")}
        paths={["attention.focusWindowMin", "attention.breakStyle", "attention.movementHelps"]}
      />
      <Section titleText={t("comfort")} paths={["comfort.reading", "comfort.math"]} />
      <Section titleText={t("modalities")} paths={["modalities"]} />
      {/* Support defaults — including IEP-sourced supports when one is on file
          (the iep_document chip travels with each row's provenance). */}
      <Section titleText={t("supportDefaults")} paths={["supports"]} />
      <Section titleText={t("motivation")} paths={["motivators"]} />
      <Section titleText={t("tutorStyle")} paths={["tutorPersona"]} />

      {/* Independent vs supported mastery — SEPARATE labeled values, never a
          blended number (same closed counts wire as the web card). Quiet when
          the read is unserved or empty. */}
      {progressSubjects.length > 0 ? (
        <ParentCard style={st.section}>
          <Text style={st.sectionTitle}>{tr("title")}</Text>
          <Text style={st.sectionNote}>{tr("note")}</Text>
          {progressSubjects.map((subject) => {
            const key = subjectLabelKey(normalizeSubjectId(subject.subjectKey) ?? subject.subjectKey);
            return (
              <View key={subject.subjectKey} style={st.subjectRow}>
                <Text style={st.subjectName}>{key ? tr(key) : subject.subjectKey}</Text>
                <View style={st.subjectCounts}>
                  <Tag label={tr("countMasteredIndependent", { count: subject.counts.masteredIndependent })} tone="ok" />
                  <Tag label={tr("countMasteredWithSupport", { count: subject.counts.masteredWithSupport })} tone="info" />
                </View>
              </View>
            );
          })}
        </ParentCard>
      ) : null}

      {/* Subjects at a glance (mastery map levels — same read as web). */}
      <ParentCard style={st.section}>
        <Text style={st.sectionTitle}>{t("subjectsGlance")}</Text>
        <View style={st.glanceRow}>
          {mastery.data.bySubject.map((x) => (
            <View key={x.subject} style={st.glanceCell}>
              <Text style={st.glanceSubject}>{ts(x.subject)}</Text>
              <Tag label={tm(x.level)} />
            </View>
          ))}
        </View>
      </ParentCard>

      {/* Recorded profile changes — server-composed summaries of real durable
          events, rendered only from a served feed; ?change highlights the
          named record (web highlightChangeId parity). */}
      {changeRows.length > 0 ? (
        <ParentCard style={st.section}>
          {changeRows.map((c) => (
            <Text
              key={c.id}
              style={[st.changeRow, highlightChangeId === c.id && st.changeRowHighlight]}
              accessibilityLabel={c.summary}
            >
              • {c.summary}
            </Text>
          ))}
        </ParentCard>
      ) : null}

      {/* Compact revision timeline (BD-05 summaries; quiet when empty). */}
      {revisionRows.length > 0 ? (
        <ParentCard style={st.section}>
          <Text style={st.sectionTitle}>{tv("title")}</Text>
          {revisionRows.slice(0, 8).map((r) => {
            const token = revisionStatusToken(r.reviewStatus);
            const statusLabel =
              token === "approved" ? t("state.approved")
              : token === "awaitingReview" ? t("state.awaitingReview")
              : token === "superseded" ? tv("superseded")
              // Off-vocabulary review states render the raw status value —
              // data, never invented copy (same fallback as the web timeline).
              : r.reviewStatus;
            return (
              <View key={r.id} style={st.revisionRow}>
                <Text style={st.revisionVersion}>v{r.profileVersion}</Text>
                <Text style={st.revisionStatus}>{statusLabel}</Text>
                <Text style={st.revisionDate}>{dateOf(r.reviewedAt ?? r.createdAt)}</Text>
              </View>
            );
          })}
        </ParentCard>
      ) : null}

      {/* Corrections list: server rows still under review + device-queued rows.
          An off-list fieldPath renders its raw path — data, never invented copy. */}
      {pendingCorrections.length > 0 || queuedRows.length > 0 ? (
        <ParentCard style={st.section}>
          <Text style={st.sectionTitle}>{t("state.corrections", { n: pendingCorrections.length })}</Text>
          {pendingCorrections.map((corr) => (
            <View key={corr.id} style={st.listCorrection}>
              <Text style={st.fieldLabel}>
                {isCorrectableField(corr.fieldPath) ? t(CORRECTABLE_FIELD_LABEL_KEYS[corr.fieldPath]) : corr.fieldPath}
              </Text>
              <CorrectionRow correction={corr} />
            </View>
          ))}
          {queuedRows.map((q) => (
            <View key={`list_${q.learnerId}_${q.fieldPath}`} style={st.listCorrection}>
              <Text style={st.fieldLabel}>
                {isCorrectableField(q.fieldPath) ? t(CORRECTABLE_FIELD_LABEL_KEYS[q.fieldPath]) : q.fieldPath}
              </Text>
              <QueuedRow entry={q} />
            </View>
          ))}
        </ParentCard>
      ) : null}

      {/* Honest read-only note: the write path is hidden when the corrections
          read was not served (never a fabricated review queue). */}
      {!correctionsServed && corrections.status !== "loading" ? (
        <Text style={st.readOnlyNote}>{tst("restrictedBody")}</Text>
      ) : null}

      {/* Correction sheet — a REVIEW REQUEST, never an edit. */}
      <Modal visible={sheetOpen && currentSheet} transparent animationType="slide" onRequestClose={closeSheet}>
        <View style={st.backdrop}>
          <View style={st.sheet}>
            {sheetField ? (
              <>
                <Text style={st.sheetTitle}>{sheetField.label}</Text>
                <Text style={st.sheetValue}>{sheetField.value}</Text>
                <Text style={st.inputLabel}>{t("correction.valueLabel")}</Text>
                <TextInput
                  value={corrected}
                  onChangeText={setCorrected}
                  placeholder={t("correction.valuePlaceholder")}
                  placeholderTextColor={C.muted}
                  maxLength={500}
                  style={st.input}
                  accessibilityLabel={t("correction.valueLabel")}
                />
                <Text style={st.inputLabel}>{t("correction.noteLabel")}</Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder={t("correction.notePlaceholder")}
                  placeholderTextColor={C.muted}
                  maxLength={2000}
                  multiline
                  style={[st.input, st.inputMultiline]}
                  accessibilityLabel={t("correction.noteLabel")}
                />
                <Text style={st.sheetExplainer}>{t("correction.reviewExplainer", { name })}</Text>
                {problem ? (
                  <Text style={st.problem} accessibilityLiveRegion="polite">
                    {problem === "required" ? t("correction.required") : t("correction.error")}
                  </Text>
                ) : null}
                <View style={st.sheetActions}>
                  <Pressable
                    onPress={() => void sendCorrection()}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityState={{ busy: saving }}
                    style={[st.submitBtn, saving && st.btnDisabled]}
                  >
                    <Text style={st.submitBtnText}>{saving ? t("correction.submitting") : t("correction.submit")}</Text>
                  </Pressable>
                  <Pressable onPress={closeSheet} accessibilityRole="button" style={st.cancelBtn}>
                    <Text style={st.cancelBtnText}>{t("correction.cancel")}</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  scroll: { padding: 14, paddingBottom: 40, gap: 12 },
  back: { alignSelf: "flex-start", paddingVertical: 4 },
  backText: { color: C.actionBg, fontFamily: FONT.adultExtraBold, fontSize: 14 },
  header: { gap: 4 },
  title: { fontFamily: FONT.adultBold, fontSize: 18, color: C.ink },
  stateLine: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted },
  explainer: { fontFamily: FONT.adult, fontSize: 12, color: C.muted, lineHeight: 18 },
  section: { padding: 14, gap: 10 },
  sectionTitle: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted },
  sectionNote: { fontFamily: FONT.adult, fontSize: 12, color: C.muted, lineHeight: 17 },
  fieldRow: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.slateBorder, paddingTop: 10 },
  fieldHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 6 },
  fieldLabel: { fontFamily: FONT.adult, fontSize: 12, color: C.muted },
  fieldValue: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, flexShrink: 1, textAlign: "right" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  chipText: { fontSize: 12, fontFamily: FONT.adultBold },
  chipSrc: { backgroundColor: C.primaryWash },
  chipTextSrc: { color: C.actionBg },
  chipInfer: { backgroundColor: C.slateBorderSoft },
  chipTextInfer: { color: C.slateMuted },
  chipConf: { backgroundColor: C.tealWash },
  chipTextConf: { color: C.teal },
  chipWarn: { backgroundColor: C.warnWashAmber },
  chipTextWarn: { color: C.warnInk },
  chipDate: { fontSize: 12, fontFamily: FONT.adultBold, color: C.muted },
  pending: { backgroundColor: C.warnWashAmber, borderRadius: 8, padding: 8, gap: 3 },
  pendingLabel: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.warnInk },
  pendingValue: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink },
  pendingNote: { fontFamily: FONT.adult, fontSize: 12, color: C.muted, lineHeight: 17 },
  queued: { flexDirection: "row", alignItems: "center", gap: 8 },
  suggest: { alignSelf: "flex-start", paddingVertical: 4 },
  suggestText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.actionBg },
  subjectRow: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.slateBorder, paddingTop: 10 },
  subjectName: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink },
  subjectCounts: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  glanceRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  glanceCell: { minWidth: 120, gap: 4 },
  glanceSubject: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink },
  changeRow: { fontFamily: FONT.adult, fontSize: 12, color: C.ink, lineHeight: 18 },
  changeRowHighlight: { backgroundColor: C.primaryWash, borderRadius: 6, paddingHorizontal: 4 },
  revisionRow: { flexDirection: "row", alignItems: "baseline", gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.slateBorder, paddingTop: 8 },
  revisionVersion: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink },
  revisionStatus: { flex: 1, fontFamily: FONT.adult, fontSize: 12, color: C.muted },
  revisionDate: { fontFamily: FONT.adult, fontSize: 12, color: C.muted },
  listCorrection: { gap: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.slateBorder, paddingTop: 10 },
  readOnlyNote: { fontFamily: FONT.adult, fontSize: 12, color: C.muted, lineHeight: 17 },
  backdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.4)", justifyContent: "flex-end" },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 8, borderTopRightRadius: 8, padding: 20, paddingBottom: 28, gap: 8 },
  sheetTitle: { fontFamily: FONT.heading,  fontSize: 18, color: C.ink },
  sheetValue: { fontFamily: FONT.adult, fontSize: 12, color: C.muted },
  inputLabel: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink, marginTop: 4 },
  input: { borderWidth: 1.5, borderColor: C.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: C.ink, backgroundColor: C.card },
  inputMultiline: { minHeight: 70, textAlignVertical: "top" },
  sheetExplainer: { fontFamily: FONT.adult, fontSize: 12, color: C.muted, lineHeight: 17 },
  problem: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.dangerInk },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 6 },
  submitBtn: { backgroundColor: C.actionBg, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  submitBtnText: { color: C.actionFg, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  btnDisabled: { opacity: 0.6 },
  cancelBtn: { borderWidth: 1, borderColor: C.border, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  cancelBtnText: { color: C.ink, fontFamily: FONT.adultExtraBold, fontSize: 12 },
});
