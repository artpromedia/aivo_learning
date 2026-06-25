"use client";

/**
 * BrainCloneWatch — the parent-facing Brain Clone experience (prompt §5–§10, §13).
 *
 * Truthful by construction:
 *   • REPLAY (profile already built): an explanatory, replayable walk-through. The stepper shows
 *     "Step N of 7" of EXPLANATORY stages — never a model-computation percentage.
 *   • LIVE (backend still building): the visible stage advances only when the backend's durable
 *     status reaches it; the active stage shows an indeterminate "in progress" — no fake percentage.
 *   • A failed job shows a recovery state, never success.
 *
 * Every conclusion carries its evidence provenance and confidence; conflicts are surfaced; an AIVO
 * inference is labelled as such. The screen-reader narration + full text alternative make the whole
 * sequence accessible, and prefers-reduced-motion renders the brains statically with all copy intact.
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { Brain, Play, Pause, SkipForward, RotateCcw, Check, ShieldCheck, AlertTriangle, FileText } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { useToast } from "@/components/primitives/Toast";
import { TwoBrainsVisual, CATEGORY_COLOR } from "./TwoBrainsVisual";
import {
  buildStoryboard,
  modeForStatus,
  profileToDecisions,
  textAlternative,
  openingCopy,
  DISCLOSURE,
  PRIVACY_NOTE,
  PROFILE_CAN_CHANGE,
  IN_FLIGHT_STATUSES,
  type ConfidenceLevel,
  type Decision,
  type ProfileCategory,
  type ReadinessReport,
  type StoryboardStage,
  type VisualSignature,
} from "@/lib/brain-clone";

const CONFIDENCE_LABEL: Record<ConfidenceLevel, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Early signal",
  needs_more_evidence: "Needs more evidence",
};

/** Deterministic visual signature from the learner id (stable, no randomness). */
function signatureFor(learnerId: string): VisualSignature {
  let h = 0;
  for (let i = 0; i < learnerId.length; i++) h = (h * 31 + learnerId.charCodeAt(i)) % 360;
  return { primaryHue: h, accentHues: [(h + 150) % 360, (h + 40) % 360], pulseMs: 1400 };
}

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

function ProvenanceChips({ decision }: { decision: Decision }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {decision.provenance.sources.map((s, i) => (
        <span
          key={`${s.source}_${i}`}
          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
            s.source === "system_inference"
              ? "bg-slate-100 text-slate-600"
              : "bg-primary/10 text-primary-dark"
          }`}
        >
          {s.label}
          {s.detail ? ` · ${s.detail}` : ""}
        </span>
      ))}
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
          decision.provenance.needsMoreEvidence
            ? "bg-amber-50 text-amber-700"
            : decision.provenance.confidence === "high"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-sky-50 text-sky-700"
        }`}
      >
        {CONFIDENCE_LABEL[decision.provenance.confidence]}
      </span>
    </div>
  );
}

function StageCard({ stage }: { stage: StoryboardStage }) {
  return (
    <Card padding="md">
      <div className="flex items-center gap-2">
        <span className="grid size-6 place-items-center rounded-full bg-primary/10 text-[11px] font-extrabold text-primary-dark">
          {stage.index}
        </span>
        <div className="text-[13px] font-extrabold text-ink">{stage.title}</div>
        {stage.indeterminate && (
          <span className="ml-auto rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700">In progress…</span>
        )}
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">{stage.caption}</p>
      {stage.decisions.length > 0 && (
        <ul className="mt-2.5 flex flex-col gap-2.5">
          {stage.decisions.map((d) => (
            <li key={d.id} className="rounded-[12px] border border-subtle bg-surface px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="inline-block size-2.5 rounded-full"
                  style={{ background: CATEGORY_COLOR[d.category] }}
                />
                <div className="text-[13px] font-bold text-ink">{d.title}</div>
              </div>
              <p className="mt-0.5 text-[12.5px] text-muted">{d.summary}</p>
              {d.whatChanges.length > 0 && (
                <ul className="mt-1.5 ml-4 list-disc text-[12.5px] text-muted-strong">
                  {d.whatChanges.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              <ProvenanceChips decision={d} />
              {d.conflicts?.map((c) => (
                <p key={c.id} className="mt-1.5 rounded-md bg-amber-50 px-2 py-1 text-[12px] text-amber-800">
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

function SourcePanel({ readiness }: { readiness: ReadinessReport }) {
  const complete = readiness.sources.filter((s) => s.status === "complete");
  const pending = readiness.sources.filter((s) => s.status === "pending");
  const excluded = readiness.sources.filter((s) => s.status === "excluded");
  return (
    <Card padding="md">
      <div className="text-[13px] font-extrabold text-ink">Built from {complete.length} sources</div>
      <ul className="mt-2 flex flex-col gap-1 text-[13px]">
        {complete.map((s) => (
          <li key={s.type} className="flex items-center gap-2 text-emerald-700">
            <Check className="size-3.5" aria-hidden /> <span className="text-ink">{s.label}</span>
          </li>
        ))}
        {pending.map((s) => (
          <li key={s.type} className="flex items-center gap-2 text-muted">
            <span aria-hidden className="inline-block size-3 rounded-full border border-muted-faint" /> {s.label}
            <span className="text-[11px]">(not submitted yet)</span>
          </li>
        ))}
        {excluded.map((s) => (
          <li key={s.type} className="flex items-center gap-2 text-amber-700">
            <AlertTriangle className="size-3.5" aria-hidden /> {s.label}
            <span className="text-[11px]">(excluded: {s.excludedReason})</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function BrainCloneWatch({ learnerId }: { learnerId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const reducedMotion = usePrefersReducedMotion();

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const brain = useResult(() => api.getBrainProfile(learnerId), [learnerId]);
  const readiness = useResult(() => api.getBrainCloneReadiness(learnerId), [learnerId]);

  const [visibleCount, setVisibleCount] = React.useState(1);
  const [playing, setPlaying] = React.useState(true);
  const [showText, setShowText] = React.useState(false);
  const [approving, setApproving] = React.useState(false);

  const firstName = learner.data?.firstName ?? "Your learner";
  const profile = brain.data;
  const ready = readiness.data;
  const status = ready?.status ?? "awaiting_required_inputs";
  // A DURABLE profile revision exists only in these states (status is the source of truth, not the
  // mere presence of a derived BrainProfile object, which getBrainProfile can synthesize pre-build).
  const realProfile = status === "review_required" || status === "approved" || status === "amended";
  const mode = modeForStatus(status, realProfile);
  const failed = status === "failed";

  const signature = React.useMemo(() => signatureFor(learnerId), [learnerId]);

  const storyboard = React.useMemo(() => {
    if (!profile) return null;
    // BrainProfile is structurally compatible with ProfileLike (MasteryLevel ⊆ string).
    const decisions: Decision[] = profileToDecisions(profile, {
      hasIep: ready?.sources.some((s) => s.type === "iep_document" && s.status === "complete") ?? false,
    });
    return buildStoryboard({
      learnerFirstName: firstName,
      mode,
      decisions,
      visualSignature: signature,
      live: mode === "live" ? { status, failed } : undefined,
    });
  }, [profile, ready, firstName, mode, signature, status, failed]);

  // LIVE: poll the durable status; advance is driven by the backend, never a timer.
  React.useEffect(() => {
    if (mode !== "live" || !IN_FLIGHT_STATUSES.includes(status)) return;
    const id = setInterval(() => readiness.reload(), 4000);
    return () => clearInterval(id);
  }, [mode, status, readiness]);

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
    return <Loading label="Loading the Brain Clone…" />;
  }
  if (readiness.status === "error" || !ready) {
    return <ErrorState onRetry={() => readiness.reload()} retryLabel="Try again" helpLabel="Get help" />;
  }

  // No durable profile yet. Be truthful: either prerequisites are missing, or it is ready to build.
  if (!realProfile && status !== "failed") {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-6">
        <h1 className="font-heading text-xl font-bold text-ink">Building {firstName}&apos;s AIVO learning brain</h1>
        <p className="text-[14px] text-muted">{DISCLOSURE}</p>
        {ready.eligible ? (
          <Card padding="md">
            <div className="text-[13px] font-extrabold text-ink">Everything needed is ready</div>
            <p className="mt-1 text-[13px] text-muted">
              AIVO will create {firstName}&apos;s learning brain from the evidence you authorized. You&apos;ll be
              able to review and approve it before it changes any lessons.
            </p>
            <div className="mt-3">
              <Button onClick={() => router.push(`/parent/learners/${learnerId}/brain-profile`)}>
                Go to {firstName}&apos;s brain
              </Button>
            </div>
          </Card>
        ) : (
          <Card padding="md">
            <div className="text-[13px] font-extrabold text-ink">A few things are needed first</div>
            <ul className="mt-2 ml-4 list-disc text-[13px] text-muted-strong">
              {ready.blockers.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </Card>
        )}
        <SourcePanel readiness={ready} />
      </div>
    );
  }

  // Failure state (prompt §17).
  if (failed) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-6">
        <div className="flex items-center gap-2 text-amber-700">
          <AlertTriangle className="size-5" aria-hidden />
          <h1 className="font-heading text-xl font-bold">We hit a snag building the profile</h1>
        </div>
        <p className="text-[14px] text-muted">
          Nothing you completed was lost. AIVO can try again from the assessments and support
          information you authorized.
        </p>
        <div className="flex gap-2">
          <Button
            onClick={async () => {
              const r = await api.regenerateBrainClone(learnerId);
              if (r.status === "success") {
                toast("Rebuild started", { tone: "success" });
                readiness.reload();
              } else toast("Could not start a rebuild", { tone: "error" });
            }}
          >
            Try again
          </Button>
          <Button variant="ghost" onClick={() => router.push(`/parent/learners/${learnerId}`)}>
            Back to learner
          </Button>
        </div>
      </div>
    );
  }

  if (!storyboard) {
    return <ErrorState onRetry={() => brain.reload()} retryLabel="Try again" helpLabel="Get help" />;
  }

  const visibleStages = storyboard.stages.slice(0, revealedCount);
  const revealedRegions: ProfileCategory[] = [...new Set(visibleStages.flatMap((s) => s.regionsIlluminated))];
  const currentStage = visibleStages[visibleStages.length - 1] ?? storyboard.stages[0];
  const opening = openingCopy(firstName, mode);
  const atEnd = revealedCount >= storyboard.totalStages;
  const canApprove = profile?.status !== "approved" && (status === "review_required" || mode === "replay");

  const fullText = textAlternative({ learnerFirstName: firstName, mode, stages: storyboard.stages });

  return (
    <div className="mx-auto max-w-2xl space-y-4 py-4">
      {/* header + disclosure */}
      <header className="space-y-1.5">
        <div className="flex items-center gap-2">
          <Brain className="size-5 text-primary" aria-hidden />
          <h1 className="font-heading text-xl font-bold text-ink">{opening.title}</h1>
        </div>
        <p className="text-[14px] leading-relaxed text-muted">{opening.body}</p>
        <p className="rounded-[10px] bg-surface px-3 py-2 text-[12.5px] text-muted-strong">{DISCLOSURE}</p>
        {mode === "replay" && (
          <p className="text-[12px] font-bold uppercase tracking-wide text-primary-dark">Replay — how this profile was built</p>
        )}
      </header>

      {/* the two brains */}
      <Card padding="md">
        <TwoBrainsVisual
          learnerFirstName={firstName}
          visualSignature={signature}
          revealRatio={revealedCount / storyboard.totalStages}
          revealedRegions={revealedRegions}
          reducedMotion={reducedMotion}
          building={mode === "live" && IN_FLIGHT_STATUSES.includes(status)}
        />

        {/* explanatory stepper — completed EXPLANATORY stages, never a model % */}
        <div className="mt-3 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-primary transition-all"
              style={{ width: `${(revealedCount / storyboard.totalStages) * 100}%` }}
            />
          </div>
          <span className="text-[11px] font-bold text-muted">
            Step {Math.min(revealedCount, storyboard.totalStages)} of {storyboard.totalStages}
          </span>
        </div>

        {/* controls */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {mode === "replay" && !reducedMotion && (
            <>
              <Button size="sm" shape="rounded" variant="ghost" onClick={() => setPlaying((p) => !p)}>
                {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                <span className="ml-1">{playing ? "Pause" : "Play"}</span>
              </Button>
              <Button size="sm" shape="rounded" variant="ghost" onClick={() => setVisibleCount(storyboard.totalStages)}>
                <SkipForward className="size-4" aria-hidden /> <span className="ml-1">Skip</span>
              </Button>
              <Button
                size="sm"
                shape="rounded"
                variant="ghost"
                onClick={() => {
                  setVisibleCount(1);
                  setPlaying(true);
                }}
              >
                <RotateCcw className="size-4" aria-hidden /> <span className="ml-1">Replay</span>
              </Button>
            </>
          )}
          <Button size="sm" shape="rounded" variant="ghost" onClick={() => setShowText((s) => !s)} aria-pressed={showText}>
            <FileText className="size-4" aria-hidden /> <span className="ml-1">{showText ? "Hide text" : "Read as text"}</span>
          </Button>
        </div>
      </Card>

      {/* live region: screen-reader narration of the current step (prompt §13) */}
      <p className="sr-only" aria-live="polite" role="status">
        {currentStage.narration}
      </p>

      {/* text alternative for the whole sequence */}
      {showText && (
        <Card padding="md">
          <div className="mb-1 text-[12px] font-extrabold uppercase tracking-wide text-muted-faint">Text version</div>
          <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-muted-strong">{fullText}</pre>
        </Card>
      )}

      {/* readiness sources */}
      <SourcePanel readiness={ready} />

      {/* revealed stages */}
      <div className="space-y-3">
        {visibleStages.map((s) => (
          <StageCard key={s.id} stage={s} />
        ))}
      </div>

      {/* approval / review (prompt §6 Stage 7) */}
      {atEnd && (
        <Card padding="md">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-emerald-600" aria-hidden />
            <div className="font-heading text-[15px] font-bold text-ink">
              {profile?.status === "approved" ? `${firstName}'s learning brain is approved` : `${firstName}'s learning brain is ready for review`}
            </div>
          </div>
          <p className="mt-1 text-[13px] text-muted">{PROFILE_CAN_CHANGE}</p>
          <p className="mt-1 text-[12.5px] text-muted-strong">{PRIVACY_NOTE}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {canApprove && (
              <Button
                disabled={approving}
                onClick={async () => {
                  setApproving(true);
                  const r = await api.approveBrainClone(learnerId);
                  setApproving(false);
                  if (r.status === "success") {
                    toast("Profile approved", { tone: "success" });
                    brain.reload();
                    readiness.reload();
                  } else {
                    toast("Could not approve — please try again", { tone: "error" });
                  }
                }}
              >
                <Check className="size-4" aria-hidden /> <span className="ml-1">Approve profile</span>
              </Button>
            )}
            <Button variant="ghost" onClick={() => router.push(`/parent/learners/${learnerId}/brain-profile`)}>
              Review &amp; correct details
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

export default BrainCloneWatch;
