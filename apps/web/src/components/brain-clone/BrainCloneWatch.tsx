"use client";

/**
 * BrainCloneWatch — the parent-facing Brain Clone experience (design handoff BC-P1…BC-P5).
 *
 * Truthful by construction (unchanged truth architecture):
 *   • REPLAY (profile already built): an explanatory, replayable walk-through. The stepper shows
 *     "Step N of 7" of EXPLANATORY stages — never a model-computation percentage.
 *   • LIVE (backend still building): the visible stage advances only when the backend's durable
 *     status reaches it; the active stage shows an indeterminate "in progress" — no fake percentage.
 *   • A failed job shows a recovery state (S6), never success. A stalled build shows the honest
 *     delayed banner (S5) with the composition dim and still.
 *
 * Data flow kept from the shipped version: getLearner / getBrainProfile / getBrainCloneReadiness,
 * 4s readiness poll in live mode, modeForStatus. The visual layer is the BC-P0 kit: hero panel
 * (AIVO Main Brain ↔ transfer stream ↔ Learning Brain), §2 input tiles, §3 XAI insight cards,
 * §4 next steps, §5 governance (doc 02 page structure).
 */

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, ShieldCheck } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { useToast } from "@/components/primitives/Toast";
import { openHelp } from "@/lib/help";
import {
  buildStoryboard,
  modeForStatus,
  profileToDecisions,
  textAlternative,
  learnerLabel,
  groupForDecision,
  groupLabelFor,
  orderDecisions,
  DISCLOSURE,
  PROFILE_CAN_CHANGE,
  IN_FLIGHT_STATUSES,
  type CloneStatus,
  type Decision,
  type ProfileCategory,
  type ReadinessReport,
  type StoryboardStage,
  PROFILE_CATEGORIES,
} from "@/lib/brain-clone";
import { getParentInsightSummary } from "@/lib/api/parent-insights";
import { CATEGORY_COLOR, signatureForBrain } from "./brain-visual";
import { BrainCloneHero } from "./BrainCloneHero";
import { BrainInsightCard } from "./BrainInsightCard";
import { BrainInsightChip } from "./BrainInsightChip";
import { BrainInputSourcesPanel } from "./BrainInputSourcesPanel";
import { BrainGovernanceNotice } from "./BrainGovernanceNotice";
import { BrainErrorState } from "./BrainErrorState";
import { BrainReviewStatus } from "./BrainReviewStatus";
import { ParentDecisionFields } from "./ParentDecisionFields";
import { makeParentBrainDecision, profileWithParentDecision, type ParentBrainDecisionReceipt } from "@/lib/brain-clone/parent-decision";
import { useParentDecision } from "@/lib/brain-clone/use-parent-decision";
import { LearnerBrainVisual } from "./LearnerBrainVisual";
import type { StreamChip } from "./BrainTransferStream";

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/**
 * Client-side stall observation (honest degraded S5 until the BC-06 heartbeat wire lands):
 * true once the SAME in-flight status has been observed unchanged from this page for the whole
 * window. It claims nothing about server telemetry — only what this page has itself seen.
 */
const STALL_OBSERVATION_MS = 120_000;
function useStallObservation(status: CloneStatus, active: boolean): boolean {
  const [stalled, setStalled] = React.useState(false);
  const sinceRef = React.useRef<{ status: CloneStatus; at: number } | null>(null);
  React.useEffect(() => {
    if (!active) {
      sinceRef.current = null;
      setStalled(false);
      return;
    }
    if (sinceRef.current?.status !== status) {
      sinceRef.current = { status, at: Date.now() };
      setStalled(false);
    }
    const id = setInterval(() => {
      if (sinceRef.current && Date.now() - sinceRef.current.at >= STALL_OBSERVATION_MS) setStalled(true);
    }, 5000);
    return () => clearInterval(id);
  }, [status, active]);
  return stalled;
}

/** Per-domain "How you can help" actions (client mapping per doc 07 — concrete, never a guess). */
const HELP_ACTIONS: Partial<Record<ProfileCategory, string>> = {
  strengths: "Add what they love doing to the parent assessment",
  interests: "Share favorite topics and themes in the parent assessment",
  academic_starting_points: "A short baseline activity adds evidence here",
  communication: "Invite their therapist to add input",
  accessibility: "Set accessibility preferences for this learner",
  sensory_support: "Note sensory preferences in the parent assessment",
  attention_pacing: "Share what helps focus at home",
  motivation: "Tell AIVO which rewards and themes work",
  accommodations: "Add supports from school or an IEP",
  curriculum_context: "Connect classroom or curriculum details",
  tutor_strategies: "More lessons will teach AIVO what works",
};

const CATEGORY_DISPLAY: Record<ProfileCategory, string> = {
  strengths: "Strengths",
  interests: "Interests",
  academic_starting_points: "Academic starting points",
  communication: "Communication",
  accessibility: "Accessibility",
  sensory_support: "Sensory support",
  attention_pacing: "Attention & pacing",
  motivation: "Motivation",
  accommodations: "Accommodations",
  curriculum_context: "Curriculum context",
  tutor_strategies: "Tutor strategies",
};

function StageCard({ stage }: { stage: StoryboardStage }) {
  return (
    <Card padding="md">
      <div className="flex items-center gap-2">
        <span className="grid size-6 place-items-center rounded-full bg-action/10 text-xs font-extrabold text-action">
          {stage.index}
        </span>
        <div className="text-sm font-extrabold text-ink">{stage.title}</div>
        {stage.indeterminate && (
          <span className="ml-auto  bg-sky-50 px-2 py-0.5  font-bold text-sky-700">In progress…</span>
        )}
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted">{stage.caption}</p>
      {stage.decisions.length > 0 && (
        <ul className="mt-2.5 flex flex-col gap-2.5">
          {stage.decisions.map((d) => (
            <li key={d.id} className="rounded-lg border border-subtle bg-surface px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="inline-block size-2.5 rounded-full"
                  style={{ background: CATEGORY_COLOR[d.category] }}
                />
                <div className="text-sm font-bold text-ink">{d.title}</div>
              </div>
              <p className="mt-0.5  text-muted">{d.summary}</p>
              {d.whatChanges.length > 0 && (
                <ul className="mt-1.5 ml-4 list-disc  text-muted-strong">
                  {d.whatChanges.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {d.provenance.sources.map((s, i) => (
                  <BrainInsightChip key={`${s.source}_${i}`} kind="source" sourceType={s.source} detail={s.detail} />
                ))}
                <BrainInsightChip kind="confidence" confidence={d.provenance.confidence} />
              </div>
              {d.conflicts?.map((c) => (
                <p key={c.id} className="mt-1.5 rounded-md bg-amber-50 px-2 py-1  text-amber-800">
                  {c.parentCopy}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function BrainCloneWatch({ learnerId }: { learnerId: string }) {
  const router = useRouter();
  const locale = useLocale();
  const narration = useTranslations("brainNarration");
  const decisionCopy = useTranslations("brainNarration.decisions");
  const masteryCopy = useTranslations("common.mastery");
  const { toast } = useToast();
  const reducedMotion = usePrefersReducedMotion();

  // Kept data flow — readiness is authoritative for the durable status.
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const brain = useResult(() => api.getParentBrainReviewProfile(learnerId), [learnerId]);
  const readiness = useResult(() => api.getBrainCloneReadiness(learnerId), [learnerId]);
  // Referral-safe parent-assessment insights (doc 07 row 13 — the audited
  // insights route, reused). Quiet surface: loading/error/none renders nothing.
  const parentInsights = useResult(() => getParentInsightSummary(learnerId), [learnerId]);

  const [visibleCount, setVisibleCount] = React.useState(1);
  const [playing, setPlaying] = React.useState(true);
  const [showText, setShowText] = React.useState(false);
  const [approving, setApproving] = React.useState(false);
  const [receipt, setReceipt] = React.useState<ParentBrainDecisionReceipt>();
  const [retrying, setRetrying] = React.useState(false);
  const [retryCount, setRetryCount] = React.useState(0);
  // AIVO-P1-12 — parent-initiated build state (the pre-build recovery path).
  const [building, setBuilding] = React.useState(false);
  const [buildBlockers, setBuildBlockers] = React.useState<string[]>([]);
  const [adjustOpen, setAdjustOpen] = React.useState(false);
  const [adjustNote, setAdjustNote] = React.useState("");
  const [adjustSaving, setAdjustSaving] = React.useState(false);

  const firstName = learner.data?.firstName ?? narration("learner");
  const label = learnerLabel(firstName);
  const profile = profileWithParentDecision(brain.data, receipt);
  const review = profile?.reviewRevision;
  const checks = useParentDecision(learnerId, review);
  const ready = readiness.data;
  const status = profile?.reviewStatus === "approved" || profile?.reviewStatus === "amended"
    ? profile.reviewStatus
    : profile?.reviewRevision && (profile.reviewStatus === "pending_parent_review" || profile.reviewStatus === "declined")
      && !IN_FLIGHT_STATUSES.includes(ready?.status ?? "awaiting_required_inputs") && ready?.status !== "failed"
      ? "review_required" : ready?.status ?? "awaiting_required_inputs";
  // A DURABLE profile revision exists only in these states (status is the source of truth, not the
  // mere presence of a derived BrainProfile object, which getBrainProfile can synthesize pre-build).
  const realProfile = status === "review_required" || status === "approved" || status === "amended";
  const mode = modeForStatus(status, realProfile);
  const failed = status === "failed";
  const inFlight = IN_FLIGHT_STATUSES.includes(status);
  const delayed = useStallObservation(status, mode === "live" && inFlight);

  const signature = React.useMemo(
    () => signatureForBrain(learnerId, profile?.visualIdentity),
    [learnerId, profile?.visualIdentity],
  );

  const storyboard = React.useMemo(() => {
    if (!profile) return null;
    // BrainProfile is structurally compatible with ProfileLike (MasteryLevel ⊆ string).
    const decisions: Decision[] = profileToDecisions(profile, {
      hasIep: ready?.sources.some((s) => s.type === "iep_document" && s.status === "complete") ?? false,
      completeSources: ready?.sources.filter((s) => s.status === "complete").map((s) => s.type),
      localization: { locale, translate: decisionCopy, mastery: masteryCopy },
    });
    return buildStoryboard({
      learnerFirstName: firstName,
      mode,
      decisions,
      visualSignature: signature,
      localization: { locale, translate: narration },
      live: mode === "live" ? { status, failed } : undefined,
    });
  }, [profile, ready, firstName, mode, signature, status, failed, locale, narration, decisionCopy, masteryCopy]);

  // LIVE: poll the durable status; advance is driven by the backend, never a timer.
  React.useEffect(() => {
    if (mode !== "live" || !inFlight) return;
    const id = setInterval(() => readiness.reload(), 4000);
    return () => clearInterval(id);
  }, [mode, inFlight, readiness]);

  // REPLAY: timed explanatory reveal (clearly a replay, not backend progress). Paused honors control.
  React.useEffect(() => {
    if (!storyboard || mode !== "replay" || reducedMotion || !playing) return;
    if (visibleCount >= storyboard.totalStages) return;
    const id = setTimeout(() => setVisibleCount((c) => Math.min(storyboard.totalStages, c + 1)), 3400);
    return () => clearTimeout(id);
  }, [storyboard, mode, reducedMotion, playing, visibleCount]);

  // Reduced motion or live → reveal exactly what is truthfully reached; otherwise the timed count.
  const revealedCount = React.useMemo(() => {
    if (!storyboard) return 1;
    if (mode === "live") return Math.max(1, storyboard.completedStageCount + 1);
    if (reducedMotion) return storyboard.totalStages;
    return visibleCount;
  }, [storyboard, mode, reducedMotion, visibleCount]);

  if (learner.status === "loading" || brain.status === "loading" || readiness.status === "loading") {
    return <Loading label="Getting things ready…" />;
  }
  if (readiness.status === "error" || !ready) {
    return <ErrorState onRetry={() => readiness.reload()} retryLabel="Try again" helpLabel="Get help" />;
  }

  // S1 / S1b — pre-synthesis waiting (no durable profile yet). Truthful: either prerequisites are
  // missing (checklist with per-item state), or everything is green and the build will start.
  if (!realProfile && !inFlight && !failed) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-6">
        <h1 className="font-heading text-xl font-bold text-ink">
          Almost ready to build {firstName}&apos;s Learning Brain
        </h1>
        <p className="rounded-md bg-surface px-3 py-2  text-muted-strong">{DISCLOSURE}</p>
        {/* the learner brain honestly not built yet — faint dashed outline, nothing lit */}
        <div className="flex justify-center py-2">
          <LearnerBrainVisual
            visualSignature={signature}
            revealRatio={0}
            revealedRegions={[]}
            size={150}
            animate={false}
            reducedMotion={reducedMotion}
          />
        </div>
        <p className="text-center  text-muted">Nothing is built yet — {label} starts here.</p>
        {ready.eligible ? (
          <Card padding="md">
            <div className="flex items-center gap-2 text-emerald-700">
              <Check className="size-4" aria-hidden />
              <span className="text-sm font-extrabold text-ink">Everything needed is ready</span>
            </div>
            <p className="mt-1  text-muted">
              Aivo will create {label} from the evidence you authorized. You&apos;ll review and
              approve it before it changes any lessons.
            </p>
            {buildBlockers.length > 0 && (
              <ul className="mt-2 ml-4 list-disc  text-red-700" role="alert">
                {buildBlockers.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex gap-2">
              {/* AIVO-P1-12: the REAL initiation — this state used to say the
                  build was "starting shortly" while nothing anywhere started
                  it. Same gated build the event triggers run; a blocked
                  outcome renders its blockers instead of a fake promise. */}
              <Button
                disabled={building}
                onClick={async () => {
                  setBuilding(true);
                  setBuildBlockers([]);
                  const r = await api.buildBrainClone(learnerId);
                  setBuilding(false);
                  if (r.status === "success" && r.data) {
                    if (r.data.outcome === "blocked") {
                      setBuildBlockers(r.data.blockers ?? ["The build cannot start yet."]);
                    } else {
                      toast(
                        r.data.outcome === "built" ? "Build started" : "Already built — refreshing",
                        { tone: "success" },
                      );
                      readiness.reload();
                      brain.reload();
                    }
                  } else {
                    toast("Could not start the build", { tone: "error" });
                  }
                }}
              >
                {building ? "Starting…" : `Build ${firstName}'s Learning Brain`}
              </Button>
              <Button variant="secondary" onClick={() => router.push(`/parent/learners/${learnerId}/brain-profile`)}>
                Go to {firstName}&apos;s profile
              </Button>
            </div>
          </Card>
        ) : (
          <Card padding="md">
            <div className="text-sm font-extrabold text-ink">A few things are needed first</div>
            <ul className="mt-2 ml-4 list-disc text-sm text-muted-strong">
              {ready.blockers.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
            {/* Per-item CTAs (design §8.1): each missing required input links
                straight to its real flow — assessment first (it chains into
                the baseline runner), the adaptive baseline directly otherwise. */}
            <div className="mt-3 flex flex-wrap gap-2">
              {ready.sources.some((s) => s.type === "parent_report" && s.status !== "complete") && (
                <Button
                  size="sm"
                  shape="rounded"
                  variant="secondary"
                  // Name travels (the chained baseline copy interpolates it);
                  // when the baseline is already in, come back here after
                  // submitting instead of chaining into a duplicate session.
                  href={`/onboarding/assessment?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(firstName)}${
                    ready.sources.some((s) => s.type === "learner_baseline" && s.status === "complete")
                      ? `&returnTo=${encodeURIComponent(`/parent/learners/${learnerId}/brain-clone-watch`)}`
                      : ""
                  }`}
                >
                  Finish the parent assessment
                </Button>
              )}
              {ready.sources.some(
                (s) =>
                  s.type === "learner_baseline" &&
                  s.status !== "complete" &&
                  s.status !== "awaiting_review",
              ) && (
                <Button
                  size="sm"
                  shape="rounded"
                  variant="secondary"
                  href={`/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(firstName)}`}
                >
                  Take the baseline with {firstName}
                </Button>
              )}
              {/* Finalized baseline, profile review pending: the next step is
                  the REVIEW, never a re-run of the baseline. */}
              {ready.sources.some(
                (s) => s.type === "learner_baseline" && s.status === "awaiting_review",
              ) && (
                <Button
                  size="sm"
                  shape="rounded"
                  variant="secondary"
                  href={`/profile-review/${encodeURIComponent(learnerId)}`}
                >
                  Review the profile changes
                </Button>
              )}
            </div>
          </Card>
        )}
        <BrainInputSourcesPanel readiness={ready} />
      </div>
    );
  }

  // S6 — failed build. Never renders success; retry re-opens the pipeline.
  if (failed) {
    return (
      <BrainErrorState
        learnerFirstName={firstName}
        retryPending={retrying}
        repeatedFailure={retryCount >= 1}
        onRetry={async () => {
          setRetrying(true);
          const r = await api.regenerateBrainClone(learnerId);
          setRetrying(false);
          setRetryCount((c) => c + 1);
          if (r.status === "success") {
            toast("Rebuild started", { tone: "success" });
            readiness.reload();
          } else toast("Could not start a rebuild", { tone: "error" });
        }}
        onHelp={openHelp}
        onBack={() => router.push(`/parent/learners/${learnerId}`)}
      />
    );
  }

  if (!storyboard) {
    return <ErrorState onRetry={() => brain.reload()} retryLabel="Try again" helpLabel="Get help" />;
  }

  const visibleStages = storyboard.stages.slice(0, revealedCount);
  const revealedRegions: ProfileCategory[] = [...new Set(visibleStages.flatMap((s) => s.regionsIlluminated))];
  const currentStage = visibleStages[visibleStages.length - 1] ?? storyboard.stages[0];
  const atEnd = revealedCount >= storyboard.totalStages;
  const canReview = !!review && profile?.reviewStatus === "pending_parent_review";
  const version = review?.brainVersion;

  const allDecisions = orderDecisions(storyboard.stages.flatMap((s) => s.decisions));
  const evidencedCategories = new Set(allDecisions.filter((d) => !d.provenance.needsMoreEvidence).map((d) => d.category));
  const stillLearningCategories = PROFILE_CATEGORIES.filter((c) => !evidencedCategories.has(c));
  const needsMoreCount =
    allDecisions.filter((d) => d.provenance.needsMoreEvidence).length + stillLearningCategories.length;

  // ≤3 traveling chips named for the current stage's groups (fixture-free — derived from decisions).
  const chips: StreamChip[] = [...new Set(currentStage.decisions.map((d) => groupLabelFor(d)))]
    .slice(0, 3)
    .map((labelText, i) => ({ category: currentStage.decisions[i]?.category ?? "strengths", label: labelText }));

  const fullText = textAlternative({ learnerFirstName: firstName, mode, stages: storyboard.stages, localization: { locale, translate: narration } });

  const decide = async (decision: "approved" | "declined") => {
    if (!review || approving || decision === "approved" && (!checks.consentGiven || !checks.raiAcknowledged)) return;
    setApproving(true);
    const r = await api.approveBrainClone(learnerId,
      makeParentBrainDecision(review, decision, checks.consentGiven, checks.raiAcknowledged));
    setApproving(false);
    if (r.status === "success" && r.data) {
      setReceipt(r.data);
      toast(r.data.decision === "approved" ? "Profile approved" : "Profile declined", { tone: "success" });
      checks.clear();
    } else if (r.error?.code === "GUARDIAN_CONSENT_REQUIRED") {
      toast("Guardian consent is required before approval", { tone: "error" });
    } else if (r.error?.code === "BRAIN_REVIEW_CHANGED") {
      checks.clear();
      brain.reload();
      readiness.reload();
      toast("Review the latest profile before deciding again", { tone: "error" });
    } else {
      toast("Could not confirm your decision. Try the same decision again.", { tone: "error" });
    }
  };

  const saveAdjust = async () => {
    setAdjustSaving(true);
    // A parent adjustment is REAL: it persists the note and re-opens the profile for review
    // (regenerateBrainClone → pending_parent_review) — input influences the profile, never discarded.
    const r = await api.regenerateBrainClone(learnerId, adjustNote);
    setAdjustSaving(false);
    setAdjustOpen(false);
    if (r.status === "success") {
      toast("Thanks — AIVO will re-review with your note", { tone: "success" });
      brain.reload();
      readiness.reload();
    } else {
      toast("Could not save — please try again", { tone: "error" });
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-4"
      data-testid="brain-clone-watch" data-watch-mode={mode} data-brain-status={status}>
      {/* §1 hero */}
      <BrainCloneHero
        learnerFirstName={firstName}
        storyboard={storyboard}
        readiness={ready}
        revealedCount={revealedCount}
        revealedRegions={revealedRegions}
        chips={chips}
        reducedMotion={reducedMotion}
        delayed={delayed}
        playing={playing}
        showText={showText}
        onPauseToggle={() => setPlaying((p) => !p)}
        onSkip={() => setVisibleCount(storyboard.totalStages)}
        onReplay={() => {
          setVisibleCount(1);
          setPlaying(true);
        }}
        onReadAsText={() => setShowText((s) => !s)}
      />

      {mode === "replay" && (
        <p className="text-xs font-bold uppercase tracking-wide text-action">
          Replay — how this profile was built
        </p>
      )}
      <p className="rounded-md bg-surface px-3 py-2 text-xs text-muted-strong">{DISCLOSURE}</p>

      {/* live region: screen-reader narration of the current step (one line per transition) */}
      <p className="sr-only" aria-live="polite" role="status">
        {currentStage.narration}
      </p>

      {/* text alternative for the whole sequence */}
      {showText && (
        <Card padding="md">
          <div className="mb-1  font-extrabold uppercase tracking-wide text-muted">{narration("textVersion")}</div>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-muted-strong">{fullText}</pre>
        </Card>
      )}

      {!atEnd ? (
        <>
          {/* in-progress (live or mid-replay): the revealed stage cards + sources */}
          <BrainInputSourcesPanel readiness={ready} />
          <div className="space-y-3">
            {visibleStages.map((s) => (
              <StageCard key={s.id} stage={s} />
            ))}
          </div>
        </>
      ) : (
        <>
          {/* S2 — review pending banner (synthesis ≠ approval) */}
          {status === "review_required" && (
            <BrainReviewStatus
              learnerLabel={label}
              revision={version}
              onReview={() => {
                document.getElementById("bc-next-steps")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />
          )}

          {/* §2 — how AIVO built this */}
          <BrainInputSourcesPanel readiness={ready} layout="tiles" />

          {/* §3 — what AIVO learned so far */}
          <section aria-labelledby="bc-insights-heading">
            <h2 id="bc-insights-heading" className="font-heading text-base font-bold text-ink">
              What Aivo learned so far
            </h2>
            <p className="mt-0.5  text-muted">
              {evidencedCategories.size} of {PROFILE_CATEGORIES.length} areas have evidence — every
              insight names its source.
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {allDecisions.map((d) => (
                <BrainInsightCard
                  key={d.id}
                  decision={d}
                  helpAction={
                    groupForDecision(d) === "still_learning" && HELP_ACTIONS[d.category]
                      ? { label: HELP_ACTIONS[d.category]! }
                      : undefined
                  }
                />
              ))}
              {/* S4 — areas with no evidence yet: honest "still learning" rows, never filler */}
              {stillLearningCategories.length > 0 && (
                <article className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3.5 lg:col-span-2">
                  <h3 className="text-sm font-bold text-ink">
                    Still learning about {stillLearningCategories.length}{" "}
                    {stillLearningCategories.length === 1 ? "area" : "areas"}
                  </h3>
                  <p className="mt-0.5  text-muted">
                    These regions stay unlit until Aivo has real evidence — Aivo won&apos;t guess.
                  </p>
                  <ul className="mt-2 flex flex-col gap-1.5  text-muted-strong">
                    {stillLearningCategories.map((c) => (
                      <li key={c} className="flex flex-wrap items-center gap-2">
                        <span aria-hidden className="inline-block size-2.5 rounded-full" style={{ background: CATEGORY_COLOR[c] }} />
                        <span className="font-semibold">{CATEGORY_DISPLAY[c]}</span>
                        <span>— still learning about this area.</span>
                        {HELP_ACTIONS[c] && <span className="text-amber-800">How you can help: {HELP_ACTIONS[c]}</span>}
                      </li>
                    ))}
                  </ul>
                </article>
              )}
              {/* Referral-safe parent-assessment insights (doc 07 row 13): the
                  audited assessment-svc insights read. Strengths + interests
                  only — reported evidence with calibrated confidence and the
                  verbatim non-diagnostic boundary. Quiet when absent. */}
              {parentInsights.status === "success" &&
                parentInsights.data &&
                (parentInsights.data.strengths.length > 0 ||
                  parentInsights.data.interests.length > 0) && (
                  <article className="rounded-lg border border-default bg-card px-4 py-3.5 lg:col-span-2">
                    <h3 className="text-sm font-bold text-ink">From your assessment</h3>
                    <p className="mt-0.5  text-muted">
                      What you (and any invited team members) shared — treated as starting
                      hypotheses the baseline verifies, never as measurements.
                    </p>
                    <ul className="mt-2 flex flex-col gap-1.5  text-muted-strong">
                      {[...parentInsights.data.strengths, ...parentInsights.data.interests]
                        .slice(0, 5)
                        .map((insight, i) => (
                          <li key={i} className="flex flex-wrap items-center gap-2">
                            <span aria-hidden>✦</span>
                            <span className="font-semibold">{insight.claim}</span>
                            <span className="rounded-sm bg-slate-100 px-2 py-0.5  font-bold text-slate-600">
                              {insight.confidence >= 0.7
                                ? "High confidence"
                                : insight.confidence >= 0.5
                                  ? "Medium confidence"
                                  : "Early signal"}
                            </span>
                          </li>
                        ))}
                    </ul>
                    {parentInsights.data.disclaimer && (
                      <p className="mt-2  text-muted">
                        {parentInsights.data.disclaimer}
                      </p>
                    )}
                  </article>
                )}
            </div>
          </section>

          {/* §4 — what happens next */}
          <section id="bc-next-steps" aria-labelledby="bc-next-heading" className="scroll-mt-4">
            <h2 id="bc-next-heading" className="font-heading  font-bold text-ink">
              What happens next
            </h2>
            <div className="mt-2.5 grid grid-cols-1 gap-3 lg:grid-cols-3">
              <Card padding="md" className="border-2 border-action/40">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-5 text-emerald-700" aria-hidden />
                  <div className="font-heading  font-bold text-ink">
                    {profile?.status === "approved" ? `${label} is approved`
                      : profile?.reviewStatus === "declined" ? "Profile declined" : "Review & approve the profile"}
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Lessons only change after you do. {PROFILE_CAN_CHANGE}
                </p>
                {canReview && (
                  <div className="mt-2.5 space-y-3">
                    <ParentDecisionFields {...checks} disabled={approving} />
                    <Button disabled={approving || !checks.consentGiven || !checks.raiAcknowledged} onClick={() => decide("approved")}>
                      <Check className="size-4" aria-hidden /> <span className="ml-1">Approve profile</span>
                    </Button>
                    <Button variant="ghost" disabled={approving} onClick={() => decide("declined")}>Decline profile</Button>
                  </div>
                )}
              </Card>
              <Card padding="md">
                <div className="font-heading text-sm font-bold text-ink">Adjust details first</div>
                <p className="mt-1  text-muted">
                  Tell Aivo what to reconsider — your note goes with the profile back into review.
                </p>
                <div className="mt-2.5">
                  <Button variant="ghost" onClick={() => { setAdjustNote(""); setAdjustOpen(true); }}>
                    Adjust details
                  </Button>
                </div>
              </Card>
              <Card padding="md">
                <div className="font-heading  font-bold text-ink">See it in the Living IEP</div>
                <p className="mt-1  text-muted">
                  Governed items go through team review — IEP changes only happen there.
                </p>
                <div className="mt-2.5">
                  <Button variant="ghost" onClick={() => router.push(`/parent/learners/${learnerId}/iep`)}>
                    Open the Living IEP
                  </Button>
                </div>
              </Card>
            </div>
            {needsMoreCount >= 2 && (
              <p className="mt-2.5 rounded-md bg-surface px-3 py-2 text-xs text-muted-strong">
                Wait for more evidence — Aivo will tell you when it has enough to say more.
              </p>
            )}
          </section>

          {/* §5 — governance */}
          <BrainGovernanceNotice variant="full" />
        </>
      )}

      {/* adjust-note modal (note → regenerate → pending review; kept real behavior) */}
      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Adjust details first"
        description={`Tell AIVO what to reconsider about ${label}. Your note is saved with the profile and it returns to review — lessons don't change until you approve.`}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAdjustOpen(false)}
              className="rounded-md border border-subtle bg-card px-4 py-2 text-sm font-extrabold text-muted-strong hover:bg-surface"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveAdjust}
              disabled={adjustSaving || !adjustNote.trim()}
              className="rounded-md bg-action hover:bg-action-hover px-4 py-2 text-sm font-extrabold text-white  hover:brightness-105 disabled:opacity-60"
            >
              Send for re-review
            </button>
          </>
        }
      >
        <label htmlFor="bc-adjust-note" className="mb-2 block text-sm font-extrabold text-slate-700">
          What should Aivo reconsider?
        </label>
        <textarea
          id="bc-adjust-note"
          value={adjustNote}
          onChange={(e) => setAdjustNote(e.target.value)}
          rows={3}
          className="min-h-[80px] w-full rounded-input border border-default bg-card px-3.5 py-2.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:border-action focus:ring-4 focus:ring-action/15"
        />
      </Modal>
    </div>
  );
}

export default BrainCloneWatch;
