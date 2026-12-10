"use client";

import * as React from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { BrainCircuit } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { useToast } from "@/components/primitives/Toast";
import { BrainProfileSummary } from "@/components/brain-clone/BrainProfileSummary";
import { BrainDomainListCard } from "@/components/adaptive/BrainDomainListCard";
import { BrainChangeSummary } from "@/components/brain-clone/BrainChangeSummary";
import { ProfileVersionTimeline } from "@/components/brain-clone/ProfileVersionTimeline";
import { BrainCloneStoryDisclosure } from "@/components/brain-clone/BrainCloneStory";
import {
  BrainProfileStateLine,
  formatStateDate,
} from "@/components/brain-clone/BrainProfileStateLine";
import {
  BrainCorrectableField,
  type BrainCorrectableFieldCopy,
  type CorrectionSubmission,
} from "@/components/brain-clone/BrainCorrectableField";
import { signatureForBrain } from "@/components/brain-clone/brain-visual";
import {
  correctionsForField,
  correctionsUnderReview,
  getBrainProfileCorrections,
  submitBrainProfileCorrection,
} from "@/lib/api/brain-corrections";
import {
  learnerLabel,
  orderDecisions,
  profileToDecisions,
  type BrainProfileChangeRecord,
} from "@/lib/brain-clone";

const SUBJ_TONE: Record<string, string> = {
  ela: "bg-sky-50 text-sky-700", math: "bg-emerald-50 text-emerald-700",
  science: "bg-emerald-50 text-emerald-700", creative: "bg-amber-50 text-amber-700",
};

function ProfileCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card padding="md">
      <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-muted-faint">{title}</div>
      {children}
    </Card>
  );
}

export default function BrainProfileTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightChangeId = searchParams?.get("change") ?? undefined;
  const t = useTranslations("parent.learnerProfile.brain");
  const ts = useTranslations("tutors.subjects");
  const tm = useTranslations("common.mastery");
  const locale = useLocale();
  const decisionCopy = useTranslations("brainNarration.decisions");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const brain = useResult(() => api.getBrainProfile(learnerId), [learnerId]);
  const mastery = useResult(() => api.getMasteryMap(learnerId), [learnerId]);
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const readiness = useResult(() => api.getBrainCloneReadiness(learnerId), [learnerId]);
  const cloneState = useResult(() => api.getBrainCloneState(learnerId), [learnerId]);
  // S3 change feed (BC-04). Until the wire is served this errors — we then render the honest
  // "not available yet" note (deep link only) instead of fabricating change history.
  const changes = useResult(() => api.listBrainProfileChanges(learnerId), [learnerId]);
  // Parent field-level corrections + the state line's real inputs (revision, the
  // recorded approval). Served by family-svc; until it is reachable this errors
  // and the page renders read-only rows — never a fabricated empty review queue.
  const corrections = useResult(() => getBrainProfileCorrections(learnerId), [learnerId]);
  const [ackedIds, setAckedIds] = React.useState<Record<string, string>>({});
  const [ackPendingId, setAckPendingId] = React.useState<string | null>(null);
  const [regenOpen, setRegenOpen] = React.useState(false);
  const [adjustOpen, setAdjustOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // Deep link (?change=:id): bring the referenced change into view once the feed renders.
  React.useEffect(() => {
    if (!highlightChangeId || changes.status !== "success") return;
    document.getElementById(`bc-change-${highlightChangeId}`)?.scrollIntoView({ block: "center" });
  }, [highlightChangeId, changes.status]);

  if (brain.status === "loading" || mastery.status === "loading") return <Loading label={tc("states.loading")} />;
  if (brain.status === "error" || !brain.data || !mastery.data) {
    return <ErrorState onRetry={() => { brain.reload(); mastery.reload(); }} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  const b = brain.data;
  const name = learner.data?.firstName ?? tc("aLearner");

  const adjustRows: { label: string; value: string }[] = [
    { label: t("sensory"), value: `${b.sensory.pattern} · ${b.sensory.sensitivities.join(", ")}` },
    { label: t("attention"), value: `${t("minutes", { count: b.attention.focusWindowMin })} · ${b.attention.breakStyle}` },
    { label: t("modalities"), value: b.modalities.join(", ") },
    { label: t("supportDefaults"), value: b.supports.join(", ") },
    { label: t("motivation"), value: b.motivators.join(", ") },
  ];
  const actAdjust = () => { setNote(""); setAdjustOpen(true); };
  const saveAdjust = async () => {
    setSaving(true);
    // A parent adjustment is REAL: it persists the note and re-opens the clone
    // for parent review (regenerateBrainClone → pending_parent_review), so the
    // input actually influences the learning brain instead of being discarded.
    const res = await api.regenerateBrainClone(learnerId, note);
    setSaving(false);
    setAdjustOpen(false);
    if (res.status === "success") {
      toast(tc("states.savedToast"), { tone: "success" });
      brain.reload();
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };
  const doRegenerate = async () => {
    const res = await api.regenerateBrainClone(learnerId);
    setRegenOpen(false);
    if (res.status === "success") {
      toast(tc("states.savedToast"), { tone: "success" });
      brain.reload();
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  // RE1 embed inputs — real values only; readiness status wins, profile status is the fallback.
  const signature = signatureForBrain(learnerId, b.visualIdentity);
  const label = learnerLabel(name);
  const cloneStatus =
    readiness.data?.status ??
    (b.status === "approved" ? "approved" : b.status === "pending_review" ? "review_required" : "ready_to_build");
  const hasIep = readiness.data?.sources.some((s) => s.type === "iep_document" && s.status === "complete") ?? false;
  const completeSources = readiness.data?.sources.filter((s) => s.status === "complete").map((s) => s.type);
  const allDecisions = profileToDecisions(b, {
    hasIep,
    completeSources,
    localization: { locale, translate: decisionCopy, mastery: tm },
  });
  const topInsights = orderDecisions(allDecisions).filter(
    (d) => !d.provenance.needsMoreEvidence,
  );
  // Inference labeling reuses the SAME provenance the insight chips use — a field
  // is labeled "AIVO inference" only when the decision behind it has no human or
  // observed source. Fields with no decision on file are never labeled either way.
  const isInference = (decisionId: string) =>
    allDecisions.find((d) => d.id === decisionId)?.provenance.isInference ?? false;

  /* ── Parent corrections (design: "1 correction under review") ──────────────
     Corrections are review requests: they render on their field, sourced and
     pending, and never replace the value lessons actually use. */
  const correctionRead = corrections.data?.learnerId === learnerId ? corrections.data : null;
  const correctionAnchor = correctionRead?.profile;
  const correctionRows = correctionRead?.corrections ?? [];
  const pendingCorrections = correctionsUnderReview(correctionRows);
  // The write path is offered only when the read was actually served.
  const correctionsServed = corrections.status === "success" && !!correctionAnchor?.brainProfileId &&
    Number.isInteger(correctionAnchor.revision) && correctionAnchor.revision > 0;
  const approvedAt = correctionRead?.approval?.approvedAt ?? "";
  const stateRevision = correctionRead?.profile?.revision ?? cloneState.data?.version;

  const submitCorrection = async (input: CorrectionSubmission) => {
    if (!correctionsServed || !correctionAnchor) return false;
    const res = await submitBrainProfileCorrection(learnerId, {
      ...input,
      brainProfileId: correctionAnchor.brainProfileId,
      profileRevision: correctionAnchor.revision,
    });
    if (res.status === "success") {
      toast(t("correction.sent"), { tone: "success" });
      corrections.reload();
      return true;
    }
    return false;
  };

  const correctionCopy: Partial<BrainCorrectableFieldCopy> = {
    suggest: t("correction.suggest"),
    cancel: t("correction.cancel"),
    submit: t("correction.submit"),
    submitting: t("correction.submitting"),
    valueLabel: t("correction.valueLabel"),
    valuePlaceholder: t("correction.valuePlaceholder"),
    noteLabel: t("correction.noteLabel"),
    notePlaceholder: t("correction.notePlaceholder"),
    yoursUnderReview: t("correction.yoursUnderReview"),
    teamUnderReview: t("correction.teamUnderReview"),
    reviewExplainer: t("correction.reviewExplainer", { name }),
    required: t("correction.required"),
    error: t("correction.error"),
  };

  /** One correctable profile row, wired to the real corrections feed. */
  const field = (
    fieldPath: string,
    fieldLabel: string,
    value: string,
    opts: { inference?: boolean; valueContent?: React.ReactNode; valueClassName?: string } = {},
  ) => (
    <BrainCorrectableField
      key={JSON.stringify([learnerId, correctionAnchor?.brainProfileId, correctionAnchor?.revision, fieldPath])}
      fieldPath={fieldPath}
      label={fieldLabel}
      value={value}
      isInference={opts.inference}
      valueContent={opts.valueContent}
      valueClassName={opts.valueClassName}
      corrections={correctionsForField(correctionRows, fieldPath)}
      onSubmit={correctionsServed ? submitCorrection : undefined}
      copy={correctionCopy}
    />
  );

  // S3 rows with optimistic acks applied (rolled back on API failure).
  const changeRows: BrainProfileChangeRecord[] = (changes.data ?? []).map((c) =>
    ackedIds[c.id] && !c.ackedAt ? { ...c, ackedAt: ackedIds[c.id] } : c,
  );
  const ackChange = async (changeId: string) => {
    setAckPendingId(changeId);
    setAckedIds((m) => ({ ...m, [changeId]: new Date().toISOString() }));
    const r = await api.ackBrainProfileChange(learnerId, changeId);
    setAckPendingId(null);
    if (r.status === "success") {
      changes.reload();
    } else {
      setAckedIds((m) => {
        const { [changeId]: _dropped, ...rest } = m;
        return rest;
      });
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  return (
    <div className="space-y-4">
      {/* Parent-lens state line (design): "Approved · revision 4 · approved by you
          Jul 12 · 1 correction under review". Each segment renders only when the
          store actually recorded it. */}
      <BrainProfileStateLine
        status={cloneStatus}
        revision={stateRevision}
        approval={
          correctionRead?.approval
            ? {
                approvedByYou: correctionRead.approval.approvedByYou,
                approvedAt: correctionRead.approval.approvedAt,
              }
            : null
        }
        correctionsUnderReview={pendingCorrections.length}
        copy={{
          approved: t("state.approved"),
          awaitingReview: t("state.awaitingReview"),
          inProgress: t("state.inProgress"),
          revision: t("state.revision", { n: stateRevision ?? 0 }),
          approvedByYou: t("state.approvedByYou", { date: formatStateDate(approvedAt) }),
          approvedOn: t("state.approvedOn", { date: formatStateDate(approvedAt) }),
          corrections: t("state.corrections", { n: pendingCorrections.length }),
        }}
      />

      {/* WS8 D — Brain profile BY DOMAIN: every tutor domain with its evidence
          class and freshness, linking to the per-domain page. No overall
          level, mental age or mastery % anywhere on this route. */}
      <BrainDomainListCard learnerId={learnerId} />

      {/* RE1 — Learning Brain summary embed (design handoff; sits above the existing cards) */}
      <BrainProfileSummary
        learnerFirstName={name}
        learnerLabel={label}
        status={cloneStatus}
        revision={cloneState.data?.version}
        visualSignature={signature}
        topInsights={topInsights}
        onSeeAll={() => router.push(`/parent/learners/${learnerId}/brain-clone-watch`)}
        onReplay={() => router.push(`/parent/learners/${learnerId}/brain-clone-watch`)}
      />

      {/* The 39s parent trust film, opt-in and collapsed, right under "Review {name}'s Brain".
          It explains how the profile is built; the summary above it reports what it says. Real
          numbers only — the revision travels only once the parent has actually approved one. */}
      <BrainCloneStoryDisclosure
        learnerFirstName={name}
        conclusionCount={topInsights.length}
        revision={
          cloneStatus === "approved" || cloneStatus === "amended" ? stateRevision : undefined
        }
      />

      {/* S3 — profile changes + acknowledgement (renders only from a real served feed; a deep link
          without one gets an honest explanatory note instead of fabricated rows) */}
      {changes.status === "success" && (changeRows.length > 0 || highlightChangeId) && (
        <BrainChangeSummary
          learnerFirstName={name}
          changes={changeRows}
          approvedRevision={
            cloneState.data && !cloneState.data.inReview ? cloneState.data.version : undefined
          }
          onAck={ackChange}
          ackPendingId={ackPendingId}
          onOpenIep={() => router.push(`/parent/learners/${learnerId}/iep`)}
          highlightChangeId={highlightChangeId}
        />
      )}
      {changes.status === "error" && highlightChangeId && (
        <p className="rounded-md bg-surface px-3 py-2 text-xs text-muted-strong">
          Change history isn&apos;t available yet — nothing about {name}&apos;s lessons changed
          without your approval.
        </p>
      )}

      {/* BD-05 — canonical profile-version timeline: every revision with its
          trigger (baseline · new evidence · applied recommendation) and review
          state; quiet when there is no history. */}
      <ProfileVersionTimeline learnerId={learnerId} />

      {/* persona */}
      <div className="flex flex-wrap items-start gap-4 rounded-lg border border-[var(--parent-hero-border)] bg-gradient-to-br from-brand-wash to-[#FBF4EA] p-[22px]">
        <span className="grid size-[50px] shrink-0 place-items-center rounded-lg bg-white ">
          <BrainCircuit className="size-[26px] text-action" aria-hidden />
        </span>
        <div className="min-w-[240px] flex-1">
          <div className="font-heading text-lg font-bold text-ink">{t("persona", { persona: b.tutorPersona })}</div>
          <p className="mb-2.5 mt-1 text-sm leading-relaxed text-muted">{t("personaBody", { name })}</p>
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-chip bg-surface px-2.5 py-1 text-xs font-extrabold text-ink">{t("aiGenerated")}</span>
            {b.status === "approved" ? (
              <span className="rounded-chip bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-700">{t("approved")}</span>
            ) : (
              <span className="rounded-chip bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-700">{t("inReview")}</span>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Button size="sm" shape="rounded" onClick={actAdjust}>{t("reviewAdjust")}</Button>
          <Button size="sm" shape="rounded" variant="ghost" onClick={() => setRegenOpen(true)}>{t("regenerate")}</Button>
        </div>
      </div>

      {/* learning profile */}
      <div className="font-heading text-base font-bold text-ink">{t("learningProfile")}</div>
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        <ProfileCard title={t("sensory")}>
          <div className="flex flex-col gap-2">
            {field("sensory.pattern", t("pattern"), b.sensory.pattern, {
              inference: isInference("sensory_profile"),
            })}
            {field("sensory.sensitivities", t("sensitivities"), b.sensory.sensitivities.join(", "), {
              inference: isInference("sensory_profile"),
              valueContent: (
                <div className="flex flex-wrap gap-1.5">
                  {b.sensory.sensitivities.map((s) => (
                    <span key={s} className="rounded-md bg-[#F4EFE6] px-2 py-1 text-xs font-extrabold text-muted-strong">{s}</span>
                  ))}
                </div>
              ),
            })}
          </div>
        </ProfileCard>
        <ProfileCard title={t("attention")}>
          <div className="flex flex-col gap-2">
            {field("attention.focusWindowMin", t("focusWindow"), t("minutes", { count: b.attention.focusWindowMin }), {
              inference: isInference("attention_pacing"),
            })}
            {field("attention.breakStyle", t("breaks"), b.attention.breakStyle, {
              inference: isInference("attention_pacing"),
            })}
            {field(
              "attention.movementHelps",
              t("movementHelps"),
              b.attention.movementHelps ? t("yes") : t("no"),
              {
                inference: isInference("attention_pacing"),
                valueClassName: b.attention.movementHelps ? "font-bold text-emerald-700" : "font-bold text-ink",
              },
            )}
          </div>
        </ProfileCard>
        <ProfileCard title={t("comfort")}>
          <div className="flex flex-col gap-2">
            {field("comfort.reading", t("reading"), tm(b.comfort.reading), {
              inference: isInference("start_reading"),
            })}
            {field("comfort.math", t("math"), tm(b.comfort.math), {
              inference: isInference("start_math"),
            })}
          </div>
        </ProfileCard>
        <ProfileCard title={t("modalities")}>
          {field("modalities", t("modalities"), b.modalities.join(", "), {
            valueContent: (
              <div className="flex flex-wrap gap-1.5">
                {b.modalities.map((mod) => (
                  <span key={mod} className="rounded-chip bg-surface px-2.5 py-1 text-xs font-extrabold text-ink">{mod}</span>
                ))}
              </div>
            ),
          })}
        </ProfileCard>
        <ProfileCard title={t("supportDefaults")}>
          {field("supports", t("supportDefaults"), b.supports.join(", "), {
            valueContent: (
              <div className="flex flex-col gap-1.5 text-xs text-ink">
                {b.supports.map((s) => (
                  <div key={s}>{s} · <b className="text-emerald-700">{t("on")}</b></div>
                ))}
              </div>
            ),
          })}
        </ProfileCard>
        <ProfileCard title={t("motivation")}>
          <div className="flex flex-col gap-2">
            <div className="text-xs text-muted">{t("rewardsHelp")}</div>
            {field("motivators", t("motivation"), b.motivators.join(", "), {
              inference: isInference("motivation"),
              valueContent: (
                <div className="text-sm font-semibold text-ink">{b.motivators.join(" · ")}</div>
              ),
            })}
            <div className="text-xs text-muted">{t("avoid")}</div>
            <div className="text-sm font-semibold text-ink">{t("avoidValue")}</div>
          </div>
        </ProfileCard>
        {/* The tutor style is the one profile value AIVO infers rather than reads
            from a person — labeled as such, and correctable like any other row. */}
        <ProfileCard title={t("tutorStyle")}>
          {field("tutorPersona", t("tutorStyle"), b.tutorPersona, {
            inference: isInference("tutor_persona"),
          })}
        </ProfileCard>
      </div>

      {/* subjects at a glance */}
      <div className="font-heading text-base font-bold text-ink">{t("subjectsGlance")}</div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {mastery.data.bySubject.map((x) => (
          <Card key={x.subject} padding="md">
            <div className="text-sm font-extrabold text-ink">{ts(x.subject)}</div>
            <span className={`mt-1.5 inline-block rounded-full px-2.5 py-1 text-xs font-extrabold ${SUBJ_TONE[x.subject] ?? "bg-surface text-muted-strong"}`}>
              {tm(x.level)}
            </span>
          </Card>
        ))}
      </div>

      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title={t("reviewAdjust")}
        description={t("personaBody", { name })}
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setAdjustOpen(false)} className="rounded-md border border-subtle bg-card px-4 py-2 text-sm font-extrabold text-muted-strong hover:bg-surface">{t("cancel")}</button>
            <button type="button" onClick={saveAdjust} disabled={saving} className="rounded-md bg-action hover:bg-action-hover px-4 py-2 text-sm font-extrabold text-white hover:brightness-105 disabled:opacity-60">{tc("actions.save")}</button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <dl className="flex flex-col gap-2 rounded-lg border border-subtle bg-surface px-4 py-3">
            {adjustRows.map((r) => (
              <div key={r.label} className="flex justify-between gap-4 text-sm">
                <dt className="shrink-0 font-extrabold text-muted-strong">{r.label}</dt>
                <dd className="text-right font-semibold text-ink">{r.value}</dd>
              </div>
            ))}
          </dl>
          <div>
            <label htmlFor="brain-adjust-note" className="mb-2 block text-sm font-extrabold text-muted-strong">{t("reviewAdjust")}</label>
            <textarea
              id="brain-adjust-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder={t("adjustPlaceholder", { name })}
              className="min-h-[80px] w-full rounded-input border border-default bg-card px-3.5 py-2.5 text-base text-ink outline-none transition-shadow placeholder:text-muted-faint focus-within:border-primary focus:border-action focus:ring-4 focus:ring-action"
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={regenOpen}
        onClose={() => setRegenOpen(false)}
        onConfirm={doRegenerate}
        tone="primary"
        title={t("regenTitle", { name })}
        body={t("regenBody")}
        confirmLabel={t("regenNow")}
        cancelLabel={t("cancel")}
      />
    </div>
  );
}
