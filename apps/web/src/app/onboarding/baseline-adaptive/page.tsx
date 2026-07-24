"use client";

/**
 * Server-authoritative adaptive baseline runner (adaptiveBaselineV2).
 *
 * Unlike the legacy `/onboarding/baseline` page — which holds a fixed question
 * list and computes `correct` client-side — this runner asks the server for one
 * render-safe item at a time and submits ONLY the chosen option. The server
 * (assessment-svc `/api/baseline/*`) owns the bank, the answer key, the item
 * parameters, item selection, scoring, and the stopping rule. Reached via the
 * BFF proxy with the learner/parent JWT.
 *
 * The onboarding flow routes here instead of `/onboarding/baseline` when
 * GET /api/onboarding/baseline-config reports `adaptive: true` — i.e. when the
 * server resolves the `adaptiveBaselineV2` enterprise flag
 * (AIVO_FEATURE_ADAPTIVE_BASELINE_V2, via @aivo/feature-flags) as ON **and**
 * ASSESSMENT_SVC_URL is configured. Either signal missing → legacy baseline.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  startAdaptiveBaseline,
  respondAdaptiveBaseline,
  finalizeAdaptiveBaseline,
  type RenderItem,
} from "@/lib/api/baseline-new";

const SHELL = "font-rounded flex min-h-screen flex-col bg-[linear-gradient(150deg,#ECE7FB_0%,#E9F3F1_55%,#FBEFF4_100%)] text-[#1C1733]";
// The learner-facing item beats run on the calm dark stage (design handoff
// `AivoBaselineStage`): no correctness reveal, no timers, no XP.
const STAGE = "font-rounded flex min-h-screen flex-col bg-[#1e1b4b] text-[#f1f5f9]";

/** Response-mode choices for the access check beat (design spec §5 subset). */
const RESPONSE_MODES = [
  { id: "touch", label: "Tapping choices", emoji: "👆" },
  { id: "keyboard", label: "Mouse & keyboard", emoji: "⌨️" },
  { id: "speech", label: "Saying answers out loud", emoji: "🗣️" },
  { id: "partner", label: "With a helper", emoji: "🤝" },
];

export default function AdaptiveBaselinePage() {
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const name = params.get("name") ?? "your child";

  const [item, setItem] = React.useState<RenderItem | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [answered, setAnswered] = React.useState(0);
  const [phase, setPhase] = React.useState<
    "intro" | "assent" | "access" | "loading" | "item" | "finalizing" | "finalizeError" | "done" | "declined" | "error"
  >("intro");
  const [busy, setBusy] = React.useState(false);
  const [assentInfo, setAssentInfo] = React.useState(false);
  const [responseMode, setResponseMode] = React.useState<string | null>(null);
  const [readAloud, setReadAloud] = React.useState<"always" | "onRequest" | "off">("onRequest");
  // Confirm-before-commit: a choice is SELECTED first, then committed with
  // "That's my answer ✓" — no accidental submits, no correctness reveal.
  const [pendingChoice, setPendingChoice] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState(false);
  const shownAt = React.useRef<number>(0);
  // True once the server flips the run into the supported-retest phase — the
  // item on screen was served WITH support and its answer must carry
  // supported:true (the server 409s a mismatched marker).
  const inRetest = React.useRef(false);

  const speak = React.useCallback(
    (text: string) => {
      if (readAloud === "off" || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
      } catch {
        /* read-aloud is best-effort */
      }
    },
    [readAloud],
  );

  async function start() {
    if (!learnerId) {
      setPhase("error");
      return;
    }
    setPhase("loading");
    const r = await startAdaptiveBaseline(learnerId);
    if (r.status === "success" && r.data) {
      setSessionId(r.data.sessionId);
      if (r.data.done || !r.data.item) {
        await finish(r.data.sessionId);
      } else {
        setItem(r.data.item);
        shownAt.current = Date.now();
        setPhase("item");
      }
    } else {
      // Truthful topology fallback: assessment-svc being unconfigured or
      // unreachable is a DISTINGUISHABLE error (the BFF's SERVICE_UNCONFIGURED /
      // SERVICE_UNREACHABLE envelope surfaced by the transport). No session or
      // answers exist yet, so hand the flow to the legacy local baseline —
      // which persists via the web BFF — instead of dead-ending the parent on
      // a generic retry card that can never succeed.
      const code = r.status === "error" ? r.error?.code : undefined;
      if (
        code === "SERVICE_UNCONFIGURED" ||
        code === "SERVICE_UNREACHABLE" ||
        code === "ADAPTIVE_BASELINE_UNAVAILABLE" // fixture-fallback alias for the same condition
      ) {
        // The legacy quiz is only a valid hand-off where the server allows it
        // (dev / explicitly self-contained topologies). In production a
        // missing assessment-svc is an operator error — show the honest
        // error card rather than silently downgrading the baseline.
        let allowLegacy = true;
        try {
          const res = await fetch("/api/onboarding/baseline-config", { headers: { accept: "application/json" } });
          const json = (await res.json()) as { data?: { allowLegacy?: boolean } };
          allowLegacy = json?.data?.allowLegacy !== false;
        } catch {
          /* probe unreachable → keep the legacy hand-off (matches the assessment page) */
        }
        if (allowLegacy) {
          router.replace(
            `/onboarding/baseline?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`,
          );
          return;
        }
      }
      setPhase("error");
    }
  }

  async function finish(sid: string) {
    setPhase("finalizing");
    // Finalize builds the learning profile server-side. A failed finalize must
    // NOT advance to brain-review with a fake "All done!" — the answers are
    // persisted server-side, so surface an honest, retryable error instead.
    const r = await finalizeAdaptiveBaseline(learnerId, sid);
    if (r.status !== "success") {
      setPhase("finalizeError");
      return;
    }
    setPhase("done");
  }

  async function commit() {
    const choiceId = pendingChoice;
    if (busy || !item || !sessionId || !choiceId) return;
    setBusy(true);
    const r = await respondAdaptiveBaseline(
      learnerId,
      sessionId,
      item.servedActivityId,
      choiceId,
      Math.max(0, Date.now() - shownAt.current),
      inRetest.current,
    );
    setBusy(false);
    if (r.status !== "success" || !r.data) {
      setPhase("error");
      return;
    }
    // Neutral acknowledgement only — never correct/incorrect during the core.
    setToast(true);
    setTimeout(() => setToast(false), 1400);
    setPendingChoice(null);
    // The phase AFTER this answer governs how the NEXT item must be answered.
    inRetest.current = r.data.phase === "supported_retest";
    setAnswered(r.data.itemsAnswered);
    if (r.data.done || !r.data.item) {
      await finish(sessionId);
    } else {
      setItem(r.data.item);
      shownAt.current = Date.now();
      if (readAloud === "always" && r.data.item.prompt) speak(r.data.item.prompt);
    }
  }


  if (phase === "intro") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[560px] rounded-[28px] bg-white px-9 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-[#F4F1FB] text-primary">
            <Sparkles className="size-7" aria-hidden />
          </div>
          <p className="mt-5 text-sm font-extrabold uppercase tracking-[0.16em] text-teal-600">Parent part complete</p>
          <h1 className="mt-2 font-heading text-[32px] font-bold text-[#1C1733]">Now it’s {name}’s turn for a gentle discovery</h1>
          <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-[#5B5470]">
            Take a quick stretch or hand off the device. AIVO will ask one friendly activity at a time and adapt each next question from the Brain service—no fixed worksheet and no pass/fail score.
          </p>
          <button
            type="button"
            onClick={() => setPhase("assent")}
            className="mt-7 inline-flex items-center gap-2.5 rounded-full bg-gradient-primary px-8 py-4 text-lg font-bold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Start {name}’s discovery <ArrowRight className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => { /* baseline-intro-safe: pre-session exit (intro handoff / start-failed) — no session or answers exist yet, so there is nothing to persist */ router.push("/parent/home"); }}
            className="ml-0 mt-3 block w-full text-sm font-bold text-[#7A728D] hover:underline sm:ml-4 sm:inline sm:w-auto"
          >
            Save and come back later
          </button>
        </div>
      </div>
    );
  }

  // ── Assent beat (design `AivoBaselineStage`): the learner's own yes.
  // "Not now" is a SAFE EXIT — celebrated, never penalized, nothing recorded.
  if (phase === "assent" || phase === "declined") {
    if (phase === "declined") {
      return (
        <div className={cn(STAGE, "items-center justify-center px-6 text-center")}>
          <div className="max-w-[560px] rounded-[28px] border border-white/15 bg-white/[0.07] p-9 backdrop-blur-md">
            <h1 className="font-heading text-[30px] font-bold">That&apos;s completely okay! 💜</h1>
            <p className="mx-auto mt-3 max-w-md text-lg leading-relaxed text-[#c7c3e6]">
              {name} said &quot;not now&quot; — and that counts. The discovery will be here whenever{" "}
              {name} feels ready. Nothing was recorded.
            </p>
            <button
              type="button"
              onClick={() => router.push("/parent/home")}
              className="mt-7 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] px-8 py-4 font-heading text-lg font-semibold text-white shadow-[0_10px_30px_rgba(124,58,237,0.45)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]"
            >
              Back home
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className={cn(STAGE, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[640px] rounded-[28px] border border-white/15 bg-white/[0.07] p-9 backdrop-blur-md">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-4 w-[92px]" aria-hidden />
          <h1 className="font-heading text-[clamp(26px,4vw,38px)] font-semibold">
            {name}, want to explore some activities with me?
          </h1>
          <p className="mx-auto mt-3 max-w-md text-lg leading-relaxed text-[#c7c3e6]">
            There are no grades and no wrong answers — I&apos;m just learning how YOU like to work.
          </p>
          {assentInfo && (
            <p className="mx-auto mt-3 max-w-md rounded-[18px] bg-white/10 p-4 text-[15px] leading-relaxed text-[#dcd9f2]">
              We&apos;ll try different kinds of puzzles and questions. You can take a break whenever you
              want, and stop any time — everything you do is saved. Grown-ups on your team use it only
              to make learning fit you better.
            </p>
          )}
          <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => setPhase("access")}
              className="min-h-[56px] rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] px-8 font-heading text-xl font-semibold text-white shadow-[0_10px_30px_rgba(124,58,237,0.45)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]"
            >
              Yes, let&apos;s go! ✨
            </button>
            <button
              type="button"
              onClick={() => setAssentInfo((v) => !v)}
              className="min-h-[56px] rounded-full border border-white/25 px-6 font-bold text-[#dcd9f2] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]"
            >
              Tell me more
            </button>
            <button
              type="button"
              onClick={() => setPhase("declined")}
              className="min-h-[56px] rounded-full border border-white/25 px-6 font-bold text-[#dcd9f2] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Access check beat: how the learner wants to answer + read-aloud.
  // Drives PRESENTATION only — never an ability signal (ADR 0009 §4).
  if (phase === "access") {
    return (
      <div className={cn(STAGE, "items-center justify-center px-6 text-center")}>
        <div className="w-full max-w-[720px] rounded-[28px] border border-white/15 bg-white/[0.07] p-9 backdrop-blur-md">
          <h1 className="font-heading text-[clamp(24px,3.5vw,34px)] font-semibold">How do you like to answer?</h1>
          <p className="mt-2 text-lg text-[#c7c3e6]">Every way is a great way.</p>
          <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {RESPONSE_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={responseMode === m.id}
                onClick={() => setResponseMode(m.id)}
                className={cn(
                  "flex min-h-[76px] items-center gap-4 rounded-[20px] border-[3px] p-4 text-left text-xl font-semibold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]",
                  responseMode === m.id
                    ? "border-[#a78bfa] bg-[rgba(124,58,237,0.4)]"
                    : "border-white/15 bg-white/[0.06] hover:border-white/35",
                )}
              >
                <span className="text-3xl" aria-hidden>{m.emoji}</span> {m.label}
              </button>
            ))}
          </div>
          <p className="mt-7 font-heading text-xl font-semibold">Want me to read things out loud?</p>
          <div className="mt-3 flex flex-wrap justify-center gap-3">
            {([
              ["always", "Yes, always 🔊"],
              ["onRequest", "Only when I ask"],
              ["off", "No thanks"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={readAloud === id}
                onClick={() => setReadAloud(id)}
                className={cn(
                  "min-h-[56px] rounded-full border-[3px] px-6 text-lg font-semibold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]",
                  readAloud === id ? "border-[#a78bfa] bg-[rgba(124,58,237,0.4)]" : "border-white/15 bg-white/[0.06]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!responseMode}
            onClick={start}
            className={cn(
              "mt-8 min-h-[56px] rounded-full px-9 font-heading text-xl font-semibold text-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]",
              responseMode
                ? "bg-gradient-to-r from-[#7C3AED] to-[#9333EA] shadow-[0_10px_30px_rgba(124,58,237,0.45)]"
                : "cursor-not-allowed bg-white/15 text-[#8f89b3]",
            )}
          >
            Let&apos;s start! <ArrowRight className="ml-1 inline size-5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (phase === "loading" || phase === "finalizing") {
    return (
      <div className={cn(SHELL, "items-center justify-center")}>
        <p className="text-lg font-semibold text-[#5B5470]">
          {phase === "loading" ? "Setting up the activities…" : "Building the learning profile…"}
        </p>
      </div>
    );
  }

  if (phase === "finalizeError") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[480px] rounded-[24px] bg-white px-8 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <h1 className="font-heading text-2xl font-bold">We couldn’t build the learning profile</h1>
          <p className="mt-2 text-[#5B5470]">
            The activities are finished and {name}’s answers are saved — the last step just didn’t go
            through. Please try again.
          </p>
          <button
            type="button"
            onClick={() => { if (sessionId) void finish(sessionId); }}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-7 py-3.5 font-bold text-white shadow-purple"
          >
            Try again <ArrowRight className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="mt-3 block w-full text-sm font-bold text-[#7A728D] hover:underline"
          >
            Back home — you can retry later
          </button>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[480px] rounded-[24px] bg-white px-8 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <h1 className="font-heading text-2xl font-bold">We couldn’t start the baseline</h1>
          <p className="mt-2 text-[#5B5470]">Please try again in a moment.</p>
          <button
            type="button"
            onClick={() => { /* baseline-intro-safe: pre-session exit (intro handoff / start-failed) — no session or answers exist yet, so there is nothing to persist */ router.push("/parent/home"); }}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-7 py-3.5 font-bold text-white shadow-purple"
          >
            Back home
          </button>
        </div>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className={cn(SHELL, "place-items-center grid px-6")}>
        <div className="max-w-[520px] rounded-[28px] bg-white px-9 py-11 text-center shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <h1 className="font-heading text-[32px] font-bold">All done!</h1>
          <p className="mx-auto mb-5 mt-2 max-w-md text-base leading-relaxed text-[#5B5470]">
            We adapted {answered} activities to find the right starting point for {name}.
          </p>
          <button
            type="button"
            onClick={() => router.push(`/onboarding/brain-review?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`)}
            className="inline-flex items-center gap-2.5 rounded-full bg-gradient-primary px-8 py-4 text-lg font-bold text-white shadow-purple"
          >
            See the plan <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  // phase === "item" — the calm dark stage (design `AivoBaselineStage`):
  // no correctness reveal, no timers, confirm-before-commit, neutral toast,
  // the amber TOGETHER hint during the supported retest.
  return (
    <div className={STAGE}>
      <header className="flex items-center justify-between px-6 py-5 sm:px-8">
        <span className="flex items-center gap-2.5 rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-[#dcd9f2]">
          <img src="/assets/cloud-coach.png" alt="" className="w-[30px]" aria-hidden /> Discovery
        </span>
        <div className="flex items-center gap-2.5">
          {readAloud !== "off" && item?.prompt && (
            <button
              type="button"
              onClick={() => speak(item.prompt)}
              className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-[#dcd9f2] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]"
            >
              🔊 Read to me
            </button>
          )}
          <span className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-[#dcd9f2]">
            {answered} done
          </span>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-[#dcd9f2] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]"
          >
            Finish later
          </button>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-16 sm:px-10">
        <div className="w-full max-w-[840px]">
          {inRetest.current && (
            <p className="mb-3 text-center text-sm font-extrabold uppercase tracking-[0.18em] text-amber-300">
              Together time — let&apos;s try these with a little help 🤝
            </p>
          )}
          <div className="rounded-[28px] border border-white/[0.16] bg-white/[0.07] p-[clamp(18px,3vw,34px)] backdrop-blur-[8px]">
            <div className="font-heading text-[clamp(23px,3.4vw,38px)] font-semibold leading-snug">
              {item?.prompt}
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {item?.choices.map((c) => {
                const selected = pendingChoice === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={busy}
                    aria-pressed={selected}
                    onClick={() => setPendingChoice(selected ? null : c.id)}
                    className={cn(
                      "flex min-h-[110px] w-full items-center rounded-[20px] border-[3px] p-5 text-left text-2xl font-semibold transition-all disabled:opacity-60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]",
                      selected
                        ? "border-[#a78bfa] bg-[rgba(124,58,237,0.4)]"
                        : "border-white/15 bg-white/[0.06] hover:border-white/35",
                    )}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                disabled={!pendingChoice || busy}
                onClick={commit}
                className={cn(
                  "min-h-[56px] rounded-full px-9 font-heading text-xl font-semibold text-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#22d3ee]",
                  pendingChoice && !busy
                    ? "bg-gradient-to-r from-[#7C3AED] to-[#9333EA] shadow-[0_10px_30px_rgba(124,58,237,0.45)]"
                    : "cursor-not-allowed bg-white/15 text-[#8f89b3]",
                )}
              >
                That&apos;s my answer <Check className="ml-1 inline size-5" aria-hidden />
              </button>
            </div>
          </div>
          <div aria-live="polite" className="mt-4 h-7 text-center">
            {toast && (
              <span className="rounded-full bg-white/15 px-5 py-1.5 text-[15px] font-bold text-[#dcd9f2]">
                Got it — thank you ✨
              </span>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
