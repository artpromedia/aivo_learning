"use client";

/**
 * Tutor preview + locked-tutor screens (board 4e, handoff slice D11; Aivo
 * redesign W1 §7.4/§7.5).
 *
 * · Preview (unlocked): hero band, identity from the canonical registries,
 *   three concrete sample activities drawn from a CLOSED set keyed by the
 *   tutor's shell archetype, the honesty line that a preview costs nothing,
 *   and a Start CTA pointing at the tutor's lesson shell.
 * · Locked: the branded, non-manipulative ask-my-grown-up flow. The request
 *   goes through the REAL billing-svc upgrade-request API (idempotent,
 *   parent-notified); "sent" renders ONLY on server confirmation, failure is
 *   visible and retryable (W1 §11 lock machine: real, not simulated).
 *
 * Truthfulness rules specific to this screen:
 *   · The why line is assembled from real reads only. "Recommended for you"
 *     appears when a ready run for this tutor exists, the recency line when a
 *     real visit exists, and the interest attribution from the server's own
 *     reasonCode. Absent evidence renders nothing.
 *   · Interest personalization requires resolution.state === "known", exactly
 *     as on discovery. A pending or forbidden profile read gets no theming.
 *   · The sample activities are authored per archetype and describe what the
 *     shell can actually do. An archetype with no entry renders no section
 *     rather than a placeholder.
 *   · A preview does not prepare a session, so it reserves no usage. The
 *     honesty line states that, and the route never calls prepare.
 */

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";
import { getTutorShell, type ShellArchetype } from "@aivo/lesson-shell/client";
import * as api from "@/lib/api";
import {
  getLearnerInterests,
  usableInterestTheme,
  type LearnerInterestsPayload,
} from "@/lib/api/learner-interests";
import { useResult } from "@/lib/api/useResult";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { ctaKindFor, TUTOR_IDS } from "@aivo/ui-state-contracts";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { INTEREST_EMOJI } from "@/components/learner/discovery/InterestControlSheet";
import { EntryCheckOffer } from "@/components/learner/entry-check/EntryCheckOffer";
import { listAdaptiveDomains } from "@/lib/api/adaptive-learning";
import { effectiveReadiness, getTutorReadiness, PREPARATION_STATUS_KEYS, type TutorReadiness } from "@/lib/api/tutor-readiness";
import { LearnerNextStep } from "./lesson-shell/LearnerNextStep";
import { registerForGrade, resolveLearnerOutcome } from "@/lib/lesson-shell/learnerOutcome";
import { openHelp } from "@/lib/help";
import type { Result } from "@/lib/contracts/types";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffectiveAvailability } from "@/lib/api/useEffectiveAvailability";
import { availabilityKey, revalidateForStart, tutorAvailabilityState } from "@/lib/api/effective-availability";
import { TutorAvailability } from "./TutorAvailability";

function relativeDay(iso?: string): string {
  const at = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(at)) return "";
  const days = Math.round((Date.now() - at) / 86_400_000);
  try {
    return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(-days, "day");
  } catch {
    return new Date(at).toLocaleDateString();
  }
}

/** Same deliberate "we did not ask" as discovery: a settled loading Result. */
const INTERESTS_NOT_ASKED: Result<LearnerInterestsPayload> = { status: "loading" };

/**
 * Board 4e asks for exactly three concrete sample activities per tutor. They
 * are keyed by the shell ARCHETYPE, which is the backend-authoritative answer
 * to "what kind of room is this", so the samples can never drift away from
 * what the shell is actually able to render. Each entry pairs a decorative
 * glyph with a copy key; the label is always the text, never the glyph.
 *
 * Closed on purpose. A tutor whose archetype is not listed (the homework desk,
 * which has no preview route) renders no sample section at all rather than a
 * plausible-looking placeholder.
 */
const SAMPLE_GLYPHS: Partial<Readonly<Record<ShellArchetype, readonly [string, string, string]>>> = {
  math_workspace: ["🔢", "✏️", "🧩"],
  reading_room: ["📖", "🔤", "💬"],
  discovery_lab: ["🔬", "🔭", "🗂️"],
  time_machine: ["🏛️", "🧭", "💭"],
  code_studio: ["💻", "🔁", "🐞"],
  voice_room: ["🗣️", "👂", "📣"],
  calm_corner: ["💜", "🌬️", "🤝"],
  explorer_deck: ["🌍", "🧭", "🏞️"],
  music_studio: ["👏", "🥁", "🎧"],
  movement_mat: ["🏃", "🤸", "🎯"],
  language_cafe: ["🌐", "🔊", "🃏"],
  maker_bench: ["⚙️", "📐", "🛠️"],
  planning_desk: ["🗓️", "✅", "⏳"],
  art_studio: ["🎨", "✏️", "🖼️"],
};

const SAMPLE_SLOTS = ["a", "b", "c"] as const;

const ASSIGNMENT_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** Read failures whose copy offers "check again" (tutorAvailability.*). */
const RETRYABLE_STATUSES: readonly string[] = ["unavailable", "stale", "invalid", "unauthorized"];

/**
 * The stage href for Start, carrying ONLY an allowlisted, well-formed teacher
 * assignment identity. learning-svc validates tenant/learner/tutor/assignment
 * and binds the objective at prepare (409 assignment_changed/withdrawn feed the
 * stage's recovery banner); anything malformed is dropped, never forwarded.
 */
export function assignedStageHref(tutorId: string, params: { get(key: string): string | null }): { href: string; assigned: boolean } {
  const base = `/learner/stage/${encodeURIComponent(tutorId)}`;
  const assignmentId = params.get("assignmentId");
  if (!assignmentId || !ASSIGNMENT_ID.test(assignmentId)) return { href: base, assigned: false };
  const qs = new URLSearchParams({ assignmentId });
  const version = params.get("assignmentVersion");
  if (version && /^[1-9]\d{0,8}$/.test(version)) qs.set("assignmentVersion", version);
  return { href: `${base}?${qs.toString()}`, assigned: true };
}

export function TutorPreviewClient({ learnerId, tutorId, sessionUserId }: { learnerId: string; tutorId: string; sessionUserId?: string | null; language?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const ta = useTranslations("tutorAvailability");
  const t = useTranslations("learner.stages");
  const tp = useTranslations("learner.preview");
  const td = useTranslations("learner.discovery");
  const tt = useTranslations("tutors");
  const tc = useTranslations("common");
  const tr = useTranslations("learner.readiness");

  const presentation = useLearnerPresentation(learnerId);
  const { resolution } = presentation;
  const profile = presentation.learner;
  const gradeBand = profile?.status === "success" && profile.data?.id === learnerId ? profile.data.gradeBand || null : null;
  const scope = { sessionUserId, learnerId, tutorKey: tutorId, gradeBand };
  const stageEntry = assignedStageHref(tutorId, params);
  const assignedGoal = stageEntry.assigned;
  const availability = useEffectiveAvailability(scope, profile?.status !== "loading" && !(profile?.status === "success" && profile.data && profile.data.id !== learnerId));
  const currentKey = React.useRef(availabilityKey(scope));
  currentKey.current = availabilityKey(scope);
  const [starting, setStarting] = React.useState(false);
  const startingRef = React.useRef(false);
  const [denial, setDenial] = React.useState<string | null>(null);
  const availabilityState = tutorAvailabilityState(availability.result, tutorId);
  const availabilityStatus = availability.result.status;
  React.useEffect(() => { setDenial(null); startingRef.current = false; setStarting(false); }, [sessionUserId, learnerId, tutorId, gradeBand]);
  const explanationRef = React.useRef<HTMLDivElement | null>(null);
  // Start cannot start: the availability answer (or the last Start's
  // revalidation) says no. The control then looks and reads disabled, and a
  // press takes the learner to the sentence that says why.
  const cannotStart = !!denial || !["available", "practice_only"].includes(availabilityState);
  const start = async () => {
    if (startingRef.current || startBlocked) return;
    if (cannotStart) {
      explanationRef.current?.focus();
      return;
    }
    const key = currentKey.current;
    startingRef.current = true;
    setStarting(true);
    const result = await revalidateForStart(scope);
    if (currentKey.current !== key) return;
    if (result.allowed) router.push(stageEntry.href);
    else { startingRef.current = false; setStarting(false); setDenial(result.state); availability.retry(); }
  };
  const tutors = useResult(() => api.listTutorsForLearner(learnerId), [learnerId]);
  const runs = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  // The domain summary is authoritative about which tutor has an entry check
  // and which subject key the offer endpoint accepts.
  const domains = useResult(() => listAdaptiveDomains(learnerId), [learnerId]);
  const [readinessSnapshot, setReadinessSnapshot] = React.useState<{
    learnerId: string;
    tutorId: string;
    status: "ok" | "error";
    row: TutorReadiness | null;
  } | null>(null);
  React.useEffect(() => {
    let live = true;
    let request = 0;
    setReadinessSnapshot({ learnerId, tutorId, status: "error", row: null });
    const refresh = () => {
      const current = ++request;
      void getTutorReadiness(learnerId).then((result) => {
        if (live && current === request) {
          setReadinessSnapshot({
            learnerId,
            tutorId,
            status: result.status,
            row: result.rows.find((item) => item.tutorSlug === tutorId) ?? null,
          });
        }
      });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [learnerId, tutorId]);
  const readiness = readinessSnapshot?.learnerId === learnerId && readinessSnapshot.tutorId === tutorId
    && readinessSnapshot.status === "ok"
    ? readinessSnapshot.row
    : null;
  const readinessState = readiness ? effectiveReadiness(readiness) : undefined;
  const preparation = readiness?.readinessV2?.preparation;
  const learnerOutcome = readiness?.readinessV2 ? resolveLearnerOutcome({ readiness: readiness.readinessV2, register: registerForGrade(gradeBand) }) : null;
  const unavailable = readinessState === "unavailable" || readinessState === "locked" || (learnerOutcome?.kind === "unavailable" && readinessState !== "preparing") || (readinessState === "preparing" && !preparation);
  const preparing = readinessState === "preparing" && !!preparation;
  const startBlocked = unavailable || preparing;
  const showInventoryCopy = !learnerOutcome || ["no_inventory", "objective_unaligned"].some((reason) => learnerOutcome.adult.reasonKey === `learnerOutcome.adult.${reason}`);
  const entryCheckSummary = domains.status === "success"
    ? (domains.data?.domains ?? []).find((d) => d.tutorSlug === tutorId && d.entryCheck?.available)
    : undefined;
  const entryCheckDomain = entryCheckSummary?.subjectKey ?? null;
  const entryCheckAvailable = !!entryCheckSummary && !!entryCheckDomain;
  const [askState, setAskState] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");

  const shell = getTutorShell(tutorId)!;
  const p = presentation.homePresentation();

  // Interest personalization is gated on a KNOWN profile read, exactly as on
  // discovery. The preview asks for nothing at all in any other state.
  const personalizationAllowed = resolution.state === "known";
  const interestsRead = useResult<LearnerInterestsPayload>(
    () => (personalizationAllowed ? getLearnerInterests() : Promise.resolve(INTERESTS_NOT_ASKED)),
    [personalizationAllowed],
  );
  const theme = personalizationAllowed
    ? usableInterestTheme(interestsRead.status === "success" ? interestsRead.data : undefined)
    : null;

  // One preview_started per tutor per mount, and only for a tutor this learner
  // can actually open. The locked screen is an upgrade ask, not a preview.
  const previewReported = React.useRef<string | null>(null);
  const entryForEvent = tutors.status === "success" ? (tutors.data ?? []).find((tut) => tut.id === tutorId) : undefined;
  const previewable = entryForEvent?.unlocked === true;
  React.useEffect(() => {
    if (!previewable || previewReported.current === tutorId) return;
    previewReported.current = tutorId;
    trackLearnerEvent("tutor_preview_started", { tutor: tutorId });
  }, [previewable, tutorId]);

  // Lock-race (doc 03): the preview rendered from an unlocked card, and a
  // fresher entitlement read now says locked. A fact change, not a failure —
  // the banner names it; a cold relaunch shows the plain locked screen (the
  // race is a moment, not a state to persist). Entitlements revalidate on
  // window focus so a server-side flip is actually observable here.
  const sawUnlockedRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (previewable) sawUnlockedRef.current = tutorId;
  }, [previewable, tutorId]);
  const lockRace = sawUnlockedRef.current === tutorId && entryForEvent != null && !entryForEvent.unlocked;
  const lockRaceReported = React.useRef(false);
  React.useEffect(() => {
    if (!lockRace || lockRaceReported.current) return;
    lockRaceReported.current = true;
    trackLearnerEvent("tutor_lock_race_shown", { tutor: tutorId });
  }, [lockRace, tutorId]);
  const reloadEntitlements = tutors.reload;
  React.useEffect(() => {
    const revalidate = () => reloadEntitlements();
    window.addEventListener("focus", revalidate);
    return () => window.removeEventListener("focus", revalidate);
  }, [reloadEntitlements]);
  const lockRaceBannerRef = React.useRef<HTMLParagraphElement | null>(null);
  React.useEffect(() => {
    if (lockRace) lockRaceBannerRef.current?.focus();
  }, [lockRace]);

  if (tutors.status === "loading") {
    return (
      <main id="main" data-testid={TUTOR_IDS.previewFor("loading")} className="mx-auto max-w-[760px] px-6 py-8">
        <Loading label={tc("states.loading")} />
      </main>
    );
  }
  if (tutors.status === "error") {
    return (
      <main id="main" className="mx-auto max-w-[760px] px-6 py-8">
        <ErrorState onRetry={tutors.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      </main>
    );
  }

  const entry = (tutors.data ?? []).find((tut) => tut.id === tutorId);
  // FAIL CLOSED (doc 03): a tutor missing from the entitlement payload is
  // locked with reason unknown — never rendered unlocked on absent evidence.
  const locked = entry ? !entry.unlocked : true;
  const subjectLabel = entry ? tt(`subjects.${entry.subject}` as never) : shell.subject;
  const samples = SAMPLE_GLYPHS[shell.archetype];

  async function askGrownup() {
    if (askState === "sending") return;
    setAskState("sending");
    const res = await api.requestParentUpgrade(learnerId, { tutorKey: tutorId });
    // Server-confirmed only: "sent" never renders optimistically.
    setAskState(res.status === "success" ? "sent" : "failed");
  }

  if (locked) {
    return (
      <main
        id="main"
        data-testid={TUTOR_IDS.previewFor(lockRace ? "lock-race" : "locked")}
        className="min-h-[60vh]"
        style={{ background: "var(--learner-warm-page)" }}
      >
        <div className="mx-auto flex max-w-[640px] flex-col gap-4 px-6 py-7">
          {lockRace && (
            <p
              ref={lockRaceBannerRef}
              tabIndex={-1}
              role="alert"
              aria-live="polite"
              className="rounded-2xl px-4 py-3 text-sm font-extrabold"
              style={{
                background: "var(--session-saving-bg, #FEF3C7)",
                color: "var(--session-saving-fg, #8A5A00)",
                border: "1.5px solid var(--session-saving-fg, #8A5A00)",
              }}
            >
              {t("lockRaceBanner", { name: shell.name })}
            </p>
          )}
          <div className="flex items-center gap-3.5">
            <Link
              href="/learner/stages"
              aria-label={t("previewBackAria")}
              className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-lg"
              style={{ border: "1.5px solid var(--learner-warm-control-border)" }}
            >
              <span aria-hidden>←</span>
            </Link>
            <span className="text-sm font-extrabold uppercase tracking-[0.04em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
              {subjectLabel}
            </span>
          </div>

          <div
            className="flex flex-col items-center gap-3 bg-white px-6 py-[30px] text-center"
            style={{ borderRadius: 8, border: "1px solid var(--learner-warm-card-border)" }}
          >
            <span
              aria-hidden
              className="flex size-24 items-center justify-center rounded-2xl border border-subtle bg-surface text-ink"
            >
              <SubjectIcon tutorId={tutorId} className="size-12" />
            </span>
            {askState === "idle" && (
              <>
                <h1 className="font-heading text-2xl font-semibold" style={{ color: "var(--learner-warm-ink)" }}>
                  {t("lockedNotInPlan", { name: subjectLabel })}
                </h1>
                <p className="max-w-[400px] text-base font-semibold leading-relaxed" style={{ color: "var(--learner-warm-ink-soft)" }}>
                  {t("lockedExpansion", { name: subjectLabel, subject: subjectLabel })}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    data-testid={TUTOR_IDS.previewLockedAsk}
                    onClick={askGrownup}
                    className="inline-flex min-h-[52px] items-center rounded-full px-6 font-heading  font-semibold text-white hover:bg-[var(--brand-700)]"
                    style={{ background: "var(--aivo-primary, var(--brand-600))" }}
                  >
                    {t("askGrownupCta")}
                  </button>
                  <Link
                    href="/learner/stages"
                    className="inline-flex min-h-12 items-center rounded-full bg-white px-5  font-extrabold"
                    style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "var(--learner-warm-ink-soft)" }}
                  >
                    {t("backToTutors")}
                  </Link>
                </div>
              </>
            )}
            {askState === "sending" && (
              <>
                <h1 className="font-heading  font-semibold" style={{ color: "var(--learner-warm-ink)" }} role="status">
                  {t("lockSending")}
                </h1>
                <span
                  aria-hidden
                  className="h-3 w-[180px] animate-pulse rounded-full"
                  style={{ background: "var(--learner-warm-stage-idle)" }}
                />
              </>
            )}
            {askState === "sent" && (
              <>
                <h1 className="font-heading  font-semibold" style={{ color: "var(--session-saved-fg, #047857)" }} role="status">
                  {t("lockSentTitle")} <span aria-hidden>✓</span>
                </h1>
                <p className="max-w-[400px]  font-semibold leading-relaxed" style={{ color: "var(--learner-warm-ink-soft)" }}>
                  {t("lockSentBody", { name: shell.name })}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                  <Link
                    href="/learner/stages"
                    className="inline-flex min-h-[52px] items-center rounded-full px-6  font-extrabold text-white"
                    style={{ background: "var(--aivo-primary, var(--brand-600))" }}
                  >
                    {t("keepExploring")}
                  </Link>
                  <Link
                    href="/learner"
                    className="inline-flex min-h-12 items-center rounded-full bg-white px-5  font-extrabold"
                    style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "var(--learner-warm-ink-soft)" }}
                  >
                    {t("back")}
                  </Link>
                </div>
              </>
            )}
            {askState === "failed" && (
              <>
                <h1 className="font-heading  font-semibold" style={{ color: "var(--session-saving-fg, #8A5A00)" }} role="status">
                  {t("lockFailedTitle")}
                </h1>
                <p className="max-w-[400px]  font-semibold leading-relaxed" style={{ color: "var(--learner-warm-ink-soft)" }}>
                  {t("lockFailedBody")}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={askGrownup}
                    className="inline-flex min-h-[52px] items-center rounded-full px-6  font-extrabold text-white"
                    style={{ background: "var(--aivo-primary, var(--brand-600))" }}
                  >
                    {tc("actions.tryAgain")}
                  </button>
                  <Link
                    href="/learner/stages"
                    className="inline-flex min-h-12 items-center rounded-full bg-white px-5  font-extrabold"
                    style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "var(--learner-warm-ink-soft)" }}
                  >
                    {t("backToTutors")}
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    );
  }

  // Real recency meta: only when a run with this tutor actually exists.
  const lastVisit =
    runs.status === "success"
      ? (runs.data ?? [])
          .filter((r) => r.tutorId === tutorId && (r.startedAt || r.completedAt))
          .sort((a, b) => Date.parse(b.completedAt ?? b.startedAt ?? "") - Date.parse(a.completedAt ?? a.startedAt ?? ""))[0]
      : undefined;
  const recommended =
    runs.status === "success" && (runs.data ?? []).some((r) => r.tutorId === tutorId && r.status === "ready");
  // CTA semantics are machine-readable (data-cta-kind, doc 03) — derived from
  // the same real reads the meta line uses, through the shared contract fn.
  const tutorRuns = runs.status === "success" ? (runs.data ?? []).filter((r) => r.tutorId === tutorId) : [];
  const ctaKind =
    ctaKindFor(
      { state: "unlocked", freshness: "live", refreshedAt: new Date(0).toISOString() },
      {
        activeSession: null, // resume lives on the stage page, not the preview
        lastCompletedAt: lastVisit?.completedAt ?? null,
        lifetimeSessions: tutorRuns.filter((r) => r.completedAt).length,
        madeForYou: recommended,
      },
    ) ?? "meet";

  return (
    <main
      id="main"
      data-testid={TUTOR_IDS.previewFor("ready")}
      className="min-h-[60vh]"
      style={{ background: "var(--learner-warm-page)" }}
    >
      <div className="mx-auto flex max-w-[760px] flex-col gap-4 px-6 py-7">
        <div className="flex items-center gap-3.5">
          <Link
            href="/learner/stages"
            aria-label={t("previewBackAria")}
            className="grid size-12 shrink-0 place-items-center  bg-white text-lg"
            style={{ border: "1.5px solid var(--learner-warm-control-border)" }}
          >
            <span aria-hidden>←</span>
          </Link>
          <span className="text-sm font-extrabold uppercase tracking-[0.06em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
            {t("previewKicker")}
          </span>
        </div>

        <div
          className="overflow-hidden bg-white"
          style={{ borderRadius: 8, border: "1px solid var(--learner-warm-card-border)" }}
        >
          {/* Hero band */}
          <div
            className="flex flex-col items-start gap-3 p-[26px]"
            style={{ background: `linear-gradient(140deg, ${shell.tint}, var(--brand-wash) 60%, #FFFFFF)` }}
          >
            <span
              aria-hidden
              className="flex size-24 items-center justify-center rounded-2xl border border-subtle bg-white text-ink"
            >
              <SubjectIcon tutorId={tutorId} className="size-12" />
            </span>
            <h1 className="font-heading text-3xl font-semibold" style={{ color: "var(--learner-warm-ink)" }}>
              {subjectLabel}
            </h1>
            <span
              className="rounded-full px-3 py-1 text-xs font-extrabold uppercase"
              style={{ color: "var(--brand-800)", background: "var(--brand-wash)" }}
            >
              {subjectLabel}
            </span>
            <p className="text-base font-bold" style={{ color: "#5B4B8A" }}>
              “{shell.promise}”
            </p>
            {(recommended || lastVisit) && (
              <p className="text-sm font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }} data-visual-mask>
                {[
                  recommended ? t("metaRecommended") : null,
                  lastVisit ? t("metaRecent", { name: shell.name, when: relativeDay(lastVisit.completedAt ?? lastVisit.startedAt) }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {/* Why line, assembled from real reads only. The ready-run half is
                the same evidence the discovery row uses; the interest half is
                the server's own attribution, and both halves are omitted when
                the evidence for them is absent. */}
            {(recommended || theme?.reasonCode) && (
              <p
                data-testid="preview-why"
                className="text-sm font-semibold"
                style={{ color: "var(--learner-warm-ink-soft)" }}
              >
                <span className="font-extrabold">{td("why.label")}</span>{" "}
                {recommended ? td("why.readyRun") : ""}
                {theme?.reasonCode
                  ? `${recommended ? " " : ""}${td(`why.interest.${theme.reasonCode}` as never, { interest: theme.label })}`
                  : ""}
              </p>
            )}
          </div>

          {/* Body */}
          <div className="flex flex-col gap-3.5 px-[26px] pb-[26px] pt-5">
            <h2 className="font-heading text-lg font-semibold" style={{ color: "var(--learner-warm-ink)" }}>
              {samples ? tp("samplesTitle") : t("whatTogether")}
            </h2>
            <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
              {samples ? (
                /* Board 4e: three concrete things this tutor actually does,
                   from the closed archetype-keyed set. */
                SAMPLE_SLOTS.map((slot, i) => (
                  <CapabilityTile
                    key={slot}
                    emoji={samples[i]}
                    title={tp(`samples.${shell.archetype}.${slot}` as never)}
                  />
                ))
              ) : (
                /* No authored set for this archetype: the shell's own
                   definition, never an invented activity. */
                <CapabilityTile avatarSlug={shell.slug} title={shell.shellName ?? shell.shell} body={shell.purpose} />
              )}
            </div>
            {/* A preview does not prepare a session, so nothing is reserved. */}
            <p
              data-testid="preview-honesty"
              className="text-xs font-semibold"
              style={{ color: "var(--learner-warm-ink-soft)" }}
            >
              {tp("honesty")}
            </p>
            {theme && (
              <p
                data-testid="preview-theme-chip"
                className="inline-flex w-fit items-center gap-1.5 rounded-input px-3 py-1 text-xs font-extrabold"
                style={{ background: "var(--brand-wash)", color: "var(--brand-800)" }}
              >
                {INTEREST_EMOJI[theme.slug] && <span aria-hidden>{INTEREST_EMOJI[theme.slug]}</span>}
                {td("themeChip", { interest: theme.label })}
              </p>
            )}
            {entryCheckAvailable && entryCheckDomain ? (
              <EntryCheckOffer learnerId={learnerId} domain={entryCheckDomain} />
            ) : null}
            {startBlocked ? (
              <section
                role="status"
                data-testid={unavailable ? "preview-readiness-unavailable" : "preview-readiness-preparing"}
                className="rounded-2xl border border-subtle bg-card px-4 py-3"
              >
                {(!unavailable || showInventoryCopy) && <>
                  <h3 className="font-extrabold">{unavailable ? tp("readinessUnavailableTitle") : tp("readinessPreparingTitle")}</h3>
                  <p>{unavailable ? tp("readinessUnavailableBody") : tr(PREPARATION_STATUS_KEYS[preparation!.status])}</p>
                </>}
                {unavailable ? (
                  <Link href="/learner/stages" data-testid="preview-pick-another-tutor" className="mt-2 inline-flex min-h-12 items-center font-extrabold">
                    {tp("pickAnotherTutor")}
                  </Link>
                ) : null}
              </section>
            ) : null}
            {learnerOutcome && learnerOutcome.kind !== "ready" && (
              <LearnerNextStep outcome={learnerOutcome} availableActions={["practice", "start_lesson", "baseline", "request_adult_help", "check_later"]} onAction={(action) => {
                if (action === "request_adult_help") openHelp();
                else if (action === "baseline") router.push(`/learner/baseline?learnerId=${encodeURIComponent(learnerId)}`);
                else if (action === "check_later") router.push("/learner/stages");
                else void start();
              }} />
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              {/* The ONE place the availability answer is said (the line
                  already speaks every non-ready status, loading included).
                  Focusable (-1) so a press on a Start that cannot start
                  moves the learner here instead of doing nothing. */}
              <div
                id="tutor-availability-explanation"
                ref={explanationRef}
                tabIndex={-1}
                data-testid="tutor-availability-explanation"
                className="w-full rounded-input focus-visible:outline"
                aria-live="polite"
              >
                <TutorAvailability result={availability.result} tutorKey={tutorId} />
                {denial && denial !== availabilityState && <p role="status">{ta(denial)}</p>}
                {(denial || RETRYABLE_STATUSES.includes(availabilityStatus)) && <button type="button" data-testid="tutor-availability-retry" onClick={() => { setDenial(null); availability.retry(); }} className="min-h-12 px-4 focus-visible:outline">{ta("retry")}</button>}
                {availabilityStatus === "unauthorized" && (
                  <Link href="/learner/stages" data-testid="tutor-availability-pick-another" className="inline-flex min-h-12 items-center px-4 font-extrabold">
                    {tp("pickAnotherTutor")}
                  </Link>
                )}
                {assignedGoal && <p>{ta("assignedGoal")}</p>}
              </div>
              {!startBlocked ? (
                <button
                  type="button"
                  data-testid={TUTOR_IDS.startCta}
                  data-cta-kind={ctaKind}
                  data-start-blocked={cannotStart ? "true" : "false"}
                  aria-disabled={starting || cannotStart}
                  aria-busy={starting || undefined}
                  aria-describedby="tutor-availability-explanation"
                  onClick={() => void start()}
                  className={
                    "inline-flex min-h-14 items-center rounded-input px-[26px] font-heading text-lg font-semibold transition-transform " +
                    (cannotStart ? "cursor-not-allowed" : "text-white active:scale-[0.98]")
                  }
                  style={
                    cannotStart
                      ? {
                          // Looks disabled, not merely announced as disabled:
                          // a flat neutral fill with no lift, readable ink.
                          background: "var(--learner-warm-soft-bg)",
                          border: "1.5px dashed var(--learner-warm-control-border)",
                          color: "var(--learner-warm-ink-soft)",
                        }
                      : {
                          background: "linear-gradient(135deg, var(--aivo-primary, var(--brand-600)), var(--brand-700))",
                          boxShadow: "0 8px 20px rgba(91,33,182,0.35)",
                        }
                  }
                >
                  {t("startWith", { name: shell.name })}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  try {
                    window.speechSynthesis?.speak(
                      new SpeechSynthesisUtterance(`${shell.name}. ${shell.promise} ${shell.purpose}`),
                    );
                  } catch {
                    /* silence stays silent */
                  }
                }}
                className="inline-flex min-h-12 items-center gap-1.5 rounded-input bg-white px-4 text-sm font-extrabold"
                style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "var(--learner-warm-ink-soft)" }}
              >
                <LearnerUiIcon name="volume" className="size-4" /> {t("hearAbout", { name: shell.name })}
              </button>
            </div>
            <p className="text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
              {t("picksUp")}
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

/**
 * One sample-activity tile. The glyph is decoration and is hidden from
 * assistive technology; the title is the name, so a tile is never emoji-only.
 * `body` is optional because a sample activity is one short phrase and padding
 * it out with a second invented sentence would be exactly the wrong move.
 */
function CapabilityTile({ emoji, avatarSlug, title, body }: { emoji?: string; avatarSlug?: string; title: string; body?: string }) {
  return (
    <div
      className="flex flex-col gap-1 rounded-2xl px-3.5 py-3"
      style={{
        background: "var(--learner-warm-soft-bg)",
        border: "1px solid var(--learner-warm-soft-border)",
      }}
    >
      {avatarSlug ? <SubjectIcon tutorId={avatarSlug} className="size-6" /> : <span aria-hidden className="text-xl">{emoji}</span>}
      <span className="text-sm font-extrabold" style={{ color: "var(--learner-warm-ink)" }}>
        {title}
      </span>
      {body && (
        <span className="text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
          {body}
        </span>
      )}
    </div>
  );
}
